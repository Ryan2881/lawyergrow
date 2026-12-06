import "server-only";
import { prisma } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";
import { writeAudit } from "@/lib/audit";
import type { ProfileInput } from "@/lib/validation/profile";

// 读取当前律师的档案。租户隔离：先按 tenantId 过滤，再按会话里的 userId。
export async function getMyProfile() {
  const { userId, tenantId } = await requireTenant();
  return prisma.user.findFirst({
    where: { id: userId, tenantId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      profile: true,
    },
  });
}

// 更新档案 + 风格。userId/tenantId 全部来自会话，客户端无法指定他人。
export async function updateMyProfile(input: ProfileInput) {
  const { userId, tenantId } = await requireTenant();

  const profile = await prisma.$transaction(async (tx) => {
    // 带 tenantId 的更新：若该用户不属于当前租户，直接失败回滚。
    await tx.user.update({
      where: { id: userId, tenantId },
      data: { name: input.name },
    });
    return tx.lawyerProfile.upsert({
      where: { userId },
      create: {
        userId,
        firmName: input.firmName ?? null,
        practiceAreas: input.practiceAreas,
        bio: input.bio ?? null,
        style: input.style,
      },
      update: {
        firmName: input.firmName ?? null,
        practiceAreas: input.practiceAreas,
        bio: input.bio ?? null,
        style: input.style,
      },
    });
  });

  await writeAudit({
    tenantId,
    userId,
    action: "profile.update",
    target: userId,
    detail: { practiceAreas: input.practiceAreas },
  });
  return profile;
}

// 更新头像 URL（文件落盘由调用方处理）。同样按会话租户隔离。
export async function updateMyAvatar(avatarUrl: string) {
  const { userId, tenantId } = await requireTenant();
  const profile = await prisma.lawyerProfile.upsert({
    where: { userId },
    create: { userId, avatarUrl, practiceAreas: [], style: {} },
    update: { avatarUrl },
  });
  await writeAudit({
    tenantId,
    userId,
    action: "profile.avatar.update",
    target: userId,
  });
  return profile;
}