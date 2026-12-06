"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type CheckState = "idle" | "loading" | "ok" | "error";

type HealthResponse = {
  status: string;
  database: string;
  message?: string;
};

export function DatabaseStatus() {
  const [state, setState] = useState<CheckState>("idle");
  const [message, setMessage] = useState("点击按钮检查本地 PostgreSQL 测试库是否连通。");

  async function checkDatabase() {
    setState("loading");
    setMessage("正在检查数据库连接…");

    try {
      const response = await fetch("/api/health", { cache: "no-store" });
      const data: HealthResponse = await response.json();

      if (response.ok && data.database === "connected") {
        setState("ok");
        setMessage(data.message ?? "数据库连接正常。");
        return;
      }

      setState("error");
      setMessage(data.message ?? "数据库连接失败，请检查本地 PostgreSQL 和 .env。");
    } catch {
      setState("error");
      setMessage("无法访问健康检查接口，请确认开发服务器已经启动。");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={state === "ok" ? "default" : state === "error" ? "destructive" : "secondary"}>
          {state === "ok" ? "已连接" : state === "error" ? "连接失败" : state === "loading" ? "检查中" : "待检查"}
        </Badge>
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
      <Button className="w-fit" onClick={checkDatabase} disabled={state === "loading"}>
        {state === "loading" ? "检查中…" : "检查数据库连接"}
      </Button>
    </div>
  );
}