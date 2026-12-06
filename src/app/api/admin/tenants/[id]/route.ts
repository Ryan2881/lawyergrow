import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getSessionContext } from "@/lib/auth/dal";
import {
  getTenantForAdmin,
  updateTenantPlanQuota,
  AdminTenantNotFoundError,
} from "@/lib/admin/service";
import { OperatorForbiddenError } from "@/lib/admin/guard";
import { UnauthorizedError } from "@/lib/tenant";
import { toFieldErrors } from "@/lib/validation/errors";

// GET /api/admin/tenants/:id —— 租户详情（含用户/生效配额/本月用量，仅平台运营）。
export async function GET(
  _req: Request,
  ctx: RouteContext<'/api/admin/tenants/[id]'>
) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const { id } = await ctx.params;
  try {
    const tenant = await getTenantForAdmin(id);
    return NextResponse.json({ tenant });
  } catch (e) {
    return mapAdminError(e, "[api/admin/tenants/:id] 读取租户失败");
  }
}

// PUT /api/admin/tenants/:id —— 调整套餐/配额（验收：能调整配额）。
// body {plan, quota?:{content_generate?, risk_review?}}；留空配额=套餐默认。写审计 admin.tenant.update。
export async function PUT(
  req: Request,
  ctx: RouteContext<'/api/admin/tenants/[id]'>
) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const { id } = await ctx.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  try {
    const tenant = await updateTenantPlanQuota(id, body);
    return NextResponse.json({ tenant });
  } catch (e) {
    if (e instanceof ZodError)
      return NextResponse.json(
        { error: "请检查套餐/配额字段", errors: toFieldErrors(e) },
        { status: 400 }
      );
    return mapAdminError(e, "[api/admin/tenants/:id] 调整租户失败");
  }
}

function mapAdminError(e: unknown, logLabel: string): NextResponse {
  if (e instanceof UnauthorizedError)
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  if (e instanceof OperatorForbiddenError)
    return NextResponse.json({ error: "需要平台运营权限" }, { status: 403 });
  if (e instanceof AdminTenantNotFoundError)
    return NextResponse.json({ error: "租户不存在" }, { status: 404 });
  console.error(logLabel);
  return NextResponse.json({ error: "操作失败，请稍后重试" }, { status: 500 });
}