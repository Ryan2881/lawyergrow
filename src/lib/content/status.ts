// F6 内容状态机（纯函数，无服务端依赖，可被客户端 / 服务端 / 测试共用）。
// 开发说明 §5 ContentProject.status + PRD F6：草稿→已生成→待审核→已确认→已导出/已发布。
// 红线（强制人工确认）：confirmed / published 只能由律师显式人工动作进入，AI 绝不自动放行。
//   - confirmed ← 律师「确认」动作（F6，本模块 canConfirm 守卫）。
//   - exported ← 律师「导出」动作（F7，canExport 守卫，必须先 confirmed）。
//   - published ← 律师「发布回填」动作（F8，canPublish 守卫，必须先 confirmed/exported）。

export const CONTENT_STATUSES = [
  "draft",
  "generated",
  "reviewing",
  "confirmed",
  "exported",
  "published",
] as const;

export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export function isContentStatus(v: unknown): v is ContentStatus {
  return (
    typeof v === "string" &&
    (CONTENT_STATUSES as readonly string[]).includes(v)
  );
}

// 状态中文标签（唯一来源；serialize.statusLabel 复用此处）。
export const STATUS_LABELS: Record<ContentStatus, string> = {
  draft: "草稿",
  generated: "已生成",
  reviewing: "待审核",
  confirmed: "已确认",
  exported: "已导出",
  published: "已发布",
};

// 主流程顺序（用于进度展示）。exported / published 为确认后的后续态。
export const PIPELINE_ORDER: readonly ContentStatus[] = CONTENT_STATUSES;

// 确认动作的目标状态。
export const CONFIRM_TARGET: ContentStatus = "confirmed";

// 允许的前向状态转移。编辑 / 重新生成会退回 generated（见 statusAfterNewVersion），
// 故 generated→generated 等“原地”转移不在此表，由调用方直接置位。
const TRANSITIONS: Record<ContentStatus, readonly ContentStatus[]> = {
  draft: ["generated"],
  generated: ["reviewing", "confirmed"],
  reviewing: ["confirmed", "generated"],
  confirmed: ["exported", "published", "generated"],
  exported: ["published", "generated"],
  published: ["generated"],
};

export function canTransition(from: ContentStatus, to: ContentStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export class InvalidTransitionError extends Error {
  constructor(message = "当前状态不允许此操作") {
    super(message);
    this.name = "InvalidTransitionError";
  }
}

export function assertTransition(from: ContentStatus, to: ContentStatus): void {
  if (!canTransition(from, to)) {
    throw new InvalidTransitionError(
      `不能从「${STATUS_LABELS[from]}」转到「${STATUS_LABELS[to]}」`,
    );
  }
}

// 进入这些状态必须经过律师显式人工动作（强制人工确认）。
export function requiresManualConfirmation(status: ContentStatus): boolean {
  return status === "confirmed" || status === "published";
}

// 可执行「确认」动作的状态：已生成 / 待审核（confirmed 用于幂等判断，不重复写审计）。
export function canConfirm(status: ContentStatus): boolean {
  return (
    status === "generated" || status === "reviewing" || status === "confirmed"
  );
}

// 导出动作的目标状态（F7）。
export const EXPORT_TARGET: ContentStatus = "exported";

// 可执行「导出」动作的状态（F7）：必须先人工确认（confirmed）；exported 用于幂等重复导出。
// 红线：未确认（draft/generated/reviewing）不能导出——对外内容必须先经律师确认。
export function canExport(status: ContentStatus): boolean {
  return status === "confirmed" || status === "exported";
}

// 发布回填动作的目标状态（F8）。
export const PUBLISH_TARGET: ContentStatus = "published";

// 可执行「发布回填」动作的状态（F8）：必须先人工确认（confirmed/exported）；published 用于幂等重复回填。
// 红线：未确认（draft/generated/reviewing）不能置 published——对外发布必须先经律师确认。
// 第一期手动回填发布平台/链接/来源，不做自动发布；published 只能由律师显式动作进入。
export function canPublish(status: ContentStatus): boolean {
  return (
    status === "confirmed" || status === "exported" || status === "published"
  );
}

// 是否已处于确认之后的状态（确认 / 导出 / 发布）。
export function isPostConfirm(status: ContentStatus): boolean {
  return status === "confirmed" || status === "exported" || status === "published";
}

// 产生新版本（AI 重新生成 / 律师编辑）后一律回到 generated：新版本尚未针对其审核/确认，
// 旧版本的确认随之失效（调用方同时清空 confirmed* 字段）。draft 首次编辑出版本同样进入 generated。
export function statusAfterNewVersion(): ContentStatus {
  return "generated";
}

// 当前状态在进度条中的序号（0 起；未知状态返回 -1）。
export function statusIndex(status: string): number {
  return (PIPELINE_ORDER as readonly string[]).indexOf(status);
}