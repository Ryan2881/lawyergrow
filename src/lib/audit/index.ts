import "server-only";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

export type AuditEntry = {
  tenantId: string;
  userId?: string | null;
  action: string;
  target?: string | null;
  detail?: Prisma.InputJsonValue;
};

// 写审计日志。失败不阻断主流程，且不打印任何敏感数据（密码、完整手机号/邮箱等）。
export async function writeAudit(entry: AuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        tenantId: entry.tenantId,
        userId: entry.userId ?? null,
        action: entry.action,
        target: entry.target ?? null,
        detail: entry.detail ?? undefined,
      },
    });
  } catch {
    console.error("[audit] 写入审计日志失败:", entry.action);
  }
}