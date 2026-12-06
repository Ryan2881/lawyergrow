"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  PlusIcon,
  SearchIcon,
  CheckIcon,
  LoaderCircleIcon,
  XIcon,
  FileTextIcon,
} from "lucide-react";
import {
  CONTENT_STATUSES,
  STATUS_LABELS,
  isPostConfirm,
  isContentStatus,
  type ContentStatus,
} from "@/lib/content/status";
import type { ContentListItemDTO } from "@/lib/content/serialize";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

type Props = {
  contents: ContentListItemDTO[];
  total: number;
  status: ContentStatus | null; // 当前状态筛选（null=全部）
  q: string; // 当前搜索词
  limit: number;
};

// 构建列表 URL（状态/搜索写入 searchParams，由服务端按租户重新查询）。
function buildUrl(status: string | null, q: string): string {
  const params = new URLSearchParams();
  if (status && status !== "all") params.set("status", status);
  if (q.trim()) params.set("q", q.trim());
  const qs = params.toString();
  return qs ? `/contents?${qs}` : "/contents";
}

// F7 内容库：状态筛选 + 选题搜索 + 列表（点击进入详情）。第一期手动发布，不做自动发布。
export function ContentLibrary({ contents, total, status, q, limit }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState(q);
  // 导航完成后服务端 q 变化时同步搜索框（渲染期调整 state，避免 effect 级联渲染）。
  const [lastQ, setLastQ] = useState(q);
  if (q !== lastQ) {
    setLastQ(q);
    setSearch(q);
  }

  const activeStatus = status ?? "all";
  const filtered = activeStatus !== "all" || q.trim() !== "";

  function go(nextStatus: string | null, nextQ: string) {
    startTransition(() => {
      router.push(buildUrl(nextStatus, nextQ), { scroll: false });
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight">内容库</h1>
          <p className="text-sm text-muted-foreground">
            按状态筛选、按选题搜索本律所的内容任务。点击进入详情可生成、审核、确认与导出。
          </p>
        </div>
        <Link
          href="/contents/new"
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          <PlusIcon className="size-4" />
          新建内容
        </Link>
      </div>

      {/* 搜索 */}
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          go(activeStatus, search);
        }}
      >
        <div className="relative min-w-56 flex-1">
          <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="按选题搜索…"
            aria-label="按选题搜索"
            className="pl-8"
          />
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? (
            <LoaderCircleIcon className="size-4 animate-spin" />
          ) : (
            <SearchIcon className="size-4" />
          )}
          搜索
        </Button>
        {filtered ? (
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setSearch("");
              go(null, "");
            }}
          >
            <XIcon className="size-4" />
            清除筛选
          </Button>
        ) : null}
      </form>

      {/* 状态筛选 */}
      <div className="flex flex-wrap items-center gap-1.5">
        <FilterTab
          label="全部"
          active={activeStatus === "all"}
          disabled={pending}
          onClick={() => go(null, search)}
        />
        {CONTENT_STATUSES.map((s) => (
          <FilterTab
            key={s}
            label={STATUS_LABELS[s]}
            active={activeStatus === s}
            disabled={pending}
            onClick={() => go(s, search)}
          />
        ))}
      </div>

      {/* 计数 */}
      <p className="text-xs text-muted-foreground">
        共 {total} 篇
        {total > limit ? `（显示最近 ${limit} 篇）` : ""}
        {pending ? " · 加载中…" : ""}
      </p>

      {/* 列表 */}
      {contents.length ? (
        <div className="flex flex-col gap-3">
          {contents.map((c) => (
            <Link
              key={c.id}
              href={`/contents/${c.id}`}
              className="block rounded-lg border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-muted/30"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="truncate font-medium">{c.topic}</span>
                  <span className="text-xs text-muted-foreground">
                    {c.platformLabel} · 目标：{c.goal} · 渠道码{" "}
                    <span className="font-mono">{c.channelCode}</span>
                  </span>
                </div>
                <Badge
                  variant={
                    isContentStatus(c.status) && isPostConfirm(c.status)
                      ? "default"
                      : "secondary"
                  }
                  className="shrink-0"
                >
                  {c.statusLabel}
                </Badge>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <FileTextIcon className="size-3.5" />
                  版本 {c.versionCount}
                </span>
                <span>封面 {c.coverCount}</span>
                {c.confirmed ? (
                  <span className="flex items-center gap-1 text-green-600">
                    <CheckIcon className="size-3.5" />
                    已确认
                  </span>
                ) : null}
                <span>
                  更新于 {new Date(c.updatedAt).toLocaleString("zh-CN")}
                </span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
          <p className="text-sm text-muted-foreground">
            {filtered
              ? "没有符合筛选条件的内容任务。"
              : "还没有内容任务，先新建一篇吧。"}
          </p>
          {filtered ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch("");
                go(null, "");
              }}
            >
              清除筛选
            </Button>
          ) : (
            <Link
              href="/contents/new"
              className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              <PlusIcon className="size-4" />
              新建内容
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

function FilterTab({
  label,
  active,
  disabled,
  onClick,
}: {
  label: string;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-60 ${
        active
          ? "border-primary bg-primary/10 font-medium text-primary"
          : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );
}