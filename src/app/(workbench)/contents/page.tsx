import { Suspense } from "react";
import type { Metadata } from "next";
import { verifySession } from "@/lib/auth/dal";
import { listContentProjects } from "@/lib/content/list";
import { isContentStatus } from "@/lib/content/status";
import { ContentLibrary } from "./library";

export const metadata: Metadata = { title: "内容库 · LawyerGrow" };

// 读取会话与数据库属于请求时数据，放在 <Suspense> 边界内（Cache Components 要求）。
export default function ContentsPage(props: PageProps<'/contents'>) {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">加载中…</p>}
    >
      <ContentsContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function ContentsContent({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  await verifySession(); // 未登录跳转登录页
  const sp = await searchParams;
  // 状态筛选 sanitize：非法值按「全部」处理（避免手输 URL 触发错误边界）。
  const status =
    sp.status && sp.status !== "all" && isContentStatus(sp.status)
      ? sp.status
      : undefined;
  const result = await listContentProjects({ status, q: sp.q });

  return (
    <ContentLibrary
      contents={result.contents}
      total={result.total}
      status={result.status}
      q={result.q}
      limit={result.limit}
    />
  );
}