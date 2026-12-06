// F4 模板封面：纯函数模块（无 server-only / 无 satori 依赖）。
// 产出 satori 可渲染的元素树（普通 {type,props} 对象，等价于 HTML/CSS，但文字最终转路径）。
// 同时导出模板元数据供前端选择器使用。开发说明 §6.4：3–5 套模板，填标题/姓名/领域/律所/职业照，
// 用模板渲染而非自由生图，保证文字与人物稳定。
//
// 布局要点（经渲染探针验证）：satori 的 justifyContent:"space-between" 会把末尾子元素推出底边，
// 因此统一用「固定头 + flexGrow:1 中部 + 固定脚」的弹性列布局，footer 始终落在底部内边距内。

export const COVER_WIDTH = 1080;
export const COVER_HEIGHT = 1440; // 3:4 竖版，适配小红书/公众号封面
const FONT = "Noto Sans SC";

export type CoverData = {
  title: string; // 封面标题（来自内容包 cover_title，缺省回退选题）
  name: string; // 律师姓名
  areas: string[]; // 业务领域
  firmName: string; // 律所名称（作为文字 Logo）
  photoDataUrl?: string | null; // 职业照 data URL；无则用姓名首字圆形占位
};

export type CoverTemplateMeta = {
  id: string;
  name: string;
  description: string;
  accent: string; // 主题色（前端色块预览）
};

export const COVER_TEMPLATES: CoverTemplateMeta[] = [
  {
    id: "classic-blue",
    name: "经典深蓝",
    description: "深蓝底白字，稳重专业，适合科普/观点",
    accent: "#6ea8fe",
  },
  {
    id: "minimal-white",
    name: "简约白",
    description: "白底深色标题，干净克制，适合公众号",
    accent: "#2563eb",
  },
  {
    id: "bold-red",
    name: "醒目红橙",
    description: "红橙渐变大字，冲击力强，适合小红书获客",
    accent: "#ea580c",
  },
  {
    id: "elegant-dark",
    name: "典雅黑金",
    description: "黑金配色，高端质感，适合个人 IP",
    accent: "#d4af37",
  },
];

export function isCoverTemplate(id: string): boolean {
  return COVER_TEMPLATES.some((t) => t.id === id);
}

export function coverTemplateMeta(id: string): CoverTemplateMeta | null {
  return COVER_TEMPLATES.find((t) => t.id === id) ?? null;
}

// ===== 元素树构造工具 =====
type Style = Record<string, string | number>;
export type CoverNode = {
  type: string;
  props: {
    style?: Style;
    children?: CoverNode | CoverNode[] | string;
    src?: string;
  };
};

function div(style: Style, children?: CoverNode | CoverNode[] | string): CoverNode {
  return { type: "div", props: { style: { display: "flex", ...style }, children } };
}
function txt(style: Style, text: string): CoverNode {
  return div(style, text);
}
function img(src: string, style: Style): CoverNode {
  return { type: "img", props: { src, style } };
}

type Palette = {
  bg: Style; // 背景（纯色或渐变）
  accent: string; // 强调色
  title: string; // 标题文字色
  name: string; // 姓名文字色
  muted: string; // 次要信息文字色
  photoBorder?: string; // 职业照描边
};

// 标题字号随长度自适应，避免长标题溢出与短标题孤字换行（内容宽 920，汉字约等于字号宽）。
function titleSize(len: number): number {
  if (len > 30) return 54;
  if (len > 24) return 60;
  if (len > 10) return 64;
  return 84;
}

function displayName(name: string): string {
  const n = name.trim();
  if (!n) return "律师";
  return /律师$/.test(n) ? n : `${n} 律师`;
}

function monogram(data: CoverData, accent: string): CoverNode {
  const ch = (data.name.trim()[0] ?? "律").toUpperCase();
  return div(
    {
      width: 104,
      height: 104,
      borderRadius: 52,
      backgroundColor: accent,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
      color: "#ffffff",
      fontSize: 48,
      fontWeight: 700,
    },
    ch
  );
}

function photo(data: CoverData, p: Palette): CoverNode {
  if (data.photoDataUrl) {
    return img(data.photoDataUrl, {
      width: 104,
      height: 104,
      borderRadius: 52,
      objectFit: "cover",
      flexShrink: 0,
      ...(p.photoBorder ? { border: p.photoBorder } : {}),
    });
  }
  return monogram(data, p.accent);
}

// 底部律师信息条：职业照 + 姓名/领域/律所。flexShrink:0 保证不被压缩。
function footer(data: CoverData, p: Palette): CoverNode {
  const info: CoverNode[] = [
    txt({ fontSize: 38, fontWeight: 700, color: p.name }, displayName(data.name)),
  ];
  if (data.areas.length) {
    info.push(
      txt({ fontSize: 26, color: p.muted }, data.areas.slice(0, 4).join(" · "))
    );
  }
  if (data.firmName.trim()) {
    info.push(txt({ fontSize: 26, color: p.muted }, data.firmName.trim()));
  }
  return div(
    {
      flexShrink: 0,
      flexDirection: "row",
      alignItems: "center",
      gap: 28,
      width: "100%",
    },
    [photo(data, p), div({ flexDirection: "column", gap: 8 }, info)]
  );
}

// 中部标题块：小标签 + 大标题。放在 flexGrow:1 容器内垂直居中。
function titleBlock(data: CoverData, p: Palette, eyebrow: string): CoverNode {
  const title = data.title.trim() || "法律科普";
  return div({ flexDirection: "column", gap: 26, width: "100%" }, [
    txt(
      { fontSize: 30, fontWeight: 700, color: p.accent, letterSpacing: 2 },
      eyebrow
    ),
    div(
      {
        width: "100%",
        fontSize: titleSize(title.length),
        fontWeight: 700,
        lineHeight: 1.3,
        color: p.title,
      },
      title
    ),
  ]);
}

// 统一外框：绝对定位三段（头部顶对齐 / 标题锚定在 footer 上方 / 律师信息底对齐）。
// 经探针验证：satori 的 flex 增长（space-between / flexGrow）会把末尾元素推出底边，
// 故改用 position:absolute + 固定内边距 80，确保 footer 始终完整落在底部内边距内。
const INSET = 80;
const CONTENT_W = COVER_WIDTH - INSET * 2; // 920
function frame(
  p: Palette,
  data: CoverData,
  header: CoverNode,
  eyebrow: string
): CoverNode {
  return div(
    {
      width: "100%",
      height: "100%",
      position: "relative",
      fontFamily: FONT,
      ...p.bg,
    },
    [
      div({ position: "absolute", top: INSET, left: INSET, width: CONTENT_W }, [
        header,
      ]),
      div(
        { position: "absolute", left: INSET, width: CONTENT_W, bottom: 300 },
        [titleBlock(data, p, eyebrow)]
      ),
      div({ position: "absolute", left: INSET, width: CONTENT_W, bottom: INSET }, [
        footer(data, p),
      ]),
    ]
  );
}

function firmHeader(name: string, color: string, rule: string): CoverNode {
  return div({ flexShrink: 0, flexDirection: "column", gap: 18, width: "100%" }, [
    txt({ fontSize: 28, fontWeight: 700, color }, name.trim() || "LawyerGrow"),
    div({ width: 120, height: 6, backgroundColor: rule, borderRadius: 3 }),
  ]);
}

function chipHeader(areas: string[]): CoverNode {
  const labels = (areas.length ? areas : ["法律科普"]).slice(0, 3);
  return div(
    {
      flexShrink: 0,
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 14,
      width: "100%",
    },
    labels.map((a) =>
      div(
        {
          padding: "10px 24px",
          borderRadius: 999,
          backgroundColor: "rgba(255,255,255,0.18)",
          color: "#ffffff",
          fontSize: 26,
          fontWeight: 700,
        },
        a
      )
    )
  );
}

// ===== 4 套模板 =====
export function buildCoverElement(templateId: string, data: CoverData): CoverNode {
  switch (templateId) {
    case "minimal-white": {
      const p: Palette = {
        bg: { backgroundColor: "#ffffff" },
        accent: "#2563eb",
        title: "#1a1a1a",
        name: "#1a1a1a",
        muted: "#6b7280",
      };
      const header = div(
        { flexShrink: 0, flexDirection: "column", gap: 22, width: "100%" },
        [
          div({ width: "100%", height: 14, backgroundColor: p.accent, borderRadius: 7 }),
          txt({ fontSize: 26, color: p.muted }, data.firmName.trim() || "LawyerGrow"),
        ]
      );
      return frame(p, data, header, "律师说法");
    }
    case "bold-red": {
      const p: Palette = {
        bg: { backgroundImage: "linear-gradient(140deg,#b91c1c 0%,#ea580c 100%)" },
        accent: "#ffe08a",
        title: "#ffffff",
        name: "#ffffff",
        muted: "rgba(255,255,255,0.85)",
        photoBorder: "4px solid rgba(255,255,255,0.9)",
      };
      return frame(p, data, chipHeader(data.areas), "热点解读");
    }
    case "elegant-dark": {
      const p: Palette = {
        bg: { backgroundColor: "#111111" },
        accent: "#d4af37",
        title: "#f5f5f5",
        name: "#f5f5f5",
        muted: "rgba(245,245,245,0.7)",
        photoBorder: "3px solid #d4af37",
      };
      const header = div(
        { flexShrink: 0, flexDirection: "column", gap: 18, width: "100%" },
        [
          txt({ fontSize: 28, fontWeight: 700, color: p.accent }, data.firmName.trim() || "LawyerGrow"),
          div({ width: "100%", height: 2, backgroundColor: "rgba(212,175,55,0.5)" }),
        ]
      );
      return frame(p, data, header, "专业 · 严谨");
    }
    case "classic-blue":
    default: {
      const p: Palette = {
        bg: { backgroundColor: "#0f2a4a" },
        accent: "#6ea8fe",
        title: "#ffffff",
        name: "#ffffff",
        muted: "rgba(255,255,255,0.8)",
      };
      const eyebrow = data.areas.length ? data.areas.slice(0, 2).join(" · ") : "法律科普";
      return frame(p, data, firmHeader(data.firmName, p.accent, p.accent), eyebrow);
    }
  }
}