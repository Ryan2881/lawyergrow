import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/dal";
import { generateAndSaveVersion } from "@/lib/content/version";
import {
  ContentNotFoundError,
  ContentFormatError,
} from "@/lib/content/generate";
import {
  LlmNotConfiguredError,
  LlmQuotaExceededError,
  LlmRateLimitError,
  LlmRequestError,
} from "@/lib/llm/gateway";
import { UnauthorizedError } from "@/lib/tenant";

// POST /api/contents/:id/generate —— 触发 AI 生成（F3，租户隔离）。
// §9 标注“异步”：原型同步等待并返回结果；生产应改为任务队列 + 轮询/推送，本期不引入队列依赖。
// 失败返回清晰中文错误与恰当状态码，前端据此展示“重试”。
export async function POST(
  _req: Request,
  ctx: RouteContext<'/api/contents/[id]/generate'>
) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const { id } = await ctx.params;
  try {
    const { version, bannedHits, meta } = await generateAndSaveVersion(id);
    return NextResponse.json({ version, bannedHits, meta }, { status: 201 });
  } catch (e) {
    if (e instanceof UnauthorizedError)
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    if (e instanceof ContentNotFoundError)
      return NextResponse.json({ error: "内容任务不存在或无权访问" }, { status: 404 });
    if (e instanceof LlmNotConfiguredError)
      return NextResponse.json({ error: e.message }, { status: 503 });
    if (e instanceof LlmQuotaExceededError)
      return NextResponse.json(
        { error: e.message, quotaExceeded: true },
        { status: 429 }
      );
    if (e instanceof LlmRateLimitError)
      return NextResponse.json({ error: e.message }, { status: 429 });
    if (e instanceof ContentFormatError)
      return NextResponse.json({ error: e.message }, { status: 502 });
    if (e instanceof LlmRequestError)
      return NextResponse.json({ error: `${e.message}，请重试` }, { status: 502 });
    console.error("[api/contents/:id/generate] 生成失败");
    return NextResponse.json({ error: "生成失败，请稍后重试" }, { status: 500 });
  }
}