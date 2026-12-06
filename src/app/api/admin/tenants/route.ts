import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/dal";
import { listTenantsForAdmin } from "@/lib/admin/service";
import { OperatorForbiddenError } from "@/lib/admin/guard";
import { UnauthorizedError } from "@/lib/tenant";

// GET /api/admin/tenants —— 租户列表（T13 运营后台，仅平台运营）。
// 流程：校验登录 -> 校验运营角色 -> 跨租户列表（含本月用量）。读接口不写审计。
export async function GET() {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "未登录" }, { status: 401 });

  try {
    const tenants = await listTenantsForAdmin();
    return NextResponse.json({ tenants });
  } catch (e) {
    if (e instanceof UnauthorizedError)
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    if (e instanceof OperatorForbiddenError)
      return NextResponse.json({ error: "需要平台运营权限" }, { status: 403 });
    console.error("[api/admin/tenants] 读取租户列表失败");
    return NextResponse.json({ error: "读取租户列表失败，请稍后重试" }, { status: 500 });
  }
}