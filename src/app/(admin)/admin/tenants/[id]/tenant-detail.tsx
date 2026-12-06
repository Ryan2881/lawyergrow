"use client";

// T13 租户详情（简版）：查看本月用量 + 调整套餐/配额 + 用户列表。
// 调整走 updateTenantAction（服务端 requireOperator + zod + 审计）；成功后 router.refresh() 刷新用量。
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  SaveIcon,
  LoaderCircleIcon,
  AlertTriangleIcon,
  ArrowLeftIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ADMIN_PLAN_OPTIONS } from "@/lib/validation/admin";
import { DEFAULT_PLAN_QUOTAS } from "@/lib/usage/quota";
import type { AdminTenantDetail } from "@/lib/admin/serialize";
import { updateTenantAction } from "../../actions";

export function TenantDetail({ tenant }: { tenant: AdminTenantDetail }) {
  const router = useRouter();
  const [plan, setPlan] = useState(tenant.plan);
  const [cgOverride, setCgOverride] = useState(
    tenant.quota.content_generate !== undefined
      ? String(tenant.quota.content_generate)
      : ""
  );
  const [rrOverride, setRrOverride] = useState(
    tenant.quota.risk_review !== undefined
      ? String(tenant.quota.risk_review)
      : ""
  );
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});

  const defaults = DEFAULT_PLAN_QUOTAS[plan] ?? DEFAULT_PLAN_QUOTAS.trial;

  function handleSave() {
    setMessage(null);
    setErrors({});
    startTransition(async () => {
      const res = await updateTenantAction(tenant.id, {
        plan,
        quota: { content_generate: cgOverride, risk_review: rrOverride },
      });
      setOk(res.ok);
      setMessage(res.message ?? (res.ok ? "已保存" : "保存失败"));
      setErrors(res.errors ?? {});
      if (res.ok) router.refresh(); // 重新拉取服务端用量/生效配额
    });
  }

  const errorSummary = Object.values(errors).flat();
  const usage = tenant.usage;
  const reachedItems = usage.items.filter((i) => i.reached);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{tenant.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            创建于 {new Date(tenant.createdAt).toLocaleDateString("zh-CN")} ·
            内容 {tenant.contentCount} 篇 · 当前套餐：
            <Badge variant="secondary" className="ml-1">
              {tenant.planLabel}
            </Badge>
          </p>
        </div>
        <Link href="/admin">
          <Button type="button" variant="outline" size="sm">
            <ArrowLeftIcon className="size-3.5" />
            返回租户列表
          </Button>
        </Link>
      </div>

      {/* 本月用量（复用 F9 聚合，只读） */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            本月用量（{usage.periodLabel}）
          </CardTitle>
          <CardDescription>
            合计 AI 调用 {usage.totalCalls} 次 · tokens{" "}
            {usage.totalTokens.toLocaleString("zh-CN")}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {reachedItems.length ? (
            <p
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <AlertTriangleIcon className="size-4" />
              该租户本月{reachedItems.map((i) => `「${i.label}」`).join("、")}
              配额已用完，相关 AI 调用已被暂停。
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            {usage.items.map((item) => (
              <div
                key={item.type}
                className="rounded-lg border p-3 text-sm"
              >
                <p className="flex items-center justify-between font-medium">
                  {item.label}
                  {item.reached ? (
                    <Badge variant="destructive">已用完</Badge>
                  ) : item.nearLimit ? (
                    <Badge
                      variant="secondary"
                      className="bg-amber-500/15 text-amber-700 dark:text-amber-400"
                    >
                      接近上限
                    </Badge>
                  ) : null}
                </p>
                <p className="mt-1 text-muted-foreground tabular-nums">
                  {item.used} / {item.quota} 次 · 剩余 {item.remaining} 次
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={
                      item.reached
                        ? "h-full bg-destructive"
                        : item.nearLimit
                          ? "h-full bg-amber-500"
                          : "h-full bg-primary"
                    }
                    style={{ width: `${item.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 套餐/配额调整 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">套餐与配额</CardTitle>
          <CardDescription>
            配额覆盖留空 = 使用套餐默认值；0 = 停用该类 AI 调用。调整立即生效并写审计。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="tenantPlan">套餐</Label>
              <Select
                value={plan}
                onValueChange={(value) => {
                  if (typeof value === "string") setPlan(value);
                }}
              >
                <SelectTrigger id="tenantPlan" className="w-full">
                  <SelectValue placeholder="选择套餐" />
                </SelectTrigger>
                <SelectContent>
                  {ADMIN_PLAN_OPTIONS.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="cgOverride">内容生成月配额（覆盖）</Label>
              <Input
                id="cgOverride"
                inputMode="numeric"
                placeholder={`留空 = 默认 ${defaults.content_generate}`}
                value={cgOverride}
                onChange={(e) => setCgOverride(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="rrOverride">AI 复核月配额（覆盖）</Label>
              <Input
                id="rrOverride"
                inputMode="numeric"
                placeholder={`留空 = 默认 ${defaults.risk_review}`}
                value={rrOverride}
                onChange={(e) => setRrOverride(e.target.value)}
              />
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            当前生效配额：内容生成 {tenant.effectiveQuota.content_generate} 次/月 ·
            AI 复核 {tenant.effectiveQuota.risk_review} 次/月。
          </p>

          {errorSummary.length ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <ul className="list-disc pl-5">
                {errorSummary.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {message ? (
            <p
              role="status"
              className={
                ok
                  ? "text-sm text-emerald-600 dark:text-emerald-400"
                  : "text-sm text-destructive"
              }
            >
              {message}
            </p>
          ) : null}

          <Button
            type="button"
            onClick={handleSave}
            disabled={pending}
            className="w-fit"
          >
            {pending ? (
              <LoaderCircleIcon className="size-4 animate-spin" />
            ) : (
              <SaveIcon className="size-4" />
            )}
            保存套餐与配额
          </Button>
        </CardContent>
      </Card>

      {/* 用户列表（不含手机号/密码等敏感字段） */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">用户（{tenant.users.length}）</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-2 text-sm">
            {tenant.users.map((u) => (
              <li
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
              >
                <span>
                  {u.name}
                  <span className="ml-2 text-muted-foreground">
                    {u.email ?? "（手机号注册）"}
                  </span>
                </span>
                <Badge variant="outline">{u.role}</Badge>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        红线：运营后台只调整套餐/配额与查看用量，不读取律师内容正文、不代替律师确认/发布；
        每次调整写审计（admin.tenant.update，记新旧套餐与配额）。
      </p>
    </div>
  );
}