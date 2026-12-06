// T13 运营后台 DTO（纯函数/类型，前端可安全 import type）。
// 运营后台是唯一跨租户视图，DTO 只含管理所需字段：不返回密码哈希、不返回手机号。
import { planLabel, resolveQuota, type QuotaLimits, type UsageSummary } from "@/lib/usage/quota";

export type AdminTenantListItem = {
  id: string;
  name: string;
  plan: string;
  planLabel: string;
  userCount: number;
  contentCount: number;
  monthGenerate: number; // 本月内容生成调用次数
  monthRiskReview: number; // 本月 AI 风险复核调用次数
  createdAt: string;
};

export type AdminTenantUser = {
  id: string;
  name: string;
  email: string | null;
  role: string;
  createdAt: string;
};

export type AdminTenantDetail = {
  id: string;
  name: string;
  plan: string;
  planLabel: string;
  quota: { content_generate?: number; risk_review?: number }; // 原始覆盖值（留空=套餐默认）
  effectiveQuota: QuotaLimits; // 生效配额（默认+覆盖）
  usage: UsageSummary; // 本月用量（复用 F9 聚合）
  users: AdminTenantUser[];
  contentCount: number;
  createdAt: string;
};

export function toAdminTenantListItem(t: {
  id: string;
  name: string;
  plan: string;
  createdAt: Date;
  _count: { users: number; contents: number };
  monthGenerate: number;
  monthRiskReview: number;
}): AdminTenantListItem {
  return {
    id: t.id,
    name: t.name,
    plan: t.plan,
    planLabel: planLabel(t.plan),
    userCount: t._count.users,
    contentCount: t._count.contents,
    monthGenerate: t.monthGenerate,
    monthRiskReview: t.monthRiskReview,
    createdAt: t.createdAt.toISOString(),
  };
}

export function toAdminTenantDetail(
  t: {
    id: string;
    name: string;
    plan: string;
    quota: unknown;
    createdAt: Date;
    users: { id: string; name: string; email: string | null; role: string; createdAt: Date }[];
    _count: { contents: number };
  },
  usage: UsageSummary
): AdminTenantDetail {
  const quota = normalizeQuotaOverrides(t.quota);
  return {
    id: t.id,
    name: t.name,
    plan: t.plan,
    planLabel: planLabel(t.plan),
    quota,
    effectiveQuota: resolveQuota(t.plan, t.quota),
    usage,
    users: t.users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      createdAt: u.createdAt.toISOString(),
    })),
    contentCount: t._count.contents,
    createdAt: t.createdAt.toISOString(),
  };
}

// 宽松归一 quota Json：只取两个计量类型的非负整数，脏数据忽略（与 resolveQuota 同口径）。
export function normalizeQuotaOverrides(quota: unknown): {
  content_generate?: number;
  risk_review?: number;
} {
  const out: { content_generate?: number; risk_review?: number } = {};
  if (quota && typeof quota === "object" && !Array.isArray(quota)) {
    for (const key of ["content_generate", "risk_review"] as const) {
      const v = (quota as Record<string, unknown>)[key];
      if (typeof v === "number" && Number.isInteger(v) && v >= 0) out[key] = v;
    }
  }
  return out;
}