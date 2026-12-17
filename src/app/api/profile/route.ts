import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { logActivity } from "@/lib/server/audit";

const profileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(30).optional().nullable(),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export async function PATCH(req: Request) {
  try {
    const { user } = await requireAuth();
    const body = await req.json();
    const parsed = profileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid profile fields." }, { status: 400 });
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        name: parsed.data.name,
        phone: parsed.data.phone ?? null,
        ...(parsed.data.avatarColor ? { avatarColor: parsed.data.avatarColor } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        avatarColor: true,
        publicKey: true,
        createdAt: true,
      },
    });

    await logActivity({
      actorId: user.id,
      action: "PROFILE_UPDATED",
      targetType: "USER",
      targetId: user.id,
      req,
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
