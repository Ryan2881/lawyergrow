"use server";

import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { signOut } from "@/auth";
import { getSessionContext } from "@/lib/auth/dal";
import { writeAudit } from "@/lib/audit";
import { updateMyProfile, updateMyAvatar } from "@/lib/profile/service";
import { toProfileDTO, type ProfileDTO } from "@/lib/profile/serialize";
import { profileSchema } from "@/lib/validation/profile";
import { splitList } from "@/lib/validation/auth";
import { toFieldErrors } from "@/lib/validation/errors";
import { UnauthorizedError } from "@/lib/tenant";

export type ProfileActionResult = {
  ok: boolean;
  message?: string;
  errors?: Record<string, string[]>;
  profile?: ProfileDTO;
};

export type AvatarActionResult = {
  ok: boolean;
  message?: string;
  avatarUrl?: string;
};

// 退出登录：先写审计，再清除会话并跳转登录页。
export async function logoutAction(): Promise<void> {
  const ctx = await getSessionContext();
  if (ctx) {
    await writeAudit({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      action: "user.logout",
      target: ctx.userId,
    });
  }
  await signOut({ redirectTo: "/login" });
}

// 保存律师档案 + 风格配置。租户上下文来自会话，客户端无法越权。
export async function saveProfileAction(
  formData: FormData
): Promise<ProfileActionResult> {
  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "未登录，请重新登录" };

  const parsed = profileSchema.safeParse({
    name: formData.get("name"),
    firmName: formData.get("firmName"),
    practiceAreas: splitList(String(formData.get("practiceAreas") ?? "")),
    bio: formData.get("bio"),
    style: {
      expressionStyle: formData.get("expressionStyle"),
      commonStructures: splitList(
        String(formData.get("commonStructures") ?? "")
      ),
      bannedWords: splitList(String(formData.get("bannedWords") ?? "")),
    },
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: "请检查表单填写",
      errors: toFieldErrors(parsed.error),
    };
  }

  try {
    const profile = await updateMyProfile(parsed.data);
    return {
      ok: true,
      message: "已保存档案与风格配置",
      profile: toProfileDTO(parsed.data.name, profile),
    };
  } catch (e) {
    if (e instanceof UnauthorizedError) {
      return { ok: false, message: "未登录，请重新登录" };
    }
    console.error("[profile] 保存失败");
    return { ok: false, message: "保存失败，请稍后重试" };
  }
}

const AVATAR_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const AVATAR_MAX_BYTES = 2 * 1024 * 1024; // 2MB

// 上传头像：校验类型/大小 → 落盘到 public/uploads/avatars/<tenantId>/<随机名> → 更新档案。
// 说明：原型阶段存本地磁盘；生产应改为境内对象存储，并通过鉴权路由访问。
export async function uploadAvatarAction(
  formData: FormData
): Promise<AvatarActionResult> {
  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "未登录，请重新登录" };

  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "请选择图片文件" };
  }
  const ext = AVATAR_MIME_EXT[file.type];
  if (!ext) {
    return { ok: false, message: "仅支持 JPG / PNG / WebP 图片" };
  }
  if (file.size > AVATAR_MAX_BYTES) {
    return { ok: false, message: "图片不能超过 2MB" };
  }

  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const dir = path.join(
      process.cwd(),
      "public",
      "uploads",
      "avatars",
      ctx.tenantId
    );
    await fs.mkdir(dir, { recursive: true });
    const filename = `${randomUUID()}.${ext}`;
    await fs.writeFile(path.join(dir, filename), bytes);
    const avatarUrl = `/uploads/avatars/${ctx.tenantId}/${filename}`;

    await updateMyAvatar(avatarUrl);
    return { ok: true, message: "头像已更新", avatarUrl };
  } catch (e) {
    if (e instanceof UnauthorizedError) {
      return { ok: false, message: "未登录，请重新登录" };
    }
    console.error("[avatar] 上传失败");
    return { ok: false, message: "头像上传失败，请稍后重试" };
  }
}