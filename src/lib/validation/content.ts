import { z } from "zod";

// 目标平台（开发说明第 5 节：xiaohongshu / wechat / shipinhao）。
export const PLATFORMS = [
  { value: "xiaohongshu", label: "小红书" },
  { value: "wechat", label: "公众号" },
  { value: "shipinhao", label: "视频号口播" },
] as const;

// 内容目标（PRD F2：科普 / 获客 / 观点）。
export const GOALS = [
  { value: "科普", label: "科普" },
  { value: "获客", label: "获客" },
  { value: "观点", label: "观点" },
] as const;

export type PlatformValue = (typeof PLATFORMS)[number]["value"];
export type GoalValue = (typeof GOALS)[number]["value"];

const PLATFORM_VALUES = ["xiaohongshu", "wechat", "shipinhao"] as const;
const GOAL_VALUES = ["科普", "获客", "观点"] as const;

// 空字符串视为“未填写”。
const emptyToUndefined = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

export const contentSchema = z.object({
  topic: z
    .string()
    .trim()
    .min(2, "选题至少 2 个字")
    .max(200, "选题最多 200 字"),
  inputText: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(20000, "输入素材最多 20000 字").optional()
  ),
  platform: z.enum(PLATFORM_VALUES, { error: "请选择目标平台" }),
  goal: z.enum(GOAL_VALUES, { error: "请选择内容目标" }),
});

export type ContentInput = z.infer<typeof contentSchema>;

// 平台值 → 中文标签（用于回显）。
export function platformLabel(value: string): string {
  return PLATFORMS.find((p) => p.value === value)?.label ?? value;
}