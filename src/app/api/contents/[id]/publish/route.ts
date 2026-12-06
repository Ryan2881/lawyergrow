import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getSessionContext } from "@/lib/auth/dal";
import { publishProject, getPublication } from "@/lib/content/publish";
import { InvalidTransitionError } from "@/lib/content/status";
import { ContentNotFoundError } from "@/lib/content/generate";
import { UnauthorizedError } from "@/lib/tenant";
import { toFieldErrors } from "@/lib/validation/errors";

// POST /api/contents/:id/publish —— 律师发布回填（F8，获客归因轻量）。
// 请求体 { platform, url?, publishedAt?, consultSource? }：手动登记发布平台/链接/时间 + 咨询来源。
// 红线：这是进入 published 的唯一入口（必须先人工确认）；未登录 401、他人项目 404、
//   字段不合格 400、状态不允许 409。返回 200 { status, publication, alreadyPublished }；
//   首次发布写审计 content.publish，重复回填幂等。第一期手动登记，不做自动发布。
export async function POST(
  req: Request,
  ctx: RouteContext<'/api/contents/[id]/publish'>
) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { id } = await ctx.params;

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    // 无请求体/非 JSON：交由 zod 校验给出「请选择发布平台」等字段错误。
  }

  try {
    const result = await publishProject(id, body);
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof ZodError)
      return NextResponse.json(
        { error: "请检查发布回填字段", errors: toFieldErrors(e) },
        { status: 400 }
      );
    if (e instanceof UnauthorizedError)
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    if (e instanceof ContentNotFoundError)
      return NextResponse.json({ error: "内容任务不存在或无权访问" }, { status: 404 });
    if (e instanceof InvalidTransitionError)
      return NextResponse.json({ error: e.message }, { status: 409 });
    console.error("[api/contents/:id/publish] 发布回填失败");
    return NextResponse.json({ error: "发布回填失败，请稍后重试" }, { status: 500 });
  }
}

// GET /api/contents/:id/publish —— 读取发布回填记录（按租户隔离；未回填 publication=null）。
export async function GET(
  _req: Request,
  ctx: RouteContext<'/api/contents/[id]/publish'>
) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { id } = await ctx.params;

  try {
    const publication = await getPublication(id);
    return NextResponse.json({ publication });
  } catch (e) {
    if (e instanceof UnauthorizedError)
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    if (e instanceof ContentNotFoundError)
      return NextResponse.json({ error: "内容任务不存在或无权访问" }, { status: 404 });
    console.error("[api/contents/:id/publish] 读取发布记录失败");
    return NextResponse.json({ error: "读取失败，请稍后重试" }, { status: 500 });
  }
}