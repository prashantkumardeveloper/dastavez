import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { requireFamilyRole } from "@/lib/server/family-auth";
import { logActivity } from "@/lib/server/audit";
import { sendEmail } from "@/lib/server/email";
import { getAppUrl } from "@/lib/env";
import { inviteFamilyMemberSchema } from "@/lib/validation/schemas";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth();
    const { id: familyId } = await context.params;
    const { family } = await requireFamilyRole(familyId, user.id, ["OWNER"]);

    const body = await req.json();
    const parsed = inviteFamilyMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid invitation payload." }, { status: 400 });
    }

    const { email, role, sealedFamilyKey } = parsed.data;
    if (email === user.email) {
      return NextResponse.json({ error: "You are already the owner of this family." }, { status: 400 });
    }

    const existingMember = await prisma.familyMember.findUnique({
      where: { familyId_invitedEmail: { familyId, invitedEmail: email } },
    });
    if (existingMember && existingMember.status !== "REVOKED") {
      return NextResponse.json({ error: "This email is already invited or a member." }, { status: 409 });
    }

    const targetUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, email: true, publicKey: true },
    });

    const inviteToken = randomUUID();

    const member = await prisma.$transaction(async (tx) => {
      const m = existingMember
        ? await tx.familyMember.update({
            where: { id: existingMember.id },
            data: {
              role,
              status: "PENDING",
              userId: targetUser?.id ?? null,
              inviteToken,
              invitedById: user.id,
            },
          })
        : await tx.familyMember.create({
            data: {
              familyId,
              userId: targetUser?.id ?? null,
              invitedEmail: email,
              role,
              status: "PENDING",
              inviteToken,
              invitedById: user.id,
            },
          });

      if (targetUser && sealedFamilyKey) {
        await tx.wrappedVaultKey.deleteMany({
          where: { userId: targetUser.id, familyId, purpose: "FAMILY_VAULT" },
        });
        await tx.wrappedVaultKey.create({
          data: {
            userId: targetUser.id,
            familyId,
            purpose: "FAMILY_VAULT",
            wrappedKey: sealedFamilyKey,
            recipientPubKey: targetUser.publicKey,
          },
        });
      }

      if (targetUser) {
        await tx.notification.create({
          data: {
            userId: targetUser.id,
            type: "FAMILY_INVITE",
            title: `Invited to "${family.name}" Family Vault`,
            message: `${user.name} invited you as ${role}. Accept in Family Members to access shared documents.`,
            link: "/family-members",
          },
        });
      }

      return m;
    });

    const origin = req.headers.get("origin") ?? undefined;
    const inviteUrl = `${getAppUrl(origin)}/family-members`;

    await sendEmail({
      to: email,
      subject: `[Dastavez] You're invited to "${family.name}" Family Vault`,
      text: `${user.name} invited you to join the "${family.name}" family document vault as ${role}.\nOpen Dastavez: ${inviteUrl}`,
      html: `<p><strong>${user.name}</strong> invited you to join the <strong>${family.name}</strong> family vault with role <strong>${role}</strong>.</p><p><a href="${inviteUrl}">Accept Invitation in Dastavez</a></p>`,
    }).catch(() => {});

    await logActivity({
      actorId: user.id,
      familyId,
      action: "FAMILY_MEMBER_INVITED",
      targetType: "FAMILY_MEMBER",
      targetId: member.id,
      metadata: { role },
      req,
    });

    return NextResponse.json({
      member,
      recipientPublicKey: targetUser?.publicKey ?? null,
    }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
