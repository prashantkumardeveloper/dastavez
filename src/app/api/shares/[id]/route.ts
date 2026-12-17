import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { getStorageProvider } from "@/lib/server/storage";
import { logActivity } from "@/lib/server/audit";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth();
    const { id } = await context.params;

    const existing = await prisma.shareLink.findFirst({
      where: { id, ownerId: user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Share link not found." }, { status: 404 });
    }

    const updated = await prisma.shareLink.update({
      where: { id },
      data: { revokedAt: new Date() },
    });

    const storage = getStorageProvider();
    await storage.deleteObject(existing.storageKey).catch(() => {});

    await logActivity({
      actorId: user.id,
      action: "SHARING_LINK_REVOKED",
      targetType: "SHARE_LINK",
      targetId: id,
      req,
    });

    return NextResponse.json({ shareLink: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
