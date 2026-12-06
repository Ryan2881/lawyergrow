import "server-only";
// F6 人工确认服务（开发说明 §9 POST /api/contents/:id/confirm；PRD F6「强制人工确认」）。
// 红线：confirmed 只能由本动作进入；AI 生成（generated）/ 风险检查（reviewing）绝不置 confirmed。
// 确认权威记录在 ContentProject.confirmed*；若该版本已有风险检查 Review，同步盖章
//   decision/reviewerId/note/decidedAt（与开发说明 §5 Review 模型对齐，供风险面板展示）。
// 租户隔离：项目按 id+tenantId 校验；版本/检查通过父项目归属隔离。
// 审计只记版本 id/决定/是否有检查/风险数/备注长度，绝不记内容或备注原文（备注可能含敏感信息）。
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";
import { writeAudit } from "@/lib/audit";
import { ContentNotFoundError } from "@/lib/content/generate";
import {
  canConfirm,
  isContentStatus,
  CONFIRM_TARGET,
  STATUS_LABELS,
  InvalidTransitionError,
  type ContentStatus,
} from "./status";
import { toConfirmationDTO, type ConfirmationDTO } from "./serialize";

export class ConfirmNoVersionError extends Error {
  constructor() {
    super("请先生成内容后再确认");
    this.name = "ConfirmNoVersionError";
  }
}

export type ConfirmResult = {
  status: ContentStatus;
  confirmation: ConfirmationDTO;
  alreadyConfirmed: boolean; // 幂等：当前版本此前已确认（不重复写审计）
};

// 律师确认当前最新版本。note 为律师本人审核备注（可选，截断到 2000 字）。
// 只确认最新版本：编辑/重新生成产生新版本后，旧确认失效（见 version.ts），须重新确认。
export async function confirmProject(
  projectId: string,
  input: { note?: string } = {},
): Promise<ConfirmResult> {
  const { userId, tenantId } = await requireTenant();

  const project = await prisma.contentProject.findFirst({
    where: { id: projectId, tenantId },
    select: {
      id: true,
      status: true,
      confirmedVersionId: true,
      confirmedBy: true,
      confirmedAt: true,
      confirmNote: true,
    },
  });
  if (!project) throw new ContentNotFoundError();

  const status: ContentStatus = isContentStatus(project.status)
    ? project.status
    : "draft";

  // 确认只针对最新版本。
  const latest = await prisma.contentVersion.findFirst({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!latest) throw new ConfirmNoVersionError();

  if (!canConfirm(status)) {
    throw new InvalidTransitionError(
      `当前状态「${STATUS_LABELS[status]}」不能确认，请先生成并审核内容`,
    );
  }

  const note = input.note?.trim() ? input.note.trim().slice(0, 2000) : null;

  // 幂等：当前版本已确认 → 直接返回既有确认，不重复写审计。
  if (
    project.confirmedVersionId === latest.id &&
    project.confirmedBy &&
    project.confirmedAt
  ) {
    return {
      status: CONFIRM_TARGET,
      confirmation: {
        versionId: project.confirmedVersionId,
        confirmedBy: project.confirmedBy,
        confirmedAt: project.confirmedAt.toISOString(),
        note: project.confirmNote ?? "",
      },
      alreadyConfirmed: true,
    };
  }

  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.contentProject.update({
      where: { id: projectId, tenantId }, // 带 tenantId：越权则失败回滚（双重保险）
      data: {
        status: CONFIRM_TARGET,
        confirmedVersionId: latest.id,
        confirmedBy: userId,
        confirmedAt: now,
        confirmNote: note,
      },
    });

    // 若该版本已有风险检查记录，同步盖章（无检查则跳过，确认权威记录已在项目上）。
    const review = await tx.review.findFirst({
      where: { projectId, versionId: latest.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, risks: true },
    });
    let hadReview = false;
    let riskCount = 0;
    if (review) {
      hadReview = true;
      riskCount = Array.isArray(review.risks) ? review.risks.length : 0;
      await tx.review.update({
        where: { id: review.id },
        data: {
          decision: "approved",
          reviewerId: userId,
          note,
          decidedAt: now,
        },
      });
    }

    return {
      confirmation: toConfirmationDTO(updated),
      hadReview,
      riskCount,
    };
  });

  // 刚写入 confirmed* 字段，confirmation 必非 null。
  if (!result.confirmation) throw new Error("确认写入失败");

  await writeAudit({
    tenantId,
    userId,
    action: "content.confirm",
    target: projectId,
    detail: {
      versionId: latest.id,
      decision: "approved",
      hadReview: result.hadReview,
      riskCount: result.riskCount,
      noteLength: note?.length ?? 0,
    },
  });

  return {
    status: CONFIRM_TARGET,
    confirmation: result.confirmation,
    alreadyConfirmed: false,
  };
}