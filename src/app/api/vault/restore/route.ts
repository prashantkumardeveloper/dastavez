import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { getStorageProvider } from "@/lib/server/storage";
import { logActivity } from "@/lib/server/audit";
import { DOCUMENT_CATEGORY_ENUM, RENEWAL_STATUS_ENUM } from "@/lib/validation/schemas";

const restoreBackupSchema = z.object({
  schemaVersion: z.literal("dastavez-backup-v1"),
  documents: z.array(
    z.object({
      fileNonce: z.string().min(12),
      wrappedDek: z.string().min(12),
      dekNonce: z.string().min(12),
      checksumSha256: z.string().length(64),
      encryptedFileBase64: z.string().min(4),
      metadata: z.object({
        encryptedMetadata: z.string().min(12),
        metaNonce: z.string().min(12),
        category: DOCUMENT_CATEGORY_ENUM.default("OTHER"),
        issueDate: z.string().nullable().optional(),
        expiryDate: z.string().nullable().optional(),
        renewalStatus: RENEWAL_STATUS_ENUM.default("ACTIVE"),
      }),
    })
  ),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireAuth();
    const body = await req.json();
    const parsed = restoreBackupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid encrypted backup archive format." }, { status: 400 });
    }

    const storage = getStorageProvider();
    let restoredCount = 0;

    for (const doc of parsed.data.documents) {
      const bytes = new Uint8Array(Buffer.from(doc.encryptedFileBase64, "base64"));
      const storageKey = `vault/${user.id}/${randomUUID()}.enc`;
      await storage.putObject(storageKey, bytes);

      await prisma.document.create({
        data: {
          ownerId: user.id,
          storageKey,
          storageBucket: storage.bucketName,
          encryptedSize: bytes.byteLength,
          fileNonce: doc.fileNonce,
          wrappedDek: doc.wrappedDek,
          dekNonce: doc.dekNonce,
          checksumSha256: doc.checksumSha256,
          metadata: {
            create: {
              encryptedMetadata: doc.metadata.encryptedMetadata,
              metaNonce: doc.metadata.metaNonce,
              category: doc.metadata.category,
              issueDate: doc.metadata.issueDate ? new Date(doc.metadata.issueDate) : null,
              expiryDate: doc.metadata.expiryDate ? new Date(doc.metadata.expiryDate) : null,
              renewalStatus: doc.metadata.renewalStatus,
            },
          },
        },
      });
      restoredCount += 1;
    }

    await logActivity({
      actorId: user.id,
      action: "VAULT_RESTORED_FROM_BACKUP",
      targetType: "VAULT_BACKUP",
      metadata: { restoredCount },
      req,
    });

    return NextResponse.json({ ok: true, restoredCount });
  } catch (err) {
    return handleApiError(err);
  }
}
