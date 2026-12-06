import "server-only";
// F3 版本持久化（开发说明 §6.2 步骤7：保存 ContentVersion，状态置 generated）。
// ContentVersion 无 tenantId，隔离通过父项目 tenantId 实现：所有读写先按 id+tenantId 校验项目归属。
// 审计只记模型/tokens/禁用词命中数/隐私类别，绝不记内容原文。
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";
import { writeAudit } from "@/lib/audit";
import {
  contentPackageSchema,
  scanBannedWords,
  type ContentPackage,
  type BannedWordHit,
} from "@/lib/validation/content-package";
import {
  toContentProjectDTO,
  toConfirmationDTO,
  toPublicationDTO,
  type ContentProjectDTO,
  type ContentVersionDTO,
  type ConfirmationDTO,
  type PublicationDTO,
} from "./serialize";
import { statusAfterNewVersion, type ContentStatus } from "./status";
import { resolveStyle } from "./prompt";
import { toReviewDTO, type ReviewDTO } from "@/lib/risk/serialize";
import {
  generateForProject,
  ContentNotFoundError,
  type GenerateOutcome,
} from "./generate";

// 便于上层（actions/API）从同一处导入版本 DTO。
export type { ContentVersionDTO } from "./serialize";

type VersionRow = {
  id: string;
  payload: unknown;
  editedBy: string | null;
  createdAt: Date;
};

function toVersionDTO(v: VersionRow): ContentVersionDTO {
  return {
    id: v.id,
    payload: v.payload as ContentPackage,
    editedBy: v.editedBy,
    isEdited: v.editedBy != null,
    createdAt: v.createdAt.toISOString(),
  };
}

export type GenerateMeta = {
  model: string;
  provider: string;
  usage: GenerateOutcome["usage"];
  attempts: number;
  formatRetried: boolean;
  privacy: GenerateOutcome["privacy"];
};

export type ProjectDetail = {
  project: ContentProjectDTO;
  version: ContentVersionDTO | null;
  bannedWords: string[]; // 律师禁用词（其本人配置，非客户隐私），供前端实时扫描
  review: ReviewDTO | null; // F5 最新版本的风险检查结果（随版本保存）
  confirmation: ConfirmationDTO | null; // F6 人工确认记录（未确认为 null）
  publication: PublicationDTO | null; // F8 发布回填记录（未回填为 null）
};

// 读取项目 + 最新版本 + 该版本最新风险检查（按租户隔离）。项目不存在/越权返回 null（页面友好提示）。
export async function getProjectWithVersion(
  projectId: string
): Promise<ProjectDetail | null> {
  const { userId, tenantId } = await requireTenant();
  const project = await prisma.contentProject.findFirst({
    where: { id: projectId, tenantId },
  });
  if (!project) return null;

  const version = await prisma.contentVersion.findFirst({
    where: { projectId },
    orderBy: { createdAt: "desc" },
  });
  const profile = await prisma.lawyerProfile.findUnique({
    where: { userId },
    select: { style: true },
  });
  const bannedWords = resolveStyle(profile?.style).bannedWords;

  // 风险检查绑定版本：取最新版本对应的最新一条 Review。
  const review = version
    ? await prisma.review.findFirst({
        where: { projectId, versionId: version.id },
        orderBy: { createdAt: "desc" },
      })
    : null;

  // F8 发布回填记录（每项目至多一条；项目归属已在上方按租户校验）。
  const publication = await prisma.publication.findUnique({
    where: { projectId },
  });

  return {
    project: toContentProjectDTO(project),
    version: version ? toVersionDTO(version) : null,
    bannedWords,
    review: review ? toReviewDTO(review) : null,
    confirmation: toConfirmationDTO(project),
    publication: publication ? toPublicationDTO(publication) : null,
  };
}

// 触发 AI 生成并保存为新版本（editedBy=null），状态置 generated。
export async function generateAndSaveVersion(projectId: string): Promise<{
  version: ContentVersionDTO;
  bannedHits: BannedWordHit[];
  meta: GenerateMeta;
  status: ContentStatus;
}> {
  const { userId, tenantId } = await requireTenant();
  const outcome = await generateForProject(projectId); // 内部按租户校验项目归属

  const version = await prisma.$transaction(async (tx) => {
    const v = await tx.contentVersion.create({
      data: { projectId, payload: outcome.pkg, editedBy: null },
    });
    // 带 tenantId 更新：若项目不属于当前租户则失败回滚（双重保险）。
    // F6：新版本使旧确认失效——状态退回 generated 并清空 confirmed* 字段。
    await tx.contentProject.update({
      where: { id: projectId, tenantId },
      data: {
        status: statusAfterNewVersion(),
        confirmedVersionId: null,
        confirmedBy: null,
        confirmedAt: null,
        confirmNote: null,
      },
    });
    return v;
  });

  await writeAudit({
    tenantId,
    userId,
    action: "content.generate",
    target: projectId,
    detail: {
      model: outcome.model,
      provider: outcome.provider,
      attempts: outcome.attempts,
      formatRetried: outcome.formatRetried,
      totalTokens: outcome.usage.totalTokens,
      bannedHitCount: outcome.bannedHits.length,
      privacyTypes: outcome.privacy.map((p) => p.type),
    },
  });

  return {
    version: toVersionDTO(version),
    bannedHits: outcome.bannedHits,
    meta: {
      model: outcome.model,
      provider: outcome.provider,
      usage: outcome.usage,
      attempts: outcome.attempts,
      formatRetried: outcome.formatRetried,
      privacy: outcome.privacy,
    },
    status: statusAfterNewVersion(),
  };
}

// 保存律师编辑后的新版本（editedBy=当前用户）。先 zod 校验，再按租户校验项目归属。
// F6：编辑产生新版本——状态退回 generated 并清空旧确认（确认随版本失效，须重新审核/确认）。
// 禁用词扫描结果随版本返回，供前端提示。
export async function saveEditedVersion(
  projectId: string,
  raw: unknown
): Promise<{
  version: ContentVersionDTO;
  bannedHits: BannedWordHit[];
  status: ContentStatus;
}> {
  const { userId, tenantId } = await requireTenant();
  const pkg = contentPackageSchema.parse(raw); // 不合格抛 ZodError，由调用方映射字段错误

  const project = await prisma.contentProject.findFirst({
    where: { id: projectId, tenantId },
    select: { id: true },
  });
  if (!project) throw new ContentNotFoundError();

  const profile = await prisma.lawyerProfile.findUnique({
    where: { userId },
    select: { style: true },
  });
  const bannedHits = scanBannedWords(pkg, resolveStyle(profile?.style).bannedWords);

  const status = statusAfterNewVersion();
  const version = await prisma.$transaction(async (tx) => {
    const v = await tx.contentVersion.create({
      data: { projectId, payload: pkg, editedBy: userId },
    });
    await tx.contentProject.update({
      where: { id: projectId, tenantId },
      data: {
        status,
        confirmedVersionId: null,
        confirmedBy: null,
        confirmedAt: null,
        confirmNote: null,
      },
    });
    return v;
  });

  await writeAudit({
    tenantId,
    userId,
    action: "content.version.edit",
    target: projectId,
    detail: { bannedHitCount: bannedHits.length },
  });

  return { version: toVersionDTO(version), bannedHits, status };
}

// ===== F6 版本历史 =====
// 列出某项目全部版本（最新在前，按租户隔离）。payload 一并返回，供前端查看历史版本内容。
export async function listProjectVersions(
  projectId: string
): Promise<ContentVersionDTO[]> {
  const { tenantId } = await requireTenant();
  const project = await prisma.contentProject.findFirst({
    where: { id: projectId, tenantId },
    select: { id: true },
  });
  if (!project) throw new ContentNotFoundError();
  const versions = await prisma.contentVersion.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
  });
  return versions.map(toVersionDTO);
}

// 读取某项目的指定历史版本（校验版本归属本项目 + 项目归属当前租户）。
export async function getProjectVersion(
  projectId: string,
  versionId: string
): Promise<ContentVersionDTO | null> {
  const { tenantId } = await requireTenant();
  const project = await prisma.contentProject.findFirst({
    where: { id: projectId, tenantId },
    select: { id: true },
  });
  if (!project) throw new ContentNotFoundError();
  const version = await prisma.contentVersion.findFirst({
    where: { id: versionId, projectId },
  });
  return version ? toVersionDTO(version) : null;
}