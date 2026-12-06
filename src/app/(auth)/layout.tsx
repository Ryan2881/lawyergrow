import type { ReactNode } from "react";
import Link from "next/link";

// 认证页共享布局：静态外壳，不读取会话。
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-muted/30 px-4 py-10">
      <Link href="/" className="mb-6 text-lg font-semibold tracking-tight">
        LawyerGrow
      </Link>
      <div className="w-full max-w-sm">{children}</div>
      <p className="mt-6 max-w-sm text-center text-xs text-muted-foreground">
        原型阶段请使用测试或脱敏数据，勿录入真实当事人信息。
      </p>
    </div>
  );
}