"use client";

// F9 用量看板（T12 简版）：展示本月用量/配额 + 达配额提示。
// 只读展示；配额编辑属 T13 运营后台。刷新用 router.refresh() 重新拉取服务端数据。
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  GaugeIcon,
  RefreshCwIcon,
  AlertTriangleIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { UsageSummary } from "@/lib/usage/quota";

export function UsageDashboard({ usage }: { usage: UsageSummary }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const reachedItems = usage.items.filter((i) => i.reached);
  const nearItems = usage.items.filter((i) => i.nearLimit);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            <GaugeIcon className="size-5" />
            用量与配额
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {usage.periodLabel}（按自然月统计，每月 1 日重置） · 当前套餐：
            <Badge variant="secondary" className="ml-1">
              {usage.planLabel}
            </Badge>
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => startTransition(() => router.refresh())}
        >
          <RefreshCwIcon
            className={pending ? "size-3.5 animate-spin" : "size-3.5"}
          />
          刷新
        </Button>
      </div>

      {/* 达配额提示（验收：超额提示）。reached 优先于 nearLimit 展示。 */}
      {reachedItems.length ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          <p className="flex items-center gap-2 font-medium">
            <AlertTriangleIcon className="size-4" />
            本月配额已用完
          </p>
          <ul className="mt-2 list-disc pl-5">
            {reachedItems.map((i) => (
              <li key={i.type}>
                「{i.label}」已用 {i.used}/{i.quota} 次，该类 AI 调用已暂停。
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs opacity-90">
            可联系平台运营调整套餐配额（运营后台上线后可自助），或等待下月自动重置。
          </p>
        </div>
      ) : nearItems.length ? (
        <div
          role="alert"
          className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-700 dark:text-amber-400"
        >
          <p className="flex items-center gap-2 font-medium">
            <AlertTriangleIcon className="size-4" />
            接近配额上限
          </p>
          <p className="mt-1">
            {nearItems
              .map((i) => `「${i.label}」已用 ${i.used}/${i.quota} 次（${i.percent}%）`)
              .join("；")}
            。请留意用量，避免影响生成。
          </p>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {usage.items.map((item) => (
          <Card key={item.type}>
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-base">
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
                ) : (
                  <Badge variant="secondary">正常</Badge>
                )}
              </CardTitle>
              <CardDescription>
                按模型调用次数计（一次生成若触发格式纠正重试计 2 次）。
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <p className="text-2xl font-semibold tabular-nums">
                {item.used}
                <span className="text-sm font-normal text-muted-foreground">
                  {" "}
                  / {item.quota} 次
                </span>
              </p>
              <div
                className="h-2 w-full overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-valuenow={item.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${item.label}用量进度`}
              >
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
              <p className="text-xs text-muted-foreground">
                {item.reached
                  ? "本月剩余 0 次"
                  : `本月剩余 ${item.remaining} 次`}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">本月合计</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-6 text-sm">
          <p>
            AI 调用总次数：
            <span className="font-semibold tabular-nums">{usage.totalCalls}</span>
          </p>
          <p>
            消耗 tokens：
            <span className="font-semibold tabular-nums">
              {usage.totalTokens.toLocaleString("zh-CN")}
            </span>
          </p>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        说明：用量按租户隔离统计；接待咨询/客户跟进的计量属后续阶段。套餐与配额由平台运营设置（T13
        运营后台），本期仅展示与提示。
        <Link
          href="/contents"
          className="ml-1 underline underline-offset-4 hover:text-foreground"
        >
          返回内容库
        </Link>
      </p>
    </div>
  );
}