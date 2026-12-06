import Link from "next/link";
import { DatabaseStatus } from "@/components/database-status";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function Home() {
  return (
    <main className="min-h-screen px-4 py-10 sm:px-6 lg:py-14">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <header className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>F1 账号与律师档案</Badge>
            <Badge variant="outline">阶段 1 MVP</Badge>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            LawyerGrow 律师获客 AI 工作台
          </h1>
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
            为独立律师与小型律所打造的内容获客工作台。当前已实现【F1 账号与律师档案】：注册、登录、退出，以及律师资料与表达风格配置，并做了租户隔离。内容生成等功能将在后续任务卡中逐步实现。
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link href="/register" className={buttonVariants({ size: "lg" })}>
              注册新账号
            </Link>
            <Link
              href="/login"
              className={buttonVariants({ variant: "outline", size: "lg" })}
            >
              登录
            </Link>
          </div>
        </header>

        <section className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>F1 已实现</CardTitle>
              <CardDescription>账号与律师档案</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
              <p>邮箱/手机号 + 密码注册、登录、退出</p>
              <p>律师资料：姓名、律所、业务领域、简介、头像</p>
              <p>风格配置：表达风格、常用结构、禁用词</p>
              <p>租户隔离：不同律师数据互相不可见</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>数据库连接</CardTitle>
              <CardDescription>本地测试库 lawyergrow，仅用于开发验证。</CardDescription>
            </CardHeader>
            <CardContent>
              <DatabaseStatus />
            </CardContent>
          </Card>
        </section>

        <Card>
          <CardHeader>
            <CardTitle>合规提醒</CardTitle>
            <CardDescription>原型阶段务必遵守</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
            <p>只使用测试或脱敏数据，不录入真实当事人敏感信息。</p>
            <p>手机号登录为原型简化方案，未做短信验证；上线前必须补充手机号实名核验。</p>
            <p>生产环境的数据库、模型与存储全部使用境内服务，数据不出境。</p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}