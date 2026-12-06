import "server-only";
import { prisma } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { hashPassword } from "@/lib/auth/password";
import { DEFAULT_STYLE } from "@/lib/validation/profile";
import { isOperatorEmail } from "@/lib/admin/operators";
import type { RegisterInput } from "@/lib/validation/auth";

export class AccountExistsError extends Error {
  constructor() {
    super("该邮箱或手机号已被注册");
    this.name = "AccountExistsError";
  }
}

// 注册：一个律师 = 一个独立租户（Tenant）+ 一个 owner 用户 + 一份空档案。
// 邮箱命中 PLATFORM_OPERATOR_EMAILS 清单时角色为 operator（平台运营，T13）。
// 全过程在事务里完成，并写审计。邮箱统一小写存储。
export async function registerUser(input: RegisterInput) {
  const email = input.email ? input.email.toLowerCase() : null;
  const phone = input.phone ?? null;

  const orConditions: Prisma.UserWhereInput[] = [];
  if (email) orConditions.push({ email });
  if (phone) orConditions.push({ phone });

  const existing = await prisma.user.findFirst({
    where: { OR: orConditions },
    select: { id: true },
  });
  if (existing) throw new AccountExistsError();

  const passwordHash = await hashPassword(input.password);
  const tenantName = input.firmName || `${input.name}的工作室`;

  try {
    return await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: { name: tenantName, plan: "trial", quota: {} },
      });
      const user = await tx.user.create({
        data: {
          tenantId: tenant.id,
          email,
          phone,
          name: input.name,
          passwordHash,
          role: isOperatorEmail(email) ? "operator" : "owner",
        },
      });
      await tx.lawyerProfile.create({
        data: {
          userId: user.id,
          firmName: input.firmName ?? null,
          practiceAreas: [],
          bio: null,
          style: DEFAULT_STYLE,
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId: tenant.id,
          userId: user.id,
          action: "user.register",
          target: user.id,
        },
      });
      return {
        tenantId: tenant.id,
        userId: user.id,
        name: user.name,
        email,
        phone,
      };
    });
  } catch (e) {
    // 并发兜底：唯一约束冲突视为已注册。
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      throw new AccountExistsError();
    }
    throw e;
  }
}