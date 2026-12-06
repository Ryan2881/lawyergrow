import "server-only";
// F3 生成流水线（开发说明 §6.2 步骤 1-5、7 的“生成”部分）。
// 隐私检测/脱敏与回填由 T5 网关负责；本模块负责：取项目+风格 -> 拼提示词 -> 调模型 ->
// 校验 6.1 JSON（不合格自动纠正重试一次）-> 禁用词扫描。落库与状态置 generated 在 version.ts。
// 风险检查（§6.2 步骤6=F5）、封面渲染（步骤8=F4）、审核（步骤9=F6）不在本期范围。
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";
import { generate, type TokenUsage } from "@/lib/llm/gateway";
import type { ChatMessage, PrivacySummary } from "@/lib/llm/desensitize";
import {
  parseContentPackage,
  scanBannedWords,
  type ContentPackage,
  type BannedWordHit,
} from "@/lib/validation/content-package";
import {
  buildContentPrompt,
  resolveStyle,
  resolvePracticeAreas,
} from "./prompt";

export class ContentNotFoundError extends Error {
  constructor() {
    super("内容任务不存在或无权访问");
    this.name = "ContentNotFoundError";
  }
}

export class ContentFormatError extends Error {
  constructor() {
    super("模型未返回合格的内容结构（6.1 JSON），请重试");
    this.name = "ContentFormatError";
  }
}

export type GenerateOutcome = {
  pkg: ContentPackage;
  bannedHits: BannedWordHit[];
  model: string;
  provider: string;
  usage: TokenUsage;
  privacy: PrivacySummary[];
  attempts: number; // 网关网络重试次数（最后一次调用）
  formatRetried: boolean; // 是否因 JSON 不合格做过一次纠正重试
};

// 生成内容包（不落库）。租户上下文只来自会话；项目按 id+tenantId 过滤，杜绝越权。
export async function generateForProject(
  projectId: string
): Promise<GenerateOutcome> {
  const { userId, tenantId } = await requireTenant();

  const project = await prisma.contentProject.findFirst({
    where: { id: projectId, tenantId },
    select: { topic: true, inputText: true, platform: true, goal: true },
  });
  if (!project) throw new ContentNotFoundError();

  // 读取律师风格/业务领域（§6.2 步骤2）。style/practiceAreas 为 Json，宽松归一防脏数据。
  const profile = await prisma.lawyerProfile.findUnique({
    where: { userId },
    select: {
      firmName: true,
      bio: true,
      practiceAreas: true,
      style: true,
    },
  });
  const style = resolveStyle(profile?.style);
  const practiceAreas = resolvePracticeAreas(profile?.practiceAreas);

  const messages = buildContentPrompt({
    topic: project.topic,
    inputText: project.inputText ?? "",
    platform: project.platform,
    goal: project.goal,
    practiceAreas,
    style,
    firmName: profile?.firmName,
    bio: profile?.bio,
  });

  // 第一次调用（tier=strong）。网关内部已含脱敏/限流/网络重试/回填/用量/审计。
  let result = await generate({
    messages,
    tier: "strong",
    type: "content_generate",
    tenantId,
  });

  let pkg: ContentPackage;
  let formatRetried = false;
  try {
    pkg = parseContentPackage(result.text);
  } catch {
    // §6.1“不合格自动重试”：把上次输出回传，要求只输出合格 JSON，再试一次。
    formatRetried = true;
    const retryMessages: ChatMessage[] = [
      ...messages,
      { role: "assistant", content: result.text },
      {
        role: "user",
        content:
          "上次输出不是合法 JSON 或字段不合格。请只输出符合 6.1 结构的严格 JSON，不要任何多余文字或代码块标记。",
      },
    ];
    result = await generate({
      messages: retryMessages,
      tier: "strong",
      type: "content_generate",
      tenantId,
    });
    try {
      pkg = parseContentPackage(result.text);
    } catch {
      throw new ContentFormatError();
    }
  }

  // 禁用词确定性扫描（F3“禁用词生效”的兜底提示，不阻断；完整风险检查属 F5）。
  const bannedHits = scanBannedWords(pkg, style.bannedWords);

  return {
    pkg,
    bannedHits,
    model: result.model,
    provider: result.provider,
    usage: result.usage,
    privacy: result.privacy,
    attempts: result.attempts,
    formatRetried,
  };
}