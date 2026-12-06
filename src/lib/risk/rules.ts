// F5 规则层（确定性，开发说明 §7 第 1 层）。纯函数、无服务端依赖，
// 客户端可实时调用做编辑高亮，服务端风险检查时再权威复核一次（同一口径）。
// 三类规则：
//   1. 承诺结果词库（保证胜诉/包赢/100% 等）——律师不得承诺办案结果；
//   2. 绝对化宣传词（最/第一/顶级/国家级 等）——广告法禁用绝对化用语；
//   3. 隐私正则（复用 F2/T5 的 findPrivacySpans：手机号/身份证/案号/姓名/公司 等）。
// 只提示、不阻断、不自动放行（PRD F5）。命中片段中的隐私原文做掩码后才返回/落库，
// 绝不把完整敏感原文写进日志或持久化（词典词本身非敏感，原样保留）。

import type { ContentPackage } from "@/lib/validation/content-package";
import { findPrivacySpans, type PrivacyType } from "@/lib/risk/privacy";

export type RiskSource = "rule" | "ai";

// 单条风险。规则层带字符偏移（start/end）供前端精确高亮；AI 层无偏移（start/end=null）。
export type RiskItem = {
  source: RiskSource;
  type: string; // promise/absolute/phone/idCard/... 或 AI 自由类别
  label: string; // 中文类别标签
  field: string; // 位置：titles[0]/note.body/inputText/... 或 AI 给出的原文位置描述
  start: number | null; // 命中片段在该字段中的起始字符偏移（规则层）
  end: number | null; // 结束偏移（不含）
  snippet: string; // 展示片段：词典词原样；隐私掩码（首尾保留，中间 *）
  suggestion: string; // 修改建议
};

// 承诺结果词库（确定性 includes/正则）。律师营销不得承诺胜诉/结果。
const PROMISE_REGEX =
  /保证胜诉|保证赢|包赢|包胜诉|稳赢|必胜|一定赢|一定能赢|确保胜诉|承诺胜诉|零风险|无风险|包拿到|保证拿到/g;

// 绝对化宣传词（广告法）。分三组：最高级“最X”、序数“第一”、其他绝对化用语 + 百分比。
// “最X”排除司法机构称谓（最高人民法院/最高检）；“第一”排除常见序数/时间用法，降低误报。
const ABSOLUTE_REGEXES: RegExp[] = [
  /最(?:好|强|优秀|专业|权威|靠谱|厉害|出色|棒|佳|资深|顶尖|便宜|实惠|全面|贴心|快|大)(?!人民法院)/g,
  /第一(?!时间|步|审|次|个|条|章|节|部分|位|季度|年|天|周|月|现场|线|梯队|书记)/g,
  /顶级|顶尖|极致|王牌|国家级|世界级|全球领先|全国领先|行业领先|独一无二|绝无仅有|史无前例|万能|无所不能|NO\.?\s*1|No\.?\s*1|no\.?\s*1/g,
  /100\s*%|100％|百分百|百分之百/g,
];

const PROMISE_SUGGESTION =
  "删除或改为客观表述（如“依法争取合法权益”），不得承诺胜诉或办案结果";
const ABSOLUTE_SUGGESTION =
  "删除绝对化用语，改为可核实的客观描述（广告法禁用“最/第一/国家级”等）";

// 隐私类别 → 修改建议（与 F2 提示口径一致）。
const PRIVACY_SUGGESTION: Record<PrivacyType, string> = {
  phone: "删除或替换为 [手机号]，避免泄露当事人联系方式",
  idCard: "替换为 [身份证号]，避免泄露身份信息",
  bankCard: "替换为 [银行卡号]，避免泄露财产信息",
  caseNumber: "替换为 [案号]，避免暴露具体案件",
  email: "替换为 [邮箱]，避免泄露联系方式",
  company: "替换为 [公司A] 等代号，避免暴露真实机构",
  person: "替换为 [当事人A] 等代号，避免暴露真实姓名",
};

// 隐私片段掩码：长度 ≤2 全掩码；否则保留首尾字符，中间以 * 代替。
// 用于落库/展示的 snippet，绝不持久化完整敏感原文。前端高亮用 start/end 在编辑器原文上定位。
export function maskSnippet(text: string): string {
  const n = text.length;
  if (n === 0) return "";
  if (n <= 2) return "*".repeat(n);
  return text[0] + "*".repeat(n - 2) + text[n - 1];
}

type Candidate = {
  type: string;
  label: string;
  start: number;
  end: number;
  snippet: string;
  suggestion: string;
  priority: number; // 越小越优先（承诺 > 绝对化 > 隐私），用于重叠去重
};

// 扫描单个字段：先收集词典命中（承诺/绝对化），再收集隐私片段，按位置去重避免同一串字符重复命中。
function scanField(field: string, text: string): RiskItem[] {
  if (!text) return [];
  const candidates: Candidate[] = [];

  for (const m of text.matchAll(PROMISE_REGEX)) {
    const start = m.index ?? 0;
    candidates.push({
      type: "promise",
      label: "承诺结果",
      start,
      end: start + m[0].length,
      snippet: m[0],
      suggestion: PROMISE_SUGGESTION,
      priority: 0,
    });
  }
  for (const regex of ABSOLUTE_REGEXES) {
    for (const m of text.matchAll(regex)) {
      const start = m.index ?? 0;
      candidates.push({
        type: "absolute",
        label: "绝对化宣传",
        start,
        end: start + m[0].length,
        snippet: m[0],
        suggestion: ABSOLUTE_SUGGESTION,
        priority: 1,
      });
    }
  }
  for (const span of findPrivacySpans(text)) {
    candidates.push({
      type: span.type,
      label: span.label,
      start: span.start,
      end: span.end,
      snippet: maskSnippet(span.text),
      suggestion: PRIVACY_SUGGESTION[span.type],
      priority: 2,
    });
  }

  // 优先级排序后按位置占位去重（同 privacy.ts 思路），再按出现位置升序输出。
  candidates.sort((a, b) => a.priority - b.priority || a.start - b.start);
  const claimed = new Array<boolean>(text.length).fill(false);
  const kept: Candidate[] = [];
  for (const c of candidates) {
    let overlap = false;
    for (let i = c.start; i < c.end; i++) {
      if (claimed[i]) {
        overlap = true;
        break;
      }
    }
    if (overlap) continue;
    for (let i = c.start; i < c.end; i++) claimed[i] = true;
    kept.push(c);
  }
  kept.sort((a, b) => a.start - b.start);

  return kept.map((c) => ({
    source: "rule" as const,
    type: c.type,
    label: c.label,
    field,
    start: c.start,
    end: c.end,
    snippet: c.snippet,
    suggestion: c.suggestion,
  }));
}

// 内容包各字段（与 scanBannedWords 完全一致的字段定位口径）。
function packageFields(pkg: ContentPackage): { field: string; text: string }[] {
  return [
    ...pkg.titles.map((t, i) => ({ field: `titles[${i}]`, text: t })),
    { field: "note.body", text: pkg.note.body },
    ...pkg.note.tags.map((t, i) => ({ field: `note.tags[${i}]`, text: t })),
    { field: "video_script.hook", text: pkg.video_script.hook },
    { field: "video_script.body", text: pkg.video_script.body },
    { field: "video_script.ending", text: pkg.video_script.ending },
    { field: "cover_title", text: pkg.cover_title },
    { field: "summary", text: pkg.summary },
  ];
}

// 规则层主入口：扫描内容包各字段 + 输入素材（选题/素材，PRD F5“输入素材隐私提示”）。
// input 可选：前端实时高亮只传内容包；服务端检查同时传输入素材。
export function scanRules(
  pkg: ContentPackage,
  input?: { topic?: string; inputText?: string }
): RiskItem[] {
  const risks: RiskItem[] = [];
  for (const { field, text } of packageFields(pkg)) {
    risks.push(...scanField(field, text));
  }
  if (input?.topic) risks.push(...scanField("topic", input.topic));
  if (input?.inputText) risks.push(...scanField("inputText", input.inputText));
  return risks;
}

// 按字段前缀统计命中数（前端给各编辑分区打“N 项风险”高亮徽标）。
export function countByFieldPrefix(
  risks: RiskItem[],
  prefix: string
): number {
  return risks.filter((r) => r.field.startsWith(prefix)).length;
}