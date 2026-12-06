"use client";

import { useState, useTransition } from "react";
import {
  Share2Icon,
  ClipboardCopyIcon,
  LinkIcon,
  LoaderCircleIcon,
  CheckIcon,
  AlertTriangleIcon,
  LockIcon,
  CircleCheckIcon,
} from "lucide-react";
import { publishAction } from "./actions";
import {
  canPublish,
  isContentStatus,
  STATUS_LABELS,
  type ContentStatus,
} from "@/lib/content/status";
import type { PublicationDTO } from "@/lib/content/serialize";
import { PUBLISH_PLATFORMS } from "@/lib/validation/publication";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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

type Props = {
  projectId: string;
  status: string; // 当前流水线状态
  channelCode: string; // 每篇唯一渠道码（F2 生成；F8 展示并用作来源参数）
  targetPlatform: string; // 内容目标平台（发布平台缺省值）
  initialPublication: PublicationDTO | null;
  disabled?: boolean;
  onPublished: (status: ContentStatus, publication: PublicationDTO) => void;
};

// 复制到剪贴板：优先 navigator.clipboard，降级 execCommand（与导出面板一致）。
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 继续走降级方案
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

// ISO → datetime-local 输入值（本地时区 YYYY-MM-DDTHH:mm）；空/非法返回 ""。
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return <p className="text-sm text-destructive">{messages[0]}</p>;
}

// F8 发布回填与获客归因面板：渠道码展示/复制 + 手动回填发布平台/链接/时间 + 咨询来源登记。
// 红线：published 只能由律师手动回填进入（必须先人工确认）；第一期手动登记，不做自动发布。
export function PublishPanel({
  projectId,
  status,
  channelCode,
  targetPlatform,
  initialPublication,
  disabled,
  onPublished,
}: Props) {
  const [publication, setPublication] = useState<PublicationDTO | null>(
    initialPublication,
  );
  const [platform, setPlatform] = useState<string>(
    initialPublication?.platform ?? targetPlatform,
  );
  const [url, setUrl] = useState(initialPublication?.url ?? "");
  const [publishedAt, setPublishedAt] = useState(
    toLocalInput(initialPublication?.publishedAt ?? null),
  );
  const [consultSource, setConsultSource] = useState(
    initialPublication?.consultSource ?? "",
  );
  const [pending, startPublish] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [copied, setCopied] = useState(false);

  const busy = pending || disabled;
  const publishable = isContentStatus(status) && canPublish(status);

  async function handleCopyChannel() {
    setError(null);
    const ok = await copyText(channelCode);
    if (ok) {
      setCopied(true);
    } else {
      setError("复制失败，请手动选择渠道码复制（浏览器可能限制了剪贴板权限）。");
    }
  }

  function handlePublish() {
    setError(null);
    setMessage(null);
    setFieldErrors({});
    startPublish(async () => {
      const res = await publishAction(projectId, {
        platform,
        url: url.trim(),
        publishedAt,
        consultSource: consultSource.trim(),
      });
      if (res.ok && res.publication && res.status) {
        setPublication(res.publication);
        onPublished(res.status, res.publication);
        setMessage(res.message ?? "已回填发布信息");
        // 表单同步到已保存记录（便于继续修改/再次回填）。
        setPlatform(res.publication.platform);
        setUrl(res.publication.url);
        setPublishedAt(toLocalInput(res.publication.publishedAt));
        setConsultSource(res.publication.consultSource);
      } else {
        setError(res.message ?? "发布回填失败，请重试");
        setFieldErrors(res.errors ?? {});
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Share2Icon className="size-4" />
          发布回填与获客归因（F8）
        </CardTitle>
        <CardDescription>
          律师手动把已发布内容的平台/链接/时间回填，并登记咨询来源，追踪哪篇内容带来了咨询。第一期手动登记，不做自动发布。
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* 渠道码展示 + 复制（每篇唯一，用作来源参数） */}
        <div className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-3">
          <p className="text-xs font-medium text-muted-foreground">
            渠道码（每篇唯一）
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-medium">{channelCode}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyChannel}
              disabled={busy}
            >
              {copied ? (
                <CheckIcon className="size-3.5" />
              ) : (
                <ClipboardCopyIcon className="size-3.5" />
              )}
              {copied ? "已复制" : "复制渠道码"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            发布时把渠道码用作来源参数（如链接加 ?from={channelCode}
            ），客户咨询时登记来源，即可归因到本篇内容。
          </p>
        </div>

        {/* 已回填记录摘要 */}
        {publication ? (
          <div className="flex flex-col gap-1.5 rounded-lg border border-green-300 bg-green-50 p-3 text-sm text-green-800 dark:border-green-700/50 dark:bg-green-950/30 dark:text-green-200">
            <p className="flex items-center gap-1.5 font-medium">
              <CircleCheckIcon className="size-4" /> 已回填发布信息
            </p>
            <p className="text-xs opacity-90">
              发布平台：{publication.platformLabel}
              {publication.publishedAt
                ? ` · 发布时间：${new Date(
                    publication.publishedAt,
                  ).toLocaleString("zh-CN")}`
                : ""}
            </p>
            {publication.url ? (
              <p className="flex items-center gap-1.5 text-xs opacity-90">
                <LinkIcon className="size-3.5 shrink-0" />
                <a
                  href={publication.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-all underline-offset-4 hover:underline"
                >
                  {publication.url}
                </a>
              </p>
            ) : null}
            {publication.consultSource ? (
              <p className="text-xs opacity-90">
                咨询来源：{publication.consultSource}
              </p>
            ) : null}
          </div>
        ) : null}

        {/* 回填表单 */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="publishPlatform">发布平台</Label>
            <Select
              value={platform}
              onValueChange={(value) => {
                if (typeof value === "string") setPlatform(value);
              }}
            >
              <SelectTrigger id="publishPlatform" className="w-full">
                <SelectValue placeholder="选择发布平台" />
              </SelectTrigger>
              <SelectContent>
                {PUBLISH_PLATFORMS.map((p) => (
                  <SelectItem key={p.value} value={p.value}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError messages={fieldErrors.platform} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="publishedAt">发布时间（选填）</Label>
            <Input
              id="publishedAt"
              type="datetime-local"
              value={publishedAt}
              onChange={(e) => setPublishedAt(e.target.value)}
              disabled={busy}
            />
            <FieldError messages={fieldErrors.publishedAt} />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="publishUrl">发布链接（选填）</Label>
          <Input
            id="publishUrl"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…（粘贴已发布内容的链接）"
            disabled={busy}
          />
          <FieldError messages={fieldErrors.url} />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="consultSource">咨询来源登记（选填，手动）</Label>
          <Textarea
            id="consultSource"
            rows={2}
            value={consultSource}
            onChange={(e) => setConsultSource(e.target.value)}
            placeholder="例如：小红书私信 3 条、微信添加 2 人（请勿填写真实当事人隐私）"
            disabled={busy}
          />
          <FieldError messages={fieldErrors.consultSource} />
        </div>

        {/* 回填操作 */}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            onClick={handlePublish}
            disabled={busy || !publishable}
            size="lg"
          >
            {pending ? (
              <LoaderCircleIcon className="size-4 animate-spin" />
            ) : (
              <Share2Icon className="size-4" />
            )}
            {pending
              ? "回填中…"
              : publication
                ? "更新发布回填"
                : "回填发布信息"}
          </Button>
          {isContentStatus(status) ? (
            <Badge variant="secondary">{STATUS_LABELS[status]}</Badge>
          ) : null}
          {!publishable ? (
            <span className="text-xs text-muted-foreground">
              请先在上方「人工确认（F6）」确认当前版本，再回填发布。
            </span>
          ) : null}
        </div>

        <div className="flex gap-2.5 rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
          <LockIcon className="mt-0.5 size-4 shrink-0" />
          <p>
            红线：只有律师手动回填才会进入「已发布」；AI 生成/风险检查/导出都不会自动发布。必须先人工确认才能回填；重复回填幂等更新。第一期手动登记发布与咨询来源，自动发布与
            H5 自动归因属后续功能。
          </p>
        </div>

        {message ? (
          <p
            role="status"
            className="flex items-center gap-1.5 text-sm text-green-600"
          >
            <CheckIcon className="size-4" />
            {message}
          </p>
        ) : null}
        {error ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <AlertTriangleIcon className="size-4 shrink-0" />
            {error}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}