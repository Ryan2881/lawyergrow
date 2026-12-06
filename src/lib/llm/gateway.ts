import "server-only";
// T5 服务端 LLM 网关（境内模型、OpenAI 兼容）。
// 流程：租户隔离 -> 配额守卫(F9) -> 限流 -> 送模型前脱敏 -> 调用（超时/重试）-> 返回后回填 -> 写用量/审计。
// 安全：密钥仅服务端环境变量；脱敏映射只在本次调用内存中持有、用后即弃，绝不落库/日志；
//       审计与用量只记模型/层级/tokens/隐私类别，绝不记 prompt 或输出原文。
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";
import { writeAudit } from "@/lib/audit";
import {
  isMeteredType,
  monthRange,
  resolveQuota,
  usageTypeLabel,
} from "@/lib/usage/quota";
import { getLlmConfig, type LlmConfig, type LlmTier } from "./config";
import {
  desensitizeMessages,
  restore,
  type ChatMessage,
  type PrivacySummary,
} from "./desensitize";
import { recordUsage } from "./usage";

export class LlmNotConfiguredError extends Error {
  constructor() {
    super(
      "未配置模型密钥（LLM_API_KEY / DASHSCOPE_API_KEY / DEEPSEEK_API_KEY），无法调用模型"
    );
    this.name = "LlmNotConfiguredError";
  }
}

export class LlmRateLimitError extends Error {
  constructor(rpm: number) {
    super(`调用过于频繁，请稍后再试（每分钟最多 ${rpm} 次）`);
    this.name = "LlmRateLimitError";
  }
}

// F9 配额超限（防超额）：本月该类型调用次数已达配额，拒绝一切实调。
export class LlmQuotaExceededError extends Error {
  type: string;
  used: number;
  quota: number;
  constructor(type: string, used: number, quota: number) {
    super(
      `本月「${usageTypeLabel(type)}」配额已用完（${used}/${quota}），已暂停该类 AI 调用。可联系平台运营调整套餐，或下月自动重置；详情见「用量」页。`
    );
    this.name = "LlmQuotaExceededError";
    this.type = type;
    this.used = used;
    this.quota = quota;
  }
}

export class LlmRequestError extends Error {
  status: number | null;
  retryable: boolean;
  constructor(message: string, status: number | null, retryable: boolean) {
    super(message);
    this.name = "LlmRequestError";
    this.status = status;
    this.retryable = retryable;
  }
}

export type GenerateOptions = {
  messages: ChatMessage[];
  tier?: LlmTier; // 默认 strong（内容生成）；接待/跟进可用 fast
  type?: string; // UsageRecord 类型，默认 content_generate
  temperature?: number;
  maxTokens?: number;
  // 服务端内部调用可显式传租户；否则取会话租户（客户端不可伪造）。
  tenantId?: string;
};

export type TokenUsage = {
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
};

export type GenerateResult = {
  text: string; // 已回填真实姓名/公司/案号的最终文本
  model: string;
  tier: LlmTier;
  provider: string;
  usage: TokenUsage;
  privacy: PrivacySummary[]; // 脱敏命中摘要（不含原文）
  attempts: number;
};

// ===== 原型内存限流（每租户滑动窗口）。生产应换 Redis + 队列。=====
const rateWindow = new Map<string, number[]>();
function checkRateLimit(tenantId: string, rpm: number): void {
  if (rpm <= 0) return; // 0 表示不限流
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (rateWindow.get(tenantId) ?? []).filter(
    (t) => now - t < windowMs
  );
  if (recent.length >= rpm) {
    rateWindow.set(tenantId, recent);
    throw new LlmRateLimitError(rpm);
  }
  recent.push(now);
  rateWindow.set(tenantId, recent);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// 指数退避 + 抖动：500ms, 1s, 2s ... 上限 8s。
function backoffMs(attempt: number): number {
  const base = Math.min(8000, 500 * 2 ** attempt);
  return base + Math.floor(Math.random() * 250);
}

// F9 配额守卫（防超额）：按租户本月该类型调用次数对照生效配额，超额即拒绝。
// 先于密钥检查/限流/脱敏/实调执行——超额时绝不发起模型调用。审计只记类型/次数，无敏感数据。
async function assertQuota(tenantId: string, type: string): Promise<void> {
  if (!isMeteredType(type)) return; // 接待/跟进等后续类型暂不设配额
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { plan: true, quota: true },
  });
  if (!tenant) return; // 租户行缺失（理论上不会发生）：不阻断主流程
  const quota = resolveQuota(tenant.plan, tenant.quota)[type];
  const { start, end } = monthRange(new Date());
  const used = await prisma.usageRecord.count({
    where: { tenantId, type, createdAt: { gte: start, lt: end } },
  });
  if (used >= quota) {
    await writeAudit({
      tenantId,
      action: "llm.quota_exceeded",
      detail: { type, used, quota },
    });
    throw new LlmQuotaExceededError(type, used, quota);
  }
}

type ProviderReply = { content: string; usage: TokenUsage };

// 单次调用厂商接口（OpenAI 兼容）。超时用 AbortController；不打印响应体（可能回显输入）。
async function callProvider(
  cfg: LlmConfig,
  model: string,
  messages: ChatMessage[],
  options: GenerateOptions
): Promise<ProviderReply> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);
  try {
    const body: Record<string, unknown> = {
      model,
      messages,
      stream: false,
    };
    if (options.temperature != null) body.temperature = options.temperature;
    if (options.maxTokens != null) body.max_tokens = options.maxTokens;

    const res = await fetch(`${cfg.baseURL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      // 只取状态码判定是否可重试；不读取/记录响应体，避免敏感回显进日志。
      const retryable = res.status === 429 || res.status >= 500;
      throw new LlmRequestError(
        `模型服务返回 ${res.status}`,
        res.status,
        retryable
      );
    }

    const data = (await res.json()) as {
      choices?: { message?: { content?: unknown } }[];
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        total_tokens?: number;
      };
    };
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string") {
      throw new LlmRequestError("模型返回格式异常（缺少 content）", null, false);
    }
    const u = data.usage ?? {};
    return {
      content,
      usage: {
        promptTokens: u.prompt_tokens ?? null,
        completionTokens: u.completion_tokens ?? null,
        totalTokens: u.total_tokens ?? null,
      },
    };
  } catch (err) {
    if (err instanceof LlmRequestError) throw err;
    // 网络错误 / 超时（AbortError）：可重试
    const aborted =
      err instanceof Error &&
      (err.name === "AbortError" || err.name === "TimeoutError");
    throw new LlmRequestError(
      aborted ? "模型调用超时" : "模型网络请求失败",
      null,
      true
    );
  } finally {
    clearTimeout(timer);
  }
}

// 生成主入口。所有对外内容仍需人工确认（F6），本网关只负责安全调用与回填。
export async function generate(
  options: GenerateOptions
): Promise<GenerateResult> {
  const tenantId = options.tenantId ?? (await requireTenant()).tenantId;
  const type = options.type ?? "content_generate";

  // F9：配额守卫先于密钥检查/限流/实调——超额即拒绝，绝不发起模型调用（防超额）。
  await assertQuota(tenantId, type);

  const cfg = getLlmConfig();
  if (!cfg.apiKey) throw new LlmNotConfiguredError();
  const tier: LlmTier = options.tier ?? "strong";
  const model = cfg.models[tier];

  checkRateLimit(tenantId, cfg.rpm);

  // 送模型前脱敏：共享映射，占位符全局唯一。映射仅存于本次调用内存。
  const { messages: maskedMessages, mapping, hits } = desensitizeMessages(
    options.messages
  );

  let reply: ProviderReply | null = null;
  let lastErr: unknown = null;
  let attempts = 0;
  for (let attempt = 0; attempt <= cfg.maxRetries; attempt++) {
    attempts = attempt + 1;
    try {
      reply = await callProvider(cfg, model, maskedMessages, options);
      break;
    } catch (err) {
      lastErr = err;
      const retryable =
        err instanceof LlmRequestError ? err.retryable : true;
      if (!retryable || attempt === cfg.maxRetries) break;
      await sleep(backoffMs(attempt));
    }
  }

  if (!reply) {
    await writeAudit({
      tenantId,
      action: "llm.generate.failed",
      detail: {
        model,
        tier,
        type,
        attempts,
        status: lastErr instanceof LlmRequestError ? lastErr.status : null,
      },
    });
    throw lastErr instanceof Error
      ? lastErr
      : new LlmRequestError("模型调用失败", null, false);
  }

  // 返回后回填：把占位符还原为真实姓名/公司/案号。
  const text = restore(reply.content, mapping);

  // 写用量（按租户）；本期不计价，cost 留空。
  await recordUsage({ tenantId, type, tokens: reply.usage.totalTokens });

  // 审计成功：只记模型/层级/tokens/隐私类别，绝不记原文。
  await writeAudit({
    tenantId,
    action: "llm.generate",
    detail: {
      model,
      tier,
      type,
      attempts,
      totalTokens: reply.usage.totalTokens,
      privacyTypes: hits.map((h) => h.type),
    },
  });

  return {
    text,
    model,
    tier,
    provider: cfg.provider,
    usage: reply.usage,
    privacy: hits,
    attempts,
  };
}