import "server-only";
// F7 内容库列表（开发说明 §9 GET /api/contents「按状态/租户」；PRD F7「列表可按状态筛选、搜索」）。
// 租户隔离：先 requireTenant 拿 tenantId，所有查询带 tenantId 过滤。搜索按选题（topic，不区分大小写）。
// 状态筛选非法值抛 InvalidStatusFilterError（接口 400）。计数（版本/封面）只记数量，不记内容原文。
import { prisma } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { requireTenant } from "@/lib/tenant";
import { isContentStatus, type ContentStatus } from "./status";
import { toContentListItemDTO, type ContentListItemDTO } from "./serialize";

export class InvalidStatusFilterError extends Error {
  constructor() {
    super("无效的状态筛选值");
    this.name = "InvalidStatusFilterError";
  }
}

export type ListResult = {
  contents: ContentListItemDTO[];
  total: number; // 符合筛选的总数（用于「共 N 篇」）
  status: ContentStatus | null; // 当前状态筛选（null=全部）
  q: string; // 当前搜索词
  limit: number;
};

// 列出当前租户的内容任务（最新活跃在前）。status 缺省/all=全部；q 按选题模糊搜索。
export async function listContentProjects(opts: {
  status?: string;
  q?: string;
  limit?: number;
}): Promise<ListResult> {
  const { tenantId } = await requireTenant();

  let statusFilter: ContentStatus | undefined;
  if (opts.status && opts.status !== "all") {
    if (!isContentStatus(opts.status)) throw new InvalidStatusFilterError();
    statusFilter = opts.status;
  }
  const q = (opts.q ?? "").trim();
  const limit = Math.min(Math.max(opts.limit ?? 100, 1), 200);

  const where: Prisma.ContentProjectWhereInput = {
    tenantId,
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(q ? { topic: { contains: q, mode: "insensitive" } } : {}),
  };

  const total = await prisma.contentProject.count({ where });
  const rows = await prisma.contentProject.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    take: limit,
    select: {
      id: true,
      topic: true,
      platform: true,
      goal: true,
      status: true,
      channelCode: true,
      createdAt: true,
      updatedAt: true,
      confirmedVersionId: true,
      _count: { select: { versions: true } },
    },
  });

  // 封面计数（type=cover）按项目分组，一次查询补齐。
  const ids = rows.map((r) => r.id);
  const coverGroups = ids.length
    ? await prisma.asset.groupBy({
        by: ["projectId"],
        where: { projectId: { in: ids }, type: "cover" },
        _count: { _all: true },
      })
    : [];
  const coverMap = new Map(coverGroups.map((g) => [g.projectId, g._count._all]));

  const contents = rows.map((r) =>
    toContentListItemDTO(r, {
      versionCount: r._count.versions,
      coverCount: coverMap.get(r.id) ?? 0,
    })
  );

  return { contents, total, status: statusFilter ?? null, q, limit };
}