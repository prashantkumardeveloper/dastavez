import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";

export async function GET() {
  try {
    const { user } = await requireAuth();

    const [ownedContacts, nomineeDesignations] = await Promise.all([
      prisma.emergencyContact.findMany({
        where: { ownerId: user.id },
        include: {
          nominee: { select: { id: true, name: true, email: true, publicKey: true } },
          requests: { orderBy: { createdAt: "desc" } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.emergencyContact.findMany({
        where: {
          OR: [{ nomineeUserId: user.id }, { nomineeEmail: user.email }],
          status: { not: "REVOKED" },
        },
        include: {
          owner: { select: { id: true, name: true, email: true } },
          requests: { orderBy: { createdAt: "desc" } },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return NextResponse.json({
      ownedContacts,
      nomineeDesignations,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
