"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  SparklesIcon,
  RefreshCwIcon,
  SaveIcon,
  LoaderCircleIcon,
  AlertTriangleIcon,
  CheckIcon,
  PlusIcon,
  GaugeIcon,
} from "lucide-react";
import {
  generateContentAction,
  saveVersionAction,
  riskCheckAction,
  type GenerateActionResult,
} from "./actions";
import {
  scanBannedWords,
  type ContentPackage,
} from "@/lib/validation/content-package";
import {
  scanRules,
  countByFieldPrefix,
} from "@/lib/risk/rules";
import { detectPrivacyInParts } from "@/lib/risk/privacy";
import type { ReviewDTO } from "@/lib/risk/serialize";
import type { AssetDTO } from "@/lib/cover/serialize";
import {
  statusLabel,
  type ContentProjectDTO,
  type ContentVersionDTO,
  type ConfirmationDTO,
  type PublicationDTO,
} from "@/lib/content/serialize";
import type { ContentStatus } from "@/lib/content/status";
import { RiskPanel } from "./risk-panel";
import { CoverPanel } from "./cover-panel";
import { ConfirmPanel } from "./confirm-panel";
import { ExportPanel } from "./export-panel";
import { PublishPanel } from "./publish-panel";
import { VersionHistoryPanel } from "./version-history-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type Props = {
  project: ContentProjectDTO;
  initialVersion: ContentVersionDTO | null;
  bannedWords: string[];
  initialReview: ReviewDTO | null;
  initialConfirmation: ConfirmationDTO | null;
  initialVersions: ContentVersionDTO[];
  coverLawyer: {
    name: string;
    firmName: string;
    practiceAreas: string[];
    avatarUrl: string;
  };
  initialAssets: AssetDTO[];
  initialPublication: PublicationDTO | null;
};

// 可编辑模型：把 6.1 内容包摊平为表单字段（标签/风险提示用文本编辑，保存时再切分）。
type EditModel = {
  titles: string[];
  noteBody: string;
  tagsText: string;
  hook: string;
  videoBody: string;
  ending: string;
  coverTitle: string;
  summary: string;
  riskNotesText: string;
};

function toEditModel(p: ContentPackage): EditModel {
  return {
    titles: [...p.titles],
    noteBody: p.note.body,
    tagsText: p.note.tags.join("，"),
    hook: p.video_script.hook,
    videoBody: p.video_script.body,
    ending: p.video_script.ending,
    coverTitle: p.cover_title,
    summary: p.summary,
    riskNotesText: p.risk_notes.join("\n"),
  };
}

function splitList(s: string): string[] {
  return s
    .split(/[,，、#\s]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}
function splitLines(s: string): string[] {
  return s
    .split(/\n+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

// 由编辑模型重建内容包（保存时提交；服务端再做 zod 权威校验）。
function toPayload(m: EditModel): ContentPackage {
  return {
    titles: m.titles.map((t) => t.trim()).filter(Boolean),
    note: { body: m.noteBody.trim(), tags: splitList(m.tagsText) },
    video_script: {
      hook: m.hook.trim(),
      body: m.videoBody.trim(),
      ending: m.ending.trim(),
    },
    cover_title: m.coverTitle.trim(),
    summary: m.summary.trim(),
    risk_notes: splitLines(m.riskNotesText),
  };
}

// 禁用词提示横幅（确定性扫描，与服务端同一函数）。只展示词与字段定位，不阻断。
function BannedNotice({
  hits,
}: {
  hits: { word: string; field: string }[];
}) {
  if (!hits.length) return null;
  return (
    <div
      role="alert"
      className="flex gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200"
    >
      <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
      <div className="flex flex-col gap-1.5">
        <p className="font-medium">
          检测到律师配置的禁用词（提示不阻断，请修改后再对外发布）：
        </p>
        <ul className="flex flex-col gap-1">
          {hits.map((h, i) => (
            <li key={`${h.word}-${h.field}-${i}`}>
              <span className="font-medium">{h.word}</span>
              <span className="opacity-80">（位置：{h.field}）</span>
            </li>
          ))}
        </ul>
        <p className="text-xs opacity-80">
          完整两层风险检查（承诺结果词 / 隐私 / 绝对化宣传 + AI 复核）见下方“风险检查（F5）”。
        </p>
      </div>
    </div>
  );
}

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return <p className="text-sm text-destructive">{messages[0]}</p>;
}

export function ContentDetail({ project, initialVersion, bannedWords, initialReview, initialConfirmation, initialVersions, coverLawyer, initialAssets, initialPublication }: Props) {
  const [version, setVersion] = useState<ContentVersionDTO | null>(
    initialVersion
  );
  const [model, setModel] = useState<EditModel | null>(
    initialVersion ? toEditModel(initialVersion.payload) : null
  );
  const [review, setReview] = useState<ReviewDTO | null>(initialReview);
  // F6：流水线状态 / 人工确认记录 / 版本历史（均由服务端权威初始化，动作后就地更新）。
  const [status, setStatus] = useState<string>(project.status);
  const [confirmation, setConfirmation] = useState<ConfirmationDTO | null>(
    initialConfirmation
  );
  const [versions, setVersions] = useState<ContentVersionDTO[]>(initialVersions);
  // F7：封面列表提升到父组件，CoverPanel 渲染新封面后同步，ExportPanel 据此下载/计入 Markdown 引用。
  const [assets, setAssets] = useState<AssetDTO[]>(initialAssets);

  const [genPending, startGen] = useTransition();
  const [savePending, startSave] = useTransition();
  const [riskPending, startRisk] = useTransition();
  const [genError, setGenError] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false); // F9：配额用完给「用量」页入口
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveOk, setSaveOk] = useState(false);
  const [saveErrors, setSaveErrors] = useState<Record<string, string[]>>({});
  const [riskError, setRiskError] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ model: string; tokens: number | null } | null>(
    null
  );

  const busy = genPending || savePending || riskPending;

  // 实时禁用词扫描（编辑时即时反馈）。
  const liveHits = useMemo(
    () => (model ? scanBannedWords(toPayload(model), bannedWords) : []),
    [model, bannedWords]
  );

  // F5 规则层实时扫描（编辑时即时高亮，与服务端同一函数）。
  const liveRuleRisks = useMemo(
    () => (model ? scanRules(toPayload(model)) : []),
    [model]
  );
  // 输入素材隐私提示（PRD F5）。
  const inputPrivacy = useMemo(
    () => detectPrivacyInParts(project.topic, project.inputText),
    [project.topic, project.inputText]
  );
  // AI 复核层结果来自已保存检查（随版本）。
  const aiRisks = useMemo(
    () => (review ? review.risks.filter((r) => r.source === "ai") : []),
    [review]
  );
  const fieldCount = (prefix: string) =>
    countByFieldPrefix(liveRuleRisks, prefix);

  function handleGenerate() {
    setGenError(null);
    setNotConfigured(false);
    setQuotaExceeded(false);
    setSaveMessage(null);
    startGen(async () => {
      const res: GenerateActionResult = await generateContentAction(project.id);
      if (res.ok && res.version) {
        const newVersion = res.version;
        setVersion(newVersion);
        setModel(toEditModel(newVersion.payload));
        setSaveErrors({});
        setReview(null); // 新版本尚未检查
        // F6：新版本使旧确认失效，状态退回 generated，并记入版本历史。
        setStatus(res.status ?? "generated");
        setConfirmation(null);
        setVersions((prev) => [newVersion, ...prev]);
        setMeta(
          res.meta
            ? { model: res.meta.model, tokens: res.meta.usage.totalTokens }
            : null
        );
      } else {
        setGenError(res.message ?? "生成失败，请重试");
        setNotConfigured(Boolean(res.notConfigured));
        setQuotaExceeded(Boolean(res.quotaExceeded));
      }
    });
  }

  function handleSave() {
    if (!model) return;
    setSaveMessage(null);
    setSaveErrors({});
    startSave(async () => {
      const res = await saveVersionAction(project.id, toPayload(model));
      if (res.ok && res.version) {
        const newVersion = res.version;
        setVersion(newVersion);
        setModel(toEditModel(newVersion.payload));
        setSaveOk(true);
        setSaveMessage(res.message ?? "已保存新版本");
        // F6：编辑产生新版本——旧确认失效，状态退回 generated，记入版本历史。
        setStatus(res.status ?? "generated");
        setConfirmation(null);
        setVersions((prev) => [newVersion, ...prev]);
      } else {
        setSaveOk(false);
        setSaveMessage(res.message ?? "保存失败");
        setSaveErrors(res.errors ?? {});
      }
    });
  }

  function handleRiskCheck() {
    if (!version) return;
    setRiskError(null);
    startRisk(async () => {
      const res = await riskCheckAction(project.id, version.id);
      if (res.ok && res.review) {
        setReview(res.review);
        setStatus(res.status ?? "reviewing"); // F6：检查后进入待审核
        setConfirmation(null); // F6：待审核必然未确认（与服务端清空确认一致），需重新确认
      } else {
        setRiskError(res.message ?? "风险检查失败，请重试");
      }
    });
  }

  // F6：律师确认成功 → 更新状态与确认记录（确认针对当前最新版本）。
  function handleConfirmed(nextStatus: ContentStatus, next: ConfirmationDTO) {
    setStatus(nextStatus);
    setConfirmation(next);
  }

  // F7：首次打包导出成功（confirmed→exported）→ 同步状态徽章。确认记录不变（导出针对已确认版本）。
  function handleExported(nextStatus: ContentStatus) {
    setStatus(nextStatus);
  }

  // F8：发布回填成功（confirmed/exported→published）→ 同步状态徽章。确认记录不变（发布针对已确认版本）。
  function handlePublished(nextStatus: ContentStatus) {
    setStatus(nextStatus);
  }

  // F6：把历史版本内容载入编辑器（仅填充编辑字段；保存时才成新版本，不覆盖历史）。
  function handleLoadVersion(payload: ContentPackage) {
    setModel(toEditModel(payload));
    setSaveErrors({});
    setSaveMessage(null);
  }

  function update<K extends keyof EditModel>(key: K, value: EditModel[K]) {
    setModel((m) => (m ? { ...m, [key]: value } : m));
  }
  function updateTitle(i: number, value: string) {
    setModel((m) =>
      m ? { ...m, titles: m.titles.map((t, idx) => (idx === i ? value : t)) } : m
    );
  }
  function addTitle() {
    setModel((m) =>
      m && m.titles.length < 5 ? { ...m, titles: [...m.titles, ""] } : m
    );
  }
  function removeTitle(i: number) {
    setModel((m) =>
      m && m.titles.length > 3
        ? { ...m, titles: m.titles.filter((_, idx) => idx !== i) }
        : m
    );
  }

  const errorSummary = Object.values(saveErrors).flat();

  return (
    <div className="flex flex-col gap-6">
      {/* 任务概览 */}
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight">
            {project.topic}
          </h1>
          <Badge variant="secondary">{statusLabel(status)}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {project.platformLabel} · 目标：{project.goal} · 渠道码{" "}
          <span className="font-mono">{project.channelCode}</span>
        </p>
      </div>

      {project.inputText ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">输入素材</CardTitle>
            <CardDescription>
              生成时据此改写；请勿填写真实当事人隐私。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="max-h-48 overflow-y-auto rounded-lg border bg-muted/30 p-3 text-sm whitespace-pre-wrap">
              {project.inputText}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* 输入素材隐私提示（F5 规则层，确定性）。只提示不阻断。 */}
      {inputPrivacy.length ? (
        <div
          role="alert"
          className="flex gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
          <div className="flex flex-col gap-1.5">
            <p className="font-medium">
              输入素材疑似含客户隐私（提示不阻断，请脱敏后再对外发布）：
            </p>
            <ul className="flex flex-col gap-1">
              {inputPrivacy.map((h) => (
                <li key={h.type}>
                  <span className="font-medium">{h.label}</span>
                  <span className="opacity-80">
                    （{h.count} 处）· {h.suggestion}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {/* 生成区 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">AI 文案生成</CardTitle>
          <CardDescription>
            按律师业务领域、表达风格、禁用词与平台规范生成结构化内容包（标题 / 图文 / 口播 / 封面标题 / 摘要）。生成后每部分可单独编辑。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              onClick={handleGenerate}
              disabled={busy}
              size="lg"
            >
              {genPending ? (
                <LoaderCircleIcon className="size-4 animate-spin" />
              ) : version ? (
                <RefreshCwIcon className="size-4" />
              ) : (
                <SparklesIcon className="size-4" />
              )}
              {genPending
                ? "生成中…"
                : version
                  ? "重新生成"
                  : "AI 生成内容包"}
            </Button>
            {version ? (
              <span className="text-xs text-muted-foreground">
                当前版本：{version.isEdited ? "律师编辑" : "AI 生成"} ·{" "}
                {new Date(version.createdAt).toLocaleString("zh-CN")}
                {meta ? ` · 模型 ${meta.model}` : ""}
                {meta?.tokens != null ? ` · tokens ${meta.tokens}` : ""}
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">
                尚未生成。点击按钮调用境内模型生成（需服务端已配置密钥）。
              </span>
            )}
          </div>

          {genError ? (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <p className="font-medium">{genError}</p>
              {notConfigured ? (
                <p className="text-xs opacity-90">
                  请在服务端 .env 配置 LLM_API_KEY（或 DASHSCOPE_API_KEY /
                  DEEPSEEK_API_KEY）后重启服务再试。密钥不会下发到前端。
                </p>
              ) : quotaExceeded ? (
                <Link href="/usage" className="w-fit">
                  <Button type="button" variant="outline" size="sm">
                    <GaugeIcon className="size-3.5" />
                    查看用量与配额
                  </Button>
                </Link>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleGenerate}
                  disabled={busy}
                  className="w-fit"
                >
                  <RefreshCwIcon className="size-3.5" />
                  重试
                </Button>
              )}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* 结构化编辑区 */}
      {model ? (
        <div className="flex flex-col gap-6">
          <BannedNotice hits={liveHits} />

          {errorSummary.length ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <p className="font-medium">保存未通过校验，请检查：</p>
              <ul className="mt-1 list-disc pl-5">
                {errorSummary.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* 备选标题 */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                备选标题（3–5 个）
                {fieldCount("titles[") ? (
                  <Badge variant="default">{fieldCount("titles[")} 项风险</Badge>
                ) : null}
              </CardTitle>
              <CardDescription>每个标题可单独编辑。</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {model.titles.map((t, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-6 shrink-0 text-xs text-muted-foreground">
                    {i + 1}
                  </span>
                  <Input
                    value={t}
                    onChange={(e) => updateTitle(i, e.target.value)}
                    placeholder={`标题 ${i + 1}`}
                    aria-label={`标题 ${i + 1}`}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeTitle(i)}
                    disabled={model.titles.length <= 3 || busy}
                  >
                    删除
                  </Button>
                </div>
              ))}
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addTitle}
                  disabled={model.titles.length >= 5 || busy}
                >
                  <PlusIcon className="size-3.5" />
                  添加标题
                </Button>
                <FieldError messages={saveErrors.titles} />
              </div>
            </CardContent>
          </Card>

          {/* 图文 */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                图文（小红书 / 公众号）
                {fieldCount("note.") ? (
                  <Badge variant="default">{fieldCount("note.")} 项风险</Badge>
                ) : null}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="noteBody">图文正文</Label>
                <Textarea
                  id="noteBody"
                  rows={8}
                  value={model.noteBody}
                  onChange={(e) => update("noteBody", e.target.value)}
                />
                <FieldError messages={saveErrors.note} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tags">话题标签（用逗号或空格分隔）</Label>
                <Input
                  id="tags"
                  value={model.tagsText}
                  onChange={(e) => update("tagsText", e.target.value)}
                  placeholder="婚姻家事，房产分割，法律科普"
                />
              </div>
            </CardContent>
          </Card>

          {/* 口播脚本 */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                口播脚本（视频号）
                {fieldCount("video_script.") ? (
                  <Badge variant="default">
                    {fieldCount("video_script.")} 项风险
                  </Badge>
                ) : null}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="hook">开头钩子（前 3 秒）</Label>
                <Textarea
                  id="hook"
                  rows={2}
                  value={model.hook}
                  onChange={(e) => update("hook", e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="videoBody">口播正文</Label>
                <Textarea
                  id="videoBody"
                  rows={6}
                  value={model.videoBody}
                  onChange={(e) => update("videoBody", e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="ending">结尾行动引导</Label>
                <Textarea
                  id="ending"
                  rows={2}
                  value={model.ending}
                  onChange={(e) => update("ending", e.target.value)}
                />
                <FieldError messages={saveErrors.video_script} />
              </div>
            </CardContent>
          </Card>

          {/* 封面标题 + 摘要 */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                封面标题与摘要
                {fieldCount("cover_title") + fieldCount("summary") ? (
                  <Badge variant="default">
                    {fieldCount("cover_title") + fieldCount("summary")} 项风险
                  </Badge>
                ) : null}
              </CardTitle>
              <CardDescription>
                封面标题用于下方「模板封面（F4）」渲染；修改后封面预览标题随之更新。
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="coverTitle">封面标题</Label>
                <Input
                  id="coverTitle"
                  value={model.coverTitle}
                  onChange={(e) => update("coverTitle", e.target.value)}
                />
                <FieldError messages={saveErrors.cover_title} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="summary">摘要</Label>
                <Textarea
                  id="summary"
                  rows={2}
                  value={model.summary}
                  onChange={(e) => update("summary", e.target.value)}
                />
                <FieldError messages={saveErrors.summary} />
              </div>
            </CardContent>
          </Card>

          {/* 需律师确认 */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">需律师确认的表述</CardTitle>
              <CardDescription>
                模型自报的风险点（每行一条）。两层风险检查见下方“风险检查（F5）”；人工确认见下方“人工确认（F6）”。
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Textarea
                rows={3}
                value={model.riskNotesText}
                onChange={(e) => update("riskNotesText", e.target.value)}
                placeholder="每行一条，例如：需确认当地法院裁判口径"
              />
            </CardContent>
          </Card>

          {/* 风险检查（F5）：规则层实时 + AI 复核层随版本保存。只提示不放行。 */}
          <RiskPanel
            ruleRisks={liveRuleRisks}
            aiRisks={aiRisks}
            aiMeta={review?.meta.ai ?? null}
            checkedAt={review?.meta.checkedAt ?? null}
            reviewVersionId={review?.versionId ?? null}
            currentVersionId={version?.id ?? null}
            hasVersion={Boolean(version)}
            pending={riskPending}
            disabled={busy}
            errorMessage={riskError}
            onRun={handleRiskCheck}
          />

          {/* 保存 */}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              onClick={handleSave}
              disabled={busy}
              size="lg"
            >
              {savePending ? (
                <LoaderCircleIcon className="size-4 animate-spin" />
              ) : (
                <SaveIcon className="size-4" />
              )}
              {savePending ? "保存中…" : "保存为新版本"}
            </Button>
            {saveMessage ? (
              <p
                role="status"
                className={`flex items-center gap-1.5 text-sm ${
                  saveOk ? "text-green-600" : "text-destructive"
                }`}
              >
                {saveOk ? <CheckIcon className="size-4" /> : null}
                {saveMessage}
              </p>
            ) : null}
          </div>

          <p className="text-xs text-muted-foreground">
            所有对外内容仍需律师人工确认后才可发布（见下方「人工确认 F6」）。本期不做最终法律判断、不预测胜率；打包导出见下方「内容库导出（F7）」，发布回填与获客归因见下方「发布回填（F8）」。
          </p>
        </div>
      ) : null}

      {/* 人工确认（F6）：强制人工确认，状态机 + 确认审计。确认针对当前最新版本。 */}
      <ConfirmPanel
        projectId={project.id}
        status={status}
        hasVersion={Boolean(version)}
        currentVersionId={version?.id ?? null}
        confirmation={confirmation}
        lawyerName={coverLawyer.name}
        disabled={busy}
        onConfirmed={handleConfirmed}
      />

      {/* 内容库导出（F7）：复制文案 / 下载封面 / 打包导出 Markdown+封面。必须先人工确认才能导出。 */}
      <ExportPanel
        projectId={project.id}
        status={status}
        payload={version?.payload ?? null}
        meta={{
          topic: project.topic,
          platformLabel: project.platformLabel,
          goal: project.goal,
          channelCode: project.channelCode,
          lawyerName: coverLawyer.name,
          firmName: coverLawyer.firmName,
        }}
        covers={assets}
        disabled={busy}
        onExported={handleExported}
      />

      {/* 发布回填与获客归因（F8）：渠道码展示/复制 + 手动回填发布平台/链接/时间 + 咨询来源登记。必须先人工确认。 */}
      <PublishPanel
        projectId={project.id}
        status={status}
        channelCode={project.channelCode}
        targetPlatform={project.platform}
        initialPublication={initialPublication}
        disabled={busy}
        onPublished={handlePublished}
      />

      {/* 版本历史（F6）：查看历史版本内容，可载入编辑器继续修改。 */}
      <VersionHistoryPanel
        versions={versions}
        currentVersionId={version?.id ?? null}
        confirmedVersionId={confirmation?.versionId ?? null}
        onLoadVersion={handleLoadVersion}
        disabled={busy}
      />

      {/* 模板封面（F4）：独立于 AI 生成，未配置密钥也能用选题渲染封面。 */}
      <CoverPanel
        projectId={project.id}
        title={model?.coverTitle?.trim() || project.topic}
        lawyer={coverLawyer}
        initialAssets={initialAssets}
        disabled={busy}
        onAssetsChange={setAssets}
      />
    </div>
  );
}