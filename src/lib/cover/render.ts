import "server-only";
// F4 封面渲染：satori（元素树→SVG，文字转路径）+ sharp（SVG→PNG）。
// 不用自由生图，保证文字准确、人物稳定（开发说明 §6.4）。原型本地渲染；生产可换境内渲染服务。
import satori from "satori";
import sharp from "sharp";
import { loadCoverFonts } from "./font";
import { COVER_WIDTH, COVER_HEIGHT, type CoverNode } from "./templates";

export async function renderCoverSvg(node: CoverNode): Promise<string> {
  const fonts = await loadCoverFonts();
  return satori(node as unknown as Parameters<typeof satori>[0], {
    width: COVER_WIDTH,
    height: COVER_HEIGHT,
    fonts,
  });
}

export async function renderCoverPng(node: CoverNode): Promise<Buffer> {
  const svg = await renderCoverSvg(node);
  // SVG 固有尺寸即 1080×1440，sharp 默认 density 72 按 1:1 栅格化。
  return sharp(Buffer.from(svg)).png().toBuffer();
}