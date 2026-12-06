import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/dal";
import { getUsageSummary } from "@/lib/usage/service";
import { UnauthorizedError } from "@/lib/tenant";

// GET /api/usage —— 本月用量与配额（F9/T12，租户隔离，只读）。
// 流程：校验登录 -> 解析租户 -> 租户过滤统计 -> 返回 DTO。读接口不写审计（与既有 GET 一致）。
export async function GET() {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "未登录" }, { status: 401 });

  try {
    const usage = await getUsageSummary();
    return NextResponse.json({ usage });
  } catch (e) {
    if (e instanceof UnauthorizedError)
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    console.error("[api/usage] 读取用量失败");
    return NextResponse.json({ error: "读取用量失败，请稍后重试" }, { status: 500 });
  }
}