import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

const PROHIBITED_LOG_KEYS = new Set([
  "password",
  "passphrase",
  "vaultkey",
  "dek",
  "privatekey",
  "encryptedprivatekey",
  "recoverykey",
  "plaintext",
  "filebytes",
  "token",
  "secret",
  "ocrtext",
]);

function sanitizeAuditMetadata(
  input?: Record<string, unknown> | null
): Prisma.InputJsonValue | undefined {
  if (!input) return undefined;
  const clean: Record<string, Prisma.InputJsonValue> = {};
  for (const [k, v] of Object.entries(input)) {
    if (PROHIBITED_LOG_KEYS.has(k.toLowerCase())) continue;
    if (v === undefined || v === null) continue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      clean[k] = v;
    } else if (Array.isArray(v)) {
      clean[k] = v.filter(
        (item) => typeof item === "string" || typeof item === "number" || typeof item === "boolean"
      );
    }
  }
  return clean;
}

export async function logActivity(params: {
  actorId: string;
  familyId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, unknown> | null;
  req?: Request;
}): Promise<void> {
  const ipAddress = params.req?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const userAgent = params.req?.headers.get("user-agent")?.slice(0, 250) ?? null;

  await prisma.activityLog.create({
    data: {
      actorId: params.actorId,
      familyId: params.familyId ?? null,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId ?? null,
      ipAddress,
      userAgent,
      metadata: sanitizeAuditMetadata(params.metadata),
    },
  });
}
