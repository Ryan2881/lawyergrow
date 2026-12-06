import { z } from "zod";

const emptyToUndefined = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

// 表达风格预设（也允许自定义文本）。
export const EXPRESSION_STYLE_PRESETS = [
  "专业严谨",
  "亲和通俗",
  "犀利观点",
  "故事化叙事",
] as const;

export const styleSchema = z.object({
  expressionStyle: z
    .string()
    .trim()
    .min(1, "请填写表达风格")
    .max(50, "表达风格过长"),
  commonStructures: z
    .array(z.string().trim().min(1).max(50))
    .max(20, "常用结构最多 20 条"),
  bannedWords: z
    .array(z.string().trim().min(1).max(50))
    .max(100, "禁用词最多 100 个"),
});

export const profileSchema = z.object({
  name: z.string().trim().min(2, "姓名至少 2 个字").max(50, "姓名过长"),
  firmName: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(100, "律所名称过长").optional()
  ),
  practiceAreas: z
    .array(z.string().trim().min(1).max(30))
    .max(20, "业务领域最多 20 个"),
  bio: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(2000, "简介最多 2000 字").optional()
  ),
  style: styleSchema,
});

export type StyleInput = z.infer<typeof styleSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;

// 律师风格的默认值（注册时写入）。
export const DEFAULT_STYLE: StyleInput = {
  expressionStyle: "专业严谨",
  commonStructures: [],
  bannedWords: [],
};