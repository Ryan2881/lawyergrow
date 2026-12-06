import "server-only";
// F5 风险检查编排（开发说明 §7）。两层：规则层（确定性，必跑）+ AI 复核层（走 T5 网关）。
// 结果存入 Review.risks 并绑定 versionId（随版本保存），状态置 reviewing。
// 红线：只提示、不自动放行（decision 恒 null，确认属 F6）；AI 层未配置/失败时如实标注，
//       规则层结果照常保存；审计只记类别/数量/状态/tokens，绝不记内容或隐私原文。
// 租户隔离：项目按 id+tenantId 校验；版本/检查通过父项目归属隔离。
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";
import { writeAudit } from "@/lib/audit";
import {
  generate,
  LlmNotConfiguredError,
  LlmQuotaExceededError,
  LlmRateLimitError,
  LlmRequestError,
} from "@/lib/llm/gateway";
import type { ChatMessage } from "@/lib/llm/desensitize";
import { contentPackageSchema } from "@/lib/validation/content-package";
import { ContentNotFoundError } from "@/lib/content/generate";
import { resolvePracticeAreas } from "@/lib/content/prompt";
import type { ContentStatus } from "@/lib/content/status";
import { scanRules, type RiskItem } from "./rules";
import {
  buildRiskReviewPrompt,
  parseAiRisks,
  toAiRiskItem,
} from "./ai-review";
import {
  toReviewDTO,
  type ReviewDTO,
  type RiskCheckMeta,
  type AiLayerMeta,
} from "./serialize";

export class NoVersionError extends Error {
  constructor() {
    super("请先生成内容后再进行风险检查");
    this.name = "NoVersionError";
  }
}

const AI_SKIPPED_MESSAGE =
  "未配置模型密钥，AI 复核层已跳过（规则层仍生效）。配置 LLM_API_KEY 后可启用 AI 复核。";

// 运行两层风险检查并保存为一条 Review（绑定版本）。返回检查 DTO、所查版本 id 与新状态。
export async function runRiskCheck(
  projectId: string,
  versionId?: string
): Promise<{ review: ReviewDTO; versionId: string; status: ContentStatus }> {
  const { userId, tenantId } = await requireTenant();

  const project = await prisma.contentProject.findFirst({
    where: { id: projectId, tenantId },
    select: { id: true, topic: true, inputText: true, platform: true, goal: true },
  });
  if (!project) throw new ContentNotFoundError();

  // 指定版本则校验其归属本项目；否则取最新版本。
  const version = versionId
    ? await prisma.contentVersion.findFirst({ where: { id: versionId, projectId } })
    : await prisma.contentVersion.findFirst({
        where: { projectId },
        orderBy: { createdAt: "desc" },
      });
  if (!version) throw new NoVersionError();

  const pkg = contentPackageSchema.parse(version.payload);

  // 第 1 层：规则层（确定性，必跑）。含内容包各字段 + 输入素材隐私。
  const ruleRisks = scanRules(pkg, {
    topic: project.topic,
    inputText: project.inputText ?? "",
  });

  // 第 2 层：AI 复核层。未配置/限流/网络/格式失败均降级标注，不影响规则层结果保存。
  let aiRisks: RiskItem[] = [];
  let aiMeta: AiLayerMeta = { status: "skipped", message: AI_SKIPPED_MESSAGE };
  try {
    const profile = await prisma.lawyerProfile.findUnique({
      where: { userId },
      select: { firmName: true, practiceAreas: true },
    });
    const messages = buildRiskReviewPrompt(pkg, {
      platform: project.platform,
      goal: project.goal,
      practiceAreas: resolvePracticeAreas(profile?.practiceAreas),
      firmName: profile?.firmName,
    });

    let result = await generate({
      messages,
      tier: "strong",
      type: "risk_review",
      tenantId,
    });

    let formatRetried = false;
    let parsed: ReturnType<typeof parseAiRisks> | null = null;
    try {
      parsed = parseAiRisks(result.text);
    } catch {
      // 不合格自动纠正重试一次（与 F3 同思路）。
      formatRetried = true;
      const retryMessages: ChatMessage[] = [
        ...messages,
        { role: "assistant", content: result.text },
        {
          role: "user",
          content:
            "上次输出不是合法的 JSON 数组或字段不合格。请只输出 [{type,location,suggestion}] 严格 JSON 数组，不要任何多余文字或代码块标记；无风险则输出 []。",
        },
      ];
      result = await generate({
        messages: retryMessages,
        tier: "strong",
        type: "risk_review",
        tenantId,
      });
      try {
        parsed = parseAiRisks(result.text);
      } catch {
        parsed = null;
      }
    }

    if (parsed) {
      aiRisks = parsed.map(toAiRiskItem);
      aiMeta = {
        status: "ok",
        model: result.model,
        provider: result.provider,
        totalTokens: result.usage.totalTokens,
        attempts: result.attempts,
        formatRetried,
      };
    } else {
      aiMeta = {
        status: "failed",
        message: "AI 复核未返回合格的风险列表，本层未完成（规则层仍生效），可重试",
        formatRetried,
      };
    }
  } catch (e) {
    if (e instanceof LlmNotConfiguredError) {
      aiMeta = { status: "skipped", message: AI_SKIPPED_MESSAGE };
    } else if (e instanceof LlmQuotaExceededError) {
      // F9：AI 复核配额用完——如实跳过 AI 层，规则层结果照常保存（不阻断检查）。
      aiMeta = { status: "skipped", message: `${e.message}（规则层仍生效）` };
    } else if (e instanceof LlmRateLimitError) {
      aiMeta = { status: "failed", message: `${e.message}（规则层仍生效）` };
    } else if (e instanceof LlmRequestError) {
      aiMeta = {
        status: "failed",
        message: `${e.message}，AI 复核层未完成（规则层仍生效），可重试`,
      };
    } else {
      throw e; // 非预期错误向上抛，由调用方映射
    }
  }

  const risks: RiskItem[] = [...ruleRisks, ...aiRisks];
  const meta: RiskCheckMeta = {
    ai: aiMeta,
    ruleCount: ruleRisks.length,
    aiCount: aiRisks.length,
    checkedAt: new Date().toISOString(),
  };

  // 保存 Review（绑定版本）+ 状态置 reviewing（进入待审核；确认属 F6，本期绝不置 confirmed）。
  // F6 一致性：reviewing 必然未确认——清空旧确认字段（重新检查后需律师重新确认）。
  const review = await prisma.$transaction(async (tx) => {
    const r = await tx.review.create({
      data: {
        projectId,
        versionId: version.id,
        risks,
        meta,
        decision: null,
        reviewerId: null,
        note: null,
      },
    });
    await tx.contentProject.update({
      where: { id: projectId, tenantId },
      data: {
        status: "reviewing",
        confirmedVersionId: null,
        confirmedBy: null,
        confirmedAt: null,
        confirmNote: null,
      },
    });
    return r;
  });

  await writeAudit({
    tenantId,
    userId,
    action: "content.risk_check",
    target: projectId,
    detail: {
      versionId: version.id,
      ruleCount: ruleRisks.length,
      aiCount: aiRisks.length,
      aiStatus: aiMeta.status,
      totalTokens: aiMeta.totalTokens ?? null,
    },
  });

  return { review: toReviewDTO(review), versionId: version.id, status: "reviewing" };
}