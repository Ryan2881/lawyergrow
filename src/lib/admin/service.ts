import "server-only";
// T13 运营后台服务（简版）：租户列表 / 租户详情（含本月用量）/ 套餐与配额调整。
// 红线：每个函数先 requireOperator（未登录 401、非运营 403）；这是唯一允许跨租户读取的入口。
// 调整只动 Tenant.plan/quota，绝不触碰律师内容/客户数据；每次调整写审计到**被调整租户**名下。
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireOperator } from "./guard";
import { monthRange } from "@/lib/usage/quota";
import { getUsageSummaryForTenant } from "@/lib/usage/service";
import {
  adminTenantUpdateSchema,
  cleanQuotaOverrides,
} from "@/lib/validation/admin";
import {
  toAdminTenantDetail,
  toAdminTenantListItem,
  normalizeQuotaOverrides,
  type AdminTenantDetail,
  type AdminTenantListItem,
} from "./serialize";

export class AdminTenantNotFoundError extends Error {
  constructor() {
    super("租户不存在");
    this.name = "AdminTenantNotFoundError";
  }
}

// 租户列表（含本月生成/复核次数）。运营视角跨租户，按创建时间倒序。
export async function listTenantsForAdmin(): Promise<AdminTenantListItem[]> {
  await requireOperator();

  const tenants = await prisma.tenant.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      plan: true,
      createdAt: true,
      _count: { select: { users: true, contents: true } },
    },
  });

  // 本月各租户用量一次聚合（避免 N+1）。
  const { start, end } = monthRange(new Date());
  const rows = await prisma.usageRecord.groupBy({
    by: ["tenantId", "type"],
    where: { createdAt: { gte: start, lt: end } },
    _count: { _all: true },
  });
  const usageMap = new Map<string, { content_generate: number; risk_review: number }>();
  for (const r of rows) {
    const entry = usageMap.get(r.tenantId) ?? { content_generate: 0, risk_review: 0 };
    if (r.type === "content_generate") entry.content_generate = r._count._all;
    else if (r.type === "risk_review") entry.risk_review = r._count._all;
    usageMap.set(r.tenantId, entry);
  }

  return tenants.map((t) =>
    toAdminTenantListItem({
      ...t,
      monthGenerate: usageMap.get(t.id)?.content_generate ?? 0,
      monthRiskReview: usageMap.get(t.id)?.risk_review ?? 0,
    })
  );
}

// 租户详情：基本信息 + 用户列表 + 生效配额 + 本月用量（复用 F9 聚合）。
export async function getTenantForAdmin(id: string): Promise<AdminTenantDetail> {
  await requireOperator();

  const tenant = await prisma.tenant.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      plan: true,
      quota: true,
      createdAt: true,
      users: {
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, email: true, role: true, createdAt: true },
      },
      _count: { select: { contents: true } },
    },
  });
  if (!tenant) throw new AdminTenantNotFoundError();

  const usage = await getUsageSummaryForTenant(id);
  return toAdminTenantDetail(tenant, usage);
}

// 调整套餐/配额（验收：能调整配额）。zod 校验先行；审计记新旧值（配额数字非敏感）。
export async function updateTenantPlanQuota(
  id: string,
  raw: unknown
): Promise<AdminTenantDetail> {
  const { userId } = await requireOperator();
  const input = adminTenantUpdateSchema.parse(raw);
  const quota = cleanQuotaOverrides(input.quota);

  const existing = await prisma.tenant.findUnique({
    where: { id },
    select: { id: true, plan: true, quota: true },
  });
  if (!existing) throw new AdminTenantNotFoundError();

  await prisma.tenant.update({
    where: { id },
    data: { plan: input.plan, quota },
  });
  await writeAudit({
    tenantId: id, // 记到被调整租户名下，租户可追溯平台调整
    userId,
    action: "admin.tenant.update",
    target: id,
    detail: {
      fromPlan: existing.plan,
      toPlan: input.plan,
      fromQuota: normalizeQuotaOverrides(existing.quota),
      toQuota: quota,
    },
  });

  return getTenantForAdmin(id);
}