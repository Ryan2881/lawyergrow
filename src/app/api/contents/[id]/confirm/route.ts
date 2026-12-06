import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/dal";
import {
  confirmProject,
  ConfirmNoVersionError,
} from "@/lib/content/confirm";
import { InvalidTransitionError } from "@/lib/content/status";
import { ContentNotFoundError } from "@/lib/content/generate";
import { UnauthorizedError } from "@/lib/tenant";

// POST /api/contents/:id/confirm —— 律师人工确认（F6，强制人工确认）。
// 请求体 { note? }：note 为律师本人审核备注（可选）。确认当前最新版本，状态置 confirmed。
// 红线：这是进入 confirmed 的唯一入口；未登录 401、他人项目 404、无版本 400、状态不允许 409。
// 返回 200 { status, confirmation, alreadyConfirmed }；确认动作写审计 content.confirm。
export async function POST(
  req: Request,
  ctx: RouteContext<'/api/contents/[id]/confirm'>
) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { id } = await ctx.params;

  let note: string | undefined;
  try {
    const body = (await req.json()) as { note?: unknown };
    if (body && typeof body.note === "string") note = body.note;
  } catch {
    // 无请求体/非 JSON：note 缺省（确认备注可选）。
  }

  try {
    const result = await confirmProject(id, { note });
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof UnauthorizedError)
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    if (e instanceof ContentNotFoundError)
      return NextResponse.json({ error: "内容任务不存在或无权访问" }, { status: 404 });
    if (e instanceof ConfirmNoVersionError)
      return NextResponse.json({ error: e.message }, { status: 400 });
    if (e instanceof InvalidTransitionError)
      return NextResponse.json({ error: e.message }, { status: 409 });
    console.error("[api/contents/:id/confirm] 确认失败");
    return NextResponse.json({ error: "确认失败，请稍后重试" }, { status: 500 });
  }
}