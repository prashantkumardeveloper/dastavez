import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { logActivity } from "@/lib/server/audit";

const sealSchema = z.object({
  sealedVaultKey: z.string().min(16),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = sealSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid sealed key payload." }, { status: 400 });
    }

    const contact = await prisma.emergencyContact.findFirst({
      where: { id, ownerId: user.id },
      include: { nominee: { select: { id: true, publicKey: true } } },
    });
    if (!contact || !contact.nominee?.publicKey) {
      return NextResponse.json(
        { error: "Nominee must have an active account and X25519 public key before wrapping." },
        { status: 400 }
      );
    }

    const wvk = await prisma.wrappedVaultKey.create({
      data: {
        userId: contact.nominee.id,
        familyId: contact.familyId,
        purpose: "EMERGENCY_NOMINEE",
        wrappedKey: parsed.data.sealedVaultKey,
        recipientPubKey: contact.nominee.publicKey,
      },
    });

    const updated = await prisma.emergencyContact.update({
      where: { id },
      data: {
        wrappedVaultKeyId: wvk.id,
        nomineePublicKey: contact.nominee.publicKey,
        status: "ACTIVE",
      },
    });

    await logActivity({
      actorId: user.id,
      action: "EMERGENCY_KEY_WRAPPED",
      targetType: "EMERGENCY_CONTACT",
      targetId: id,
      req,
    });

    return NextResponse.json({ contact: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
