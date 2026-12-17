import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAppUrl, getEnv, getSessionSecret } from "@/lib/env";

const CHALLENGE_COOKIE = "dastavez_webauthn_challenge";

export function getWebAuthnConfig(req: Request) {
  const env = getEnv();
  const originHeader = req.headers.get("origin");
  const appUrl = new URL(getAppUrl(originHeader ?? undefined));
  const rpID = env.WEBAUTHN_RP_ID || appUrl.hostname;
  const expectedOrigin = originHeader || appUrl.origin;

  return {
    rpID,
    rpName: env.WEBAUTHN_RP_NAME || "Dastavez Family Vault",
    expectedOrigin,
  };
}

function signChallengePayload(payloadJson: string): string {
  const sig = createHmac("sha256", getSessionSecret()).update(payloadJson).digest("base64url");
  return `${Buffer.from(payloadJson).toString("base64url")}.${sig}`;
}

function verifyChallengePayload(token: string): Record<string, string> | null {
  const [b64, sig] = token.split(".");
  if (!b64 || !sig) return null;
  const payloadJson = Buffer.from(b64, "base64url").toString("utf8");
  const expectedSig = createHmac("sha256", getSessionSecret()).update(payloadJson).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const parsed = JSON.parse(payloadJson) as Record<string, string>;
  if (Number(parsed.exp) < Date.now()) return null;
  return parsed;
}

export function setChallengeCookie(res: NextResponse, data: Record<string, string>) {
  const signed = signChallengePayload(
    JSON.stringify({ ...data, exp: String(Date.now() + 5 * 60 * 1000) })
  );
  res.cookies.set(CHALLENGE_COOKIE, signed, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 300,
  });
}

export async function consumeChallengeCookie(): Promise<Record<string, string> | null> {
  const store = await cookies();
  const raw = store.get(CHALLENGE_COOKIE)?.value;
  if (!raw) return null;
  return verifyChallengePayload(raw);
}
