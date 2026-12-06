import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { verifySession } from "@/lib/auth/dal";
import {
  getProjectWithVersion,
  listProjectVersions,
} from "@/lib/content/version";
import { getCoverContext } from "@/lib/cover/service";
import { ContentDetail } from "./content-detail";

export const metadata: Metadata = { title: "内容详情 · LawyerGrow" };

// 读取会话与数据库属于请求时数据，放在 <Suspense> 边界内（Cache Components 要求）。
export default function ContentDetailPage(props: PageProps<'/contents/[id]'>) {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">加载中…</p>}
    >
      <ContentDetailContent params={props.params} />
    </Suspense>
  );
}

async function ContentDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await verifySession(); // 未登录跳转登录页
  const { id } = await params;
  const detail = await getProjectWithVersion(id);

  if (!detail) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-semibold tracking-tight">
          内容任务不存在或无权访问
        </h1>
        <p className="text-sm text-muted-foreground">
          该任务可能已被删除，或不属于当前登录的律所账号。
        </p>
        <Link
          href="/contents/new"
          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          返回新建内容
        </Link>
      </div>
    );
  }

  const cover = await getCoverContext(id);
  const versions = await listProjectVersions(id);

  return (
    <ContentDetail
      project={detail.project}
      initialVersion={detail.version}
      bannedWords={detail.bannedWords}
      initialReview={detail.review}
      initialConfirmation={detail.confirmation}
      initialVersions={versions}
      coverLawyer={cover.lawyer}
      initialAssets={cover.assets}
      initialPublication={detail.publication}
    />
  );
}