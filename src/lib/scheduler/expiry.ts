import { NotificationType, Prisma, ReminderType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { sendEmail } from "@/lib/server/email";
import { logActivity } from "@/lib/server/audit";
import { transitionEmergencyRequest } from "@/lib/emergency/state-machine";

export interface ReminderDecision {
  reminderType: ReminderType;
  notificationType: NotificationType;
  daysRemaining: number;
  label: string;
}

/**
 * Pure threshold classifier for expiry dates.
 * Returns the highest-urgency matching reminder tier for the current day delta.
 */
export function classifyExpiryReminder(expiryDate: Date, now: Date = new Date()): ReminderDecision | null {
  const msPerDay = 24 * 60 * 60 * 1000;
  const startOfToday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const startOfExpiry = Date.UTC(
    expiryDate.getUTCFullYear(),
    expiryDate.getUTCMonth(),
    expiryDate.getUTCDate()
  );
  const daysRemaining = Math.round((startOfExpiry - startOfToday) / msPerDay);

  if (daysRemaining < 0) {
    return {
      reminderType: "EXPIRED",
      notificationType: "EXPIRED",
      daysRemaining,
      label: `Document expired ${Math.abs(daysRemaining)} day(s) ago`,
    };
  }
  if (daysRemaining <= 7) {
    return {
      reminderType: "DAYS_7",
      notificationType: "EXPIRY_7",
      daysRemaining,
      label:
        daysRemaining === 0
          ? "Document expires today"
          : `Document expires in ${daysRemaining} day(s) (7-day urgent reminder)`,
    };
  }
  if (daysRemaining <= 30) {
    return {
      reminderType: "DAYS_30",
      notificationType: "EXPIRY_30",
      daysRemaining,
      label: `Document expires in ${daysRemaining} day(s) (30-day reminder)`,
    };
  }
  if (daysRemaining <= 90) {
    return {
      reminderType: "DAYS_90",
      notificationType: "EXPIRY_90",
      daysRemaining,
      label: `Document expires in ${daysRemaining} day(s) (90-day early reminder)`,
    };
  }

  return null;
}

export interface SchedulerRunSummary {
  checkedDocuments: number;
  remindersCreated: number;
  duplicatesSkipped: number;
  emailsAttempted: number;
  emergencyRequestsReleased: number;
  emergencyRequestsExpired: number;
}

/**
 * Idempotent background scheduler that:
 * 1. Scans documents with plaintext expiryDate metadata.
 * 2. Inserts ExpiryReminder rows guarded by @@unique([documentId, reminderType]).
 *    If already sent, P2002 unique violation or pre-check skips duplicate alerts!
 * 3. Advances elapsed WAITING_PERIOD emergency requests to RELEASED (server-controlled release).
 */
export async function runExpiryAndEmergencyScheduler(now: Date = new Date()): Promise<SchedulerRunSummary> {
  const summary: SchedulerRunSummary = {
    checkedDocuments: 0,
    remindersCreated: 0,
    duplicatesSkipped: 0,
    emailsAttempted: 0,
    emergencyRequestsReleased: 0,
    emergencyRequestsExpired: 0,
  };

  const candidates = await prisma.documentMetadata.findMany({
    where: {
      expiryDate: { not: null },
      renewalStatus: { not: "RENEWED" },
    },
    include: {
      document: {
        include: {
          owner: {
            select: { id: true, email: true, name: true },
          },
        },
      },
    },
  });

  summary.checkedDocuments = candidates.length;

  for (const meta of candidates) {
    if (!meta.expiryDate) continue;
    const decision = classifyExpiryReminder(meta.expiryDate, now);
    if (!decision) continue;

    const existingReminder = await prisma.expiryReminder.findUnique({
      where: {
        documentId_reminderType: {
          documentId: meta.documentId,
          reminderType: decision.reminderType,
        },
      },
    });
    if (existingReminder) {
      summary.duplicatesSkipped += 1;
      continue;
    }

    // Idempotent insert: also guarded by @@unique([documentId, reminderType]) for concurrency
    try {
      await prisma.expiryReminder.create({
        data: {
          documentId: meta.documentId,
          reminderType: decision.reminderType,
          scheduledFor: now,
          sentAt: now,
          channel: "IN_APP_AND_EMAIL",
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        summary.duplicatesSkipped += 1;
        continue;
      }
      throw err;
    }

    summary.remindersCreated += 1;

    const owner = meta.document.owner;
    const categoryLabel = meta.category.replace(/_/g, " ");
    const expiryIso = meta.expiryDate.toISOString().slice(0, 10);

    await prisma.notification.create({
      data: {
        userId: owner.id,
        type: decision.notificationType,
        title: `${categoryLabel} document ${decision.reminderType === "EXPIRED" ? "expired" : "expiring soon"}`,
        message: `${decision.label} (Expiry: ${expiryIso}). Open your vault locally to view encrypted details.`,
        link: `/documents/${meta.documentId}`,
        metadata: {
          documentId: meta.documentId,
          category: meta.category,
          reminderType: decision.reminderType,
          expiryDate: expiryIso,
        },
      },
    });

    summary.emailsAttempted += 1;
    await sendEmail({
      to: owner.email,
      subject: `[Dastavez] ${decision.label} (${categoryLabel})`,
      text: `Hello ${owner.name},\n\nYour ${categoryLabel} document in Dastavez has an upcoming or past expiry date (${expiryIso}).\nStatus: ${decision.label}.\n\nBecause Dastavez uses zero-knowledge encryption, document titles remain encrypted. Sign in and unlock your vault to inspect and renew this document.\n`,
      html: `<p>Hello <strong>${owner.name}</strong>,</p><p>Your <strong>${categoryLabel}</strong> document in Dastavez requires attention:</p><p><strong>${decision.label}</strong> (Expiry date: <code>${expiryIso}</code>).</p><p>Because Dastavez uses zero-knowledge encryption, document titles remain encrypted on the server. Unlock your vault locally to review and renew.</p>`,
    }).catch((err) => {
      console.error("[Scheduler Email Error]", err);
    });
  }

  // Advance elapsed emergency access waiting periods
  const waitingRequests = await prisma.emergencyRequest.findMany({
    where: {
      state: "WAITING_PERIOD",
      waitUntil: { lte: now },
    },
    include: {
      emergencyContact: true,
    },
  });

  for (const reqRecord of waitingRequests) {
    const transition = transitionEmergencyRequest({
      currentState: "WAITING_PERIOD",
      action: "RELEASE_AFTER_WAIT",
      actorRole: "SCHEDULER",
      now,
      waitingPeriodHours: reqRecord.waitingPeriodHours,
      waitUntil: reqRecord.waitUntil,
      expiresAt: reqRecord.expiresAt,
    });

    await prisma.emergencyRequest.update({
      where: { id: reqRecord.id },
      data: {
        state: transition.nextState,
        releasedAt: transition.releasedAt,
      },
    });

    await prisma.notification.create({
      data: {
        userId: reqRecord.requesterUserId,
        type: "EMERGENCY_RELEASED",
        title: "Emergency Vault Access Released",
        message: `The ${reqRecord.waitingPeriodHours}-hour waiting period elapsed without veto. You may now retrieve and locally unseal the wrapped vault key.`,
        link: "/emergency-access",
      },
    });

    await prisma.notification.create({
      data: {
        userId: reqRecord.emergencyContact.ownerId,
        type: "EMERGENCY_RELEASED",
        title: "Emergency Access Automatically Released",
        message: `Emergency access requested by ${reqRecord.emergencyContact.nomineeName} was released after the waiting period ended without a veto.`,
        link: "/emergency-access",
      },
    });

    await logActivity({
      actorId: reqRecord.emergencyContact.ownerId,
      familyId: reqRecord.emergencyContact.familyId,
      action: transition.auditAction,
      targetType: "EMERGENCY_REQUEST",
      targetId: reqRecord.id,
      metadata: { reason: "WAITING_PERIOD_ELAPSED" },
    });

    summary.emergencyRequestsReleased += 1;
  }

  // Expire unclaimed APPROVED requests past expiresAt
  const expiredApproved = await prisma.emergencyRequest.findMany({
    where: {
      state: { in: ["PENDING", "APPROVED"] },
      expiresAt: { lte: now },
    },
  });

  for (const reqRecord of expiredApproved) {
    const transition = transitionEmergencyRequest({
      currentState: reqRecord.state,
      action: "EXPIRE",
      actorRole: "SCHEDULER",
      now,
      waitingPeriodHours: reqRecord.waitingPeriodHours,
      waitUntil: reqRecord.waitUntil,
      expiresAt: reqRecord.expiresAt,
    });

    await prisma.emergencyRequest.update({
      where: { id: reqRecord.id },
      data: { state: transition.nextState },
    });
    summary.emergencyRequestsExpired += 1;
  }

  return summary;
}
