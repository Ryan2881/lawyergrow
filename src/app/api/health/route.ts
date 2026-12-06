import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const rows = await prisma.$queryRaw<{ ok: number }[]>`SELECT 1 AS ok`;
    const connected = rows[0]?.ok === 1;

    if (!connected) {
      return Response.json(
        { status: "error", database: "disconnected", message: "数据库已响应，但验证查询未返回预期结果。" },
        { status: 503 }
      );
    }

    return Response.json({ status: "ok", database: "connected", message: "本地 PostgreSQL 测试库连接正常。" });
  } catch {
    return Response.json(
      {
        status: "error",
        database: "disconnected",
        message: "数据库连接失败。请确认本地 PostgreSQL 已启动，且 .env 中的 DATABASE_URL 正确。",
      },
      { status: 503 }
    );
  }
}