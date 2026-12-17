import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { getStorageProvider } from "@/lib/server/storage";
import { logActivity } from "@/lib/server/audit";
import { createShareLinkSchema } from "@/lib/validation/schemas";

export async function GET() {
  try {
    const { user } = await requireAuth();
    const shareLinks = await prisma.shareLink.findMany({
      where: { ownerId: user.id },
      include: {
        pack: { select: { id: true, title: true, packType: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ shareLinks });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await requireAuth();
    const body = await req.json();
    const parsed = createShareLinkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const encryptedBytes = new Uint8Array(Buffer.from(d.encryptedPayloadBase64, "base64"));
    const shareToken = randomBytes(24).toString("base64url");
    const storageKey = `shares/${user.id}/${shareToken}.enc`;

    const storage = getStorageProvider();
    await storage.putObject(storageKey, encryptedBytes);

    const expiresAt = new Date(Date.now() + d.expiresInHours * 60 * 60 * 1000);

    const shareLink = await prisma.shareLink.create({
      data: {
        ownerId: user.id,
        packId: d.packId ?? null,
        shareToken,
        title: d.title,
        documentIds: d.documentIds,
        storageKey,
        payloadNonce: d.payloadNonce,
        passphraseProtected: d.passphraseProtected,
        shareSalt: d.shareSalt ?? null,
        maxViews: d.maxViews ?? null,
        expiresAt,
      },
    });

    await logActivity({
      actorId: user.id,
      action: "SHARING_LINK_CREATED",
      targetType: "SHARE_LINK",
      targetId: shareLink.id,
      metadata: {
        documentCount: d.documentIds.length,
        passphraseProtected: d.passphraseProtected,
        expiresAt: expiresAt.toISOString(),
      },
      req,
    });

    return NextResponse.json({ shareLink }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
