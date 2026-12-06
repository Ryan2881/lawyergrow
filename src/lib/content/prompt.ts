// F3 提示词构建（纯函数，无 server-only，可独立单测）。
// 依据开发说明 §6.3：角色=资深法律新媒体编辑；注入业务领域/风格/禁用词/平台规范；
// 合规约束（不承诺结果/不夸大胜率/不泄露当事人/引用法律注明时效地域/不做最终法律判断）；
// 输出严格 JSON（§6.1）。本模块只负责“拼提示词”，不调用模型、不读库。
import type { ChatMessage } from "@/lib/llm/desensitize";
import type { StyleInput } from "@/lib/validation/profile";
import { DEFAULT_STYLE } from "@/lib/validation/profile";

export type PromptInput = {
  topic: string;
  inputText: string; // 已清理的素材（可能为空）
  platform: string; // 平台值：xiaohongshu / wechat / shipinhao
  goal: string; // 科普 / 获客 / 观点
  practiceAreas: string[];
  style: StyleInput;
  firmName?: string | null;
  bio?: string | null;
};

// 目标平台规范（注入系统提示，引导语气与结构）。
const PLATFORM_NORMS: Record<string, string> = {
  xiaohongshu:
    "小红书：标题吸睛但不标题党；正文口语化、多分段、可适度使用 emoji；话题标签用关键词；封面标题短促有力；避免硬广与违规导流词。",
  wechat:
    "公众号：标题专业克制；正文为结构化长文，善用小标题与段落；结尾引导关注/在看/咨询；语气权威可信。",
  shipinhao:
    "视频号口播：开头 3 秒强钩子；口播正文用短句、口语化、便于朗读；结尾明确行动引导（关注/私信咨询）；节奏紧凑。",
};

// §6.1 结构化输出（写给模型的 JSON 形状说明）。
const JSON_SPEC = `{
  "titles": ["标题1", "标题2", "标题3"],
  "note": { "body": "图文正文", "tags": ["话题1", "话题2"] },
  "video_script": { "hook": "开头3秒", "body": "口播正文", "ending": "行动引导" },
  "cover_title": "封面标题",
  "summary": "摘要",
  "risk_notes": ["需律师确认的表述"]
}`;

// 把律师风格 Json（可能为 {} 或缺字段）宽松归一为 StyleInput，避免脏数据导致生成失败。
export function resolveStyle(raw: unknown): StyleInput {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const expressionStyle =
    typeof obj.expressionStyle === "string" && obj.expressionStyle.trim()
      ? obj.expressionStyle.trim()
      : DEFAULT_STYLE.expressionStyle;
  const toStringArray = (v: unknown): string[] =>
    Array.isArray(v)
      ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "")
      : [];
  return {
    expressionStyle,
    commonStructures: toStringArray(obj.commonStructures),
    bannedWords: toStringArray(obj.bannedWords),
  };
}

// 把 Json 里的业务领域宽松归一为 string[]。
export function resolvePracticeAreas(raw: unknown): string[] {
  return Array.isArray(raw)
    ? raw.filter((x): x is string => typeof x === "string" && x.trim() !== "")
    : [];
}

export function buildContentPrompt(input: PromptInput): ChatMessage[] {
  const areas = input.practiceAreas.length
    ? input.practiceAreas.join("、")
    : "（未填写，按通用法律科普处理）";
  const structures = input.style.commonStructures.length
    ? input.style.commonStructures.join("；")
    : "（无特别偏好）";
  const banned = input.style.bannedWords.length
    ? input.style.bannedWords.join("、")
    : "（无）";
  const norm = PLATFORM_NORMS[input.platform] ?? "按通用新媒体规范写作。";

  const systemLines = [
    "你是一名资深法律新媒体编辑，为指定律师打造个人 IP，产出可直接发布的内容包。",
    `【律师业务领域】${areas}`,
    input.firmName ? `【律所】${input.firmName}` : "",
    input.bio ? `【律师简介】${input.bio}` : "",
    `【表达风格】${input.style.expressionStyle}`,
    `【常用结构】${structures}`,
    `【禁用词】严禁在任意字段出现以下词汇（含谐音/变体）：${banned}`,
    `【目标平台规范】${norm}`,
    `【内容目标】${input.goal}`,
    "【合规约束（必须遵守）】",
    "1. 不承诺办案结果、不夸大胜率，禁止“保证胜诉/包赢/100%/一定赢”等绝对化表述；",
    "2. 不泄露当事人姓名、公司、案号、联系方式等隐私；输入若已脱敏，保持占位，不要臆造真实信息；",
    "3. 引用法律法规需注明可能存在时效与地域差异，提示以现行有效规定为准；",
    "4. 只做科普与观点表达，不做针对个案的最终法律判断、不预测具体案件结果；",
    "5. 需律师核实的专业表述放入 risk_notes，供人工确认。",
    "【输出要求】只输出一个严格合法的 JSON 对象，结构如下；不要输出任何多余文字、解释或 Markdown 代码块标记：",
    JSON_SPEC,
    "【字段约束】titles 3-5 个、每个≤100字；note.body≤8000字、tags 1-15 个（每个≤30字）；video_script.hook/ending≤300字、body≤8000字；cover_title≤50字；summary≤500字；risk_notes≤20条（每条≤300字）。除 risk_notes 可为空数组外，其余字符串字段不得为空。",
  ].filter(Boolean);

  const userParts = [`选题：${input.topic}`];
  if (input.inputText.trim()) {
    userParts.push(
      `输入素材（可能已脱敏，请基于其改写，不要臆造未提供的真实信息）：\n${input.inputText}`
    );
  } else {
    userParts.push("（无额外输入素材，请围绕选题原创。）");
  }
  userParts.push("请据此生成完整内容包，严格按系统提示的 JSON 结构输出。");

  return [
    { role: "system", content: systemLines.join("\n") },
    { role: "user", content: userParts.join("\n\n") },
  ];
}