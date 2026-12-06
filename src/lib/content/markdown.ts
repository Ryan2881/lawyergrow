// F7 导出 Markdown 构建（纯函数，无服务端依赖，客户端「复制 Markdown」与服务端「打包导出」共用）。
// 把开发说明 §6.1 结构化内容包渲染为一份可手动发布的 Markdown 文档；封面图以相对路径引用
// （与导出 zip 内 covers/cover-N.png 命名一致）。不掺入任何客户隐私原文之外的加工。
import type { ContentPackage } from "@/lib/validation/content-package";

export type MarkdownMeta = {
  topic: string;
  platformLabel: string;
  goal: string;
  channelCode: string;
  exportedAt?: string; // ISO 时间（服务端导出时注入；客户端复制可缺省）
  lawyerName?: string;
  firmName?: string;
};

// zip 内封面文件命名（0 起序号 → covers/cover-1.png …）。客户端/服务端共用，保证 Markdown 引用一致。
export function coverZipName(index: number): string {
  return `covers/cover-${index + 1}.png`;
}

function section(title: string, body: string): string {
  return `## ${title}\n\n${body}\n`;
}

// 生成导出 Markdown。coverCount 为本项目封面数量（按最新在前排序，与 zip 内命名一致）。
export function buildContentMarkdown(
  pkg: ContentPackage,
  meta: MarkdownMeta,
  coverCount: number
): string {
  const lines: string[] = [];
  lines.push(`# ${meta.topic}`, "");

  const info = [`平台：${meta.platformLabel}`, `目标：${meta.goal}`, `渠道码：${meta.channelCode}`];
  if (meta.lawyerName) info.push(`律师：${meta.lawyerName}`);
  if (meta.firmName) info.push(`律所：${meta.firmName}`);
  lines.push(`> ${info.join(" ｜ ")}`);
  if (meta.exportedAt) lines.push(`> 导出时间：${meta.exportedAt}`);
  lines.push(
    "> 本内容已经律师人工确认后导出，供手动发布使用；不构成法律意见，发布前请再次核对当地法规与裁判口径。",
    ""
  );

  lines.push(section("备选标题", pkg.titles.map((t, i) => `${i + 1}. ${t}`).join("\n")));

  const tags = pkg.note.tags.map((t) => `#${t}`).join(" ");
  lines.push(
    section("图文正文（小红书 / 公众号）", `${pkg.note.body}\n\n**话题标签**：${tags}`)
  );

  lines.push(
    section(
      "口播脚本（视频号）",
      `**开头钩子**：${pkg.video_script.hook}\n\n**正文**：\n${pkg.video_script.body}\n\n**结尾引导**：${pkg.video_script.ending}`
    )
  );

  lines.push(section("封面标题", pkg.cover_title));
  lines.push(section("摘要", pkg.summary));

  lines.push(
    section(
      "需律师确认的表述",
      pkg.risk_notes.length
        ? pkg.risk_notes.map((r) => `- ${r}`).join("\n")
        : "（模型未自报需确认项；仍请律师人工把关）"
    )
  );

  if (coverCount > 0) {
    const imgs = Array.from({ length: coverCount }, (_, i) => `![封面${i + 1}](${coverZipName(i)})`).join("\n");
    lines.push(section("封面图", imgs));
  } else {
    lines.push(
      section("封面图", "（本项目尚未渲染封面，可在详情页「封面模板（F4）」渲染后再导出。）")
    );
  }

  return lines.join("\n");
}

// 复制「图文」用：正文 + 话题标签（#话题# 形式，便于粘贴到小红书/公众号）。
export function buildNoteText(pkg: ContentPackage): string {
  const tags = pkg.note.tags.map((t) => `#${t}#`).join(" ");
  return `${pkg.note.body}\n\n${tags}`.trim();
}

// 复制「口播」用：钩子 + 正文 + 结尾。
export function buildScriptText(pkg: ContentPackage): string {
  return `【开头钩子】${pkg.video_script.hook}\n\n${pkg.video_script.body}\n\n【结尾引导】${pkg.video_script.ending}`;
}