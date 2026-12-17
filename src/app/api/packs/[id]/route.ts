import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { logActivity } from "@/lib/server/audit";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth();
    const { id } = await context.params;

    const deleted = await prisma.documentPack.deleteMany({
      where: { id, ownerId: user.id },
    });

    if (deleted.count === 0) {
      return NextResponse.json({ error: "Document pack not found." }, { status: 404 });
    }

    await logActivity({
      actorId: user.id,
      action: "DOCUMENT_PACK_DELETED",
      targetType: "DOCUMENT_PACK",
      targetId: id,
      req,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
