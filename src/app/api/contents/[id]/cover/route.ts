import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/dal";
import {
  renderProjectCover,
  listProjectCovers,
  InvalidTemplateError,
} from "@/lib/cover/service";
import { ContentNotFoundError } from "@/lib/content/generate";
import { UnauthorizedError } from "@/lib/tenant";

// GET /api/contents/:id/cover —— 列出该项目已渲染的封面（F4，租户隔离）。
export async function GET(
  _req: Request,
  ctx: RouteContext<'/api/contents/[id]/cover'>
) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { id } = await ctx.params;
  try {
    const assets = await listProjectCovers(id);
    return NextResponse.json({ assets });
  } catch (e) {
    if (e instanceof UnauthorizedError)
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    if (e instanceof ContentNotFoundError)
      return NextResponse.json({ error: "内容任务不存在或无权访问" }, { status: 404 });
    console.error("[api/contents/:id/cover] 读取封面失败");
    return NextResponse.json({ error: "读取封面失败，请稍后重试" }, { status: 500 });
  }
}

// POST /api/contents/:id/cover —— 用模板渲染一张封面（F4）。
// 请求体 { template, title? }：template 必填（模板 id）；title 可选（缺省取内容包 cover_title 或选题）。
// 渲染 PNG 落盘并写 Asset，返回 201 { asset }。模板渲染而非自由生图，文字准确。
export async function POST(
  req: Request,
  ctx: RouteContext<'/api/contents/[id]/cover'>
) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { id } = await ctx.params;

  let template = "";
  let title: string | undefined;
  try {
    const body = (await req.json()) as { template?: unknown; title?: unknown };
    if (body && typeof body.template === "string") template = body.template;
    if (body && typeof body.title === "string") title = body.title;
  } catch {
    // 无请求体/非 JSON：template 为空，下面按 400 处理。
  }
  if (!template)
    return NextResponse.json({ error: "请选择封面模板" }, { status: 400 });

  try {
    const { asset } = await renderProjectCover(id, { template, title });
    return NextResponse.json({ asset }, { status: 201 });
  } catch (e) {
    if (e instanceof UnauthorizedError)
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    if (e instanceof ContentNotFoundError)
      return NextResponse.json({ error: "内容任务不存在或无权访问" }, { status: 404 });
    if (e instanceof InvalidTemplateError)
      return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("[api/contents/:id/cover] 封面渲染失败");
    return NextResponse.json({ error: "封面渲染失败，请稍后重试" }, { status: 500 });
  }
}