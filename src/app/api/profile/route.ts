import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/dal";
import { getMyProfile, updateMyProfile } from "@/lib/profile/service";
import { toProfileDTO } from "@/lib/profile/serialize";
import { profileSchema } from "@/lib/validation/profile";
import { UnauthorizedError } from "@/lib/tenant";

// GET /api/profile —— 读取当前登录律师的档案（租户隔离）。
export async function GET() {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  const user = await getMyProfile();
  if (!user) {
    return NextResponse.json({ error: "未找到档案" }, { status: 404 });
  }
  return NextResponse.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      tenantId: ctx.tenantId,
    },
    profile: toProfileDTO(user.name, user.profile),
  });
}

// PUT /api/profile —— 更新档案与风格。请求体为 JSON（practiceAreas/style 为数组/对象）。
export async function PUT(req: Request) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const parsed = profileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "参数无效", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  try {
    const profile = await updateMyProfile(parsed.data);
    return NextResponse.json({
      profile: toProfileDTO(parsed.data.name, profile),
    });
  } catch (e) {
    if (e instanceof UnauthorizedError) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }
    console.error("[api/profile] 更新失败");
    return NextResponse.json({ error: "保存失败" }, { status: 500 });
  }
}