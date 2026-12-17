import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";

export async function GET() {
  try {
    const ctx = await requireAuth();
    const sessions = await prisma.session.findMany({
      where: { userId: ctx.user.id },
      select: {
        id: true,
        userAgent: true,
        ipAddress: true,
        lastActiveAt: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { lastActiveAt: "desc" },
    });

    return NextResponse.json({
      sessions: sessions.map((s) => ({
        ...s,
        isCurrent: s.id === ctx.sessionId,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const ctx = await requireAuth();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Session ID required." }, { status: 400 });
    }
    if (id === ctx.sessionId) {
      return NextResponse.json({ error: "Use logout to terminate your current session." }, { status: 400 });
    }

    await prisma.session.deleteMany({
      where: { id, userId: ctx.user.id },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
