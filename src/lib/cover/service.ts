import "server-only";
// F4 封面生成服务（开发说明 §6.4 / §9 POST /api/contents/:id/cover）。
// 流程：租户校验 → 取封面标题（内容包 cover_title，缺省回退选题）→ 读律师档案（姓名/领域/律所/职业照）
// → 选模板构造元素树 → satori+sharp 渲染 PNG → 落盘 public/uploads/covers/<tenantId> → 写 Asset + 审计。
// 租户隔离：项目先按 id+tenantId 校验归属；Asset 无 tenantId，通过父项目隔离。
// 原型存本地磁盘（与头像一致）；生产应改境内对象存储 + 鉴权访问路由。
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";
import { writeAudit } from "@/lib/audit";
import { ContentNotFoundError } from "@/lib/content/generate";
import {
  buildCoverElement,
  isCoverTemplate,
  type CoverData,
} from "./templates";
import { renderCoverPng } from "./render";
import { toAssetDTO, type AssetDTO } from "./serialize";

export class InvalidTemplateError extends Error {
  constructor() {
    super("封面模板不存在，请重新选择");
    this.name = "InvalidTemplateError";
  }
}

export type CoverLawyer = {
  name: string;
  firmName: string;
  practiceAreas: string[];
  avatarUrl: string;
};

export type CoverContext = {
  lawyer: CoverLawyer;
  assets: AssetDTO[];
};

function toStringArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

// 读取当前律师档案信息（按会话租户隔离），供封面自动填充与前端展示。
async function getCoverLawyer(userId: string, tenantId: string): Promise<CoverLawyer> {
  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId },
    select: {
      name: true,
      profile: {
        select: { firmName: true, practiceAreas: true, avatarUrl: true },
      },
    },
  });
  return {
    name: user?.name ?? "",
    firmName: user?.profile?.firmName ?? "",
    practiceAreas: toStringArray(user?.profile?.practiceAreas),
    avatarUrl: user?.profile?.avatarUrl ?? "",
  };
}

// 把本地头像 URL 读成 data URL 供 satori 嵌入（satori 不抓取本地文件路径）。
// 仅允许读取 public/uploads/avatars 下的文件，避免路径穿越。
async function readPhotoDataUrl(avatarUrl: string): Promise<string | null> {
  if (!avatarUrl.startsWith("/uploads/avatars/")) return null;
  const rel = avatarUrl.replace(/^\/+/, "");
  const abs = path.join(process.cwd(), "public", rel);
  const root = path.join(process.cwd(), "public", "uploads", "avatars");
  if (!abs.startsWith(root)) return null;
  try {
    const buf = await fs.readFile(abs);
    const ext = path.extname(abs).slice(1).toLowerCase();
    const mime = ext === "jpg" ? "jpeg" : ext === "png" ? "png" : ext === "webp" ? "webp" : "png";
    return `data:image/${mime};base64,${buf.toString("base64")}`;
  } catch {
    return null; // 头像缺失则用姓名首字占位
  }
}

// 封面标题：优先客户端传入（律师可改），其次最新内容包 cover_title，最后回退选题。截断到 50 字。
async function resolveTitle(
  projectId: string,
  topic: string,
  override?: string
): Promise<string> {
  const fromInput = override?.trim();
  if (fromInput) return fromInput.slice(0, 50);
  const version = await prisma.contentVersion.findFirst({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    select: { payload: true },
  });
  const payload = version?.payload as { cover_title?: unknown } | null;
  const fromPkg =
    payload && typeof payload.cover_title === "string" ? payload.cover_title.trim() : "";
  return (fromPkg || topic).slice(0, 50);
}

// 渲染一张封面并保存为 Asset。
export async function renderProjectCover(
  projectId: string,
  input: { template: string; title?: string }
): Promise<{ asset: AssetDTO }> {
  const { userId, tenantId } = await requireTenant();
  if (!isCoverTemplate(input.template)) throw new InvalidTemplateError();

  const project = await prisma.contentProject.findFirst({
    where: { id: projectId, tenantId },
    select: { id: true, topic: true },
  });
  if (!project) throw new ContentNotFoundError();

  const title = await resolveTitle(projectId, project.topic, input.title);
  const lawyer = await getCoverLawyer(userId, tenantId);
  const photoDataUrl = await readPhotoDataUrl(lawyer.avatarUrl);

  const data: CoverData = {
    title,
    name: lawyer.name,
    areas: lawyer.practiceAreas,
    firmName: lawyer.firmName,
    photoDataUrl,
  };
  const node = buildCoverElement(input.template, data);
  const png = await renderCoverPng(node);

  const dir = path.join(process.cwd(), "public", "uploads", "covers", tenantId);
  await fs.mkdir(dir, { recursive: true });
  const filename = `${projectId}-${input.template}-${randomUUID()}.png`;
  await fs.writeFile(path.join(dir, filename), png);
  const url = `/uploads/covers/${tenantId}/${filename}`;

  const asset = await prisma.asset.create({
    data: { projectId, type: "cover", url, template: input.template },
  });

  await writeAudit({
    tenantId,
    userId,
    action: "content.cover.render",
    target: projectId,
    detail: { template: input.template, assetId: asset.id, bytes: png.length },
  });

  return { asset: toAssetDTO(asset) };
}

// 列出某项目的封面产物（按租户隔离，最新在前）。
export async function listProjectCovers(projectId: string): Promise<AssetDTO[]> {
  const { tenantId } = await requireTenant();
  const project = await prisma.contentProject.findFirst({
    where: { id: projectId, tenantId },
    select: { id: true },
  });
  if (!project) throw new ContentNotFoundError();
  const assets = await prisma.asset.findMany({
    where: { projectId, type: "cover" },
    orderBy: { createdAt: "desc" },
  });
  return assets.map(toAssetDTO);
}

// 封面面板初始数据：律师信息 + 已渲染封面。
export async function getCoverContext(projectId: string): Promise<CoverContext> {
  const { userId, tenantId } = await requireTenant();
  const project = await prisma.contentProject.findFirst({
    where: { id: projectId, tenantId },
    select: { id: true },
  });
  if (!project) throw new ContentNotFoundError();
  const lawyer = await getCoverLawyer(userId, tenantId);
  const assets = await prisma.asset.findMany({
    where: { projectId, type: "cover" },
    orderBy: { createdAt: "desc" },
  });
  return { lawyer, assets: assets.map(toAssetDTO) };
}