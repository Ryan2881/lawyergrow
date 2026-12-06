import "server-only";
import { randomBytes } from "node:crypto";

// 生成唯一渠道码。F2 仅负责生成并随内容任务保存；
// 渠道码的归因展示、发布链接/来源回填属于 F8，本期不做。
// 形如 lg_xxxxxxxx（8 位 base64url 随机串），碰撞由服务层重试兜底。
export function generateChannelCode(): string {
  return `lg_${randomBytes(6).toString("base64url")}`;
}