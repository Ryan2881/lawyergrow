import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/password";
import { loginSchema } from "@/lib/validation/auth";
import { writeAudit } from "@/lib/audit";
import { isOperatorEmail } from "@/lib/admin/operators";

// Auth.js v5：邮箱/手机号 + 密码登录，JWT 会话（Credentials 必须用 JWT）。
// 会话里携带 userId / tenantId / role，供租户隔离使用。
export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: process.env.AUTH_SECRET,
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: {
        identifier: { label: "邮箱或手机号", type: "text" },
        password: { label: "密码", type: "password" },
      },
      authorize: async (credentials) => {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const { identifier, password } = parsed.data;
        const user = await prisma.user.findFirst({
          where: {
            OR: [
              { email: identifier.toLowerCase() },
              { phone: identifier },
            ],
          },
        });
        if (!user) return null;

        const ok = await verifyPassword(password, user.passwordHash);
        if (!ok) return null;

        // T13：邮箱命中运营清单且尚未是 operator → 登录时自动提升（重新登录即生效）。
        let role = user.role;
        if (role !== "operator" && isOperatorEmail(user.email)) {
          await prisma.user.update({
            where: { id: user.id },
            data: { role: "operator" },
          });
          role = "operator";
          await writeAudit({
            tenantId: user.tenantId,
            userId: user.id,
            action: "user.promote_operator",
            target: user.id,
            detail: { role: "operator" },
          });
        }

        // 登录成功写审计（不记录密码/完整联系方式）。
        await writeAudit({
          tenantId: user.tenantId,
          userId: user.id,
          action: "user.login",
          target: user.id,
        });

        return {
          id: user.id,
          tenantId: user.tenantId,
          name: user.name,
          email: user.email,
          role,
        };
      },
    }),
  ],
  callbacks: {
    jwt: async ({ token, user }) => {
      if (user) {
        token.userId = user.id;
        token.tenantId = user.tenantId;
        token.role = user.role;
      }
      return token;
    },
    session: async ({ session, token }) => {
      if (session.user) {
        session.user.id = token.userId ?? "";
        session.user.tenantId = token.tenantId ?? "";
        session.user.role = token.role ?? "lawyer";
      }
      return session;
    },
  },
});