import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { requireFamilyRole } from "@/lib/server/family-auth";
import { getStorageProvider } from "@/lib/server/storage";
import { logActivity } from "@/lib/server/audit";
import { createDocumentSchema } from "@/lib/validation/schemas";

export async function GET(req: Request) {
  try {
    const { user } = await requireAuth();
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category");
    const familyId = searchParams.get("familyId");
    const scope = searchParams.get("scope") ?? "all"; // personal | family | all

    const memberships = await prisma.familyMember.findMany({
      where: { userId: user.id, status: "ACTIVE" },
      select: { familyId: true, role: true },
    });
    const ownedFamilies = await prisma.family.findMany({
      where: { ownerId: user.id },
      select: { id: true },
    });
    const accessibleFamilyIds = Array.from(
      new Set([...memberships.map((m) => m.familyId), ...ownedFamilies.map((f) => f.id)])
    );

    let whereClause: Record<string, unknown> = {};
    if (familyId) {
      if (!accessibleFamilyIds.includes(familyId)) {
        return NextResponse.json({ error: "Access denied to family vault." }, { status: 403 });
      }
      whereClause = { familyId };
    } else if (scope === "personal") {
      whereClause = { ownerId: user.id, familyId: null };
    } else if (scope === "family") {
      whereClause =
        accessibleFamilyIds.length > 0 ? { familyId: { in: accessibleFamilyIds } } : { id: "__none__" };
    } else {
      whereClause = {
        OR: [
          { ownerId: user.id },
          ...(accessibleFamilyIds.length > 0 ? [{ familyId: { in: accessibleFamilyIds } }] : []),
        ],
      };
    }

    const documents = await prisma.document.findMany({
      where: {
        ...whereClause,
        ...(category && category !== "ALL"
          ? {
              metadata: {
                is: {
                  category: category as never,
                },
              },
            }
          : {}),
      },
      include: {
        metadata: true,
        family: { select: { id: true, name: true } },
        owner: { select: { id: true, name: true, email: true } },
        expiryReminders: { orderBy: { createdAt: "desc" } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ documents });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await requireAuth();
    const body = await req.json();
    const parsed = createDocumentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.familyId) {
      await requireFamilyRole(d.familyId, user.id, ["OWNER", "EDITOR"]);
    }

    const encryptedBytes = new Uint8Array(Buffer.from(d.encryptedFileBase64, "base64"));
    if (encryptedBytes.byteLength === 0) {
      return NextResponse.json({ error: "Encrypted payload cannot be empty." }, { status: 400 });
    }
    if (encryptedBytes.byteLength > 25 * 1024 * 1024) {
      return NextResponse.json({ error: "Encrypted file exceeds 25 MB upload limit." }, { status: 413 });
    }

    const storage = getStorageProvider();
    const storageKey = d.familyId
      ? `family/${d.familyId}/${randomUUID()}.enc`
      : `vault/${user.id}/${randomUUID()}.enc`;

    await storage.putObject(storageKey, encryptedBytes);

    const created = await prisma.document.create({
      data: {
        ownerId: user.id,
        familyId: d.familyId ?? null,
        storageKey,
        storageBucket: storage.bucketName,
        encryptedSize: encryptedBytes.byteLength,
        fileNonce: d.fileNonce,
        wrappedDek: d.wrappedDek,
        dekNonce: d.dekNonce,
        checksumSha256: d.checksumSha256,
        ocrProcessed: d.ocrProcessed,
        metadata: {
          create: {
            encryptedMetadata: d.encryptedMetadata,
            metaNonce: d.metaNonce,
            category: d.category,
            issueDate: d.issueDate ? new Date(d.issueDate) : null,
            expiryDate: d.expiryDate ? new Date(d.expiryDate) : null,
            renewalStatus: d.renewalStatus,
          },
        },
      },
      include: {
        metadata: true,
        family: { select: { id: true, name: true } },
      },
    });

    await logActivity({
      actorId: user.id,
      familyId: d.familyId ?? null,
      action: "DOCUMENT_UPLOADED",
      targetType: "DOCUMENT",
      targetId: created.id,
      metadata: {
        category: d.category,
        encryptedSize: encryptedBytes.byteLength,
        hasExpiryDate: Boolean(d.expiryDate),
      },
      req,
    });

    return NextResponse.json({ document: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
