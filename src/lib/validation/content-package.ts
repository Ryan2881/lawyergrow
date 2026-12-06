import { z } from "zod";

// F3 结构化输出校验（严格按开发说明 6.1）。模型必须返回此 JSON，后端用 zod 校验字段与长度。
// PRD F3：3–5 个标题、图文正文 + 话题标签、口播脚本（钩子/正文/结尾）、封面标题、摘要。
// risk_notes：模型自报“需律师确认的表述”（完整两层风险检查属 F5，本期仅透传 + 禁用词扫描）。
export const contentPackageSchema = z.object({
  titles: z
    .array(z.string().trim().min(1, "标题不能为空").max(100, "标题最多 100 字"))
    .min(3, "至少 3 个标题")
    .max(5, "最多 5 个标题"),
  note: z.object({
    body: z.string().trim().min(1, "图文正文不能为空").max(8000, "图文正文最多 8000 字"),
    tags: z
      .array(z.string().trim().min(1, "标签不能为空").max(30, "标签最多 30 字"))
      .min(1, "至少 1 个话题标签")
      .max(15, "最多 15 个标签"),
  }),
  video_script: z.object({
    hook: z.string().trim().min(1, "开头钩子不能为空").max(300, "开头钩子最多 300 字"),
    body: z.string().trim().min(1, "口播正文不能为空").max(8000, "口播正文最多 8000 字"),
    ending: z.string().trim().min(1, "结尾引导不能为空").max(300, "结尾引导最多 300 字"),
  }),
  cover_title: z.string().trim().min(1, "封面标题不能为空").max(50, "封面标题最多 50 字"),
  summary: z.string().trim().min(1, "摘要不能为空").max(500, "摘要最多 500 字"),
  risk_notes: z
    .array(z.string().trim().min(1).max(300, "风险提示最多 300 字"))
    .max(20, "风险提示最多 20 条")
    .default([]),
});

export type ContentPackage = z.infer<typeof contentPackageSchema>;

// 从模型文本中稳健提取 JSON：直接解析 -> 去代码围栏 -> 截取首个 { 到末个 }。
export function extractJson(text: string): unknown {
  const trimmed = (text ?? "").trim();
  if (!trimmed) throw new Error("模型返回为空");
  try {
    return JSON.parse(trimmed);
  } catch {
    // 继续尝试其他形式
  }
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) {
    try {
      return JSON.parse(fence[1].trim());
    } catch {
      // 继续
    }
  }
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      // 继续
    }
  }
  throw new Error("模型未返回有效 JSON（6.1 结构）");
}

// 解析 + 校验。不合格抛 zod 错误，由流水线决定重试或报错。
export function parseContentPackage(text: string): ContentPackage {
  return contentPackageSchema.parse(extractJson(text));
}

// 禁用词扫描（确定性）：检查生成结果各字段是否含律师配置的禁用词。
// 这是 F3“禁用词生效”的兜底提示（不阻断），完整风险检查属 F5。只返回词与字段，不返回全文。
export type BannedWordHit = { word: string; field: string };

export function scanBannedWords(
  pkg: ContentPackage,
  bannedWords: string[]
): BannedWordHit[] {
  const words = (bannedWords ?? []).map((w) => w.trim()).filter(Boolean);
  if (words.length === 0) return [];
  const fields: { field: string; text: string }[] = [
    ...pkg.titles.map((t, i) => ({ field: `titles[${i}]`, text: t })),
    { field: "note.body", text: pkg.note.body },
    ...pkg.note.tags.map((t, i) => ({ field: `note.tags[${i}]`, text: t })),
    { field: "video_script.hook", text: pkg.video_script.hook },
    { field: "video_script.body", text: pkg.video_script.body },
    { field: "video_script.ending", text: pkg.video_script.ending },
    { field: "cover_title", text: pkg.cover_title },
    { field: "summary", text: pkg.summary },
  ];
  const hits: BannedWordHit[] = [];
  for (const { field, text } of fields) {
    for (const w of words) {
      if (text.includes(w)) hits.push({ word: w, field });
    }
  }
  return hits;
}