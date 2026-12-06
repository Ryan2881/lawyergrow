// F5 AI 复核层（开发说明 §7 第 2 层）的提示词与输出解析。纯函数、无服务端依赖。
// 让模型输出 {type, location, suggestion} 列表，后端用 zod 校验。
// 实际调用走 T5 网关（脱敏/限流/重试/回填/用量/审计）；未配置密钥时由 check.ts 如实跳过本层。
// 本层只做合规风险提示，不做最终法律判断、不预测胜率（PRD 红线）。

import { z } from "zod";
import type { ContentPackage } from "@/lib/validation/content-package";
import type { ChatMessage } from "@/lib/llm/desensitize";
import type { RiskItem } from "./rules";

// 模型输出的单条风险（严格三字段）。
export const aiRiskSchema = z.object({
  type: z.string().trim().min(1, "风险类型不能为空").max(40, "风险类型最多 40 字"),
  location: z.string().trim().min(1, "原文位置不能为空").max(200, "原文位置最多 200 字"),
  suggestion: z.string().trim().min(1, "修改建议不能为空").max(500, "修改建议最多 500 字"),
});
export const aiRiskListSchema = z.array(aiRiskSchema).max(30, "风险列表最多 30 条");

export type AiRisk = z.infer<typeof aiRiskSchema>;

// AI 风险类别 → 中文标签（提示模型优先使用这些 key；未知类别原样展示）。
const AI_TYPE_LABEL: Record<string, string> = {
  promise: "承诺结果",
  absolute: "绝对化宣传",
  privacy: "隐私泄露",
  misleading: "误导表述",
  platform: "平台规范",
  legal: "法律表述",
  other: "其他风险",
};
export function aiTypeLabel(type: string): string {
  return AI_TYPE_LABEL[type] ?? type;
}

// 从模型文本中稳健提取 JSON 数组：直接解析 -> 去代码围栏 -> 截取首个 [ 到末个 ]。
export function extractJsonArray(text: string): unknown {
  const trimmed = (text ?? "").trim();
  if (!trimmed) throw new Error("模型返回为空");
  try {
    return JSON.parse(trimmed);
  } catch {
    // 继续尝试其他形式
  }
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) {
    try {
      return JSON.parse(fence[1].trim());
    } catch {
      // 继续
    }
  }
  const start = trimmed.indexOf("[");
  const end = trimmed.lastIndexOf("]");
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      // 继续
    }
  }
  throw new Error("模型未返回有效 JSON 数组（风险列表）");
}

// 解析 + 校验 AI 风险列表。不合格抛错，由 check.ts 决定纠正重试或标注本层失败。
export function parseAiRisks(text: string): AiRisk[] {
  return aiRiskListSchema.parse(extractJsonArray(text));
}

// AI 风险 → 统一 RiskItem（source=ai，无字符偏移，field 用模型给出的原文位置）。
export function toAiRiskItem(r: AiRisk): RiskItem {
  return {
    source: "ai",
    type: r.type,
    label: aiTypeLabel(r.type),
    field: r.location,
    start: null,
    end: null,
    snippet: "",
    suggestion: r.suggestion,
  };
}

export type RiskPromptContext = {
  platform: string;
  goal: string;
  practiceAreas: string[];
  firmName?: string | null;
};

const PLATFORM_LABEL: Record<string, string> = {
  xiaohongshu: "小红书",
  wechat: "微信公众号",
  shipinhao: "视频号口播",
};

// 构造 AI 复核提示词。system 约束角色/红线/输出格式；user 给平台目标领域 + 内容包 JSON。
export function buildRiskReviewPrompt(
  pkg: ContentPackage,
  ctx: RiskPromptContext
): ChatMessage[] {
  const platform = PLATFORM_LABEL[ctx.platform] ?? ctx.platform;
  const areas = ctx.practiceAreas.length ? ctx.practiceAreas.join("、") : "未填写";
  const system = [
    "你是律师营销内容的合规复核助手，只负责提示风险，不做最终法律判断、不预测胜率、不替代律师审核。",
    `内容面向平台：${platform}；内容目标：${ctx.goal}；律师业务领域：${areas}。`,
    ctx.firmName ? `律师所在机构：${ctx.firmName}。` : "",
    "请逐字段审阅下方内容包，找出以下风险（有则列出，无则返回空数组）：",
    "1. promise 承诺结果：保证胜诉/包赢/100%/一定赢 等承诺办案结果的表述；",
    "2. absolute 绝对化宣传：最/第一/顶级/国家级/独一无二 等广告法禁用绝对化用语；",
    "3. privacy 隐私泄露：疑似真实姓名/公司/案号/手机号/身份证/银行卡/邮箱 等当事人隐私；",
    "4. misleading 误导表述：夸大、以偏概全、暗示官方背景、诱导性承诺；",
    "5. platform 平台规范：违反目标平台社区/广告规范（如小红书禁医疗绝对化、引流违规）；",
    "6. legal 法律表述：法律概念错误、过时法条、不当类比。",
    "输出要求：只输出一个严格 JSON 数组，不要任何多余文字或代码块标记。每条为对象：",
    '{"type":"上述类别key之一","location":"原文位置（字段名或具体语句片段）","suggestion":"具体修改建议"}',
    "location 尽量给出字段名（titles[0]/note.body/video_script.hook/cover_title/summary 等）或原文短句；suggestion 给出可直接采用的改法。最多 30 条。",
  ]
    .filter(Boolean)
    .join("\n");

  const user = `请复核以下内容包（JSON）：\n${JSON.stringify(pkg, null, 2)}`;

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}