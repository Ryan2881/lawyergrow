import type { ContentProject, Publication } from "@/generated/prisma/client";
import { platformLabel } from "@/lib/validation/content";
import { publishPlatformLabel } from "@/lib/validation/publication";
import type { ContentPackage } from "@/lib/validation/content-package";
import { STATUS_LABELS, isContentStatus } from "./status";

// 内容任务的前端展示结构（Date → ISO 字符串，平台值 → 中文标签）。
export type ContentProjectDTO = {
  id: string;
  topic: string;
  inputText: string;
  platform: string;
  platformLabel: string;
  goal: string;
  status: string;
  channelCode: string;
  createdAt: string;
};

// 只要求 DTO 实际用到的字段，便于调用方传部分 select 结果（解耦完整模型类型）。
type ContentProjectDTOInput = Pick<
  ContentProject,
  | "id"
  | "topic"
  | "inputText"
  | "platform"
  | "goal"
  | "status"
  | "channelCode"
  | "createdAt"
>;

export function toContentProjectDTO(p: ContentProjectDTOInput): ContentProjectDTO {
  return {
    id: p.id,
    topic: p.topic,
    inputText: p.inputText ?? "",
    platform: p.platform,
    platformLabel: platformLabel(p.platform),
    goal: p.goal,
    status: p.status,
    channelCode: p.channelCode,
    createdAt: p.createdAt.toISOString(),
  };
}

// 状态中文标签（唯一来源在 status.ts 的 STATUS_LABELS；未知状态原样返回）。
export function statusLabel(status: string): string {
  return isContentStatus(status) ? STATUS_LABELS[status] : status;
}

// F6 人工确认记录的前端展示结构。权威来源为 ContentProject.confirmed* 字段。
// 未确认（任一关键字段为空）返回 null。
export type ConfirmationDTO = {
  versionId: string; // 被确认的内容版本 id
  confirmedBy: string; // 确认律师 userId
  confirmedAt: string; // 确认时间（ISO）
  note: string; // 律师审核备注（可空）
};

export function toConfirmationDTO(
  p: Pick<
    ContentProject,
    "confirmedVersionId" | "confirmedBy" | "confirmedAt" | "confirmNote"
  >
): ConfirmationDTO | null {
  if (!p.confirmedVersionId || !p.confirmedBy || !p.confirmedAt) return null;
  return {
    versionId: p.confirmedVersionId,
    confirmedBy: p.confirmedBy,
    confirmedAt: p.confirmedAt.toISOString(),
    note: p.confirmNote ?? "",
  };
}

// 内容版本的前端展示结构（F3）。payload 为 6.1 内容包；editedBy=null 表示 AI 原始生成。
export type ContentVersionDTO = {
  id: string;
  payload: ContentPackage;
  editedBy: string | null;
  isEdited: boolean;
  createdAt: string;
};

// F7 内容库列表项（含状态标签与版本/封面计数，供列表筛选展示）。
export type ContentListItemDTO = {
  id: string;
  topic: string;
  platform: string;
  platformLabel: string;
  goal: string;
  status: string;
  statusLabel: string;
  channelCode: string;
  createdAt: string;
  updatedAt: string;
  versionCount: number;
  coverCount: number;
  confirmed: boolean; // 是否已人工确认（confirmedVersionId 非空）
};

export function toContentListItemDTO(
  p: Pick<
    ContentProject,
    | "id"
    | "topic"
    | "platform"
    | "goal"
    | "status"
    | "channelCode"
    | "createdAt"
    | "updatedAt"
    | "confirmedVersionId"
  >,
  counts: { versionCount: number; coverCount: number }
): ContentListItemDTO {
  return {
    id: p.id,
    topic: p.topic,
    platform: p.platform,
    platformLabel: platformLabel(p.platform),
    goal: p.goal,
    status: p.status,
    statusLabel: statusLabel(p.status),
    channelCode: p.channelCode,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    versionCount: counts.versionCount,
    coverCount: counts.coverCount,
    confirmed: p.confirmedVersionId != null,
  };
}

// F8 发布回填记录的前端展示结构（每项目至多一条；未回填为 null）。
// url/consultSource 空值统一为 ""；publishedAt 未登记为 null。
export type PublicationDTO = {
  platform: string;
  platformLabel: string;
  url: string;
  publishedAt: string | null;
  consultSource: string;
  updatedAt: string;
};

export function toPublicationDTO(
  p: Pick<
    Publication,
    "platform" | "url" | "publishedAt" | "consultSource" | "updatedAt"
  >
): PublicationDTO {
  return {
    platform: p.platform,
    platformLabel: publishPlatformLabel(p.platform),
    url: p.url ?? "",
    publishedAt: p.publishedAt ? p.publishedAt.toISOString() : null,
    consultSource: p.consultSource ?? "",
    updatedAt: p.updatedAt.toISOString(),
  };
}