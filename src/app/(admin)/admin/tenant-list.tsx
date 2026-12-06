"use client";

// T13 租户列表（简版）：查看租户 + 进入详情调整套餐/配额。
import Link from "next/link";
import { UsersIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { AdminTenantListItem } from "@/lib/admin/serialize";

export function TenantList({ tenants }: { tenants: AdminTenantListItem[] }) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
          <UsersIcon className="size-5" />
          租户管理
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          共 {tenants.length} 个租户 · 本月用量按自然月统计 ·
          点击「管理」调整套餐与配额（每次调整写审计）。
        </p>
      </div>

      {tenants.length === 0 ? (
        <p className="text-sm text-muted-foreground">暂无租户。</p>
      ) : (
        <div className="flex flex-col gap-3">
          {tenants.map((t) => (
            <Card key={t.id}>
              <CardHeader className="pb-3">
                <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                  {t.name}
                  <Badge variant="secondary">{t.planLabel}</Badge>
                </CardTitle>
                <CardDescription>
                  创建于 {new Date(t.createdAt).toLocaleDateString("zh-CN")}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
                  <span>
                    用户{" "}
                    <span className="font-semibold text-foreground tabular-nums">
                      {t.userCount}
                    </span>
                  </span>
                  <span>
                    内容{" "}
                    <span className="font-semibold text-foreground tabular-nums">
                      {t.contentCount}
                    </span>
                  </span>
                  <span>
                    本月生成{" "}
                    <span className="font-semibold text-foreground tabular-nums">
                      {t.monthGenerate}
                    </span>
                  </span>
                  <span>
                    本月复核{" "}
                    <span className="font-semibold text-foreground tabular-nums">
                      {t.monthRiskReview}
                    </span>
                  </span>
                </div>
                <Link href={`/admin/tenants/${t.id}`}>
                  <Button type="button" variant="outline" size="sm">
                    管理
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        说明：运营后台仅管理租户套餐/配额与查看用量，不读取律师内容正文；接待/跟进用量属后续阶段。
      </p>
    </div>
  );
}