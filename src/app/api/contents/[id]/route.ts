import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getSessionContext } from "@/lib/auth/dal";
import {
  getProjectWithVersion,
  saveEditedVersion,
} from "@/lib/content/version";
import { ContentNotFoundError } from "@/lib/content/generate";
import { UnauthorizedError } from "@/lib/tenant";

// GET /api/contents/:id —— 内容详情 + 最新版本（F3，租户隔离）。
export async function GET(_req: Request, ctx: RouteContext<'/api/contents/[id]'>) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const { id } = await ctx.params;
  try {
    const detail = await getProjectWithVersion(id);
    if (!detail)
      return NextResponse.json({ error: "内容任务不存在或无权访问" }, { status: 404 });
    return NextResponse.json(detail);
  } catch (e) {
    if (e instanceof UnauthorizedError)
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    console.error("[api/contents/:id] 读取失败");
    return NextResponse.json({ error: "读取失败" }, { status: 500 });
  }
}

// PUT /api/contents/:id —— 编辑内容，保存为新版本（F3）。请求体为 6.1 内容包 JSON。
export async function PUT(req: Request, ctx: RouteContext<'/api/contents/[id]'>) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const { id } = await ctx.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  try {
    const { version, bannedHits } = await saveEditedVersion(id, body);
    return NextResponse.json({ version, bannedHits });
  } catch (e) {
    if (e instanceof ZodError)
      return NextResponse.json(
        { error: "内容字段无效", issues: e.issues },
        { status: 400 }
      );
    if (e instanceof ContentNotFoundError)
      return NextResponse.json({ error: "内容任务不存在或无权访问" }, { status: 404 });
    if (e instanceof UnauthorizedError)
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    console.error("[api/contents/:id] 保存失败");
    return NextResponse.json({ error: "保存失败" }, { status: 500 });
  }
}