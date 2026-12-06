"use server";

import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { registerSchema, loginSchema } from "@/lib/validation/auth";
import { toFieldErrors } from "@/lib/validation/errors";
import { registerUser, AccountExistsError } from "@/lib/auth/service";

export type AuthFormState = {
  ok?: boolean;
  message?: string;
  errors?: Record<string, string[]>;
};

// 注册：创建租户 + 用户 + 空档案，成功后自动登录并跳转工作台。
export async function registerAction(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    password: formData.get("password"),
    firmName: formData.get("firmName"),
  });
  if (!parsed.success) {
    return { errors: toFieldErrors(parsed.error) };
  }

  let account: Awaited<ReturnType<typeof registerUser>>;
  try {
    account = await registerUser(parsed.data);
  } catch (e) {
    if (e instanceof AccountExistsError) {
      return { message: e.message };
    }
    console.error("[register] 注册失败");
    return { message: "注册失败，请稍后重试" };
  }

  try {
    await signIn("credentials", {
      identifier: account.email ?? account.phone ?? "",
      password: parsed.data.password,
      redirectTo: "/profile",
    });
  } catch (e) {
    if (e instanceof AuthError) {
      return { message: "注册成功，但自动登录失败，请前往登录页手动登录" };
    }
    throw e; // 成功时 signIn 抛出重定向，需向上传递
  }
  return { ok: true };
}

// 登录：邮箱/手机号 + 密码。
export async function loginAction(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const parsed = loginSchema.safeParse({
    identifier: formData.get("identifier"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { errors: toFieldErrors(parsed.error) };
  }

  try {
    await signIn("credentials", {
      identifier: parsed.data.identifier,
      password: parsed.data.password,
      redirectTo: "/profile",
    });
  } catch (e) {
    if (e instanceof AuthError) {
      return { message: "邮箱/手机号或密码不正确" };
    }
    throw e; // 成功时 signIn 抛出重定向，需向上传递
  }
  return { ok: true };
}