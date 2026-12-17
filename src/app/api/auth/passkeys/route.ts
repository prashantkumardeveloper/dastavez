import { NextResponse } from "next/server";
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  type AuthenticatorTransport,
} from "@simplewebauthn/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { logActivity } from "@/lib/server/audit";
import { consumeChallengeCookie, getWebAuthnConfig, setChallengeCookie } from "@/lib/server/webauthn";

export async function GET() {
  try {
    const { user } = await requireAuth();
    const credentials = await prisma.webAuthnCredential.findMany({
      where: { userId: user.id },
      select: {
        id: true,
        credentialId: true,
        friendlyName: true,
        deviceType: true,
        backedUp: true,
        createdAt: true,
        lastUsedAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ credentials });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await requireAuth();
    const body = await req.json();
    const { rpID, rpName, expectedOrigin } = getWebAuthnConfig(req);

    if (body.step === "options") {
      const existing = await prisma.webAuthnCredential.findMany({
        where: { userId: user.id },
      });

      const options = await generateRegistrationOptions({
        rpName,
        rpID,
        userName: user.email,
        userDisplayName: user.name,
        attestationType: "none",
        excludeCredentials: existing.map((c) => ({
          id: c.credentialId,
          transports: c.transports as AuthenticatorTransport[],
        })),
        authenticatorSelection: {
          residentKey: "preferred",
          userVerification: "preferred",
        },
      });

      const res = NextResponse.json({ options });
      setChallengeCookie(res, { challenge: options.challenge, userId: user.id });
      return res;
    }

    if (body.step === "verify") {
      const challengeData = await consumeChallengeCookie();
      if (!challengeData || challengeData.userId !== user.id) {
        return NextResponse.json({ error: "Passkey registration challenge expired." }, { status: 400 });
      }

      const verification = await verifyRegistrationResponse({
        response: body.response,
        expectedChallenge: challengeData.challenge,
        expectedOrigin,
        expectedRPID: rpID,
      });

      if (!verification.verified || !verification.registrationInfo) {
        return NextResponse.json({ error: "Passkey verification failed." }, { status: 400 });
      }

      const { credential, credentialDeviceType, credentialBackedUp } =
        verification.registrationInfo;

      const created = await prisma.webAuthnCredential.create({
        data: {
          userId: user.id,
          credentialId: credential.id,
          publicKey: Buffer.from(credential.publicKey).toString("base64"),
          counter: credential.counter,
          deviceType: credentialDeviceType,
          backedUp: credentialBackedUp,
          transports: (credential.transports ?? []) as string[],
          friendlyName: typeof body.friendlyName === "string" && body.friendlyName.trim()
            ? body.friendlyName.trim().slice(0, 60)
            : "Passkey Authenticator",
        },
      });

      await logActivity({
        actorId: user.id,
        action: "PASSKEY_REGISTERED",
        targetType: "WEBAUTHN_CREDENTIAL",
        targetId: created.id,
        req,
      });

      return NextResponse.json({ ok: true, credential: created });
    }

    return NextResponse.json({ error: "Invalid passkey registration step." }, { status: 400 });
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
      return NextResponse.json({ error: "Credential id is required." }, { status: 400 });
    }

    await prisma.webAuthnCredential.deleteMany({
      where: { id, userId: user.id },
    });

    await logActivity({
      actorId: user.id,
      action: "PASSKEY_REMOVED",
      targetType: "WEBAUTHN_CREDENTIAL",
      targetId: id,
      req,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
