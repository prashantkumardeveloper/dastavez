import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { logActivity } from "@/lib/server/audit";

const recoverSchema = z.object({
  kdfSalt: z.string().min(16),
  kdfMemoryKiB: z.number().int().min(1024),
  kdfIterations: z.number().int().min(1),
  kdfParallelism: z.number().int().min(1),
  wrappedVaultKey: z.string().min(16),
  wrapNonce: z.string().min(12),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireAuth();
    const body = await req.json();
    const parsed = recoverSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid recovery update payload." }, { status: 400 });
    }

    const updated = await prisma.recoveryConfiguration.update({
      where: { userId: user.id },
      data: {
        kdfSalt: parsed.data.kdfSalt,
        kdfMemoryKiB: parsed.data.kdfMemoryKiB,
        kdfIterations: parsed.data.kdfIterations,
        kdfParallelism: parsed.data.kdfParallelism,
        wrappedVaultKey: parsed.data.wrappedVaultKey,
        wrapNonce: parsed.data.wrapNonce,
        recoveryVerifiedAt: new Date(),
      },
    });

    await logActivity({
      actorId: user.id,
      action: "VAULT_RECOVERED_VIA_RECOVERY_KEY",
      targetType: "VAULT_KEY",
      targetId: updated.id,
      req,
    });

    return NextResponse.json({ recoveryConfiguration: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
