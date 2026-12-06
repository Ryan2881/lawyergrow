import { z } from "zod";
import { PLAN_LABELS } from "@/lib/usage/quota";

// T13 运营后台：套餐/配额调整输入校验（纯函数）。
// 套餐四档与 Tenant.plan 一致；配额覆盖按类型选填，留空 = 用套餐默认（见 usage/quota.resolveQuota）。

export const ADMIN_PLANS = ["trial", "basic", "pro", "team"] as const;
export type AdminPlan = (typeof ADMIN_PLANS)[number];

export const ADMIN_PLAN_OPTIONS = ADMIN_PLANS.map((value) => ({
  value,
  label: PLAN_LABELS[value] ?? value,
}));

// 空字符串视为“未填写”（留空 = 套餐默认）。
const emptyToUndefined = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

// 配额覆盖值：非负整数，上限 100 万（防手滑输天文数字）。表单数字字符串自动转换。
const quotaOverride = z.preprocess(
  emptyToUndefined,
  z.coerce
    .number({ error: "配额须为数字" })
    .int("配额须为整数")
    .min(0, "配额不能为负数")
    .max(1_000_000, "配额超出上限（1000000）")
    .optional()
);

export const adminTenantUpdateSchema = z.object({
  plan: z.enum(ADMIN_PLANS, { error: "请选择套餐" }),
  quota: z.preprocess(
    emptyToUndefined,
    z
      .object({
        content_generate: quotaOverride,
        risk_review: quotaOverride,
      })
      .optional()
  ),
});

export type AdminTenantUpdateInput = z.infer<typeof adminTenantUpdateSchema>;

// 把校验后的 quota 整理为干净 Json（只保留已填写的键；全空 → {}）。
export function cleanQuotaOverrides(
  quota: AdminTenantUpdateInput["quota"]
): { content_generate?: number; risk_review?: number } {
  const out: { content_generate?: number; risk_review?: number } = {};
  if (quota?.content_generate !== undefined)
    out.content_generate = quota.content_generate;
  if (quota?.risk_review !== undefined) out.risk_review = quota.risk_review;
  return out;
}