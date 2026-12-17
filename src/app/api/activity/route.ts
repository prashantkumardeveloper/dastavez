import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";

export async function GET(req: Request) {
  try {
    const { user } = await requireAuth();
    const { searchParams } = new URL(req.url);
    const action = searchParams.get("action");

    const memberships = await prisma.familyMember.findMany({
      where: { userId: user.id, status: "ACTIVE" },
      select: { familyId: true },
    });
    const ownedFamilies = await prisma.family.findMany({
      where: { ownerId: user.id },
      select: { id: true },
    });
    const familyIds = Array.from(
      new Set([...memberships.map((m) => m.familyId), ...ownedFamilies.map((f) => f.id)])
    );

    const logs = await prisma.activityLog.findMany({
      where: {
        OR: [
          { actorId: user.id },
          ...(familyIds.length > 0 ? [{ familyId: { in: familyIds } }] : []),
        ],
        ...(action && action !== "ALL" ? { action } : {}),
      },
      include: {
        actor: { select: { id: true, name: true, email: true } },
        family: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ logs });
  } catch (err) {
    return handleApiError(err);
  }
}
