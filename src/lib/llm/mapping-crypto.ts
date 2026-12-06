import "server-only";
// T5 脱敏映射的“加密存本地”能力（开发说明第 10 节）。
// 映射表含敏感原文，若某一步需要把它持久化（如后续 F6 保存脱敏版本），
// 必须先用本模块加密；密钥仅来自服务端环境变量，绝不写前端/日志/仓库。
// 说明：T5 网关的实时调用全程在内存中持有映射、用后即弃，并不落库；
// 本模块提供 seal/open 以便需要持久化时安全使用，并可在测试路由中验证加解密往返。

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import type { DesensitizeMapping } from "./desensitize";

// 32 字节密钥：优先 DESENSITIZE_KEY，否则回退 AUTH_SECRET（开发环境开箱可用）。
// 用 SHA-256 派生定长密钥，避免直接依赖外部密钥长度。
function getKey(): Buffer {
  const secret = process.env.DESENSITIZE_KEY || process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error(
      "缺少 DESENSITIZE_KEY 或 AUTH_SECRET，无法加密脱敏映射（请在服务端环境变量配置）"
    );
  }
  return createHash("sha256").update(secret, "utf8").digest();
}

export type SealedMapping = {
  v: 1;
  alg: "aes-256-gcm";
  iv: string; // base64
  tag: string; // base64（GCM 认证标签，防篡改）
  data: string; // base64（密文）
};

// 加密映射表 -> 可安全落库/传输的密文对象（不含明文原文）。
export function sealMapping(mapping: DesensitizeMapping): SealedMapping {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const plaintext = Buffer.from(JSON.stringify(mapping), "utf8");
  const enc = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 1,
    alg: "aes-256-gcm",
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    data: enc.toString("base64"),
  };
}

// 解密密文对象 -> 映射表。密钥/标签不匹配会抛错（GCM 认证失败）。
export function openMapping(sealed: SealedMapping): DesensitizeMapping {
  if (sealed.alg !== "aes-256-gcm" || sealed.v !== 1) {
    throw new Error("不支持的脱敏映射密文格式");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    getKey(),
    Buffer.from(sealed.iv, "base64")
  );
  decipher.setAuthTag(Buffer.from(sealed.tag, "base64"));
  const dec = Buffer.concat([
    decipher.update(Buffer.from(sealed.data, "base64")),
    decipher.final(),
  ]);
  return JSON.parse(dec.toString("utf8")) as DesensitizeMapping;
}