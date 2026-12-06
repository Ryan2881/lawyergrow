import "server-only";
import bcrypt from "bcryptjs";

// 密码哈希只在服务端处理；绝不把明文或哈希返回给前端、写进日志。
const SALT_ROUNDS = 10;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export async function verifyPassword(
  plain: string,
  hash: string
): Promise<boolean> {
  if (!hash) return false;
  return bcrypt.compare(plain, hash);
}