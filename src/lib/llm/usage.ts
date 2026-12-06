import "server-only";
// T5 用量计量：每次成功调用模型后按租户写一条 UsageRecord。
// F9/T12 已实现配额守卫（gateway.assertQuota）与用量看板（src/lib/usage/）；本模块只负责落库。
// 查询统一先按 tenantId 过滤。
import { prisma } from "@/lib/db";

export type UsageType = "content_generate" | "intake" | "followup";

export async function recordUsage(input: {
  tenantId: string;
  type: UsageType | string;
  tokens?: number | null;
  cost?: number | null;
}): Promise<void> {
  try {
    await prisma.usageRecord.create({
      data: {
        tenantId: input.tenantId,
        type: input.type,
        tokens: input.tokens ?? null,
        cost: input.cost ?? null,
      },
    });
  } catch {
    // 计量是辅助副作用，失败不阻断主流程；与审计一致，不打印敏感数据。
    console.error("[usage] 写入用量记录失败:", input.type);
  }
}