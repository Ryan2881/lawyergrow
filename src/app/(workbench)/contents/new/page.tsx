import { Suspense } from "react";
import type { Metadata } from "next";
import { verifySession } from "@/lib/auth/dal";
import { ContentCreateForm } from "./content-create-form";

export const metadata: Metadata = { title: "新建内容 · LawyerGrow" };

// 读取会话属于请求时数据，放在 <Suspense> 边界内（Cache Components 要求）。
export default function NewContentPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">加载中…</p>}
    >
      <NewContentContent />
    </Suspense>
  );
}

async function NewContentContent() {
  await verifySession(); // 未登录跳转登录页
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">新建内容任务</h1>
        <p className="text-sm text-muted-foreground">
          输入选题或粘贴素材，选择平台与目标，先保存为草稿。AI 文案生成将在后续功能（F3）接入，本期不生成内容。
        </p>
      </div>
      <ContentCreateForm />
    </div>
  );
}