import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/server/auth";

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const share = await prisma.shareLink.findUnique({
      where: { shareToken: token },
      select: {
        id: true,
        title: true,
        payloadNonce: true,
        passphraseProtected: true,
        shareSalt: true,
        maxViews: true,
        viewCount: true,
        expiresAt: true,
        revokedAt: true,
        createdAt: true,
        owner: { select: { name: true } },
      },
    });

    if (!share) {
      return NextResponse.json({ error: "Share link not found." }, { status: 404 });
    }
    if (share.revokedAt) {
      return NextResponse.json({ error: "This share link has been revoked by its owner." }, { status: 410 });
    }
    if (share.expiresAt < new Date()) {
      return NextResponse.json({ error: "This share link has expired." }, { status: 410 });
    }
    if (share.maxViews && share.viewCount >= share.maxViews) {
      return NextResponse.json({ error: "Maximum view limit reached for this share link." }, { status: 410 });
    }

    return NextResponse.json({ share });
  } catch (err) {
    return handleApiError(err);
  }
}
