import { z } from "zod";

// 空字符串视为“未填写”，便于邮箱/手机号二选一。
const emptyToUndefined = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, "姓名至少 2 个字").max(50, "姓名过长"),
    email: z.preprocess(
      emptyToUndefined,
      z.email("请输入有效的邮箱地址").optional()
    ),
    phone: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .regex(/^1[3-9]\d{9}$/, "请输入有效的中国大陆手机号")
        .optional()
    ),
    // bcrypt 最多处理 72 字节，这里限制长度避免静默截断。
    password: z
      .string()
      .min(8, "密码至少 8 位")
      .max(72, "密码过长（最多 72 位）"),
    firmName: z.preprocess(
      emptyToUndefined,
      z.string().trim().max(100, "律所名称过长").optional()
    ),
  })
  .refine((d) => Boolean(d.email) || Boolean(d.phone), {
    message: "请至少填写邮箱或手机号中的一项",
    path: ["email"],
  });

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, "请输入邮箱或手机号"),
  password: z.string().min(1, "请输入密码"),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

// 把用户输入的“逗号/顿号/分号/换行”分隔文本拆成去重数组。
export function splitList(input: string): string[] {
  const parts = input
    .split(/[,，、;；\n\r]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set(parts));
}