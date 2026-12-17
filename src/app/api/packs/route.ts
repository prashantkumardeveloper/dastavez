import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { logActivity } from "@/lib/server/audit";
import { createDocumentPackSchema } from "@/lib/validation/schemas";

export async function GET() {
  try {
    const { user } = await requireAuth();
    const packs = await prisma.documentPack.findMany({
      where: { ownerId: user.id },
      include: {
        shareLinks: {
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ packs });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await requireAuth();
    const body = await req.json();
    const parsed = createDocumentPackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const pack = await prisma.documentPack.create({
      data: {
        ownerId: user.id,
        title: parsed.data.title,
        packType: parsed.data.packType,
        description: parsed.data.description || null,
        documentIds: parsed.data.documentIds,
        encryptedManifest: parsed.data.encryptedManifest,
        manifestNonce: parsed.data.manifestNonce,
      },
    });

    await logActivity({
      actorId: user.id,
      action: "DOCUMENT_PACK_CREATED",
      targetType: "DOCUMENT_PACK",
      targetId: pack.id,
      metadata: { packType: pack.packType, documentCount: pack.documentIds.length },
      req,
    });

    return NextResponse.json({ pack }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
