import "server-only";
import { prisma } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { requireTenant } from "@/lib/tenant";
import { writeAudit } from "@/lib/audit";
import { detectPrivacyInParts, type PrivacyHit } from "@/lib/risk/privacy";
import type { ContentInput } from "@/lib/validation/content";
import { generateChannelCode } from "./channel";

export type CreateContentResult = {
  project: {
    id: string;
    tenantId: string;
    createdBy: string;
    topic: string;
    inputText: string | null;
    platform: string;
    goal: string;
    status: string;
    channelCode: string;
    createdAt: Date;
    updatedAt: Date;
  };
  privacy: PrivacyHit[];
};

// 新建内容任务（F2）。租户上下文只来自会话：tenantId/createdBy 均由服务端注入，
// 客户端无法指定他人租户。保存为草稿（draft），生成唯一渠道码，并做隐私提示。
// 本期不调用任何模型（AI 生成属于 F3）。
export async function createContentProject(
  input: ContentInput
): Promise<CreateContentResult> {
  const { userId, tenantId } = await requireTenant();

  // 服务端权威复核隐私（与前端实时提示同一规则）。只取类别，不取原文。
  const privacy = detectPrivacyInParts(input.topic, input.inputText ?? "");

  // 渠道码全局唯一，极小概率碰撞时重试。
  let project: CreateContentResult["project"] | null = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      project = await prisma.contentProject.create({
        data: {
          tenantId,
          createdBy: userId,
          topic: input.topic,
          inputText: input.inputText ?? null,
          platform: input.platform,
          goal: input.goal,
          status: "draft",
          channelCode: generateChannelCode(),
        },
      });
      break;
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === "P2002" &&
        attempt < 4
      ) {
        continue; // 渠道码碰撞，换一个重试
      }
      throw e;
    }
  }
  if (!project) throw new Error("渠道码生成失败，请重试");

  // 审计：只记平台/目标/隐私类别，绝不记选题或素材原文（可能含敏感信息）。
  await writeAudit({
    tenantId,
    userId,
    action: "content.create",
    target: project.id,
    detail: {
      platform: input.platform,
      goal: input.goal,
      hasPrivacy: privacy.length > 0,
      privacyTypes: privacy.map((p) => p.type),
    },
  });

  return { project, privacy };
}