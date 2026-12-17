import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ForbiddenError, handleApiError, requireAuth } from "@/lib/server/auth";
import { canNomineeRetrieveKey, transitionEmergencyRequest } from "@/lib/emergency/state-machine";
import { logActivity } from "@/lib/server/audit";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth();
    const { id } = await context.params;

    const reqRecord = await prisma.emergencyRequest.findUnique({
      where: { id },
      include: { emergencyContact: true },
    });

    if (!reqRecord) {
      return NextResponse.json({ error: "Emergency request not found." }, { status: 404 });
    }

    if (reqRecord.requesterUserId !== user.id) {
      throw new ForbiddenError("Only the requesting nominee can retrieve the wrapped key.");
    }

    // Auto-release if waiting period has elapsed
    let currentState = reqRecord.state;
    if (
      currentState === "WAITING_PERIOD" &&
      reqRecord.waitUntil &&
      Date.now() >= reqRecord.waitUntil.getTime()
    ) {
      const transition = transitionEmergencyRequest({
        currentState: "WAITING_PERIOD",
        action: "RELEASE_AFTER_WAIT",
        actorRole: "NOMINEE",
        waitingPeriodHours: reqRecord.waitingPeriodHours,
        waitUntil: reqRecord.waitUntil,
      });
      await prisma.emergencyRequest.update({
        where: { id },
        data: { state: transition.nextState, releasedAt: transition.releasedAt },
      });
      currentState = transition.nextState;
    }

    if (!canNomineeRetrieveKey(currentState)) {
      throw new ForbiddenError(
        `Emergency access is currently "${currentState}". Key retrieval is permitted only after approval or waiting-period release.`
      );
    }

    if (!reqRecord.emergencyContact.wrappedVaultKeyId) {
      return NextResponse.json({ error: "Wrapped vault key not found." }, { status: 404 });
    }

    const wrappedKey = await prisma.wrappedVaultKey.findUnique({
      where: { id: reqRecord.emergencyContact.wrappedVaultKeyId },
    });

    if (!wrappedKey) {
      return NextResponse.json({ error: "Wrapped vault key record missing." }, { status: 404 });
    }

    // Fetch owner's encrypted documents so the nominee can decrypt them locally after unsealing
    const ownerDocuments = await prisma.document.findMany({
      where: {
        ownerId: reqRecord.emergencyContact.ownerId,
        familyId: reqRecord.emergencyContact.familyId ?? null,
      },
      include: { metadata: true },
      orderBy: { createdAt: "desc" },
    });

    await logActivity({
      actorId: user.id,
      familyId: reqRecord.emergencyContact.familyId,
      action: "EMERGENCY_WRAPPED_KEY_RETRIEVED",
      targetType: "EMERGENCY_REQUEST",
      targetId: id,
      req,
    });

    return NextResponse.json({
      state: currentState,
      sealedVaultKey: wrappedKey.wrappedKey,
      documents: ownerDocuments,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
