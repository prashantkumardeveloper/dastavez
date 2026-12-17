import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { logActivity } from "@/lib/server/audit";

const rotateSchema = z.object({
  mode: z.enum(["KEK_ONLY", "FULL_VAULT_KEY"]),
  kdfSalt: z.string().min(16),
  kdfMemoryKiB: z.number().int().min(1024),
  kdfIterations: z.number().int().min(1),
  kdfParallelism: z.number().int().min(1),
  wrappedVaultKey: z.string().min(16),
  wrapNonce: z.string().min(12),
  recoveryWrappedVaultKey: z.string().min(16).optional(),
  recoveryWrapNonce: z.string().min(12).optional(),
  recoveryKeyFingerprint: z.string().min(8).optional(),
  encryptedPrivateKey: z.string().min(16).optional(),
  privateKeyNonce: z.string().min(12).optional(),
  rewrappedDocuments: z
    .array(
      z.object({
        documentId: z.string().cuid(),
        wrappedDek: z.string().min(12),
        dekNonce: z.string().min(12),
      })
    )
    .optional(),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireAuth();
    const body = await req.json();
    const parsed = rotateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid key rotation payload." }, { status: 400 });
    }

    const d = parsed.data;
    const existingConfig = await prisma.recoveryConfiguration.findUnique({
      where: { userId: user.id },
    });
    if (!existingConfig) {
      return NextResponse.json({ error: "Vault keyring not initialized." }, { status: 404 });
    }

    const nextVersion =
      d.mode === "FULL_VAULT_KEY" ? existingConfig.keyVersion + 1 : existingConfig.keyVersion;

    const updated = await prisma.$transaction(async (tx) => {
      if (d.mode === "FULL_VAULT_KEY" && d.rewrappedDocuments) {
        for (const item of d.rewrappedDocuments) {
          await tx.document.updateMany({
            where: { id: item.documentId, ownerId: user.id, familyId: null },
            data: {
              wrappedDek: item.wrappedDek,
              dekNonce: item.dekNonce,
              keyVersion: nextVersion,
            },
          });
        }
      }

      if (d.encryptedPrivateKey && d.privateKeyNonce) {
        await tx.user.update({
          where: { id: user.id },
          data: {
            encryptedPrivateKey: d.encryptedPrivateKey,
            privateKeyNonce: d.privateKeyNonce,
          },
        });
      }

      return tx.recoveryConfiguration.update({
        where: { userId: user.id },
        data: {
          kdfSalt: d.kdfSalt,
          kdfMemoryKiB: d.kdfMemoryKiB,
          kdfIterations: d.kdfIterations,
          kdfParallelism: d.kdfParallelism,
          wrappedVaultKey: d.wrappedVaultKey,
          wrapNonce: d.wrapNonce,
          ...(d.recoveryWrappedVaultKey
            ? {
                recoveryWrappedVaultKey: d.recoveryWrappedVaultKey,
                recoveryWrapNonce: d.recoveryWrapNonce,
                recoveryKeyFingerprint: d.recoveryKeyFingerprint,
              }
            : {}),
          keyVersion: nextVersion,
          rotatedAt: new Date(),
        },
      });
    });

    await logActivity({
      actorId: user.id,
      action: d.mode === "FULL_VAULT_KEY" ? "VAULT_KEY_ROTATED" : "VAULT_PASSPHRASE_ROTATED",
      targetType: "VAULT_KEY",
      targetId: updated.id,
      metadata: { keyVersion: nextVersion },
      req,
    });

    return NextResponse.json({ recoveryConfiguration: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
