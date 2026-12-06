"use client";

import { useState, useTransition, useMemo, type FormEvent } from "react";
import Link from "next/link";
import { AlertTriangleIcon, CheckIcon, PlusIcon, SparklesIcon } from "lucide-react";
import { createContentAction } from "../actions";
import { PLATFORMS, GOALS } from "@/lib/validation/content";
import { detectPrivacyInParts, type PrivacyHit } from "@/lib/risk/privacy";
import { statusLabel, type ContentProjectDTO } from "@/lib/content/serialize";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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

type Result = {
  ok?: boolean;
  message?: string;
  errors?: Record<string, string[]>;
};

// 隐私提示横幅：只展示类别/数量/建议，不回显原始敏感文本。
function PrivacyNotice({ hits }: { hits: PrivacyHit[] }) {
  if (!hits.length) return null;
  return (
    <div
      role="alert"
      className="flex gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200"
    >
      <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
      <div className="flex flex-col gap-1.5">
        <p className="font-medium">
          检测到疑似客户隐私，建议脱敏后再保存（提示不会阻止创建）：
        </p>
        <ul className="flex flex-col gap-1">
          {hits.map((h) => (
            <li key={h.type}>
              <span className="font-medium">{h.label}</span>
              {h.count > 1 ? ` ×${h.count}` : ""}：{h.suggestion}
            </li>
          ))}
        </ul>
        <p className="text-xs opacity-80">
          对外发布前请务必脱敏；完整风险检查将在 F5 提供。
        </p>
      </div>
    </div>
  );
}

export function ContentCreateForm() {
  const [topic, setTopic] = useState("");
  const [inputText, setInputText] = useState("");
  const [platform, setPlatform] = useState<string>(PLATFORMS[0].value);
  const [goal, setGoal] = useState<string>(GOALS[0].value);

  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<Result>({});
  const [saved, setSaved] = useState<ContentProjectDTO | null>(null);
  const [savedPrivacy, setSavedPrivacy] = useState<PrivacyHit[]>([]);
  const errors = result.errors ?? {};

  // 实时隐私提示（与服务端同一规则）。
  const privacy = useMemo(
    () => detectPrivacyInParts(topic, inputText),
    [topic, inputText]
  );

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const fd = new FormData();
    fd.set("topic", topic);
    fd.set("inputText", inputText);
    fd.set("platform", platform);
    fd.set("goal", goal);

    startTransition(async () => {
      const res = await createContentAction(fd);
      setResult(res);
      if (res.ok && res.project) {
        setSaved(res.project);
        setSavedPrivacy(res.privacy ?? []);
      }
    });
  }

  function resetForm() {
    setTopic("");
    setInputText("");
    setPlatform(PLATFORMS[0].value);
    setGoal(GOALS[0].value);
    setResult({});
    setSaved(null);
    setSavedPrivacy([]);
  }

  // 创建成功：回显已保存的草稿（证明输入素材已落库）。
  if (saved) {
    return (
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckIcon className="size-5 text-green-600" />
              内容任务已创建并保存为草稿
            </CardTitle>
            <CardDescription>
              {result.message ?? "已保存为草稿。点击下方“去生成内容”调用 AI 生成（F3）。"}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground">选题</dt>
                <dd className="text-sm font-medium">{saved.topic}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground">状态</dt>
                <dd>
                  <Badge variant="secondary">{statusLabel(saved.status)}</Badge>
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground">目标平台</dt>
                <dd className="text-sm">{saved.platformLabel}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground">内容目标</dt>
                <dd className="text-sm">{saved.goal}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground">渠道码</dt>
                <dd className="font-mono text-sm">{saved.channelCode}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground">创建时间</dt>
                <dd className="text-sm">
                  {new Date(saved.createdAt).toLocaleString("zh-CN")}
                </dd>
              </div>
            </dl>

            {saved.inputText ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs text-muted-foreground">
                  已保存的输入素材
                </span>
                <div className="max-h-60 overflow-y-auto rounded-lg border bg-muted/30 p-3 text-sm whitespace-pre-wrap">
                  {saved.inputText}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                未填写输入素材（仅保存了选题）。
              </p>
            )}

            <PrivacyNotice hits={savedPrivacy} />

            <p className="text-xs text-muted-foreground">
              AI 文案生成（F3）已接入，点击“去生成内容”进入。内容库与导出（F7）、风险检查（F5）、审核与发布（F6）将在后续功能中提供。
            </p>
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/contents/${saved.id}`}
            className={buttonVariants({ size: "lg" })}
          >
            <SparklesIcon className="size-4" />
            去生成内容（F3）
          </Link>
          <Button type="button" variant="outline" onClick={resetForm} size="lg">
            <PlusIcon className="size-4" />
            新建下一篇
          </Button>
        </div>
      </div>
    );
  }

  // 创建表单。
  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>内容素材</CardTitle>
          <CardDescription>
            输入一个选题，或粘贴文章 / 观点 / 脱敏后的客户常见问题。请勿填写真实当事人姓名、手机号、身份证号、案号等隐私。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="topic">选题</Label>
            <Input
              id="topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="例如：离婚时房产怎么分？"
              aria-invalid={Boolean(errors.topic)}
              required
            />
            {errors.topic && (
              <p className="text-sm text-destructive">{errors.topic[0]}</p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="inputText">输入素材（可选）</Label>
            <Textarea
              id="inputText"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              rows={8}
              placeholder="粘贴文章、专业观点，或脱敏后的客户常见问题……"
              aria-invalid={Boolean(errors.inputText)}
            />
            {errors.inputText && (
              <p className="text-sm text-destructive">{errors.inputText[0]}</p>
            )}
          </div>

          <PrivacyNotice hits={privacy} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>平台与目标</CardTitle>
          <CardDescription>
            选择内容要发布的平台与写作目标，后续 AI 生成会据此调整风格。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="platform">目标平台</Label>
              <Select
                value={platform}
                onValueChange={(value) => {
                  if (typeof value === "string") setPlatform(value);
                }}
              >
                <SelectTrigger id="platform" className="w-full">
                  <SelectValue placeholder="选择平台" />
                </SelectTrigger>
                <SelectContent>
                  {PLATFORMS.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.platform && (
                <p className="text-sm text-destructive">{errors.platform[0]}</p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="goal">内容目标</Label>
              <Select
                value={goal}
                onValueChange={(value) => {
                  if (typeof value === "string") setGoal(value);
                }}
              >
                <SelectTrigger id="goal" className="w-full">
                  <SelectValue placeholder="选择目标" />
                </SelectTrigger>
                <SelectContent>
                  {GOALS.map((g) => (
                    <SelectItem key={g.value} value={g.value}>
                      {g.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.goal && (
                <p className="text-sm text-destructive">{errors.goal[0]}</p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending} size="lg">
          {pending ? "创建中…" : "创建内容任务"}
        </Button>
        {result.message && !result.ok && (
          <p role="status" className="text-sm text-destructive">
            {result.message}
          </p>
        )}
      </div>
    </form>
  );
}