"use server";

import { ZodError } from "zod";
import { getSessionContext } from "@/lib/auth/dal";
import {
  generateAndSaveVersion,
  saveEditedVersion,
  type ContentVersionDTO,
  type GenerateMeta,
} from "@/lib/content/version";
import {
  ContentNotFoundError,
  ContentFormatError,
} from "@/lib/content/generate";
import {
  LlmNotConfiguredError,
  LlmQuotaExceededError,
  LlmRateLimitError,
  LlmRequestError,
} from "@/lib/llm/gateway";
import { UnauthorizedError } from "@/lib/tenant";
import { toFieldErrors } from "@/lib/validation/errors";
import type { BannedWordHit } from "@/lib/validation/content-package";
import { runRiskCheck, NoVersionError } from "@/lib/risk/check";
import type { ReviewDTO } from "@/lib/risk/serialize";
import {
  renderProjectCover,
  InvalidTemplateError,
} from "@/lib/cover/service";
import type { AssetDTO } from "@/lib/cover/serialize";
import {
  confirmProject,
  ConfirmNoVersionError,
} from "@/lib/content/confirm";
import { publishProject } from "@/lib/content/publish";
import { InvalidTransitionError, type ContentStatus } from "@/lib/content/status";
import type { ConfirmationDTO, PublicationDTO } from "@/lib/content/serialize";

export type GenerateActionResult = {
  ok: boolean;
  message?: string;
  version?: ContentVersionDTO;
  bannedHits?: BannedWordHit[];
  meta?: GenerateMeta;
  status?: ContentStatus; // F6：生成后状态（generated）
  notConfigured?: boolean; // 未配置密钥：前端给出配置指引而非普通重试
  quotaExceeded?: boolean; // F9：本月配额用完：前端给出「用量」页入口而非普通重试
};

export type SaveVersionActionResult = {
  ok: boolean;
  message?: string;
  errors?: Record<string, string[]>;
  version?: ContentVersionDTO;
  bannedHits?: BannedWordHit[];
  status?: ContentStatus; // F6：编辑后状态（generated，旧确认失效）
};

// 把生成异常映射为清晰中文提示（不静默失败、不泄露敏感原文）。
function mapGenerateError(e: unknown): GenerateActionResult {
  if (e instanceof UnauthorizedError)
    return { ok: false, message: "未登录，请重新登录" };
  if (e instanceof ContentNotFoundError)
    return { ok: false, message: "内容任务不存在或无权访问" };
  if (e instanceof LlmNotConfiguredError)
    return { ok: false, message: e.message, notConfigured: true };
  if (e instanceof LlmQuotaExceededError)
    return { ok: false, message: e.message, quotaExceeded: true };
  if (e instanceof LlmRateLimitError)
    return { ok: false, message: e.message };
  if (e instanceof ContentFormatError)
    return { ok: false, message: e.message };
  if (e instanceof LlmRequestError)
    return { ok: false, message: `${e.message}，请重试` };
  console.error("[content] 生成失败");
  return { ok: false, message: "生成失败，请稍后重试" };
}

// 触发 AI 生成（F3）。原型为同步等待的 Server Action + 前端 pending/重试；
// 生产应改为异步任务队列（§9 标注“异步”），本期不引入未验证的队列依赖。
export async function generateContentAction(
  projectId: string
): Promise<GenerateActionResult> {
  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "未登录，请重新登录" };

  try {
    const { version, bannedHits, meta, status } = await generateAndSaveVersion(projectId);
    return {
      ok: true,
      message: bannedHits.length
        ? "已生成内容包（检测到禁用词，请按提示修改）"
        : "已生成内容包",
      version,
      bannedHits,
      meta,
      status,
    };
  } catch (e) {
    return mapGenerateError(e);
  }
}

// 保存律师编辑后的新版本（F3：每部分可单独编辑）。
export async function saveVersionAction(
  projectId: string,
  payload: unknown
): Promise<SaveVersionActionResult> {
  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "未登录，请重新登录" };

  try {
    const { version, bannedHits, status } = await saveEditedVersion(projectId, payload);
    return {
      ok: true,
      message: bannedHits.length
        ? "已保存新版本（检测到禁用词，请按提示修改）"
        : "已保存新版本",
      version,
      bannedHits,
      status,
    };
  } catch (e) {
    if (e instanceof ZodError)
      return { ok: false, message: "请检查内容字段", errors: toFieldErrors(e) };
    if (e instanceof UnauthorizedError)
      return { ok: false, message: "未登录，请重新登录" };
    if (e instanceof ContentNotFoundError)
      return { ok: false, message: "内容任务不存在或无权访问" };
    console.error("[content] 保存版本失败");
    return { ok: false, message: "保存失败，请稍后重试" };
  }
}

export type RiskCheckActionResult = {
  ok: boolean;
  message?: string;
  review?: ReviewDTO;
  versionId?: string;
  status?: ContentStatus; // F6：检查后状态（reviewing）
  aiSkipped?: boolean; // AI 层未配置密钥被跳过：前端给配置指引（规则层结果仍有效）
};

// 运行两层风险检查（F5）。只提示不放行；结果随版本保存。
// AI 层未配置/失败时仍返回 ok（规则层结果有效），通过 review.meta.ai.status 如实标注。
export async function riskCheckAction(
  projectId: string,
  versionId?: string
): Promise<RiskCheckActionResult> {
  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "未登录，请重新登录" };

  try {
    const { review, versionId: vid, status } = await runRiskCheck(projectId, versionId);
    const total = review.risks.length;
    return {
      ok: true,
      review,
      versionId: vid,
      status,
      aiSkipped: review.meta.ai.status === "skipped",
      message: total
        ? `风险检查完成：命中 ${total} 项（只提示不放行，请修改后再发布）`
        : "风险检查完成：未发现明显风险（仍需律师人工确认）",
    };
  } catch (e) {
    if (e instanceof UnauthorizedError)
      return { ok: false, message: "未登录，请重新登录" };
    if (e instanceof ContentNotFoundError)
      return { ok: false, message: "内容任务不存在或无权访问" };
    if (e instanceof NoVersionError)
      return { ok: false, message: e.message };
    if (e instanceof LlmRateLimitError)
      return { ok: false, message: e.message };
    if (e instanceof LlmRequestError)
      return { ok: false, message: `${e.message}，请重试` };
    console.error("[content] 风险检查失败");
    return { ok: false, message: "风险检查失败，请稍后重试" };
  }
}

export type RenderCoverActionResult = {
  ok: boolean;
  message?: string;
  asset?: AssetDTO;
};

// 用模板渲染封面（F4）。模板渲染而非自由生图；产物存 Asset，可预览/下载。
// 不依赖 AI 生成：标题缺省回退选题，未配置模型密钥也能渲染封面。
export async function renderCoverAction(
  projectId: string,
  template: string,
  title?: string
): Promise<RenderCoverActionResult> {
  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "未登录，请重新登录" };

  try {
    const { asset } = await renderProjectCover(projectId, { template, title });
    return { ok: true, message: "封面已生成，可预览或下载 PNG", asset };
  } catch (e) {
    if (e instanceof UnauthorizedError)
      return { ok: false, message: "未登录，请重新登录" };
    if (e instanceof ContentNotFoundError)
      return { ok: false, message: "内容任务不存在或无权访问" };
    if (e instanceof InvalidTemplateError)
      return { ok: false, message: e.message };
    console.error("[cover] 封面渲染失败");
    return { ok: false, message: "封面渲染失败，请稍后重试" };
  }
}

export type ConfirmActionResult = {
  ok: boolean;
  message?: string;
  status?: ContentStatus;
  confirmation?: ConfirmationDTO;
  alreadyConfirmed?: boolean; // 当前版本此前已确认（幂等）
};

// 律师人工确认（F6，强制人工确认）。这是进入 confirmed 的唯一入口；
// AI 生成/风险检查绝不自动放行。确认当前最新版本，写审计 content.confirm。
export async function confirmAction(
  projectId: string,
  note?: string
): Promise<ConfirmActionResult> {
  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "未登录，请重新登录" };

  try {
    const { status, confirmation, alreadyConfirmed } = await confirmProject(
      projectId,
      { note }
    );
    return {
      ok: true,
      status,
      confirmation,
      alreadyConfirmed,
      message: alreadyConfirmed
        ? "当前版本已是已确认状态"
        : "已确认。对外发布前请再次核对内容（可打包导出 F7 / 发布回填 F8）",
    };
  } catch (e) {
    if (e instanceof UnauthorizedError)
      return { ok: false, message: "未登录，请重新登录" };
    if (e instanceof ContentNotFoundError)
      return { ok: false, message: "内容任务不存在或无权访问" };
    if (e instanceof ConfirmNoVersionError)
      return { ok: false, message: e.message };
    if (e instanceof InvalidTransitionError)
      return { ok: false, message: e.message };
    console.error("[content] 人工确认失败");
    return { ok: false, message: "确认失败，请稍后重试" };
  }
}

export type PublishActionResult = {
  ok: boolean;
  message?: string;
  status?: ContentStatus;
  publication?: PublicationDTO;
  alreadyPublished?: boolean; // 此前已 published（幂等回填）
  errors?: Record<string, string[]>;
};

// 律师发布回填（F8，获客归因轻量）。手动登记发布平台/链接/时间 + 咨询来源；状态置 published。
// 红线：published 只能由本动作进入（必须先人工确认）；第一期手动登记，不做自动发布。
export async function publishAction(
  projectId: string,
  payload: unknown
): Promise<PublishActionResult> {
  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "未登录，请重新登录" };

  try {
    const { status, publication, alreadyPublished } = await publishProject(
      projectId,
      payload
    );
    return {
      ok: true,
      status,
      publication,
      alreadyPublished,
      message: alreadyPublished
        ? "已更新发布回填记录"
        : "已回填发布信息。渠道码可用作来源参数，咨询来源可在此登记",
    };
  } catch (e) {
    if (e instanceof ZodError)
      return { ok: false, message: "请检查发布回填字段", errors: toFieldErrors(e) };
    if (e instanceof UnauthorizedError)
      return { ok: false, message: "未登录，请重新登录" };
    if (e instanceof ContentNotFoundError)
      return { ok: false, message: "内容任务不存在或无权访问" };
    if (e instanceof InvalidTransitionError)
      return { ok: false, message: e.message };
    console.error("[content] 发布回填失败");
    return { ok: false, message: "发布回填失败，请稍后重试" };
  }
}