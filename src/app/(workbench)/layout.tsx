import type { ReactNode } from "react";
import { Suspense } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/dal";
import { logoutAction } from "./actions";
import { Button } from "@/components/ui/button";

// 工作台外壳：静态部分预渲染，读取会话的用户名放在 <Suspense> 内流式渲染。
export default function WorkbenchLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-muted/20">
      <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-6">
            <Link href="/profile" className="font-semibold tracking-tight">
              LawyerGrow
            </Link>
            <nav className="flex items-center gap-4 text-sm">
              <Link
                href="/contents"
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                内容库
              </Link>
              <Link
                href="/contents/new"
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                新建内容
              </Link>
              <Link
                href="/profile"
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                律师档案
              </Link>
              <Link
                href="/usage"
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                用量
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <Suspense
              fallback={
                <span className="text-sm text-muted-foreground">…</span>
              }
            >
              <UserBadge />
            </Suspense>
            <form action={logoutAction}>
              <Button type="submit" variant="outline" size="sm">
                退出
              </Button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
    </div>
  );
}

async function UserBadge() {
  const user = await getCurrentUser();
  return (
    <span className="flex items-center gap-3 text-sm text-muted-foreground">
      {/* T13：平台运营才显示运营后台入口 */}
      {user.role === "operator" ? (
        <Link
          href="/admin"
          className="font-medium text-foreground transition-colors hover:text-primary"
        >
          运营后台
        </Link>
      ) : null}
      {user.name}
    </span>
  );
}