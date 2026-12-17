import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionContext, handleApiError } from "@/lib/server/auth";

export async function GET() {
  try {
    const ctx = await getSessionContext();
    if (!ctx) {
      return NextResponse.json({ user: null }, { status: 401 });
    }

    const [recoveryConfiguration, passkeysCount, unreadNotifications] = await Promise.all([
      prisma.recoveryConfiguration.findUnique({ where: { userId: ctx.user.id } }),
      prisma.webAuthnCredential.count({ where: { userId: ctx.user.id } }),
      prisma.notification.count({ where: { userId: ctx.user.id, readAt: null } }),
    ]);

    return NextResponse.json({
      user: ctx.user,
      sessionId: ctx.sessionId,
      recoveryConfiguration,
      passkeysCount,
      unreadNotifications,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
