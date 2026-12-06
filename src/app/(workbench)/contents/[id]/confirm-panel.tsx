"use client";

import { useState, useTransition } from "react";
import {
  ShieldCheckIcon,
  LockIcon,
  CircleCheckIcon,
  CheckIcon,
  AlertTriangleIcon,
  LoaderCircleIcon,
} from "lucide-react";
import { confirmAction } from "./actions";
import {
  PIPELINE_ORDER,
  STATUS_LABELS,
  canConfirm,
  isContentStatus,
  statusIndex,
  type ContentStatus,
} from "@/lib/content/status";
import type { ConfirmationDTO } from "@/lib/content/serialize";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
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
  hasVersion: boolean;
  currentVersionId: string | null;
  confirmation: ConfirmationDTO | null;
  lawyerName: string; // 确认人展示名（原型每租户一位律师，即当前用户）
  disabled?: boolean;
  onConfirmed: (status: ContentStatus, confirmation: ConfirmationDTO) => void;
};

// F6 人工确认面板：状态进度 + 强制人工确认。
// 红线：只有律师点「确认内容」才进入 confirmed；确认针对当前最新版本，编辑/重新生成后失效。
export function ConfirmPanel({
  projectId,
  status,
  hasVersion,
  currentVersionId,
  confirmation,
  lawyerName,
  disabled,
  onConfirmed,
}: Props) {
  const [note, setNote] = useState("");
  const [pending, startConfirm] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const busy = pending || disabled;
  const confirmedForCurrent = Boolean(
    confirmation && currentVersionId && confirmation.versionId === currentVersionId
  );
  const stale = Boolean(
    confirmation && currentVersionId && confirmation.versionId !== currentVersionId
  );
  const confirmable = hasVersion && isContentStatus(status) && canConfirm(status);
  const activeIndex = statusIndex(status);

  function handleConfirm() {
    setError(null);
    setMessage(null);
    startConfirm(async () => {
      const res = await confirmAction(projectId, note.trim() || undefined);
      if (res.ok && res.confirmation && res.status) {
        onConfirmed(res.status, res.confirmation);
        setMessage(res.message ?? "已确认");
        setNote("");
      } else {
        setError(res.message ?? "确认失败，请重试");
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheckIcon className="size-4 text-green-600" />
          人工确认（F6）
        </CardTitle>
        <CardDescription>
          AI 只起草，对外内容必须律师确认。状态流转：草稿 → 已生成 → 待审核 → 已确认 →
          已导出/已发布。未经律师确认不能进入「已确认/已发布」。
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* 状态进度条 */}
        <ol className="flex flex-wrap items-center gap-1.5">
          {PIPELINE_ORDER.map((s, i) => {
            const done = activeIndex >= 0 && i < activeIndex;
            const active = i === activeIndex;
            return (
              <li key={s} className="flex items-center gap-1.5">
                <span
                  className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs ${
                    active
                      ? "border-primary bg-primary/10 font-medium text-primary"
                      : done
                        ? "border-green-300 bg-green-50 text-green-700 dark:border-green-700/50 dark:bg-green-950/30 dark:text-green-300"
                        : "border-border text-muted-foreground"
                  }`}
                >
                  {done ? <CheckIcon className="size-3" /> : null}
                  {STATUS_LABELS[s]}
                </span>
                {i < PIPELINE_ORDER.length - 1 ? (
                  <span className="text-xs text-muted-foreground">→</span>
                ) : null}
              </li>
            );
          })}
        </ol>

        {/* 红线提示 */}
        <div className="flex gap-2.5 rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
          <LockIcon className="mt-0.5 size-4 shrink-0" />
          <p>
            强制人工确认：只有律师点击「确认内容」才会进入已确认；AI
            生成与风险检查都不会自动放行。确认针对当前最新版本，编辑/重新生成后需重新确认。打包导出见下方「内容库导出（F7）」；发布回填与获客归因见下方「发布回填（F8）」。
          </p>
        </div>

        {/* 已确认（针对当前版本） */}
        {confirmedForCurrent && confirmation ? (
          <div className="flex flex-col gap-1.5 rounded-lg border border-green-300 bg-green-50 p-3 text-sm text-green-800 dark:border-green-700/50 dark:bg-green-950/30 dark:text-green-200">
            <p className="flex items-center gap-1.5 font-medium">
              <CircleCheckIcon className="size-4" /> 当前版本已确认
            </p>
            <p className="text-xs opacity-90">
              确认人：{lawyerName || "当前律师"} · 时间：
              {new Date(confirmation.confirmedAt).toLocaleString("zh-CN")}
            </p>
            {confirmation.note ? (
              <p className="text-xs opacity-90">备注：{confirmation.note}</p>
            ) : null}
          </div>
        ) : null}

        {/* 旧确认失效（内容已更新） */}
        {stale ? (
          <div className="flex gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
            <p>
              内容已更新（产生新版本），此前的确认已失效，请重新审核并确认当前版本。
            </p>
          </div>
        ) : null}

        {/* 确认操作（未确认当前版本时显示） */}
        {!confirmedForCurrent ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="confirmNote">审核备注（选填，律师本人可见）</Label>
              <Textarea
                id="confirmNote"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="例如：已核对当地裁判口径，可对外发布"
                disabled={busy}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                onClick={handleConfirm}
                disabled={busy || !confirmable}
                size="lg"
              >
                {pending ? (
                  <LoaderCircleIcon className="size-4 animate-spin" />
                ) : (
                  <ShieldCheckIcon className="size-4" />
                )}
                {pending ? "确认中…" : "确认内容"}
              </Button>
              {!hasVersion ? (
                <span className="text-xs text-muted-foreground">
                  请先生成内容，再确认。
                </span>
              ) : !confirmable ? (
                <span className="text-xs text-muted-foreground">
                  当前状态不可确认。
                </span>
              ) : null}
            </div>
          </div>
        ) : null}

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