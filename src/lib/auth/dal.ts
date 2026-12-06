import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";

export type TenantContext = {
  userId: string;
  tenantId: string;
  role: string;
};

// 读取会话上下文（请求时）。在 Cache Components 下，调用它的组件必须位于 <Suspense> 边界内。
// 不重定向，返回 null 表示未登录——供 API 路由返回 401 使用。
export const getSessionContext = cache(
  async (): Promise<TenantContext | null> => {
    const session = await auth();
    const u = session?.user;
    if (!u?.id || !u.tenantId) return null;
    return { userId: u.id, tenantId: u.tenantId, role: u.role };
  }
);

// 页面/组件用：未登录直接跳转登录页。
export const verifySession = cache(async (): Promise<TenantContext> => {
  // 会话读取属于请求时数据：显式停止预渲染，避免 Auth.js 的 crypto 调用进入静态外壳。
  await connection();
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  return ctx;
});

// 当前登录用户（始终按 id + tenantId 双重过滤，杜绝跨租户读取）。
export const getCurrentUser = cache(async () => {
  const { userId, tenantId } = await verifySession();
  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId },
    select: {
      id: true,
      tenantId: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      createdAt: true,
    },
  });
  if (!user) redirect("/login");
  return user;
});