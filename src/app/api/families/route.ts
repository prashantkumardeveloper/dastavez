import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { logActivity } from "@/lib/server/audit";
import { createFamilySchema } from "@/lib/validation/schemas";

export async function GET() {
  try {
    const { user } = await requireAuth();

    const [families, pendingInvitations] = await Promise.all([
      prisma.family.findMany({
        where: {
          OR: [
            { ownerId: user.id },
            { members: { some: { userId: user.id, status: "ACTIVE" } } },
          ],
        },
        include: {
          owner: { select: { id: true, name: true, email: true, publicKey: true } },
          members: {
            include: {
              user: { select: { id: true, name: true, email: true, publicKey: true } },
            },
            orderBy: { createdAt: "asc" },
          },
          wrappedVaultKeys: {
            where: { userId: user.id, purpose: "FAMILY_VAULT" },
          },
          _count: {
            select: { documents: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.familyMember.findMany({
        where: {
          OR: [{ userId: user.id }, { invitedEmail: user.email }],
          status: "PENDING",
        },
        include: {
          family: {
            select: {
              id: true,
              name: true,
              description: true,
              owner: { select: { name: true, email: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return NextResponse.json({ families, pendingInvitations });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await requireAuth();
    const body = await req.json();
    const parsed = createFamilySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const family = await prisma.$transaction(async (tx) => {
      const created = await tx.family.create({
        data: {
          name: parsed.data.name,
          description: parsed.data.description || null,
          ownerId: user.id,
        },
      });

      await tx.familyMember.create({
        data: {
          familyId: created.id,
          userId: user.id,
          invitedEmail: user.email,
          role: "OWNER",
          status: "ACTIVE",
          invitedById: user.id,
          joinedAt: new Date(),
        },
      });

      await tx.wrappedVaultKey.create({
        data: {
          userId: user.id,
          familyId: created.id,
          purpose: "FAMILY_VAULT",
          wrappedKey: parsed.data.wrappedFamilyKey,
          nonce: parsed.data.wrappedKeyNonce,
          recipientPubKey: user.publicKey,
        },
      });

      return created;
    });

    await logActivity({
      actorId: user.id,
      familyId: family.id,
      action: "FAMILY_SPACE_CREATED",
      targetType: "FAMILY",
      targetId: family.id,
      metadata: { familyName: family.name },
      req,
    });

    return NextResponse.json({ family }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
