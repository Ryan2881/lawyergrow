import type { LawyerProfile } from "@/generated/prisma/client";
import { DEFAULT_STYLE, type StyleInput } from "@/lib/validation/profile";

export type ProfileDTO = {
  name: string;
  firmName: string;
  practiceAreas: string[];
  bio: string;
  avatarUrl: string;
  style: StyleInput;
  updatedAt: string | null;
};

// 把数据库里的 Json 字段安全地转成前端可用的结构（带默认值兜底）。
export function toProfileDTO(
  name: string,
  profile: LawyerProfile | null
): ProfileDTO {
  const style = (profile?.style ?? {}) as Partial<StyleInput>;
  const areas = profile?.practiceAreas;
  return {
    name,
    firmName: profile?.firmName ?? "",
    practiceAreas: Array.isArray(areas) ? (areas as string[]) : [],
    bio: profile?.bio ?? "",
    avatarUrl: profile?.avatarUrl ?? "",
    style: {
      expressionStyle: style.expressionStyle ?? DEFAULT_STYLE.expressionStyle,
      commonStructures: Array.isArray(style.commonStructures)
        ? style.commonStructures
        : [],
      bannedWords: Array.isArray(style.bannedWords) ? style.bannedWords : [],
    },
    updatedAt: profile?.updatedAt ? profile.updatedAt.toISOString() : null,
  };
}