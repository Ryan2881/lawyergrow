// F9 用量与配额（T12，简版）——纯函数模块（无服务端依赖，可单测）。
// 生效配额 = 套餐默认值 + Tenant.quota Json 按类型覆盖（覆盖值须为非负整数，脏数据忽略）。
// 计量口径：按"模型调用次数/自然月"计（一次生成若触发格式纠正重试会计 2 次）。
// 注意：文档未给定具体配额数字，DEFAULT_PLAN_QUOTAS 为产品假设，T13 运营后台可调整。
// 接待/跟进（intake/followup）计量属后续阶段，本期不设配额、不展示。

export const METERED_TYPES = ["content_generate", "risk_review"] as const;
export type MeteredType = (typeof METERED_TYPES)[number];

export function isMeteredType(t: string): t is MeteredType {
  return (METERED_TYPES as readonly string[]).includes(t);
}

export const USAGE_TYPE_LABELS: Record<string, string> = {
  content_generate: "内容生成",
  risk_review: "AI 风险复核",
  intake: "接待咨询",
  followup: "客户跟进",
};

export function usageTypeLabel(type: string): string {
  return USAGE_TYPE_LABELS[type] ?? type;
}

export const PLAN_LABELS: Record<string, string> = {
  trial: "试用版",
  basic: "基础版",
  pro: "专业版",
  team: "团队版",
};

export function planLabel(plan: string): string {
  return PLAN_LABELS[plan] ?? plan;
}

export type QuotaLimits = Record<MeteredType, number>;

// 套餐默认月配额（产品假设，非文档给定；T13 运营后台可按租户覆盖）。
export const DEFAULT_PLAN_QUOTAS: Record<string, QuotaLimits> = {
  trial: { content_generate: 20, risk_review: 40 },
  basic: { content_generate: 100, risk_review: 200 },
  pro: { content_generate: 500, risk_review: 1000 },
  team: { content_generate: 2000, risk_review: 4000 },
};

// 接近上限阈值：已用 ≥80% 且未达上限时给出"接近上限"提示。
export const NEAR_LIMIT_RATIO = 0.8;

// 解析租户生效配额：未知套餐按 trial 默认；quota Json 仅接受非负整数按类型覆盖。
export function resolveQuota(plan: string, quotaJson: unknown): QuotaLimits {
  const base = DEFAULT_PLAN_QUOTAS[plan] ?? DEFAULT_PLAN_QUOTAS.trial;
  const limits: QuotaLimits = { ...base };
  if (quotaJson && typeof quotaJson === "object" && !Array.isArray(quotaJson)) {
    for (const type of METERED_TYPES) {
      const v = (quotaJson as Record<string, unknown>)[type];
      if (typeof v === "number" && Number.isInteger(v) && v >= 0) {
        limits[type] = v;
      }
    }
  }
  return limits;
}

export type MonthRange = {
  start: Date; // 本月 1 日 00:00（含）
  end: Date; // 下月 1 日 00:00（不含）
  period: string; // 2026-11
  periodLabel: string; // 2026年11月
};

// 自然月窗口（服务器本地时区；原型即境内本机。生产部署应固定 Asia/Shanghai）。
export function monthRange(now: Date): MonthRange {
  const y = now.getFullYear();
  const m = now.getMonth();
  const start = new Date(y, m, 1, 0, 0, 0, 0);
  const end = new Date(y, m + 1, 1, 0, 0, 0, 0);
  const period = `${y}-${String(m + 1).padStart(2, "0")}`;
  return { start, end, period, periodLabel: `${y}年${m + 1}月` };
}

export type UsageItem = {
  type: MeteredType;
  label: string;
  used: number;
  quota: number;
  remaining: number; // max(0, quota - used)
  percent: number; // 0–100，进度条用（超额按 100 显示）
  reached: boolean; // used >= quota（quota=0 视为停用，同样 reached）
  nearLimit: boolean; // 未达上限但已用 ≥80%
};

export function buildUsageItem(
  type: MeteredType,
  used: number,
  quota: number
): UsageItem {
  const safeUsed = Math.max(0, Math.floor(used));
  const safeQuota = Math.max(0, Math.floor(quota));
  const reached = safeUsed >= safeQuota;
  const percent =
    safeQuota > 0
      ? Math.min(100, Math.round((safeUsed / safeQuota) * 100))
      : safeUsed > 0
        ? 100
        : 0;
  return {
    type,
    label: usageTypeLabel(type),
    used: safeUsed,
    quota: safeQuota,
    remaining: Math.max(0, safeQuota - safeUsed),
    percent,
    reached,
    nearLimit:
      !reached && safeQuota > 0 && safeUsed >= safeQuota * NEAR_LIMIT_RATIO,
  };
}

// 用量看板 DTO（纯类型，前端可安全 import type）。
export type UsageSummary = {
  period: string;
  periodLabel: string;
  plan: string;
  planLabel: string;
  items: UsageItem[];
  totalCalls: number; // 本月全部 AI 调用次数（含各计量类型）
  totalTokens: number; // 本月 tokens 合计（厂商未返回则不计）
  anyReached: boolean;
  anyNearLimit: boolean;
};