import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { requireFamilyRole } from "@/lib/server/family-auth";
import { logActivity } from "@/lib/server/audit";

const patchMemberSchema = z.object({
  role: z.enum(["EDITOR", "VIEWER"]).optional(),
  sealedFamilyKey: z.string().min(16).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; memberId: string }> }
) {
  try {
    const { user } = await requireAuth();
    const { id: familyId, memberId } = await context.params;
    await requireFamilyRole(familyId, user.id, ["OWNER"]);

    const body = await req.json();
    const parsed = patchMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid member update payload." }, { status: 400 });
    }

    const member = await prisma.familyMember.findFirst({
      where: { id: memberId, familyId },
      include: { user: { select: { id: true, publicKey: true } } },
    });
    if (!member) {
      return NextResponse.json({ error: "Family member not found." }, { status: 404 });
    }
    if (member.role === "OWNER") {
      return NextResponse.json({ error: "Cannot alter the family owner role." }, { status: 400 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const m = parsed.data.role
        ? await tx.familyMember.update({
            where: { id: memberId },
            data: { role: parsed.data.role },
          })
        : member;

      if (parsed.data.sealedFamilyKey && member.userId) {
        await tx.wrappedVaultKey.deleteMany({
          where: { userId: member.userId, familyId, purpose: "FAMILY_VAULT" },
        });
        await tx.wrappedVaultKey.create({
          data: {
            userId: member.userId,
            familyId,
            purpose: "FAMILY_VAULT",
            wrappedKey: parsed.data.sealedFamilyKey,
            recipientPubKey: member.user?.publicKey ?? null,
          },
        });
      }
      return m;
    });

    await logActivity({
      actorId: user.id,
      familyId,
      action: "FAMILY_MEMBER_UPDATED",
      targetType: "FAMILY_MEMBER",
      targetId: memberId,
      metadata: { role: parsed.data.role, keySealed: Boolean(parsed.data.sealedFamilyKey) },
      req,
    });

    return NextResponse.json({ member: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string; memberId: string }> }
) {
  try {
    const { user } = await requireAuth();
    const { id: familyId, memberId } = await context.params;
    await requireFamilyRole(familyId, user.id, ["OWNER"]);

    const member = await prisma.familyMember.findFirst({
      where: { id: memberId, familyId },
    });
    if (!member) {
      return NextResponse.json({ error: "Family member not found." }, { status: 404 });
    }
    if (member.role === "OWNER") {
      return NextResponse.json({ error: "Family owner cannot be removed." }, { status: 400 });
    }

    await prisma.$transaction(async (tx) => {
      if (member.userId) {
        await tx.wrappedVaultKey.deleteMany({
          where: { userId: member.userId, familyId, purpose: "FAMILY_VAULT" },
        });
      }
      await tx.familyMember.delete({ where: { id: memberId } });
    });

    await logActivity({
      actorId: user.id,
      familyId,
      action: "FAMILY_MEMBER_REMOVED",
      targetType: "FAMILY_MEMBER",
      targetId: memberId,
      req,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
