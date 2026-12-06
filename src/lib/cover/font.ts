import "server-only";
// F4 封面字体加载。satori 需要字体二进制把文字转成路径（SVG 自包含，sharp 栅格化不依赖系统字体）。
// 使用 Noto Sans SC 可变字体（OFL 开源，glyf 轮廓，satori 可解析）。
// 说明：satori 不对可变字体做 weight 插值，默认实例为常规字重；标题的视觉层级靠字号/颜色/色块实现。
// 如需真正粗体，可放置静态 glyf 粗体 NotoSansSC-Bold.ttf（注意：CFF 轮廓的 .otf 不被 satori 支持）。
// 字体目录可用 COVER_FONT_DIR 覆盖（生产可换境内存储/路径）。
import fs from "node:fs/promises";
import path from "node:path";

export type SatoriFont = {
  name: string;
  data: Buffer;
  weight: 400 | 700;
  style: "normal";
};

let cached: SatoriFont[] | null = null;

export async function loadCoverFonts(): Promise<SatoriFont[]> {
  if (cached) return cached;
  const dir =
    process.env.COVER_FONT_DIR ||
    path.join(process.cwd(), "src", "lib", "cover", "fonts");

  const regular = await fs.readFile(path.join(dir, "NotoSansSC-VF.ttf"));
  const fonts: SatoriFont[] = [
    { name: "Noto Sans SC", data: regular, weight: 400, style: "normal" },
  ];
  // 粗体可选（静态 glyf TTF）：缺失时标题回退常规字重，仍可正常渲染。
  try {
    const bold = await fs.readFile(path.join(dir, "NotoSansSC-Bold.ttf"));
    fonts.push({ name: "Noto Sans SC", data: bold, weight: 700, style: "normal" });
  } catch {
    // 无粗体文件：忽略，使用常规字重。
  }
  cached = fonts;
  return fonts;
}