// T13 平台运营身份判定（纯函数，读服务端环境变量）。
// 运营邮箱清单来自 PLATFORM_OPERATOR_EMAILS（逗号分隔，不区分大小写）。
// 注册时命中清单 → role=operator；登录时命中且尚未是 operator → 自动提升（见 auth.ts）。
// 安全：清单只在服务端读取，绝不下发前端；角色提升只影响会话中的 role，租户数据仍隔离。

export function operatorEmails(): string[] {
  return (process.env.PLATFORM_OPERATOR_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function isOperatorEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return operatorEmails().includes(email.trim().toLowerCase());
}