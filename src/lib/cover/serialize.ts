import type { Asset } from "@/generated/prisma/client";

// F4 封面产物的前端展示结构（Date → ISO 字符串）。
export type AssetDTO = {
  id: string;
  projectId: string;
  type: string;
  url: string;
  template: string | null;
  createdAt: string;
};

export function toAssetDTO(a: Asset): AssetDTO {
  return {
    id: a.id,
    projectId: a.projectId,
    type: a.type,
    url: a.url,
    template: a.template,
    createdAt: a.createdAt.toISOString(),
  };
}