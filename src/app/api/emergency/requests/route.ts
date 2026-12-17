import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { logActivity } from "@/lib/server/audit";
import { sendEmail } from "@/lib/server/email";
import { transitionEmergencyRequest } from "@/lib/emergency/state-machine";

const requestSchema = z.object({
  emergencyContactId: z.string().cuid(),
  reason: z.string().trim().min(5, "Provide a brief reason for emergency access.").max(400),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireAuth();
    const body = await req.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid emergency access request." }, { status: 400 });
    }

    const contact = await prisma.emergencyContact.findUnique({
      where: { id: parsed.data.emergencyContactId },
      include: { owner: { select: { id: true, name: true, email: true } } },
    });

    if (
      !contact ||
      (contact.nomineeUserId !== user.id && contact.nomineeEmail !== user.email) ||
      contact.status === "REVOKED"
    ) {
      return NextResponse.json({ error: "Emergency contact designation not found." }, { status: 403 });
    }

    if (!contact.wrappedVaultKeyId) {
      return NextResponse.json(
        { error: "Owner has not sealed their vault key for your public key yet." },
        { status: 400 }
      );
    }

    const activeExisting = await prisma.emergencyRequest.findFirst({
      where: {
        emergencyContactId: contact.id,
        state: { in: ["PENDING", "WAITING_PERIOD", "APPROVED"] },
      },
    });
    if (activeExisting) {
      return NextResponse.json(
        { error: "An active emergency access request already exists for this vault." },
        { status: 409 }
      );
    }

    const now = new Date();
    const transition = transitionEmergencyRequest({
      currentState: "PENDING",
      action: "START_WAITING_PERIOD",
      actorRole: "NOMINEE",
      now,
      waitingPeriodHours: contact.waitingPeriodHours,
    });

    const created = await prisma.emergencyRequest.create({
      data: {
        emergencyContactId: contact.id,
        requesterUserId: user.id,
        state: transition.nextState,
        reason: parsed.data.reason,
        waitingPeriodHours: contact.waitingPeriodHours,
        waitStartedAt: transition.waitStartedAt,
        waitUntil: transition.waitUntil,
        expiresAt: transition.expiresAt,
      },
    });

    await prisma.notification.create({
      data: {
        userId: contact.ownerId,
        type: "EMERGENCY_REQUEST",
        title: "Urgent: Emergency Vault Access Requested",
        message: `${user.name} requested emergency access (${contact.waitingPeriodHours}h waiting period). Approve, reject, or veto immediately if unexpected.`,
        link: "/emergency-access",
      },
    });

    await sendEmail({
      to: contact.owner.email,
      subject: "[URGENT - Dastavez] Emergency Vault Access Requested",
      text: `${user.name} (${user.email}) has requested emergency access to your Dastavez vault.\nReason: ${parsed.data.reason}\nWaiting period ends: ${transition.waitUntil?.toISOString()}\nLog in immediately to approve, reject, or veto this request.`,
      html: `<p><strong>Urgent Security Notice:</strong> ${user.name} requested emergency access to your vault.</p><p><strong>Reason:</strong> ${parsed.data.reason}</p><p>If you did not expect this, log in to Dastavez immediately and click <strong>Veto</strong> before <code>${transition.waitUntil?.toISOString()}</code>.</p>`,
    }).catch(() => {});

    await logActivity({
      actorId: user.id,
      familyId: contact.familyId,
      action: "EMERGENCY_ACCESS_REQUESTED",
      targetType: "EMERGENCY_REQUEST",
      targetId: created.id,
      metadata: { waitingPeriodHours: contact.waitingPeriodHours },
      req,
    });

    return NextResponse.json({ request: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
