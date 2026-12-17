import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { getStorageProvider } from "@/lib/server/storage";
import { logActivity } from "@/lib/server/audit";

export async function GET(req: Request) {
  try {
    const { user } = await requireAuth();
    const { searchParams } = new URL(req.url);
    const includeBlobs = searchParams.get("includeBlobs") === "true";

    const [recoveryConfiguration, documents] = await Promise.all([
      prisma.recoveryConfiguration.findUnique({ where: { userId: user.id } }),
      prisma.document.findMany({
        where: { ownerId: user.id, familyId: null },
        include: { metadata: true },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    const storage = getStorageProvider();

    const exportedDocs = await Promise.all(
      documents.map(async (doc) => {
        let encryptedFileBase64: string | undefined;
        if (includeBlobs) {
          const bytes = await storage.getObject(doc.storageKey).catch(() => null);
          if (bytes) {
            encryptedFileBase64 = Buffer.from(bytes).toString("base64");
          }
        }
        return {
          id: doc.id,
          fileNonce: doc.fileNonce,
          wrappedDek: doc.wrappedDek,
          dekNonce: doc.dekNonce,
          keyVersion: doc.keyVersion,
          checksumSha256: doc.checksumSha256,
          encryptedSize: doc.encryptedSize,
          metadata: doc.metadata
            ? {
                encryptedMetadata: doc.metadata.encryptedMetadata,
                metaNonce: doc.metadata.metaNonce,
                category: doc.metadata.category,
                issueDate: doc.metadata.issueDate,
                expiryDate: doc.metadata.expiryDate,
                renewalStatus: doc.metadata.renewalStatus,
              }
            : null,
          ...(encryptedFileBase64 ? { encryptedFileBase64 } : {}),
        };
      })
    );

    await logActivity({
      actorId: user.id,
      action: includeBlobs ? "VAULT_ENCRYPTED_BACKUP_EXPORTED" : "VAULT_METADATA_EXPORTED",
      targetType: "VAULT_BACKUP",
      metadata: { documentCount: exportedDocs.length, includeBlobs },
      req,
    });

    return NextResponse.json({
      schemaVersion: "dastavez-backup-v1",
      exportedAt: new Date().toISOString(),
      ownerEmail: user.email,
      recoveryConfiguration,
      documents: exportedDocs,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
