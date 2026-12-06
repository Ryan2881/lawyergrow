import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { verifyOperator } from "@/lib/admin/guard";
import {
  getTenantForAdmin,
  AdminTenantNotFoundError,
} from "@/lib/admin/service";
import { TenantDetail } from "./tenant-detail";
import type { AdminTenantDetail } from "@/lib/admin/serialize";

export const metadata: Metadata = { title: "租户详情 · LawyerGrow 运营后台" };

// 读取会话与数据库属于请求时数据，放在 <Suspense> 边界内（Cache Components 要求）。
export default function AdminTenantPage(props: PageProps<'/admin/tenants/[id]'>) {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">加载中…</p>}
    >
      <TenantContent params={props.params} />
    </Suspense>
  );
}

async function TenantContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await verifyOperator(); // 未登录跳登录；非运营跳回工作台
  const { id } = await params;
  let tenant: AdminTenantDetail;
  try {
    tenant = await getTenantForAdmin(id);
  } catch (e) {
    if (e instanceof AdminTenantNotFoundError) notFound();
    throw e;
  }
  return <TenantDetail tenant={tenant} />;
}