import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/dal";
import { runRiskCheck, NoVersionError } from "@/lib/risk/check";
import { ContentNotFoundError } from "@/lib/content/generate";
import { UnauthorizedError } from "@/lib/tenant";

// POST /api/contents/:id/risk-check —— 运行两层风险检查（F5，租户隔离）。
// 请求体可选 { versionId }：指定检查某个版本；缺省检查最新版本。
// 结果存入 Review（随版本保存），状态置 reviewing。只提示不放行（确认属 F6）。
// AI 层未配置/失败时仍返回 201，review.meta.ai.status 如实标注 skipped/failed（规则层结果有效）。
export async function POST(
  req: Request,
  ctx: RouteContext<'/api/contents/[id]/risk-check'>
) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const { id } = await ctx.params;

  let versionId: string | undefined;
  try {
    const body = (await req.json()) as { versionId?: unknown };
    if (body && typeof body.versionId === "string") versionId = body.versionId;
  } catch {
    // 无请求体/非 JSON：按缺省（最新版本）处理。
  }

  try {
    const { review, versionId: vid } = await runRiskCheck(id, versionId);
    return NextResponse.json({ review, versionId: vid }, { status: 201 });
  } catch (e) {
    if (e instanceof UnauthorizedError)
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    if (e instanceof ContentNotFoundError)
      return NextResponse.json({ error: "内容任务不存在或无权访问" }, { status: 404 });
    if (e instanceof NoVersionError)
      return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("[api/contents/:id/risk-check] 风险检查失败");
    return NextResponse.json({ error: "风险检查失败，请稍后重试" }, { status: 500 });
  }
}