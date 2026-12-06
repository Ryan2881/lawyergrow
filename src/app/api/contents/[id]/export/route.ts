import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/dal";
import {
  exportProjectPackage,
  getExportMeta,
  ExportNoVersionError,
} from "@/lib/content/export";
import { InvalidTransitionError } from "@/lib/content/status";
import { ContentNotFoundError } from "@/lib/content/generate";
import { UnauthorizedError } from "@/lib/tenant";

// GET /api/contents/:id/export —— 打包导出内容（F7，租户隔离）。
// 默认返回 zip 二进制（content.md + covers/cover-N.png），首次导出置 exported 并写审计 content.export。
// ?format=meta 返回 JSON 元信息（状态/是否可导出/封面列表），供导出面板刷新，不触发状态变更。
// 红线：必须先人工确认（confirmed）才能导出；未确认 409。不做自动发布（F8）。
// 未登录 401、他人项目 404、无版本 400、状态不允许 409。
export async function GET(
  req: Request,
  ctx: RouteContext<'/api/contents/[id]/export'>
) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { id } = await ctx.params;
  const format = new URL(req.url).searchParams.get("format");

  try {
    if (format === "meta") {
      const meta = await getExportMeta(id);
      return NextResponse.json(meta);
    }

    const result = await exportProjectPackage(id);
    return new NextResponse(new Uint8Array(result.zip), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${result.filename}"`,
        "X-Content-Status": result.status,
        "X-Cover-Count": String(result.coverCount),
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof UnauthorizedError)
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    if (e instanceof ContentNotFoundError)
      return NextResponse.json({ error: "内容任务不存在或无权访问" }, { status: 404 });
    if (e instanceof ExportNoVersionError)
      return NextResponse.json({ error: e.message }, { status: 400 });
    if (e instanceof InvalidTransitionError)
      return NextResponse.json({ error: e.message }, { status: 409 });
    console.error("[api/contents/:id/export] 导出失败");
    return NextResponse.json({ error: "导出失败，请稍后重试" }, { status: 500 });
  }
}