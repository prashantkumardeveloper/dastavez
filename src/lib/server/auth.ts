import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { generateSessionToken, hashToken } from "./password";

export const SESSION_COOKIE_NAME = "dastavez_session";
const SESSION_TTL_DAYS = 14;

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  avatarColor: string | null;
  publicKey: string | null;
  encryptedPrivateKey: string | null;
  privateKeyNonce: string | null;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  createdAt: Date;
}

export interface SessionContext {
  sessionId: string;
  user: AuthenticatedUser;
}

export async function createUserSession(userId: string, req?: Request): Promise<{
  rawToken: string;
  expiresAt: Date;
  sessionId: string;
}> {
  const rawToken = generateSessionToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  let userAgent: string | null = null;
  let ipAddress: string | null = null;

  if (req) {
    userAgent = req.headers.get("user-agent");
    ipAddress = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  } else {
    try {
      const h = await headers();
      userAgent = h.get("user-agent");
      ipAddress = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    } catch {
      // Called outside request scope
    }
  }

  const session = await prisma.session.create({
    data: {
      userId,
      tokenHash,
      userAgent: userAgent?.slice(0, 500) ?? null,
      ipAddress: ipAddress?.slice(0, 100) ?? null,
      expiresAt,
    },
  });

  return { rawToken, expiresAt, sessionId: session.id };
}

export function attachSessionCookie(res: NextResponse, rawToken: string, expiresAt: Date): void {
  res.cookies.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionContext(): Promise<SessionContext | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          phone: true,
          avatarColor: true,
          publicKey: true,
          encryptedPrivateKey: true,
          privateKeyNonce: true,
          emailVerified: true,
          twoFactorEnabled: true,
          createdAt: true,
        },
      },
    },
  });

  if (!session) return null;
  if (session.expiresAt < new Date()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  // Throttle lastActiveAt updates to once per 5 minutes
  if (Date.now() - session.lastActiveAt.getTime() > 5 * 60 * 1000) {
    await prisma.session
      .update({
        where: { id: session.id },
        data: { lastActiveAt: new Date() },
      })
      .catch(() => {});
  }

  return {
    sessionId: session.id,
    user: session.user,
  };
}

export async function requireAuth(): Promise<SessionContext> {
  const ctx = await getSessionContext();
  if (!ctx) {
    throw new UnauthorizedError("Authentication required.");
  }
  return ctx;
}

export async function revokeCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  await prisma.session.deleteMany({ where: { tokenHash } });
}

export class UnauthorizedError extends Error {
  status = 401;
  constructor(message = "Unauthorized") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  status = 403;
  constructor(message = "Forbidden") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof UnauthorizedError) {
    return NextResponse.json({ error: err.message }, { status: 401 });
  }
  if (err instanceof ForbiddenError) {
    return NextResponse.json({ error: err.message }, { status: 403 });
  }
  console.error("[Dastavez API Error]", err);
  const message = err instanceof Error ? err.message : "Internal server error";
  return NextResponse.json({ error: message }, { status: 500 });
}
