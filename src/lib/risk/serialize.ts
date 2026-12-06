// F5 风险检查结果的前端展示结构（Date → ISO 字符串；Json → 类型化）。
// 仅类型导入 generated client（运行时擦除），本模块可被纯函数测试与客户端共用。
import type { Review } from "@/generated/prisma/client";
import type { RiskItem } from "./rules";

// AI 复核层执行状态：ok 成功 / skipped 未配置密钥跳过 / failed 调用或解析失败。
// 无论哪种状态，规则层结果都已保存——如实标注，绝不把“跳过/失败”伪装成“通过”。
export type AiLayerStatus = "ok" | "skipped" | "failed";

export type AiLayerMeta = {
  status: AiLayerStatus;
  message?: string; // 跳过/失败原因（中文，不含敏感原文）
  model?: string;
  provider?: string;
  totalTokens?: number | null;
  attempts?: number;
  formatRetried?: boolean; // 是否因 JSON 不合格做过一次纠正重试
};

export type RiskCheckMeta = {
  ai: AiLayerMeta;
  ruleCount: number;
  aiCount: number;
  checkedAt: string;
};

export type ReviewDTO = {
  id: string;
  projectId: string;
  versionId: string | null;
  risks: RiskItem[];
  meta: RiskCheckMeta;
  createdAt: string;
};

export function toReviewDTO(r: Review): ReviewDTO {
  return {
    id: r.id,
    projectId: r.projectId,
    versionId: r.versionId,
    risks: (r.risks as RiskItem[] | null) ?? [],
    meta: r.meta as RiskCheckMeta,
    createdAt: r.createdAt.toISOString(),
  };
}