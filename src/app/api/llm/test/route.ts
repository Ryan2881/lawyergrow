import { getSessionContext } from "@/lib/auth/dal";
import { desensitize, restore } from "@/lib/llm/desensitize";
import { sealMapping, openMapping } from "@/lib/llm/mapping-crypto";
import { getLlmPublicInfo, isLlmConfigured } from "@/lib/llm/config";
import {
  generate,
  LlmQuotaExceededError,
  LlmRateLimitError,
  LlmRequestError,
} from "@/lib/llm/gateway";

// T5 测试调用路由（需登录）。用一个简单测试验证模型网关与脱敏模块：
//   1) 脱敏往返自检（确定性，不依赖模型/密钥）：原文 -> 占位符 -> 回填 == 原文；
//   2) 映射加密存本地自检：seal -> open -> 回填 == 原文，且密文不含明文隐私；
//   3) 若已配置境内模型密钥：发起一次最小实调，验证“能调通模型 + 用量落库”；
//      未配置则诚实跳过（不伪造成功）。
// 安全：响应绝不包含 apiKey；自检样本为虚构测试数据，非真实当事人信息。
// POST 在 Cache Components 下始终为动态（读会话/请求体/发起网络请求），无缓存问题。

export async function POST() {
  const ctx = await getSessionContext();
  if (!ctx) {
    return Response.json({ error: "未登录或会话已过期" }, { status: 401 });
  }

  // ===== 1) 脱敏往返自检（虚构样本）=====
  const sample =
    "当事人张伟，手机号13812345678，身份证110101199003071234，案号（2023）京0105民初1234号，对方是北京某某科技有限公司。";
  const d = desensitize(sample);
  const restored = restore(d.text, d.mapping);
  const roundTrip = restored === sample;
  const maskedHasNoRawPrivacy =
    !d.text.includes("13812345678") &&
    !d.text.includes("110101199003071234") &&
    !d.text.includes("北京某某科技有限公司");

  // ===== 2) 映射加密存本地自检 =====
  const sealed = sealMapping(d.mapping);
  const opened = openMapping(sealed);
  const encryptedRoundTrip = restore(d.text, opened) === sample;
  const cipherHasNoRawPrivacy =
    !JSON.stringify(sealed).includes("13812345678") &&
    !JSON.stringify(sealed).includes("北京某某科技有限公司");

  const selfCheck = {
    roundTrip,
    maskedHasNoRawPrivacy,
    encryptedRoundTrip,
    cipherHasNoRawPrivacy,
    placeholderSample: d.text, // 仅占位符文本，无原始隐私
    privacyHits: d.hits, // 类别 + 数量，无原文
    ok:
      roundTrip &&
      maskedHasNoRawPrivacy &&
      encryptedRoundTrip &&
      cipherHasNoRawPrivacy,
  };

  const config = getLlmPublicInfo(); // 不含密钥

  // ===== 3) 模型实调（仅在已配置密钥时）=====
  if (!isLlmConfigured()) {
    return Response.json({
      selfCheck,
      config,
      modelCall: {
        attempted: false,
        ok: null,
        skipped: true,
        reason:
          "未配置境内模型密钥（LLM_API_KEY / DASHSCOPE_API_KEY / DEEPSEEK_API_KEY），已跳过实调。配置后重试即可验证“能调通模型”。",
      },
    });
  }

  try {
    const result = await generate({
      tenantId: ctx.tenantId, // 服务端注入，按会话租户隔离
      tier: "fast",
      type: "content_generate",
      temperature: 0,
      maxTokens: 50,
      messages: [
        { role: "system", content: "你是 LawyerGrow 的连通性测试助手。" },
        { role: "user", content: "请只回复两个字：收到" },
      ],
    });
    return Response.json({
      selfCheck,
      config,
      modelCall: {
        attempted: true,
        ok: true,
        skipped: false,
        model: result.model,
        tier: result.tier,
        provider: result.provider,
        reply: result.text, // 已回填（本测试无隐私，原文即输出）
        usage: result.usage,
        attempts: result.attempts,
      },
    });
  } catch (err) {
    if (err instanceof LlmQuotaExceededError) {
      return Response.json(
        {
          selfCheck,
          config,
          modelCall: { attempted: true, ok: false, quotaExceeded: true, error: err.message },
        },
        { status: 429 }
      );
    }
    if (err instanceof LlmRateLimitError) {
      return Response.json(
        { selfCheck, config, modelCall: { attempted: true, ok: false, error: err.message } },
        { status: 429 }
      );
    }
    const status = err instanceof LlmRequestError ? err.status : null;
    const message = err instanceof Error ? err.message : "模型调用失败";
    return Response.json(
      {
        selfCheck,
        config,
        modelCall: { attempted: true, ok: false, status, error: message },
      },
      { status: 502 }
    );
  }
}

// 仅支持 POST；GET 列表/其他方法属后续，返回 405。
export async function GET() {
  return Response.json({ error: "请使用 POST 调用测试接口" }, { status: 405 });
}