import "server-only";
// F7 打包导出服务（开发说明 §9 GET /api/contents/:id/export；PRD F7「打包导出 Markdown + 图片」）。
// 流程：租户校验 → 导出守卫（必须先人工确认 confirmed；exported 可幂等重复导出）→ 取最新版本内容包
// → 构建 Markdown → 路径安全读取本项目封面 PNG → fflate 打包 zip（content.md + covers/cover-N.png）
// → 首次导出置 exported 并写审计。红线：未确认不能导出（对外内容必须先经律师确认）；不做自动发布（F8）。
// 审计只记版本 id/封面数/字节数/来源状态，绝不记内容原文。原型 zip 即时生成即时下载，不落库（避免陈旧包）。
import fs from "node:fs/promises";
import path from "node:path";
import { zipSync, strToU8 } from "fflate";
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";
import { writeAudit } from "@/lib/audit";
import { ContentNotFoundError } from "@/lib/content/generate";
import { contentPackageSchema } from "@/lib/validation/content-package";
import { platformLabel } from "@/lib/validation/content";
import {
  canExport,
  isContentStatus,
  assertTransition,
  EXPORT_TARGET,
  STATUS_LABELS,
  InvalidTransitionError,
  type ContentStatus,
} from "./status";
import { buildContentMarkdown, coverZipName } from "./markdown";
import { toAssetDTO, type AssetDTO } from "@/lib/cover/serialize";

export class ExportNoVersionError extends Error {
  constructor() {
    super("请先生成内容后再导出");
    this.name = "ExportNoVersionError";
  }
}

export type ExportResult = {
  zip: Buffer;
  filename: string;
  status: ContentStatus;
  versionId: string;
  coverCount: number;
  bytes: number;
};

export type ExportMeta = {
  status: ContentStatus;
  exportable: boolean;
  hasVersion: boolean;
  versionId: string | null;
  coverCount: number;
  covers: AssetDTO[];
};

// 路径安全读取封面文件：仅允许 public/uploads/covers/<tenantId> 下，防穿越；缺失则跳过（不阻断导出）。
async function readCoverFile(url: string, tenantId: string): Promise<Buffer | null> {
  if (!url.startsWith("/uploads/covers/")) return null;
  const rel = url.replace(/^\/+/, "");
  const abs = path.join(process.cwd(), "public", rel);
  const root = path.join(process.cwd(), "public", "uploads", "covers", tenantId);
  if (!abs.startsWith(root)) return null;
  try {
    return await fs.readFile(abs);
  } catch {
    return null;
  }
}

// 打包导出当前最新版本内容（Markdown + 本项目全部封面 PNG）。
export async function exportProjectPackage(projectId: string): Promise<ExportResult> {
  const { userId, tenantId } = await requireTenant();

  const project = await prisma.contentProject.findFirst({
    where: { id: projectId, tenantId },
    select: { id: true, status: true, topic: true, platform: true, goal: true, channelCode: true },
  });
  if (!project) throw new ContentNotFoundError();

  const status: ContentStatus = isContentStatus(project.status) ? project.status : "draft";

  const latest = await prisma.contentVersion.findFirst({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    select: { id: true, payload: true },
  });
  if (!latest) throw new ExportNoVersionError();

  // 红线：必须先人工确认。未确认（draft/generated/reviewing）/ 已发布 不能导出。
  if (!canExport(status)) {
    throw new InvalidTransitionError(
      `当前状态「${STATUS_LABELS[status]}」不能导出，请先人工确认内容`,
    );
  }

  const pkg = contentPackageSchema.parse(latest.payload);

  // 律师署名（其本人档案，非客户隐私）。
  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId },
    select: { name: true, profile: { select: { firmName: true } } },
  });

  // 读取封面（最新在前），成功读到的才计入 zip 与 Markdown 引用，保证命名一致。
  const assets = await prisma.asset.findMany({
    where: { projectId, type: "cover" },
    orderBy: { createdAt: "desc" },
  });
  const coverFiles: { name: string; data: Uint8Array }[] = [];
  for (const asset of assets) {
    const buf = await readCoverFile(asset.url, tenantId);
    if (buf) coverFiles.push({ name: coverZipName(coverFiles.length), data: new Uint8Array(buf) });
  }

  const now = new Date();
  const markdown = buildContentMarkdown(
    pkg,
    {
      topic: project.topic,
      platformLabel: platformLabel(project.platform),
      goal: project.goal,
      channelCode: project.channelCode,
      exportedAt: now.toISOString(),
      lawyerName: user?.name ?? "",
      firmName: user?.profile?.firmName ?? "",
    },
    coverFiles.length
  );

  const entries: Record<string, Uint8Array> = { "content.md": strToU8(markdown) };
  for (const c of coverFiles) entries[c.name] = c.data;
  const zip = Buffer.from(zipSync(entries));

  // 首次导出（confirmed → exported）才置位 + 写审计；exported 重复导出幂等（不重复写审计）。
  if (status === "confirmed") {
    assertTransition(status, EXPORT_TARGET);
    await prisma.contentProject.update({
      where: { id: projectId, tenantId }, // 带 tenantId：越权则失败回滚（双重保险）
      data: { status: EXPORT_TARGET },
    });
    await writeAudit({
      tenantId,
      userId,
      action: "content.export",
      target: projectId,
      detail: {
        versionId: latest.id,
        coverCount: coverFiles.length,
        bytes: zip.length,
        fromStatus: "confirmed",
      },
    });
  }

  return {
    zip,
    filename: `lawyergrow-${project.channelCode}.zip`,
    status: EXPORT_TARGET,
    versionId: latest.id,
    coverCount: coverFiles.length,
    bytes: zip.length,
  };
}

// 导出面板元信息（按租户隔离）：当前状态/是否可导出/是否有版本/封面列表。供 GET ?format=meta 与前端刷新。
export async function getExportMeta(projectId: string): Promise<ExportMeta> {
  const { tenantId } = await requireTenant();
  const project = await prisma.contentProject.findFirst({
    where: { id: projectId, tenantId },
    select: { id: true, status: true },
  });
  if (!project) throw new ContentNotFoundError();
  const status: ContentStatus = isContentStatus(project.status) ? project.status : "draft";
  const latest = await prisma.contentVersion.findFirst({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  const assets = await prisma.asset.findMany({
    where: { projectId, type: "cover" },
    orderBy: { createdAt: "desc" },
  });
  return {
    status,
    exportable: canExport(status),
    hasVersion: Boolean(latest),
    versionId: latest?.id ?? null,
    coverCount: assets.length,
    covers: assets.map(toAssetDTO),
  };
}