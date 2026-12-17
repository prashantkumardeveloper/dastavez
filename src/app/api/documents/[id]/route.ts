import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { requireDocumentAccess } from "@/lib/server/family-auth";
import { getStorageProvider } from "@/lib/server/storage";
import { logActivity } from "@/lib/server/audit";
import { updateDocumentSchema } from "@/lib/validation/schemas";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth();
    const { id } = await context.params;
    const access = await requireDocumentAccess(id, user.id, "READ");

    const fullDoc = await prisma.document.findUnique({
      where: { id: access.document.id },
      include: {
        metadata: true,
        family: { select: { id: true, name: true } },
        owner: { select: { id: true, name: true, email: true } },
        expiryReminders: { orderBy: { createdAt: "desc" } },
      },
    });

    return NextResponse.json({ document: fullDoc, role: access.role });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth();
    const { id } = await context.params;
    const access = await requireDocumentAccess(id, user.id, "WRITE");

    const body = await req.json();
    const parsed = updateDocumentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid update payload", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const updated = await prisma.$transaction(async (tx) => {
      if (d.wrappedDek && d.dekNonce) {
        await tx.document.update({
          where: { id },
          data: { wrappedDek: d.wrappedDek, dekNonce: d.dekNonce },
        });
      }

      await tx.documentMetadata.update({
        where: { documentId: id },
        data: {
          ...(d.encryptedMetadata ? { encryptedMetadata: d.encryptedMetadata } : {}),
          ...(d.metaNonce ? { metaNonce: d.metaNonce } : {}),
          ...(d.category ? { category: d.category } : {}),
          ...(d.issueDate !== undefined
            ? { issueDate: d.issueDate ? new Date(d.issueDate) : null }
            : {}),
          ...(d.expiryDate !== undefined
            ? { expiryDate: d.expiryDate ? new Date(d.expiryDate) : null }
            : {}),
          ...(d.renewalStatus ? { renewalStatus: d.renewalStatus } : {}),
          ...(d.renewalChecklist !== undefined ? { renewalChecklist: d.renewalChecklist } : {}),
        },
      });

      // If expiryDate changed or marked RENEWED, clear stale reminder records so next cycle is tracked freshly
      if (d.expiryDate !== undefined || d.renewalStatus === "RENEWED") {
        await tx.expiryReminder.deleteMany({ where: { documentId: id } });
      }

      return tx.document.findUnique({
        where: { id },
        include: {
          metadata: true,
          family: { select: { id: true, name: true } },
          expiryReminders: true,
        },
      });
    });

    await logActivity({
      actorId: user.id,
      familyId: access.document.familyId,
      action: "DOCUMENT_UPDATED",
      targetType: "DOCUMENT",
      targetId: id,
      metadata: {
        category: d.category,
        renewalStatus: d.renewalStatus,
      },
      req,
    });

    return NextResponse.json({ document: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth();
    const { id } = await context.params;
    const access = await requireDocumentAccess(id, user.id, "DELETE");

    const storage = getStorageProvider();
    await storage.deleteObject(access.document.storageKey);

    await prisma.document.delete({ where: { id } });

    await logActivity({
      actorId: user.id,
      familyId: access.document.familyId,
      action: "DOCUMENT_DELETED",
      targetType: "DOCUMENT",
      targetId: id,
      req,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
