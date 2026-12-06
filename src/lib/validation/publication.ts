import { z } from "zod";
import { PLATFORMS, platformLabel } from "./content";

// F8 发布回填的目标平台：复用内容平台（小红书/公众号/视频号口播）+「其他」（律师可能发在别处）。
export const PUBLISH_PLATFORMS = [
  ...PLATFORMS,
  { value: "other", label: "其他" },
] as const;

const PUBLISH_PLATFORM_VALUES = [
  "xiaohongshu",
  "wechat",
  "shipinhao",
  "other",
] as const;

export type PublishPlatformValue = (typeof PUBLISH_PLATFORM_VALUES)[number];

// 发布平台值 → 中文标签（other → 其他；其余复用内容平台标签）。
export function publishPlatformLabel(value: string): string {
  if (value === "other") return "其他";
  return platformLabel(value);
}

// 空字符串视为“未填写”。
const emptyToUndefined = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

// F8 发布回填输入（开发说明 §9 POST /api/contents/:id/publish）。
// platform 必填；url/publishedAt/consultSource 选填（手动登记，先做轻量）。
// publishedAt 接受 datetime-local 字符串（如 2026-11-28T10:30），coerce 为 Date；非法日期 → 校验失败。
export const publishSchema = z.object({
  platform: z.enum(PUBLISH_PLATFORM_VALUES, { error: "请选择发布平台" }),
  url: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(2000, "发布链接最多 2000 字").optional()
  ),
  publishedAt: z.preprocess(
    emptyToUndefined,
    z.coerce.date({ error: "发布时间格式不正确" }).optional()
  ),
  consultSource: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(500, "咨询来源登记最多 500 字").optional()
  ),
});

export type PublishInput = z.infer<typeof publishSchema>;