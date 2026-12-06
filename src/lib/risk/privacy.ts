// F2 输入隐私提示（规则层，确定性）。
// 这是开发说明 6.2 第 1 步“检测是否含客户隐私（命中则提示）”的最小实现，
// 也是后续 F5 完整风险检查的规则基础。本期只做“明显客户隐私”的提示：
//   - 不阻断创建（PRD：命中则提示，律师自行脱敏）；
//   - 只返回类别与数量，绝不返回/记录原始敏感文本（避免泄密与日志污染）。
// 纯函数、无服务端依赖，客户端可实时调用，服务端提交时再权威复核一次。

export type PrivacyType =
  | "phone"
  | "idCard"
  | "bankCard"
  | "caseNumber"
  | "email"
  | "company"
  | "person";

export type PrivacyHit = {
  type: PrivacyType;
  label: string;
  count: number;
  suggestion: string;
};

type Rule = {
  type: PrivacyType;
  label: string;
  suggestion: string;
  regex: RegExp;
};

// 顺序即优先级：先匹配身份证/手机号，避免同一串数字被银行卡规则重复计数。
const RULES: Rule[] = [
  {
    type: "phone",
    label: "手机号",
    suggestion: "删除或替换为 [手机号]",
    regex: /(?<!\d)1[3-9]\d{9}(?!\d)/g,
  },
  {
    type: "idCard",
    label: "身份证号",
    suggestion: "替换为 [身份证号]",
    regex: /(?<!\d)\d{17}[\dXx](?!\d)/g,
  },
  {
    type: "bankCard",
    label: "银行卡号",
    suggestion: "替换为 [银行卡号]",
    regex: /(?<!\d)\d{16,19}(?!\d)/g,
  },
  {
    type: "caseNumber",
    label: "案号",
    suggestion: "替换为 [案号]",
    regex: /[（(]\s*\d{4}\s*[）)][\u4e00-\u9fa5A-Za-z0-9]*?\d+\s*号/g,
  },
  {
    type: "email",
    label: "邮箱",
    suggestion: "替换为 [邮箱]",
    regex: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
  },
  {
    type: "company",
    label: "公司 / 机构名",
    suggestion: "替换为 [公司A] 等代号",
    regex:
      /[\u4e00-\u9fa5]{2,}(?:股份有限公司|有限责任公司|有限公司|集团公司|律师事务所)/g,
  },
  {
    type: "person",
    label: "疑似当事人姓名",
    suggestion: "替换为 [当事人A] 等代号",
    regex:
      /(?:当事人|原告|被告|委托人|犯罪嫌疑人|被告人|甲方|乙方)[:：]?\s*[\u4e00-\u9fa5]{2,4}/g,
  },
];

// 命中的隐私片段（含原文位置）。T5 脱敏模块据此把原文替换为占位符。
// 注意：text 字段含敏感原文，只能在服务端内存中短暂使用，绝不写日志/落库/返回前端。
export type PrivacySpan = {
  type: PrivacyType;
  label: string;
  start: number;
  end: number;
  text: string;
};

// 找出文本中所有明显隐私片段，按出现位置升序返回。
// 沿用与 detectPrivacy 完全一致的“优先级 + 占位去重”逻辑：
// 先匹配身份证/手机号，避免同一串数字被银行卡规则重复命中。
export function findPrivacySpans(text: string): PrivacySpan[] {
  if (!text) return [];
  const claimed = new Array<boolean>(text.length).fill(false);
  const spans: PrivacySpan[] = [];

  for (const rule of RULES) {
    for (const m of text.matchAll(rule.regex)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      let overlap = false;
      for (let i = start; i < end; i++) {
        if (claimed[i]) {
          overlap = true;
          break;
        }
      }
      if (overlap) continue; // 已被更高优先级规则命中，跳过避免重复计数
      for (let i = start; i < end; i++) claimed[i] = true;
      spans.push({
        type: rule.type,
        label: rule.label,
        start,
        end,
        text: m[0],
      });
    }
  }
  spans.sort((a, b) => a.start - b.start);
  return spans;
}

// 检测文本中的明显客户隐私。返回命中的类别（含数量与建议），不含原文。
// 基于 findPrivacySpans 聚合，输出顺序与规则优先级一致（行为与早期实现保持一致）。
export function detectPrivacy(text: string): PrivacyHit[] {
  const spans = findPrivacySpans(text);
  if (spans.length === 0) return [];
  const counts = new Map<PrivacyType, number>();
  for (const s of spans) counts.set(s.type, (counts.get(s.type) ?? 0) + 1);

  const hits: PrivacyHit[] = [];
  for (const rule of RULES) {
    const count = counts.get(rule.type) ?? 0;
    if (count > 0) {
      hits.push({
        type: rule.type,
        label: rule.label,
        count,
        suggestion: rule.suggestion,
      });
    }
  }
  return hits;
}

// 便捷方法：把选题与素材合并后检测（表单与服务端共用同一口径）。
export function detectPrivacyInParts(
  topic: string,
  inputText: string
): PrivacyHit[] {
  return detectPrivacy([topic, inputText].join("\n"));
}