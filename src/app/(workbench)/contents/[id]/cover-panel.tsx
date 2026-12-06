"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import {
  ImageIcon,
  DownloadIcon,
  PaletteIcon,
  LoaderCircleIcon,
  CheckIcon,
  AlertTriangleIcon,
} from "lucide-react";
import { renderCoverAction } from "./actions";
import { COVER_TEMPLATES } from "@/lib/cover/templates";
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

type CoverLawyerInfo = {
  name: string;
  firmName: string;
  practiceAreas: string[];
  avatarUrl: string;
};

type Props = {
  projectId: string;
  title: string; // 实时封面标题（封面标题字段，缺省回退选题）
  lawyer: CoverLawyerInfo;
  initialAssets: AssetDTO[];
  disabled?: boolean;
  onAssetsChange?: (assets: AssetDTO[]) => void; // F7：渲染新封面后同步父组件（导出面板据此下载/计数）
};

// F4 模板封面面板：选模板 → 渲染 PNG → 预览/下载。
// 自动填充标题/姓名/业务领域/律所/职业照（来自档案）。模板渲染而非自由生图。
export function CoverPanel({
  projectId,
  title,
  lawyer,
  initialAssets,
  disabled,
  onAssetsChange,
}: Props) {
  const [selected, setSelected] = useState<string>(COVER_TEMPLATES[0].id);
  const [assets, setAssets] = useState<AssetDTO[]>(initialAssets);
  const [preview, setPreview] = useState<AssetDTO | null>(
    initialAssets[0] ?? null
  );
  const [pending, startRender] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const busy = pending || disabled;

  function handleRender() {
    setError(null);
    setMessage(null);
    startRender(async () => {
      const res = await renderCoverAction(projectId, selected, title);
      if (res.ok && res.asset) {
        const next = [res.asset, ...assets];
        setAssets(next);
        onAssetsChange?.(next);
        setPreview(res.asset);
        setMessage(res.message ?? "封面已生成");
      } else {
        setError(res.message ?? "封面渲染失败，请重试");
      }
    });
  }

  const usedTitle = title.trim() || "法律科普";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <PaletteIcon className="size-4" />
          模板封面（F4）
        </CardTitle>
        <CardDescription>
          选一套模板，自动填入封面标题、姓名、业务领域、律所与职业照，渲染成 PNG
          封面。用固定模板渲染（非 AI 生图），文字准确、人物稳定。
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* 自动填充信息提示 */}
        <div className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
          <p>
            将填入：标题「{usedTitle}」 · {lawyer.name || "（未填姓名）"}
            {lawyer.practiceAreas.length
              ? ` · ${lawyer.practiceAreas.slice(0, 3).join(" / ")}`
              : ""}
            {lawyer.firmName ? ` · ${lawyer.firmName}` : ""}
          </p>
          <p className="mt-1">
            {lawyer.avatarUrl
              ? "职业照：使用档案头像。"
              : "职业照：未上传，封面用姓名首字圆形占位（可在「律师档案」上传头像）。"}
          </p>
        </div>

        {/* 模板选择 */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {COVER_TEMPLATES.map((t) => {
            const active = t.id === selected;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelected(t.id)}
                disabled={busy}
                className={`flex flex-col gap-1.5 rounded-lg border p-3 text-left transition-colors ${
                  active
                    ? "border-primary ring-2 ring-primary/30"
                    : "border-border hover:border-primary/50"
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className="size-4 shrink-0 rounded-full"
                    style={{ backgroundColor: t.accent }}
                  />
                  <span className="text-sm font-medium">{t.name}</span>
                </span>
                <span className="text-xs text-muted-foreground">
                  {t.description}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={handleRender} disabled={busy}>
            {pending ? (
              <LoaderCircleIcon className="size-4 animate-spin" />
            ) : (
              <ImageIcon className="size-4" />
            )}
            {pending ? "渲染中…" : "渲染封面"}
          </Button>
          {message ? (
            <p
              role="status"
              className="flex items-center gap-1.5 text-sm text-green-600"
            >
              <CheckIcon className="size-4" />
              {message}
            </p>
          ) : null}
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <AlertTriangleIcon className="size-4 shrink-0" />
            {error}
          </div>
        ) : null}

        {/* 预览 + 下载 */}
        {preview ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <Image
              src={preview.url}
              alt="封面预览"
              width={280}
              height={373}
              className="rounded-lg border shadow-sm"
            />
            <div className="flex flex-col gap-2">
              <Badge variant="secondary" className="w-fit">
                {COVER_TEMPLATES.find((t) => t.id === preview.template)?.name ??
                  preview.template}
              </Badge>
              <p className="text-xs text-muted-foreground">
                1080 × 1440 PNG ·{" "}
                {new Date(preview.createdAt).toLocaleString("zh-CN")}
              </p>
              <a
                href={preview.url}
                download={`cover-${preview.template ?? "lawyergrow"}.png`}
                className="inline-flex w-fit items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                <DownloadIcon className="size-4" />
                下载 PNG
              </a>
              <p className="text-xs text-muted-foreground">
                下载后手动发布到目标平台；打包导出见下方「内容库导出（F7）」。
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            尚未渲染封面。选择模板后点击「渲染封面」。
          </p>
        )}

        {/* 历史封面缩略图 */}
        {assets.length > 1 ? (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-muted-foreground">
              历史封面（{assets.length}）
            </p>
            <div className="flex flex-wrap gap-2">
              {assets.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setPreview(a)}
                  className={`overflow-hidden rounded-md border ${
                    preview?.id === a.id
                      ? "border-primary ring-2 ring-primary/30"
                      : "border-border"
                  }`}
                  aria-label="查看此封面"
                >
                  <Image
                    src={a.url}
                    alt="历史封面"
                    width={60}
                    height={80}
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}