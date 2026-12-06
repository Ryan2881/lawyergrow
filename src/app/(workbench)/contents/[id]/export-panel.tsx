"use client";

import { useState, useTransition } from "react";
import {
  ClipboardCopyIcon,
  FileTextIcon,
  MicIcon,
  PackageIcon,
  DownloadIcon,
  LoaderCircleIcon,
  CheckIcon,
  AlertTriangleIcon,
  LockIcon,
} from "lucide-react";
import {
  buildNoteText,
  buildScriptText,
  buildContentMarkdown,
  type MarkdownMeta,
} from "@/lib/content/markdown";
import {
  canExport,
  isContentStatus,
  STATUS_LABELS,
  type ContentStatus,
} from "@/lib/content/status";
import type { ContentPackage } from "@/lib/validation/content-package";
import type { AssetDTO } from "@/lib/cover/serialize";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  payload: ContentPackage | null; // 当前最新版本内容包（复制用；无版本则不可复制/导出）
  meta: MarkdownMeta; // 选题/平台/目标/渠道码/署名（客户端复制 Markdown 用）
  covers: AssetDTO[]; // 本项目封面（下载 + 计入 zip）
  disabled?: boolean;
  onExported: (status: ContentStatus) => void; // 首次导出 confirmed→exported 后同步父组件状态
};

// 复制到剪贴板：优先 navigator.clipboard（localhost 为安全上下文），降级 execCommand。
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

// 从 Content-Disposition 解析下载文件名，缺省回退渠道码。
function parseFilename(disposition: string | null, channelCode: string): string {
  const m = disposition?.match(/filename="?([^";]+)"?/i);
  return m?.[1] ?? `lawyergrow-${channelCode}.zip`;
}

// F7 导出面板：一键复制文案（图文/口播/Markdown）+ 下载封面 + 打包导出 zip（Markdown + 封面）。
// 红线：打包导出必须先人工确认（confirmed）；未确认禁用并提示。第一期手动发布，不做自动发布（F8）。
export function ExportPanel({
  projectId,
  status,
  payload,
  meta,
  covers,
  disabled,
  onExported,
}: Props) {
  const [pending, startExport] = useTransition();
  const [copying, setCopying] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const busy = pending || disabled;
  const hasVersion = Boolean(payload);
  const exportable = hasVersion && isContentStatus(status) && canExport(status);

  async function handleCopy(kind: "note" | "script" | "markdown") {
    if (!payload) return;
    setError(null);
    setMessage(null);
    setCopying(kind);
    const text =
      kind === "note"
        ? buildNoteText(payload)
        : kind === "script"
          ? buildScriptText(payload)
          : buildContentMarkdown(payload, meta, covers.length);
    const ok = await copyText(text);
    setCopying(null);
    if (ok) {
      setMessage(
        kind === "note"
          ? "已复制图文正文 + 话题标签"
          : kind === "script"
            ? "已复制口播脚本"
            : "已复制完整 Markdown",
      );
    } else {
      setError("复制失败，请手动选择文本复制（浏览器可能限制了剪贴板权限）。");
    }
  }

  function handleExport() {
    setError(null);
    setMessage(null);
    startExport(async () => {
      try {
        const res = await fetch(`/api/contents/${projectId}/export`, {
          method: "GET",
        });
        if (!res.ok) {
          let msg = "导出失败，请稍后重试";
          try {
            const data = (await res.json()) as { error?: string };
            if (data?.error) msg = data.error;
          } catch {
            // 非 JSON 错误体：用默认提示
          }
          setError(msg);
          return;
        }
        const blob = await res.blob();
        const filename = parseFilename(
          res.headers.get("Content-Disposition"),
          meta.channelCode,
        );
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);

        const next = res.headers.get("X-Content-Status");
        if (next && isContentStatus(next)) onExported(next);
        setMessage(`已导出内容包 ${filename}（Markdown + ${covers.length} 张封面）`);
      } catch {
        setError("导出失败，请检查网络后重试");
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <PackageIcon className="size-4" />
          内容库导出（F7）
        </CardTitle>
        <CardDescription>
          一键复制文案、下载封面，或打包导出 Markdown + 封面图（zip）。导出供律师手动发布到目标平台；本期不做自动发布。
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* 复制文案 */}
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted-foreground">复制文案</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleCopy("note")}
              disabled={busy || !hasVersion || copying !== null}
            >
              {copying === "note" ? (
                <LoaderCircleIcon className="size-3.5 animate-spin" />
              ) : (
                <ClipboardCopyIcon className="size-3.5" />
              )}
              复制图文
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleCopy("script")}
              disabled={busy || !hasVersion || copying !== null}
            >
              {copying === "script" ? (
                <LoaderCircleIcon className="size-3.5 animate-spin" />
              ) : (
                <MicIcon className="size-3.5" />
              )}
              复制口播
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleCopy("markdown")}
              disabled={busy || !hasVersion || copying !== null}
            >
              {copying === "markdown" ? (
                <LoaderCircleIcon className="size-3.5 animate-spin" />
              ) : (
                <FileTextIcon className="size-3.5" />
              )}
              复制 Markdown
            </Button>
            {!hasVersion ? (
              <span className="text-xs text-muted-foreground">
                请先生成内容，再复制。
              </span>
            ) : null}
          </div>
        </div>

        {/* 下载封面 */}
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted-foreground">
            下载封面（{covers.length}）
          </p>
          {covers.length ? (
            <div className="flex flex-wrap gap-2">
              {covers.map((c, i) => (
                <a
                  key={c.id}
                  href={c.url}
                  download={`cover-${i + 1}.png`}
                  className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium hover:border-primary/50 hover:bg-muted/40"
                >
                  <DownloadIcon className="size-3.5" />
                  封面 {i + 1}
                </a>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              尚未渲染封面，可在上方「模板封面（F4）」渲染后再导出。
            </p>
          )}
        </div>

        {/* 打包导出 */}
        <div className="flex flex-col gap-2 border-t pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              onClick={handleExport}
              disabled={busy || !exportable}
              size="lg"
            >
              {pending ? (
                <LoaderCircleIcon className="size-4 animate-spin" />
              ) : (
                <PackageIcon className="size-4" />
              )}
              {pending ? "打包中…" : "打包导出（Markdown + 封面）"}
            </Button>
            {isContentStatus(status) ? (
              <Badge variant="secondary">{STATUS_LABELS[status]}</Badge>
            ) : null}
            {!hasVersion ? (
              <span className="text-xs text-muted-foreground">
                请先生成内容，再导出。
              </span>
            ) : !exportable ? (
              <span className="text-xs text-muted-foreground">
                请先在上方「人工确认（F6）」确认当前版本，再导出。
              </span>
            ) : null}
          </div>
          <div className="flex gap-2.5 rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
            <LockIcon className="mt-0.5 size-4 shrink-0" />
            <p>
              红线：对外内容必须先经律师人工确认才能导出。首次导出后状态置「已导出」并记审计；重复导出幂等。导出包内封面以
              covers/cover-N.png 命名，与 Markdown 引用一致。发布到平台由律师手动完成，回填发布链接/来源见下方「发布回填（F8）」（自动发布属后续）。
            </p>
          </div>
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