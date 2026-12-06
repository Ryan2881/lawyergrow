"use client";

import { useActionState } from "react";
import Link from "next/link";
import { registerAction, type AuthFormState } from "../actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const initialState: AuthFormState = {};

export function RegisterForm() {
  const [state, action, pending] = useActionState(registerAction, initialState);
  const errors = state.errors ?? {};

  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="name">姓名</Label>
        <Input
          id="name"
          name="name"
          type="text"
          autoComplete="name"
          placeholder="张律师"
          aria-invalid={Boolean(errors.name)}
          required
        />
        {errors.name && (
          <p className="text-sm text-destructive">{errors.name[0]}</p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">邮箱（与手机号至少填一项）</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          aria-invalid={Boolean(errors.email)}
        />
        {errors.email && (
          <p className="text-sm text-destructive">{errors.email[0]}</p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="phone">手机号</Label>
        <Input
          id="phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          placeholder="13800138000"
          aria-invalid={Boolean(errors.phone)}
        />
        {errors.phone && (
          <p className="text-sm text-destructive">{errors.phone[0]}</p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="firmName">律所 / 工作室（选填）</Label>
        <Input
          id="firmName"
          name="firmName"
          type="text"
          autoComplete="organization"
          placeholder="某某律师事务所"
          aria-invalid={Boolean(errors.firmName)}
        />
        {errors.firmName && (
          <p className="text-sm text-destructive">{errors.firmName[0]}</p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">密码（至少 8 位）</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          aria-invalid={Boolean(errors.password)}
          required
        />
        {errors.password && (
          <p className="text-sm text-destructive">{errors.password[0]}</p>
        )}
      </div>

      {state.message && (
        <p className="text-sm text-destructive" role="alert">
          {state.message}
        </p>
      )}

      <Button type="submit" disabled={pending} className="w-full" size="lg">
        {pending ? "注册中…" : "注册并进入工作台"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        已有账号？{" "}
        <Link
          href="/login"
          className="text-primary underline-offset-4 hover:underline"
        >
          去登录
        </Link>
      </p>
    </form>
  );
}