"use server";

import { getSessionContext } from "@/lib/auth/dal";
import { createContentProject } from "@/lib/content/service";
import {
  toContentProjectDTO,
  type ContentProjectDTO,
} from "@/lib/content/serialize";
import { contentSchema } from "@/lib/validation/content";
import { toFieldErrors } from "@/lib/validation/errors";
import { UnauthorizedError } from "@/lib/tenant";
import type { PrivacyHit } from "@/lib/risk/privacy";

export type CreateContentActionResult = {
  ok: boolean;
  message?: string;
  errors?: Record<string, string[]>;
  project?: ContentProjectDTO;
  privacy?: PrivacyHit[];
};

// 新建内容任务（F2）。租户上下文来自会话，客户端无法越权。
// 仅创建草稿 + 隐私提示，不触发 AI 生成（F3）。
export async function createContentAction(
  formData: FormData
): Promise<CreateContentActionResult> {
  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "未登录，请重新登录" };

  const parsed = contentSchema.safeParse({
    topic: formData.get("topic"),
    inputText: formData.get("inputText"),
    platform: formData.get("platform"),
    goal: formData.get("goal"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: "请检查表单填写",
      errors: toFieldErrors(parsed.error),
    };
  }

  try {
    const { project, privacy } = await createContentProject(parsed.data);
    return {
      ok: true,
      message: privacy.length
        ? "已创建内容任务（检测到疑似客户隐私，请按提示脱敏）"
        : "已创建内容任务",
      project: toContentProjectDTO(project),
      privacy,
    };
  } catch (e) {
    if (e instanceof UnauthorizedError) {
      return { ok: false, message: "未登录，请重新登录" };
    }
    console.error("[content] 创建失败");
    return { ok: false, message: "创建失败，请稍后重试" };
  }
}