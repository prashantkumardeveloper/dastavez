import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";

export async function GET() {
  try {
    const { user } = await requireAuth();
    const [recoveryConfiguration, wrappedKeys] = await Promise.all([
      prisma.recoveryConfiguration.findUnique({ where: { userId: user.id } }),
      prisma.wrappedVaultKey.findMany({ where: { userId: user.id } }),
    ]);

    return NextResponse.json({
      recoveryConfiguration,
      wrappedKeys,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
