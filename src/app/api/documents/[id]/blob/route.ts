import { NextResponse } from "next/server";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { requireDocumentAccess } from "@/lib/server/family-auth";
import { getStorageProvider } from "@/lib/server/storage";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth();
    const { id } = await context.params;
    const access = await requireDocumentAccess(id, user.id, "READ");

    const storage = getStorageProvider();
    const encryptedBytes = await storage.getObject(access.document.storageKey);

    return new NextResponse(Buffer.from(encryptedBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Cache-Control": "no-store",
        "X-Dastavez-Checksum": access.document.checksumSha256,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
