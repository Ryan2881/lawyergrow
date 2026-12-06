import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/dal";
import { createContentProject } from "@/lib/content/service";
import { listContentProjects, InvalidStatusFilterError } from "@/lib/content/list";
import { toContentProjectDTO } from "@/lib/content/serialize";
import { contentSchema } from "@/lib/validation/content";
import { UnauthorizedError } from "@/lib/tenant";

// GET /api/contents —— 内容库列表（F7，租户隔离）。
// 查询参数：status（状态筛选，缺省/all=全部）、q（按选题搜索）、limit（缺省 100，上限 200）。
// 返回 200 { contents, total, status, q, limit }；非法 status 返回 400，未登录 401。
export async function GET(req: Request) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  const url = new URL(req.url);
  const status = url.searchParams.get("status") ?? undefined;
  const q = url.searchParams.get("q") ?? undefined;
  const limitRaw = url.searchParams.get("limit");
  const limit = limitRaw ? Number(limitRaw) : undefined;

  try {
    const result = await listContentProjects({ status, q, limit });
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof UnauthorizedError) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }
    if (e instanceof InvalidStatusFilterError) {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }
    console.error("[api/contents] 列表读取失败");
    return NextResponse.json({ error: "读取失败" }, { status: 500 });
  }
}

// POST /api/contents —— 新建内容任务（F2，租户隔离）。
// 请求体 JSON：{ topic, inputText?, platform, goal }。
export async function POST(req: Request) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const parsed = contentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "参数无效", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  try {
    const { project, privacy } = await createContentProject(parsed.data);
    return NextResponse.json(
      { project: toContentProjectDTO(project), privacy },
      { status: 201 }
    );
  } catch (e) {
    if (e instanceof UnauthorizedError) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }
    console.error("[api/contents] 创建失败");
    return NextResponse.json({ error: "创建失败" }, { status: 500 });
  }
}