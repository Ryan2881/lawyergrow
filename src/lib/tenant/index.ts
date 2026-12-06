import "server-only";
import { getSessionContext, type TenantContext } from "@/lib/auth/dal";

export class UnauthorizedError extends Error {
  constructor() {
    super("未登录或会话已过期");
    this.name = "UnauthorizedError";
  }
}

// 租户隔离统一入口：租户上下文只来自服务端会话，绝不信任客户端传入的 tenantId。
// 所有业务查询都必须先经过这里拿到 tenantId，再据此过滤。
export async function requireTenant(): Promise<TenantContext> {
  const ctx = await getSessionContext();
  if (!ctx) throw new UnauthorizedError();
  return ctx;
}

export type { TenantContext };