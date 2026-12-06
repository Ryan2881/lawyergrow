"use client";

import { useState, useTransition, type FormEvent } from "react";
import { saveProfileAction } from "../actions";
import type { ProfileDTO } from "@/lib/profile/serialize";
import { EXPRESSION_STYLE_PRESETS } from "@/lib/validation/profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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

export function ProfileForm({ initial }: { initial: ProfileDTO }) {
  const [name, setName] = useState(initial.name);
  const [firmName, setFirmName] = useState(initial.firmName);
  const [practiceAreas, setPracticeAreas] = useState(
    initial.practiceAreas.join("、")
  );
  const [bio, setBio] = useState(initial.bio);
  const [expressionStyle, setExpressionStyle] = useState(
    initial.style.expressionStyle
  );
  const [commonStructures, setCommonStructures] = useState(
    initial.style.commonStructures.join("、")
  );
  const [bannedWords, setBannedWords] = useState(
    initial.style.bannedWords.join("、")
  );

  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<Result>({});
  const errors = result.errors ?? {};

  const styleOptions = Array.from(
    new Set([...EXPRESSION_STYLE_PRESETS, expressionStyle].filter(Boolean))
  );

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const fd = new FormData();
    fd.set("name", name);
    fd.set("firmName", firmName);
    fd.set("practiceAreas", practiceAreas);
    fd.set("bio", bio);
    fd.set("expressionStyle", expressionStyle);
    fd.set("commonStructures", commonStructures);
    fd.set("bannedWords", bannedWords);

    startTransition(async () => {
      const res = await saveProfileAction(fd);
      setResult(res);
      if (res.ok && res.profile) {
        const p = res.profile;
        setName(p.name);
        setFirmName(p.firmName);
        setPracticeAreas(p.practiceAreas.join("、"));
        setBio(p.bio);
        setExpressionStyle(p.style.expressionStyle);
        setCommonStructures(p.style.commonStructures.join("、"));
        setBannedWords(p.style.bannedWords.join("、"));
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>执业信息</CardTitle>
          <CardDescription>
            业务领域用顿号或逗号分隔，例如：婚姻家事、劳动争议、合同纠纷。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="name">姓名</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={Boolean(errors.name)}
                required
              />
              {errors.name && (
                <p className="text-sm text-destructive">{errors.name[0]}</p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="firmName">律所 / 工作室</Label>
              <Input
                id="firmName"
                value={firmName}
                onChange={(e) => setFirmName(e.target.value)}
                placeholder="某某律师事务所"
                aria-invalid={Boolean(errors.firmName)}
              />
              {errors.firmName && (
                <p className="text-sm text-destructive">{errors.firmName[0]}</p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="practiceAreas">业务领域</Label>
            <Input
              id="practiceAreas"
              value={practiceAreas}
              onChange={(e) => setPracticeAreas(e.target.value)}
              placeholder="婚姻家事、劳动争议、合同纠纷"
              aria-invalid={Boolean(errors.practiceAreas)}
            />
            {errors.practiceAreas && (
              <p className="text-sm text-destructive">
                {errors.practiceAreas[0]}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bio">个人简介</Label>
            <Textarea
              id="bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={4}
              placeholder="执业年限、擅长方向、代表性经验等（勿填写真实当事人信息）"
              aria-invalid={Boolean(errors.bio)}
            />
            {errors.bio && (
              <p className="text-sm text-destructive">{errors.bio[0]}</p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>表达风格</CardTitle>
          <CardDescription>
            常用结构与禁用词用顿号或逗号分隔。禁用词会在后续内容生成时规避。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="expressionStyle">表达风格</Label>
            <Select
              value={expressionStyle}
              onValueChange={(value) => {
                if (typeof value === "string") setExpressionStyle(value);
              }}
            >
              <SelectTrigger id="expressionStyle" className="w-full sm:w-64">
                <SelectValue placeholder="选择表达风格" />
              </SelectTrigger>
              <SelectContent>
                {styleOptions.map((opt) => (
                  <SelectItem key={opt} value={opt}>
                    {opt}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.style && (
              <p className="text-sm text-destructive">{errors.style[0]}</p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="commonStructures">常用结构</Label>
            <Input
              id="commonStructures"
              value={commonStructures}
              onChange={(e) => setCommonStructures(e.target.value)}
              placeholder="痛点开场、法条解读、案例举例、行动引导"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bannedWords">禁用词</Label>
            <Input
              id="bannedWords"
              value={bannedWords}
              onChange={(e) => setBannedWords(e.target.value)}
              placeholder="包赢、百分百胜诉、稳赢不输"
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending} size="lg">
          {pending ? "保存中…" : "保存档案与风格"}
        </Button>
        {result.message && (
          <p
            role="status"
            className={
              result.ok
                ? "text-sm text-muted-foreground"
                : "text-sm text-destructive"
            }
          >
            {result.message}
          </p>
        )}
      </div>
    </form>
  );
}