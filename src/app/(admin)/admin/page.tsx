import { Suspense } from "react";
import type { Metadata } from "next";
import { verifyOperator } from "@/lib/admin/guard";
import { listTenantsForAdmin } from "@/lib/admin/service";
import { TenantList } from "./tenant-list";

export const metadata: Metadata = { title: "租户管理 · LawyerGrow 运营后台" };

// 读取会话与数据库属于请求时数据，放在 <Suspense> 边界内（Cache Components 要求）。
export default function AdminPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">加载中…</p>}
    >
      <AdminContent />
    </Suspense>
  );
}

async function AdminContent() {
  await verifyOperator(); // 未登录跳登录；非运营跳回工作台
  const tenants = await listTenantsForAdmin();
  return <TenantList tenants={tenants} />;
}