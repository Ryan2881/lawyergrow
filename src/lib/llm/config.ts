import "server-only";
// T5 模型网关配置：境内模型、OpenAI 兼容协议、分级模型。
// 密钥只来自服务端环境变量，绝不返回前端/写日志/提交仓库。
// 默认值取厂商文档当前支持的名称；模型名会随厂商更新变化，可用环境变量覆盖。
//   - DashScope（阿里云百炼，北京/境内）：https://dashscope.aliyuncs.com/compatible-mode/v1
//   - DeepSeek（境内）：https://api.deepseek.com
// 两者均为 OpenAI 兼容：POST {baseURL}/chat/completions，Bearer 鉴权，
// 请求体 {model, messages, stream:false}，响应 choices[0].message.content + usage。

export type LlmProvider = "dashscope" | "deepseek";
export type LlmTier = "fast" | "strong"; // 分级：fast 高频低价 / strong 高质量

type ProviderDefault = {
  baseURL: string;
  models: Record<LlmTier, string>;
};

const DEFAULTS: Record<LlmProvider, ProviderDefault> = {
  dashscope: {
    baseURL: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    models: { fast: "qwen-plus", strong: "qwen-max" },
  },
  deepseek: {
    baseURL: "https://api.deepseek.com",
    models: { fast: "deepseek-flash", strong: "deepseek-v4-pro" },
  },
};

export type LlmConfig = {
  provider: LlmProvider;
  baseURL: string;
  apiKey: string | null; // 仅服务端持有
  models: Record<LlmTier, string>;
  timeoutMs: number;
  maxRetries: number;
  rpm: number; // 每租户每分钟调用上限（原型内存限流）
};

function readProvider(): LlmProvider {
  const p = (process.env.LLM_PROVIDER || "dashscope").trim().toLowerCase();
  return p === "deepseek" ? "deepseek" : "dashscope";
}

function numEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export function getLlmConfig(): LlmConfig {
  const provider = readProvider();
  const def = DEFAULTS[provider];
  const baseURL = (process.env.LLM_BASE_URL || def.baseURL).replace(/\/+$/, "");

  // 优先通用 LLM_API_KEY，否则按厂商取专用密钥。空串视为未配置。
  const rawKey =
    process.env.LLM_API_KEY ||
    (provider === "deepseek"
      ? process.env.DEEPSEEK_API_KEY
      : process.env.DASHSCOPE_API_KEY) ||
    "";
  const apiKey = rawKey.trim() ? rawKey.trim() : null;

  const models: Record<LlmTier, string> = {
    fast: process.env.LLM_MODEL_FAST || def.models.fast,
    strong: process.env.LLM_MODEL_STRONG || def.models.strong,
  };

  return {
    provider,
    baseURL,
    apiKey,
    models,
    timeoutMs: numEnv("LLM_TIMEOUT_MS", 60000),
    maxRetries: numEnv("LLM_MAX_RETRIES", 2),
    rpm: numEnv("LLM_RPM", 30),
  };
}

export function isLlmConfigured(): boolean {
  return getLlmConfig().apiKey !== null;
}

// 可安全暴露给前端/测试路由的配置摘要：绝不含 apiKey 本身。
export function getLlmPublicInfo() {
  const c = getLlmConfig();
  return {
    provider: c.provider,
    baseURL: c.baseURL,
    models: c.models,
    configured: c.apiKey !== null,
    timeoutMs: c.timeoutMs,
    maxRetries: c.maxRetries,
    rpm: c.rpm,
  };
}