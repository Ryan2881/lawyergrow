"use client";

import {
  AlertTriangleIcon,
  RefreshCwIcon,
  LoaderCircleIcon,
  CheckIcon,
} from "lucide-react";
import type { RiskItem } from "@/lib/risk/rules";
import type { AiLayerMeta } from "@/lib/risk/serialize";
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
  ruleRisks: RiskItem[]; // 规则层：当前编辑内容的实时确定性扫描
  aiRisks: RiskItem[]; // AI 复核层：来自已保存检查
  aiMeta: AiLayerMeta | null;
  checkedAt: string | null;
  reviewVersionId: string | null;
  currentVersionId: string | null;
  hasVersion: boolean;
  pending: boolean;
  disabled: boolean;
  errorMessage: string | null;
  onRun: () => void;
};

// 单条风险行：类别徽标 + 位置 + 命中片段（高亮）+ 修改建议。
function RiskRow({ risk }: { risk: RiskItem }) {
  return (
    <li className="flex flex-col gap-1 rounded-lg border bg-muted/30 p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{risk.label}</Badge>
        <span className="font-mono text-xs text-muted-foreground">
          {risk.field}
        </span>
        {risk.snippet ? (
          <mark className="rounded bg-amber-200 px-1 font-mono text-xs text-amber-950 dark:bg-amber-500/30 dark:text-amber-100">
            {risk.snippet}
          </mark>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground">{risk.suggestion}</p>
    </li>
  );
}

function RiskList({
  risks,
  emptyText,
}: {
  risks: RiskItem[];
  emptyText: string;
}) {
  if (!risks.length) {
    return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  }
  return (
    <ul className="flex flex-col gap-2">
      {risks.map((r, i) => (
        <RiskRow key={`${r.source}-${r.type}-${r.field}-${i}`} risk={r} />
      ))}
    </ul>
  );
}

// F5 风险检查面板：规则层（实时）+ AI 复核层（随版本保存）。只提示不放行。
export function RiskPanel({
  ruleRisks,
  aiRisks,
  aiMeta,
  checkedAt,
  reviewVersionId,
  currentVersionId,
  hasVersion,
  pending,
  disabled,
  errorMessage,
  onRun,
}: Props) {
  const stale =
    reviewVersionId != null &&
    currentVersionId != null &&
    reviewVersionId !== currentVersionId;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <AlertTriangleIcon className="size-4 text-amber-600" />
          风险检查（F5）
        </CardTitle>
        <CardDescription>
          两层检查：规则层（承诺结果词 / 隐私正则 / 绝对化宣传，实时）+ AI
          复核层（风险类型 / 原文位置 / 修改建议）。只提示不放行，律师确认后才可发布（F6）。
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            onClick={onRun}
            disabled={disabled || !hasVersion}
            size="lg"
          >
            {pending ? (
              <LoaderCircleIcon className="size-4 animate-spin" />
            ) : (
              <RefreshCwIcon className="size-4" />
            )}
            {pending ? "检查中…" : checkedAt ? "重新检查" : "运行风险检查"}
          </Button>
          {!hasVersion ? (
            <span className="text-xs text-muted-foreground">
              请先生成内容，再进行风险检查。
            </span>
          ) : checkedAt ? (
            <span className="text-xs text-muted-foreground">
              检查结果已随版本保存 ·{" "}
              {new Date(checkedAt).toLocaleString("zh-CN")}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">
              尚未保存检查结果。运行后规则层 + AI 复核层结果将随当前版本保存。
            </span>
          )}
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {errorMessage}
          </div>
        ) : null}

        {stale ? (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200">
            当前内容已更新，下方 AI 复核结果对应旧版本，建议重新检查。
          </div>
        ) : null}

        {/* AI 层状态：如实标注 ok / skipped / failed，绝不把跳过伪装成通过 */}
        {aiMeta?.status === "skipped" ? (
          <div className="flex flex-col gap-1 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200">
            <p className="font-medium">AI 复核层已跳过（规则层仍生效）</p>
            <p className="text-xs opacity-90">
              请在服务端 .env 配置 LLM_API_KEY（或 DASHSCOPE_API_KEY /
              DEEPSEEK_API_KEY）后重启服务再试。密钥不会下发到前端。
            </p>
          </div>
        ) : aiMeta?.status === "failed" ? (
          <div className="flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200">
            <p className="font-medium">
              AI 复核层未完成（规则层仍生效）：{aiMeta.message}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRun}
              disabled={disabled}
              className="w-fit"
            >
              <RefreshCwIcon className="size-3.5" />
              重试 AI 复核
            </Button>
          </div>
        ) : aiMeta?.status === "ok" ? (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <CheckIcon className="size-3.5 text-green-600" />
            AI 复核完成
            {aiMeta.model ? ` · 模型 ${aiMeta.model}` : ""}
            {aiMeta.totalTokens != null ? ` · tokens ${aiMeta.totalTokens}` : ""}
            {aiMeta.formatRetried ? " · 含一次格式纠正重试" : ""}
          </p>
        ) : null}

        {/* 规则层（实时） */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-medium">规则层（实时）</h3>
            <Badge variant={ruleRisks.length ? "default" : "secondary"}>
              {ruleRisks.length} 项
            </Badge>
          </div>
          <RiskList
            risks={ruleRisks}
            emptyText="未发现承诺结果词 / 隐私 / 绝对化宣传等规则层风险。"
          />
        </div>

        {/* AI 复核层（随版本保存） */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-medium">AI 复核层</h3>
            <Badge variant={aiRisks.length ? "default" : "secondary"}>
              {aiRisks.length} 项
            </Badge>
          </div>
          <RiskList
            risks={aiRisks}
            emptyText={
              aiMeta?.status === "ok"
                ? "AI 未发现额外风险。"
                : "尚未运行 AI 复核（运行风险检查后启用，需服务端已配置密钥）。"
            }
          />
        </div>

        <p className="text-xs text-muted-foreground">
          风险检查只做提示，不自动放行、不做最终法律判断、不预测胜率。所有对外内容仍需律师人工确认后才可发布（F6）。
        </p>
      </CardContent>
    </Card>
  );
}