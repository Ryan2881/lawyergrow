import "server-only";
// T13 平台运营权限守卫。运营后台是**唯一允许跨租户读取**的入口，
// 因此每个服务函数/接口/页面都必须先经过这里：未登录 401/跳登录，非运营 403/跳工作台。
// 角色只来自服务端会话（JWT），客户端伪造无效。
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSessionContext } from "@/lib/auth/dal";
import { requireTenant, type TenantContext } from "@/lib/tenant";

export class OperatorForbiddenError extends Error {
  constructor() {
    super("需要平台运营权限");
    this.name = "OperatorForbiddenError";
  }
}

// API/服务用：未登录抛 UnauthorizedError，非运营抛 OperatorForbiddenError。
export async function requireOperator(): Promise<TenantContext> {
  const ctx = await requireTenant();
  if (ctx.role !== "operator") throw new OperatorForbiddenError();
  return ctx;
}

// 页面用：未登录跳 /login；已登录但非运营跳回工作台 /contents（不暴露后台存在）。
export const verifyOperator = cache(async (): Promise<TenantContext> => {
  await connection();
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  if (ctx.role !== "operator") redirect("/contents");
  return ctx;
});