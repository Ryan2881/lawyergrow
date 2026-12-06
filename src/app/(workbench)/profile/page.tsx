import { Suspense } from "react";
import type { Metadata } from "next";
import { verifySession } from "@/lib/auth/dal";
import { getMyProfile } from "@/lib/profile/service";
import { toProfileDTO } from "@/lib/profile/serialize";
import { ProfileForm } from "./profile-form";
import { AvatarUpload } from "./avatar-upload";

export const metadata: Metadata = { title: "律师档案 · LawyerGrow" };

// 读取会话/档案属于请求时数据，放在 <Suspense> 边界内（Cache Components 要求）。
export default function ProfilePage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">加载档案中…</p>}
    >
      <ProfileContent />
    </Suspense>
  );
}

async function ProfileContent() {
  await verifySession(); // 未登录跳转登录页
  const user = await getMyProfile();
  if (!user) {
    return <p className="text-sm text-muted-foreground">未找到律师档案。</p>;
  }
  const dto = toProfileDTO(user.name, user.profile);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">
          律师档案与风格
        </h1>
        <p className="text-sm text-muted-foreground">
          完善执业信息与表达风格。这些配置将用于后续内容生成（F1 仅负责保存）。
        </p>
      </div>

      <AvatarUpload initialUrl={dto.avatarUrl} name={dto.name} />
      <ProfileForm initial={dto} />
    </div>
  );
}