import "server-only";
// F9 用量看板服务（T12 简版）：统计本租户本自然月各 AI 功能调用次数/tokens，
// 对照生效配额给出剩余/百分比/达上限标记。查询先按 tenantId 过滤（租户隔离）。
// 只读：配额编辑属 T13 运营后台；接待/跟进计量属后续阶段。
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";
import {
  METERED_TYPES,
  buildUsageItem,
  monthRange,
  planLabel,
  resolveQuota,
  type UsageSummary,
} from "./quota";

export type { UsageSummary };

// 当前会话租户的本月用量（律师侧 /usage 与 GET /api/usage）。
export async function getUsageSummary(): Promise<UsageSummary> {
  const { tenantId } = await requireTenant();
  return getUsageSummaryForTenant(tenantId);
}

// 指定租户的本月用量（T13 运营后台复用；调用方必须先做权限守卫——
// 律师侧经 requireTenant，运营侧经 requireOperator，本函数不做会话检查）。
export async function getUsageSummaryForTenant(
  tenantId: string
): Promise<UsageSummary> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { plan: true, quota: true },
  });
  const plan = tenant?.plan ?? "trial";
  const limits = resolveQuota(plan, tenant?.quota);
  const { start, end, period, periodLabel } = monthRange(new Date());

  // 本月用量按类型聚合（tenantId + 月份窗口双重过滤）。
  const rows = await prisma.usageRecord.groupBy({
    by: ["type"],
    where: { tenantId, createdAt: { gte: start, lt: end } },
    _count: { _all: true },
    _sum: { tokens: true },
  });
  const byType = new Map(rows.map((r) => [r.type, r]));

  const items = METERED_TYPES.map((type) =>
    buildUsageItem(type, byType.get(type)?._count._all ?? 0, limits[type])
  );
  const totalCalls = rows.reduce((s, r) => s + r._count._all, 0);
  const totalTokens = rows.reduce((s, r) => s + (r._sum.tokens ?? 0), 0);

  return {
    period,
    periodLabel,
    plan,
    planLabel: planLabel(plan),
    items,
    totalCalls,
    totalTokens,
    anyReached: items.some((i) => i.reached),
    anyNearLimit: items.some((i) => i.nearLimit),
  };
}