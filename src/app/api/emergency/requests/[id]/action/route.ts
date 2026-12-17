import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ForbiddenError, handleApiError, requireAuth } from "@/lib/server/auth";
import { logActivity } from "@/lib/server/audit";
import {
  EmergencyTransitionError,
  type EmergencyAction,
  type EmergencyActorRole,
  transitionEmergencyRequest,
} from "@/lib/emergency/state-machine";
import { emergencyRequestActionSchema } from "@/lib/validation/schemas";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = emergencyRequestActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid emergency action." }, { status: 400 });
    }

    const reqRecord = await prisma.emergencyRequest.findUnique({
      where: { id },
      include: { emergencyContact: true },
    });
    if (!reqRecord) {
      return NextResponse.json({ error: "Emergency request not found." }, { status: 404 });
    }

    const isOwner = reqRecord.emergencyContact.ownerId === user.id;
    const isNominee =
      reqRecord.requesterUserId === user.id ||
      reqRecord.emergencyContact.nomineeUserId === user.id;

    if (!isOwner && !isNominee) {
      throw new ForbiddenError("Not authorized for this emergency request.");
    }

    const actorRole: EmergencyActorRole = isOwner ? "OWNER" : "NOMINEE";
    const actionMap: Record<"APPROVE" | "REJECT" | "VETO" | "CLAIM", EmergencyAction> = {
      APPROVE: "APPROVE",
      REJECT: "REJECT",
      VETO: "VETO",
      CLAIM: reqRecord.state === "WAITING_PERIOD" ? "RELEASE_AFTER_WAIT" : "CLAIM_APPROVED",
    };

    const result = transitionEmergencyRequest({
      currentState: reqRecord.state,
      action: actionMap[parsed.data.action],
      actorRole,
      waitingPeriodHours: reqRecord.waitingPeriodHours,
      waitUntil: reqRecord.waitUntil,
      expiresAt: reqRecord.expiresAt,
    });

    const updated = await prisma.emergencyRequest.update({
      where: { id },
      data: {
        state: result.nextState,
        reviewedAt: result.reviewedAt ?? reqRecord.reviewedAt,
        releasedAt: result.releasedAt ?? reqRecord.releasedAt,
        expiresAt: result.expiresAt ?? reqRecord.expiresAt,
        decisionNote: parsed.data.decisionNote ?? reqRecord.decisionNote,
      },
    });

    const notifyUserId = isOwner
      ? reqRecord.requesterUserId
      : reqRecord.emergencyContact.ownerId;

    await prisma.notification.create({
      data: {
        userId: notifyUserId,
        type: result.nextState === "RELEASED" || result.nextState === "APPROVED" ? "EMERGENCY_RELEASED" : "SYSTEM",
        title: `Emergency Access Request ${result.nextState.replace(/_/g, " ")}`,
        message: `Emergency request status updated to ${result.nextState}.`,
        link: "/emergency-access",
      },
    });

    await logActivity({
      actorId: user.id,
      familyId: reqRecord.emergencyContact.familyId,
      action: result.auditAction,
      targetType: "EMERGENCY_REQUEST",
      targetId: id,
      metadata: { nextState: result.nextState },
      req,
    });

    return NextResponse.json({ request: updated });
  } catch (err) {
    if (err instanceof EmergencyTransitionError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return handleApiError(err);
  }
}
