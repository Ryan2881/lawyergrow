"use client";

import { useRef, useState, useTransition, type ChangeEvent } from "react";
import Image from "next/image";
import { uploadAvatarAction } from "../actions";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function AvatarUpload({
  initialUrl,
  name,
}: {
  initialUrl: string;
  name: string;
}) {
  const [url, setUrl] = useState(initialUrl);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // 允许再次选择同一文件
    if (!file) return;
    const fd = new FormData();
    fd.set("avatar", file);
    startTransition(async () => {
      const res = await uploadAvatarAction(fd);
      if (res.ok && res.avatarUrl) {
        setUrl(res.avatarUrl);
        setMsg({ ok: true, text: res.message ?? "头像已更新" });
      } else {
        setMsg({ ok: false, text: res.message ?? "上传失败" });
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>头像 / 职业照</CardTitle>
        <CardDescription>支持 JPG / PNG / WebP，不超过 2MB。</CardDescription>
      </CardHeader>
      <CardContent className="flex items-center gap-4">
        {url ? (
          <Image
            src={url}
            alt={`${name}的头像`}
            width={80}
            height={80}
            unoptimized
            className="size-20 rounded-full object-cover ring-1 ring-foreground/10"
          />
        ) : (
          <div className="flex size-20 items-center justify-center rounded-full bg-muted text-2xl font-medium text-muted-foreground ring-1 ring-foreground/10">
            {name.slice(0, 1)}
          </div>
        )}
        <div className="flex flex-col gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleFile}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={pending}
            onClick={() => inputRef.current?.click()}
          >
            {pending ? "上传中…" : url ? "更换头像" : "上传头像"}
          </Button>
          {msg && (
            <p
              role="status"
              className={
                msg.ok ? "text-sm text-muted-foreground" : "text-sm text-destructive"
              }
            >
              {msg.text}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}