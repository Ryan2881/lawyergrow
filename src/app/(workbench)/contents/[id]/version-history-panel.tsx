"use client";

import { useState } from "react";
import {
  HistoryIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  RotateCcwIcon,
  CheckIcon,
} from "lucide-react";
import type { ContentVersionDTO } from "@/lib/content/serialize";
import type { ContentPackage } from "@/lib/validation/content-package";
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
  versions: ContentVersionDTO[];
  currentVersionId: string | null;
  confirmedVersionId: string | null;
  onLoadVersion: (payload: ContentPackage) => void; // 载入编辑器（保存时再成新版本）
  disabled?: boolean;
};

// 历史版本内容只读视图。
function VersionContent({ payload }: { payload: ContentPackage }) {
  return (
    <div className="flex flex-col gap-2.5 rounded-lg border bg-muted/30 p-3 text-sm">
      <div>
        <p className="text-xs font-medium text-muted-foreground">备选标题</p>
        <ul className="list-disc pl-5">
          {payload.titles.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      </div>
      <div>
        <p className="text-xs font-medium text-muted-foreground">图文正文</p>
        <p className="whitespace-pre-wrap">{payload.note.body}</p>
        {payload.note.tags.length ? (
          <p className="text-xs text-muted-foreground">
            标签：{payload.note.tags.join(" / ")}
          </p>
        ) : null}
      </div>
      <div>
        <p className="text-xs font-medium text-muted-foreground">口播脚本</p>
        <p className="whitespace-pre-wrap">钩子：{payload.video_script.hook}</p>
        <p className="whitespace-pre-wrap">正文：{payload.video_script.body}</p>
        <p className="whitespace-pre-wrap">结尾：{payload.video_script.ending}</p>
      </div>
      <div>
        <p className="text-xs font-medium text-muted-foreground">封面标题 / 摘要</p>
        <p>{payload.cover_title}</p>
        <p className="whitespace-pre-wrap text-muted-foreground">
          {payload.summary}
        </p>
      </div>
      {payload.risk_notes.length ? (
        <div>
          <p className="text-xs font-medium text-muted-foreground">需律师确认</p>
          <ul className="list-disc pl-5">
            {payload.risk_notes.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

// F6 版本历史面板：列出全部版本（最新在前），展开查看内容，或载入编辑器继续修改。
export function VersionHistoryPanel({
  versions,
  currentVersionId,
  confirmedVersionId,
  onLoadVersion,
  disabled,
}: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <HistoryIcon className="size-4" />
          版本历史（F6）
        </CardTitle>
        <CardDescription>
          {versions.length
            ? `共 ${versions.length} 个版本（最新在前）。点击展开查看内容，或载入编辑器继续修改（保存为新版本，不覆盖历史）。`
            : "每次 AI 生成或律师编辑都会保留一个版本，可在此查看历史版本内容。"}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {!versions.length ? (
          <p className="text-sm text-muted-foreground">尚未生成任何版本。</p>
        ) : (
          versions.map((v, i) => {
            const expanded = expandedId === v.id;
            const isCurrent = v.id === currentVersionId;
            const isConfirmed = v.id === confirmedVersionId;
            return (
              <div key={v.id} className="rounded-lg border">
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : v.id)}
                  aria-expanded={expanded}
                  className="flex w-full flex-wrap items-center gap-2 p-3 text-left"
                >
                  <span className="text-xs text-muted-foreground">
                    #{versions.length - i}
                  </span>
                  <span className="text-sm font-medium">
                    {v.isEdited ? "律师编辑" : "AI 生成"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(v.createdAt).toLocaleString("zh-CN")}
                  </span>
                  {isCurrent ? <Badge variant="secondary">当前</Badge> : null}
                  {isConfirmed ? (
                    <Badge variant="default" className="gap-1">
                      <CheckIcon className="size-3" />
                      已确认
                    </Badge>
                  ) : null}
                  <span className="ml-auto text-muted-foreground">
                    {expanded ? (
                      <ChevronUpIcon className="size-4" />
                    ) : (
                      <ChevronDownIcon className="size-4" />
                    )}
                  </span>
                </button>
                {expanded ? (
                  <div className="flex flex-col gap-3 border-t p-3">
                    <VersionContent payload={v.payload} />
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onLoadVersion(v.payload)}
                        disabled={disabled}
                      >
                        <RotateCcwIcon className="size-3.5" />
                        载入编辑器
                      </Button>
                      <span className="text-xs text-muted-foreground">
                        载入后修改并「保存为新版本」；不会覆盖历史版本。
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}