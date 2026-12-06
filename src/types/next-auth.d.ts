import type { DefaultSession } from "@auth/core/types";

// 扩展 Auth.js 类型：会话中携带 userId / tenantId / role，用于租户隔离。
// next-auth 只是 re-export 这些接口，真正的声明在 @auth/core，故在此增强。
declare module "@auth/core/types" {
  interface Session {
    user: {
      id: string;
      tenantId: string;
      role: string;
    } & DefaultSession["user"];
  }

  interface User {
    tenantId?: string;
    role?: string;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    userId?: string;
    tenantId?: string;
    role?: string;
  }
}