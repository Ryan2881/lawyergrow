// T5 脱敏模块（纯函数，无服务端依赖，可被客户端/服务端/独立脚本共用）。
// 开发说明第 10 节：送模型前把姓名/公司/案号等替换为占位符（如 [当事人A]），
// 返回后用映射表把占位符回填为原文。本模块只负责“替换 + 回填”的确定性逻辑：
//   - desensitize / desensitizeMessages：原文 -> 占位符文本 + 映射表；
//   - restore：占位符文本 + 映射表 -> 原文（正确回填）。
// 映射表含敏感原文，只能在服务端内存中短暂持有；如需落库须先加密（见 mapping-crypto.ts）。
// 本模块绝不打印/返回原文到日志或前端。

import { findPrivacySpans, type PrivacyType } from "@/lib/risk/privacy";

// 占位符前缀（按隐私类别）。最终形如 [当事人A]、[公司B]、[案号A]。
const PLACEHOLDER_LABEL: Record<PrivacyType, string> = {
  person: "当事人",
  company: "公司",
  caseNumber: "案号",
  phone: "手机号",
  idCard: "身份证号",
  bankCard: "银行卡号",
  email: "邮箱",
};

export type MappingEntry = {
  placeholder: string; // 如 [当事人A]
  value: string; // 敏感原文（仅服务端内存）
  type: PrivacyType;
};

// 映射表：占位符 -> 原文。restore 据此回填。
export type DesensitizeMapping = {
  entries: MappingEntry[];
};

// 脱敏命中摘要（只含类别与“不同值”的数量，不含原文）。
export type PrivacySummary = {
  type: PrivacyType;
  count: number;
};

export type DesensitizeResult = {
  text: string; // 可安全送模型的占位符文本
  mapping: DesensitizeMapping;
  hits: PrivacySummary[];
};

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

// 内部状态：跨多条消息共享，保证占位符全局唯一（同一原文复用同一占位符）。
type State = {
  perType: Map<PrivacyType, number>;
  byValue: Map<string, string>;
  entries: MappingEntry[];
};

function newState(): State {
  return { perType: new Map(), byValue: new Map(), entries: [] };
}

// 0 -> A, 25 -> Z, 26 -> AA, 27 -> AB ...（超过 26 个同类隐私时仍可区分）
function letterCode(index: number): string {
  let n = index + 1;
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

// 把一段原文中的隐私片段替换为占位符，复用/扩充共享状态。返回占位符文本。
function mask(text: string, state: State): string {
  if (!text) return "";
  const spans = findPrivacySpans(text); // 已按位置升序、非重叠
  if (spans.length === 0) return text;

  let out = "";
  let cursor = 0;
  for (const span of spans) {
    out += text.slice(cursor, span.start);
    const key = `${span.type}\u0000${span.text}`;
    let placeholder = state.byValue.get(key);
    if (!placeholder) {
      const idx = state.perType.get(span.type) ?? 0;
      state.perType.set(span.type, idx + 1);
      placeholder = `[${PLACEHOLDER_LABEL[span.type]}${letterCode(idx)}]`;
      state.byValue.set(key, placeholder);
      state.entries.push({ placeholder, value: span.text, type: span.type });
    }
    out += placeholder;
    cursor = span.end;
  }
  out += text.slice(cursor);
  return out;
}

function summarize(state: State): PrivacySummary[] {
  const counts = new Map<PrivacyType, number>();
  for (const e of state.entries) {
    counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
  }
  return Array.from(counts, ([type, count]) => ({ type, count }));
}

// 单段文本脱敏。round-trip：restore(desensitize(x).text, mapping) === x。
export function desensitize(text: string): DesensitizeResult {
  const state = newState();
  const masked = mask(text ?? "", state);
  return {
    text: masked,
    mapping: { entries: state.entries },
    hits: summarize(state),
  };
}

// 多条对话消息脱敏（共享状态 -> 占位符全局唯一）。网关送模型前调用。
export function desensitizeMessages(messages: ChatMessage[]): {
  messages: ChatMessage[];
  mapping: DesensitizeMapping;
  hits: PrivacySummary[];
} {
  const state = newState();
  const masked = messages.map((m) => ({
    role: m.role,
    content: mask(m.content ?? "", state),
  }));
  return {
    messages: masked,
    mapping: { entries: state.entries },
    hits: summarize(state),
  };
}

// 回填：把占位符文本还原为原文。用于模型返回后恢复真实姓名/公司/案号。
// 用字面量 split/join（非正则），避免原文中的特殊字符被误解析；
// 长占位符优先替换，防御 [当事人A] 与 [当事人AA] 这类前缀包含关系。
export function restore(
  maskedText: string,
  mapping: DesensitizeMapping
): string {
  if (!maskedText) return "";
  if (!mapping || mapping.entries.length === 0) return maskedText;
  const sorted = [...mapping.entries].sort(
    (a, b) => b.placeholder.length - a.placeholder.length
  );
  let out = maskedText;
  for (const { placeholder, value } of sorted) {
    out = out.split(placeholder).join(value);
  }
  return out;
}