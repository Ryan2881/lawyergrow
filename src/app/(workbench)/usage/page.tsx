import { Suspense } from "react";
import type { Metadata } from "next";
import { verifySession } from "@/lib/auth/dal";
import { getUsageSummary } from "@/lib/usage/service";
import { UsageDashboard } from "./usage-dashboard";

export const metadata: Metadata = { title: "用量与配额 · LawyerGrow" };

// 读取会话与数据库属于请求时数据，放在 <Suspense> 边界内（Cache Components 要求）。
export default function UsagePage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">加载中…</p>}
    >
      <UsageContent />
    </Suspense>
  );
}

async function UsageContent() {
  await verifySession(); // 未登录跳转登录页
  const usage = await getUsageSummary();
  return <UsageDashboard usage={usage} />;
}