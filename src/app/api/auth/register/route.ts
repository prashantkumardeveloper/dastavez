import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { registerSchema } from "@/lib/validation/schemas";
import { hashPassword } from "@/lib/server/password";
import { attachSessionCookie, createUserSession, handleApiError } from "@/lib/server/auth";
import { logActivity } from "@/lib/server/audit";

const AVATAR_COLORS = ["#1e3a8a", "#047857", "#0f766e", "#4338ca", "#0369a1"];

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const existing = await prisma.user.findUnique({ where: { email: data.email } });
    if (existing) {
      return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
    }

    const { hash, salt } = await hashPassword(data.password);
    const avatarColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: data.name,
          email: data.email,
          phone: data.phone || null,
          avatarColor,
          passwordHash: hash,
          passwordSalt: salt,
          publicKey: data.publicKey,
          encryptedPrivateKey: data.encryptedPrivateKey,
          privateKeyNonce: data.privateKeyNonce,
          recoveryConfiguration: {
            create: {
              kdfAlgorithm: data.recoveryConfig.kdfAlgorithm,
              kdfSalt: data.recoveryConfig.kdfSalt,
              kdfMemoryKiB: data.recoveryConfig.kdfMemoryKiB,
              kdfIterations: data.recoveryConfig.kdfIterations,
              kdfParallelism: data.recoveryConfig.kdfParallelism,
              wrappedVaultKey: data.recoveryConfig.wrappedVaultKey,
              wrapNonce: data.recoveryConfig.wrapNonce,
              recoveryWrappedVaultKey: data.recoveryConfig.recoveryWrappedVaultKey,
              recoveryWrapNonce: data.recoveryConfig.recoveryWrapNonce,
              recoveryKeyFingerprint: data.recoveryConfig.recoveryKeyFingerprint,
              keyVersion: 1,
            },
          },
        },
        include: {
          recoveryConfiguration: true,
        },
      });

      // Link any pending family invitations or emergency nominee designations sent to this email
      await tx.familyMember.updateMany({
        where: { invitedEmail: data.email, userId: null },
        data: { userId: created.id },
      });

      await tx.emergencyContact.updateMany({
        where: { nomineeEmail: data.email, nomineeUserId: null },
        data: {
          nomineeUserId: created.id,
          nomineePublicKey: data.publicKey,
          status: "ACTIVE",
        },
      });

      return created;
    });

    const session = await createUserSession(user.id, req);
    await logActivity({
      actorId: user.id,
      action: "USER_REGISTERED",
      targetType: "USER",
      targetId: user.id,
      req,
    });

    const res = NextResponse.json(
      {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          avatarColor: user.avatarColor,
          publicKey: user.publicKey,
          encryptedPrivateKey: user.encryptedPrivateKey,
          privateKeyNonce: user.privateKeyNonce,
        },
        recoveryConfiguration: user.recoveryConfiguration,
      },
      { status: 201 }
    );
    attachSessionCookie(res, session.rawToken, session.expiresAt);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
