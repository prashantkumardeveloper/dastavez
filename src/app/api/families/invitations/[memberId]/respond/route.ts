import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { logActivity } from "@/lib/server/audit";

const respondSchema = z.object({
  decision: z.enum(["ACCEPT", "DECLINE"]),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ memberId: string }> }
) {
  try {
    const { user } = await requireAuth();
    const { memberId } = await context.params;
    const body = await req.json();
    const parsed = respondSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid invitation response." }, { status: 400 });
    }

    const invite = await prisma.familyMember.findUnique({
      where: { id: memberId },
      include: { family: true },
    });

    if (!invite || (invite.userId !== user.id && invite.invitedEmail !== user.email)) {
      return NextResponse.json({ error: "Invitation not found." }, { status: 404 });
    }

    const updated = await prisma.familyMember.update({
      where: { id: memberId },
      data: {
        userId: user.id,
        status: parsed.data.decision === "ACCEPT" ? "ACTIVE" : "REVOKED",
        joinedAt: parsed.data.decision === "ACCEPT" ? new Date() : null,
      },
    });

    await prisma.notification.create({
      data: {
        userId: invite.family.ownerId,
        type: "SYSTEM",
        title: `Family invitation ${parsed.data.decision === "ACCEPT" ? "accepted" : "declined"}`,
        message: `${user.name} (${user.email}) ${
          parsed.data.decision === "ACCEPT" ? "joined" : "declined"
        } "${invite.family.name}".${
          parsed.data.decision === "ACCEPT" ? " Open Family Members to verify their vault key wrap." : ""
        }`,
        link: "/family-members",
      },
    });

    await logActivity({
      actorId: user.id,
      familyId: invite.familyId,
      action:
        parsed.data.decision === "ACCEPT" ? "FAMILY_INVITATION_ACCEPTED" : "FAMILY_INVITATION_DECLINED",
      targetType: "FAMILY_MEMBER",
      targetId: memberId,
      req,
    });

    return NextResponse.json({ member: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
