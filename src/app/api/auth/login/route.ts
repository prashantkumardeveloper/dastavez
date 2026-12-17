import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { loginSchema } from "@/lib/validation/schemas";
import { verifyPassword } from "@/lib/server/password";
import { attachSessionCookie, createUserSession, handleApiError } from "@/lib/server/auth";
import { logActivity } from "@/lib/server/audit";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid email or password format." }, { status: 400 });
    }

    const { email, password } = parsed.data;
    const user = await prisma.user.findUnique({
      where: { email },
      include: { recoveryConfiguration: true },
    });

    if (!user) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const valid = await verifyPassword(password, user.passwordHash, user.passwordSalt);
    if (!valid) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const session = await createUserSession(user.id, req);
    await logActivity({
      actorId: user.id,
      action: "USER_LOGGED_IN",
      targetType: "SESSION",
      targetId: session.sessionId,
      req,
    });

    const res = NextResponse.json({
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
    });
    attachSessionCookie(res, session.rawToken, session.expiresAt);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
