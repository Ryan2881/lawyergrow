import type { ReactNode } from "react";
import { Suspense } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/dal";

// T13 运营后台外壳（简版）：仅平台运营可进入（页面内 verifyOperator 守卫）。
// 与律师工作台分开的路由组，避免律师看到后台导航。
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-muted/20">
      <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-6">
            <Link href="/admin" className="font-semibold tracking-tight">
              LawyerGrow · 运营后台
            </Link>
            <nav className="flex items-center gap-4 text-sm">
              <Link
                href="/admin"
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                租户管理
              </Link>
              <Link
                href="/contents"
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                返回工作台
              </Link>
            </nav>
          </div>
          <Suspense
            fallback={<span className="text-sm text-muted-foreground">…</span>}
          >
            <OperatorBadge />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
    </div>
  );
}

async function OperatorBadge() {
  const user = await getCurrentUser();
  return (
    <span className="text-sm text-muted-foreground">
      {user.name}（平台运营）
    </span>
  );
}