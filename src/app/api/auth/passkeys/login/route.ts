import { NextResponse } from "next/server";
import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type AuthenticatorTransport,
} from "@simplewebauthn/server";
import { prisma } from "@/lib/db";
import { attachSessionCookie, createUserSession, handleApiError } from "@/lib/server/auth";
import { logActivity } from "@/lib/server/audit";
import { consumeChallengeCookie, getWebAuthnConfig, setChallengeCookie } from "@/lib/server/webauthn";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { rpID, expectedOrigin } = getWebAuthnConfig(req);

    if (body.step === "options") {
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      let allowCredentials: { id: string; transports?: AuthenticatorTransport[] }[] | undefined;
      let userId = "";

      if (email) {
        const user = await prisma.user.findUnique({
          where: { email },
          include: { webAuthnCredentials: true },
        });
        if (!user || user.webAuthnCredentials.length === 0) {
          return NextResponse.json(
            { error: "No passkeys registered for this email address." },
            { status: 404 }
          );
        }
        userId = user.id;
        allowCredentials = user.webAuthnCredentials.map((c) => ({
          id: c.credentialId,
          transports: c.transports as AuthenticatorTransport[],
        }));
      }

      const options = await generateAuthenticationOptions({
        rpID,
        userVerification: "preferred",
        allowCredentials,
      });

      const res = NextResponse.json({ options });
      setChallengeCookie(res, { challenge: options.challenge, userId });
      return res;
    }

    if (body.step === "verify") {
      const challengeData = await consumeChallengeCookie();
      if (!challengeData) {
        return NextResponse.json({ error: "Passkey authentication challenge expired." }, { status: 400 });
      }

      const credentialId = body.response?.id as string | undefined;
      if (!credentialId) {
        return NextResponse.json({ error: "Missing credential ID." }, { status: 400 });
      }

      const cred = await prisma.webAuthnCredential.findUnique({
        where: { credentialId },
        include: {
          user: { include: { recoveryConfiguration: true } },
        },
      });

      if (!cred || (challengeData.userId && cred.userId !== challengeData.userId)) {
        return NextResponse.json({ error: "Passkey credential not recognized." }, { status: 401 });
      }

      const verification = await verifyAuthenticationResponse({
        response: body.response,
        expectedChallenge: challengeData.challenge,
        expectedOrigin,
        expectedRPID: rpID,
        credential: {
          id: cred.credentialId,
          publicKey: new Uint8Array(Buffer.from(cred.publicKey, "base64")),
          counter: cred.counter,
          transports: cred.transports as AuthenticatorTransport[],
        },
      });

      if (!verification.verified) {
        return NextResponse.json({ error: "Passkey signature verification failed." }, { status: 401 });
      }

      await prisma.webAuthnCredential.update({
        where: { id: cred.id },
        data: {
          counter: verification.authenticationInfo.newCounter,
          lastUsedAt: new Date(),
        },
      });

      const session = await createUserSession(cred.user.id, req);
      await logActivity({
        actorId: cred.user.id,
        action: "USER_LOGGED_IN_PASSKEY",
        targetType: "SESSION",
        targetId: session.sessionId,
        req,
      });

      const res = NextResponse.json({
        user: {
          id: cred.user.id,
          name: cred.user.name,
          email: cred.user.email,
          phone: cred.user.phone,
          avatarColor: cred.user.avatarColor,
          publicKey: cred.user.publicKey,
          encryptedPrivateKey: cred.user.encryptedPrivateKey,
          privateKeyNonce: cred.user.privateKeyNonce,
        },
        recoveryConfiguration: cred.user.recoveryConfiguration,
      });
      attachSessionCookie(res, session.rawToken, session.expiresAt);
      return res;
    }

    return NextResponse.json({ error: "Invalid passkey login step." }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}
