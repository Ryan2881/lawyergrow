import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/dal";
import {
  listProjectVersions,
  getProjectVersion,
} from "@/lib/content/version";
import { ContentNotFoundError } from "@/lib/content/generate";
import { UnauthorizedError } from "@/lib/tenant";

// GET /api/contents/:id/versions —— 版本历史（F6，租户隔离，最新在前）。
// 默认返回 { versions: ContentVersionDTO[] }（含 payload，供查看历史版本内容）。
// 带 ?versionId=x 时返回单个 { version }（不存在/不属于本项目则 404）。
export async function GET(
  req: Request,
  ctx: RouteContext<'/api/contents/[id]/versions'>
) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { id } = await ctx.params;

  const versionId = new URL(req.url).searchParams.get("versionId");

  try {
    if (versionId) {
      const version = await getProjectVersion(id, versionId);
      if (!version)
        return NextResponse.json({ error: "版本不存在或无权访问" }, { status: 404 });
      return NextResponse.json({ version });
    }
    const versions = await listProjectVersions(id);
    return NextResponse.json({ versions });
  } catch (e) {
    if (e instanceof UnauthorizedError)
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    if (e instanceof ContentNotFoundError)
      return NextResponse.json({ error: "内容任务不存在或无权访问" }, { status: 404 });
    console.error("[api/contents/:id/versions] 读取版本历史失败");
    return NextResponse.json({ error: "读取版本历史失败，请稍后重试" }, { status: 500 });
  }
}