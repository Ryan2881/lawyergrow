"use server";

import { ZodError } from "zod";
import { getSessionContext } from "@/lib/auth/dal";
import {
  updateTenantPlanQuota,
  AdminTenantNotFoundError,
} from "@/lib/admin/service";
import { OperatorForbiddenError } from "@/lib/admin/guard";
import { UnauthorizedError } from "@/lib/tenant";
import { toFieldErrors } from "@/lib/validation/errors";
import type { AdminTenantDetail } from "@/lib/admin/serialize";

export type UpdateTenantActionResult = {
  ok: boolean;
  message?: string;
  tenant?: AdminTenantDetail;
  errors?: Record<string, string[]>;
};

// T13 调整租户套餐/配额（仅平台运营）。留空配额 = 套餐默认；写审计 admin.tenant.update。
export async function updateTenantAction(
  tenantId: string,
  payload: unknown
): Promise<UpdateTenantActionResult> {
  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "未登录，请重新登录" };

  try {
    const tenant = await updateTenantPlanQuota(tenantId, payload);
    return { ok: true, message: "已保存套餐与配额（已写审计）", tenant };
  } catch (e) {
    if (e instanceof ZodError)
      return { ok: false, message: "请检查套餐/配额字段", errors: toFieldErrors(e) };
    if (e instanceof UnauthorizedError)
      return { ok: false, message: "未登录，请重新登录" };
    if (e instanceof OperatorForbiddenError)
      return { ok: false, message: "需要平台运营权限" };
    if (e instanceof AdminTenantNotFoundError)
      return { ok: false, message: "租户不存在" };
    console.error("[admin] 调整租户失败");
    return { ok: false, message: "保存失败，请稍后重试" };
  }
}