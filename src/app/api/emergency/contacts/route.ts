import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { logActivity } from "@/lib/server/audit";
import { sendEmail } from "@/lib/server/email";
import { emergencyContactSchema } from "@/lib/validation/schemas";

export async function POST(req: Request) {
  try {
    const { user } = await requireAuth();
    const body = await req.json();
    const parsed = emergencyContactSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.nomineeEmail === user.email) {
      return NextResponse.json({ error: "You cannot designate yourself as an emergency nominee." }, { status: 400 });
    }

    const nominee = await prisma.user.findUnique({
      where: { email: d.nomineeEmail },
      select: { id: true, name: true, email: true, publicKey: true },
    });

    const contact = await prisma.$transaction(async (tx) => {
      let wrappedVaultKeyId: string | null = null;
      if (nominee && d.sealedVaultKey) {
        const wvk = await tx.wrappedVaultKey.create({
          data: {
            userId: nominee.id,
            familyId: d.familyId ?? null,
            purpose: "EMERGENCY_NOMINEE",
            wrappedKey: d.sealedVaultKey,
            recipientPubKey: nominee.publicKey,
          },
        });
        wrappedVaultKeyId = wvk.id;
      }

      const created = await tx.emergencyContact.upsert({
        where: {
          ownerId_nomineeEmail: {
            ownerId: user.id,
            nomineeEmail: d.nomineeEmail,
          },
        },
        update: {
          nomineeName: d.nomineeName,
          relationship: d.relationship,
          waitingPeriodHours: d.waitingPeriodHours,
          nomineeUserId: nominee?.id ?? null,
          nomineePublicKey: nominee?.publicKey ?? null,
          status: nominee ? "ACTIVE" : "INVITED",
          ...(wrappedVaultKeyId ? { wrappedVaultKeyId } : {}),
          notes: d.notes || null,
        },
        create: {
          ownerId: user.id,
          familyId: d.familyId ?? null,
          nomineeUserId: nominee?.id ?? null,
          nomineeName: d.nomineeName,
          nomineeEmail: d.nomineeEmail,
          relationship: d.relationship,
          waitingPeriodHours: d.waitingPeriodHours,
          nomineePublicKey: nominee?.publicKey ?? null,
          status: nominee ? "ACTIVE" : "INVITED",
          wrappedVaultKeyId,
          notes: d.notes || null,
        },
      });

      if (nominee) {
        await tx.notification.create({
          data: {
            userId: nominee.id,
            type: "SYSTEM",
            title: "Designated as Emergency Vault Nominee",
            message: `${user.name} designated you as a trusted emergency contact (${d.waitingPeriodHours}h waiting period).`,
            link: "/emergency-access",
          },
        });
      }

      return created;
    });

    await sendEmail({
      to: d.nomineeEmail,
      subject: "[Dastavez] You were named an Emergency Vault Nominee",
      text: `${user.name} named you as an emergency contact in Dastavez with a ${d.waitingPeriodHours}-hour waiting period.`,
      html: `<p><strong>${user.name}</strong> designated you as an emergency nominee in Dastavez (${d.waitingPeriodHours}-hour waiting period).</p>`,
    }).catch(() => {});

    await logActivity({
      actorId: user.id,
      familyId: d.familyId ?? null,
      action: "EMERGENCY_CONTACT_ADDED",
      targetType: "EMERGENCY_CONTACT",
      targetId: contact.id,
      metadata: { waitingPeriodHours: d.waitingPeriodHours, hasSealedKey: Boolean(contact.wrappedVaultKeyId) },
      req,
    });

    return NextResponse.json({
      contact,
      nomineePublicKey: nominee?.publicKey ?? null,
    }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const { user } = await requireAuth();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Contact id required." }, { status: 400 });
    }

    const contact = await prisma.emergencyContact.findFirst({
      where: { id, ownerId: user.id },
    });
    if (!contact) {
      return NextResponse.json({ error: "Emergency contact not found." }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      if (contact.wrappedVaultKeyId) {
        await tx.wrappedVaultKey.deleteMany({ where: { id: contact.wrappedVaultKeyId } });
      }
      await tx.emergencyContact.delete({ where: { id } });
    });

    await logActivity({
      actorId: user.id,
      action: "EMERGENCY_CONTACT_REMOVED",
      targetType: "EMERGENCY_CONTACT",
      targetId: id,
      req,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
