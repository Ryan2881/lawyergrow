import "server-only";
// F8 发布回填服务（开发说明 §9 POST /api/contents/:id/publish；PRD F8「获客归因（轻量）」）。
// 红线：published 只能由本动作（律师显式手动回填）进入；AI 生成/风险检查/导出绝不自动置 published。
//   必须先人工确认（canPublish：confirmed/exported/published）；未确认（draft/generated/reviewing）拒绝。
// 第一期手动登记发布平台/链接/时间 + 咨询来源；不做自动发布（自动发布属后续）。
// 每项目至多一条 Publication（projectId @unique），重复回填为幂等更新（不重复写审计；未填字段保留原值）。
// 发布保留 confirmed* 字段（与导出一致：发布针对已确认版本，确认记录不因发布失效）。
// 租户隔离：项目按 id+tenantId 校验；Publication 通过父项目归属隔离。
// 审计只记平台/是否有链接/发布时间/来源字数，绝不记内容或链接/来源原文（来源可能含客户信息）。
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";
import { writeAudit } from "@/lib/audit";
import { ContentNotFoundError } from "@/lib/content/generate";
import { publishSchema } from "@/lib/validation/publication";
import {
  canPublish,
  isContentStatus,
  PUBLISH_TARGET,
  STATUS_LABELS,
  InvalidTransitionError,
  type ContentStatus,
} from "./status";
import { toPublicationDTO, type PublicationDTO } from "./serialize";

export type PublishResult = {
  status: ContentStatus;
  publication: PublicationDTO;
  alreadyPublished: boolean; // 幂等：此前已 published（重复回填不重复写审计）
};

// 律师回填发布平台/链接/时间 + 咨询来源。raw 经 publishSchema 权威校验（不合格抛 ZodError）。
// 首次回填（confirmed/exported→published）写审计 content.publish；已 published 再回填为幂等更新。
export async function publishProject(
  projectId: string,
  raw: unknown
): Promise<PublishResult> {
  const { userId, tenantId } = await requireTenant();
  const input = publishSchema.parse(raw); // ZodError 由调用方映射为字段错误/400

  const project = await prisma.contentProject.findFirst({
    where: { id: projectId, tenantId },
    select: { id: true, status: true },
  });
  if (!project) throw new ContentNotFoundError();

  const status: ContentStatus = isContentStatus(project.status)
    ? project.status
    : "draft";

  // 红线：必须先人工确认才能发布回填。
  if (!canPublish(status)) {
    throw new InvalidTransitionError(
      `当前状态「${STATUS_LABELS[status]}」不能发布回填，请先人工确认内容`,
    );
  }

  const alreadyPublished = status === "published";
  // T14 联调修复：幂等回填时，未填写的字段**保留原值**（部分更新语义）。
  // 典型场景：先回填发布链接/时间，几天后补充咨询来源——不能把已登记的时间/链接抹掉，
  // 否则北极星指标（每周确认并发布数，依赖 publishedAt）与归因追溯会失真。
  const existing = await prisma.publication.findUnique({ where: { projectId } });
  const publishedAt = input.publishedAt ?? existing?.publishedAt ?? null;
  const consultSource = input.consultSource ?? existing?.consultSource ?? null;
  const url = input.url ?? existing?.url ?? null;

  const publication = await prisma.$transaction(async (tx) => {
    // 每项目至多一条：存在则更新（幂等回填），否则创建。
    const pub = await tx.publication.upsert({
      where: { projectId },
      create: {
        projectId,
        platform: input.platform,
        url,
        publishedAt,
        consultSource,
      },
      update: {
        platform: input.platform,
        url,
        publishedAt,
        consultSource,
      },
    });

    // 首次进入 published 才更新状态（带 tenantId 双重保险）；保留 confirmed* 字段。
    if (!alreadyPublished) {
      await tx.contentProject.update({
        where: { id: projectId, tenantId },
        data: { status: PUBLISH_TARGET },
      });
    }
    return pub;
  });

  // 首次发布写审计；幂等重复回填不重复写（与确认/导出一致）。
  if (!alreadyPublished) {
    await writeAudit({
      tenantId,
      userId,
      action: "content.publish",
      target: projectId,
      detail: {
        platform: input.platform,
        hasUrl: Boolean(url),
        publishedAt: publishedAt ? publishedAt.toISOString() : null,
        consultSourceLength: consultSource?.length ?? 0,
        fromStatus: status,
      },
    });
  }

  return {
    status: PUBLISH_TARGET,
    publication: toPublicationDTO(publication),
    alreadyPublished,
  };
}

// 读取某项目的发布回填记录（按租户隔离；未回填返回 null）。供 GET /api/contents/:id/publish。
export async function getPublication(
  projectId: string
): Promise<PublicationDTO | null> {
  const { tenantId } = await requireTenant();
  const project = await prisma.contentProject.findFirst({
    where: { id: projectId, tenantId },
    select: { id: true },
  });
  if (!project) throw new ContentNotFoundError();
  const pub = await prisma.publication.findUnique({ where: { projectId } });
  return pub ? toPublicationDTO(pub) : null;
}