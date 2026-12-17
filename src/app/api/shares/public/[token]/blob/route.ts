import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/server/auth";
import { getStorageProvider } from "@/lib/server/storage";

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const share = await prisma.shareLink.findUnique({
      where: { shareToken: token },
    });

    if (!share || share.revokedAt || share.expiresAt < new Date()) {
      return NextResponse.json({ error: "Share link is unavailable or expired." }, { status: 410 });
    }

    if (share.maxViews && share.viewCount >= share.maxViews) {
      return NextResponse.json({ error: "Maximum view limit reached." }, { status: 410 });
    }

    const storage = getStorageProvider();
    const bytes = await storage.getObject(share.storageKey);

    await prisma.shareLink.update({
      where: { id: share.id },
      data: { viewCount: { increment: 1 } },
    });

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
