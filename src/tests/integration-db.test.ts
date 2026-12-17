import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/server/password";
import { requireDocumentAccess } from "@/lib/server/family-auth";
import { logActivity } from "@/lib/server/audit";
import { runExpiryAndEmergencyScheduler } from "@/lib/scheduler/expiry";
import {
  encryptDocumentForUpload,
  FAST_TEST_ARGON2_PARAMS,
  initializeVaultKeyring,
  sealForPublicKey,
  utf8ToBytes,
} from "@/lib/crypto";
import { transitionEmergencyRequest } from "@/lib/emergency/state-machine";

describe("PostgreSQL Integration: Auth, RBAC, Idempotent Scheduler, Audit & Emergency Flow", () => {
  const testRunTag = `test-${Date.now()}`;
  const ownerEmail = `owner-${testRunTag}@dastavez.test`;
  const nomineeEmail = `nominee-${testRunTag}@dastavez.test`;
  const strangerEmail = `stranger-${testRunTag}@dastavez.test`;

  let ownerId = "";
  let nomineeId = "";
  let strangerId = "";
  let documentId = "";
  let familyId = "";

  beforeAll(async () => {
    const ownerKeys = await initializeVaultKeyring("OwnerPass#123", FAST_TEST_ARGON2_PARAMS);
    const nomineeKeys = await initializeVaultKeyring("NomineePass#123", FAST_TEST_ARGON2_PARAMS);
    const { hash, salt } = await hashPassword("LoginPass#123");

    const owner = await prisma.user.create({
      data: {
        name: "Test Owner",
        email: ownerEmail,
        passwordHash: hash,
        passwordSalt: salt,
        publicKey: ownerKeys.publicKey,
        encryptedPrivateKey: ownerKeys.encryptedPrivateKey,
        privateKeyNonce: ownerKeys.privateKeyNonce,
      },
    });
    ownerId = owner.id;

    const nominee = await prisma.user.create({
      data: {
        name: "Test Nominee",
        email: nomineeEmail,
        passwordHash: hash,
        passwordSalt: salt,
        publicKey: nomineeKeys.publicKey,
        encryptedPrivateKey: nomineeKeys.encryptedPrivateKey,
        privateKeyNonce: nomineeKeys.privateKeyNonce,
      },
    });
    nomineeId = nominee.id;

    const stranger = await prisma.user.create({
      data: {
        name: "Stranger User",
        email: strangerEmail,
        passwordHash: hash,
        passwordSalt: salt,
      },
    });
    strangerId = stranger.id;

    // Create a family with nominee as VIEWER
    const fam = await prisma.family.create({
      data: {
        name: `Family-${testRunTag}`,
        ownerId,
        members: {
          create: [
            {
              userId: ownerId,
              invitedEmail: ownerEmail,
              role: "OWNER",
              status: "ACTIVE",
              invitedById: ownerId,
            },
            {
              userId: nomineeId,
              invitedEmail: nomineeEmail,
              role: "VIEWER",
              status: "ACTIVE",
              invitedById: ownerId,
            },
          ],
        },
      },
    });
    familyId = fam.id;

    const enc = await encryptDocumentForUpload(ownerKeys.vaultKey, utf8ToBytes("passport-pdf"), {
      title: "Family Passport",
      description: "Encrypted",
      originalFileName: "passport.pdf",
      mimeType: "application/pdf",
      fileSize: 12,
    });

    const expiryIn10Days = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
    const doc = await prisma.document.create({
      data: {
        ownerId,
        familyId,
        storageKey: `test/${testRunTag}/passport.enc`,
        encryptedSize: enc.encryptedFile.byteLength,
        fileNonce: enc.fileNonce,
        wrappedDek: enc.wrappedDek,
        dekNonce: enc.dekNonce,
        checksumSha256: enc.checksumSha256,
        metadata: {
          create: {
            encryptedMetadata: enc.encryptedMetadata,
            metaNonce: enc.metaNonce,
            category: "IDENTITY",
            expiryDate: expiryIn10Days,
            renewalStatus: "ACTIVE",
          },
        },
      },
    });
    documentId = doc.id;
  });

  afterAll(async () => {
    await prisma.document.deleteMany({ where: { id: documentId } }).catch(() => {});
    await prisma.family.deleteMany({ where: { id: familyId } }).catch(() => {});
    await prisma.user
      .deleteMany({ where: { id: { in: [ownerId, nomineeId, strangerId] } } })
      .catch(() => {});
    await prisma.$disconnect();
  });

  it("verifies stored user password hashes properly", async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: ownerId } });
    expect(await verifyPassword("LoginPass#123", user.passwordHash, user.passwordSalt)).toBe(true);
    expect(await verifyPassword("BadPass", user.passwordHash, user.passwordSalt)).toBe(false);
  });

  it("enforces RBAC authorization across owner, viewer, and stranger", async () => {
    await expect(requireDocumentAccess(documentId, strangerId, "READ")).rejects.toThrow();
    await expect(requireDocumentAccess(documentId, nomineeId, "READ")).resolves.toBeTruthy();
    await expect(requireDocumentAccess(documentId, nomineeId, "WRITE")).rejects.toThrow();
    await expect(requireDocumentAccess(documentId, nomineeId, "DELETE")).rejects.toThrow();
    await expect(requireDocumentAccess(documentId, ownerId, "DELETE")).resolves.toBeTruthy();
  });

  it("runs expiry scheduler idempotently without sending duplicate reminders", async () => {
    const first = await runExpiryAndEmergencyScheduler();
    expect(first.remindersCreated).toBeGreaterThanOrEqual(1);

    const remindersCountAfter1 = await prisma.expiryReminder.count({ where: { documentId } });
    expect(remindersCountAfter1).toBe(1);

    const second = await runExpiryAndEmergencyScheduler();
    expect(second.duplicatesSkipped).toBeGreaterThanOrEqual(1);

    const remindersCountAfter2 = await prisma.expiryReminder.count({ where: { documentId } });
    expect(remindersCountAfter2).toBe(1);
  });

  it("scrubs prohibited secret fields from activity logs", async () => {
    await logActivity({
      actorId: ownerId,
      familyId,
      action: "TEST_AUDIT_SCRUB",
      targetType: "DOCUMENT",
      targetId: documentId,
      metadata: {
        category: "IDENTITY",
        passphrase: "MUST_BE_SCRUBBED",
        privateKey: "MUST_BE_SCRUBBED",
        dek: "MUST_BE_SCRUBBED",
      },
    });

    const latest = await prisma.activityLog.findFirstOrThrow({
      where: { actorId: ownerId, action: "TEST_AUDIT_SCRUB" },
      orderBy: { createdAt: "desc" },
    });

    const meta = latest.metadata as Record<string, unknown>;
    expect(meta.category).toBe("IDENTITY");
    expect(meta.passphrase).toBeUndefined();
    expect(meta.privateKey).toBeUndefined();
    expect(meta.dek).toBeUndefined();
  });

  it("executes emergency contact sealing and automatic scheduler release after wait period", async () => {
    const nominee = await prisma.user.findUniqueOrThrow({ where: { id: nomineeId } });
    const sealed = await sealForPublicKey(utf8ToBytes("32-byte-vault-key-placeholder-00"), nominee.publicKey!);

    const wvk = await prisma.wrappedVaultKey.create({
      data: {
        userId: nomineeId,
        purpose: "EMERGENCY_NOMINEE",
        wrappedKey: sealed,
        recipientPubKey: nominee.publicKey,
      },
    });

    const contact = await prisma.emergencyContact.create({
      data: {
        ownerId,
        nomineeUserId: nomineeId,
        nomineeName: nominee.name,
        nomineeEmail: nominee.email,
        relationship: "Sibling",
        waitingPeriodHours: 24,
        status: "ACTIVE",
        nomineePublicKey: nominee.publicKey,
        wrappedVaultKeyId: wvk.id,
      },
    });

    const pastStart = new Date(Date.now() - 25 * 60 * 60 * 1000);
    const waitTransition = transitionEmergencyRequest({
      currentState: "PENDING",
      action: "START_WAITING_PERIOD",
      actorRole: "NOMINEE",
      now: pastStart,
      waitingPeriodHours: 24,
    });

    const reqRecord = await prisma.emergencyRequest.create({
      data: {
        emergencyContactId: contact.id,
        requesterUserId: nomineeId,
        state: waitTransition.nextState,
        reason: "Integration test emergency access",
        waitingPeriodHours: 24,
        waitStartedAt: waitTransition.waitStartedAt,
        waitUntil: waitTransition.waitUntil,
        expiresAt: waitTransition.expiresAt,
      },
    });

    await runExpiryAndEmergencyScheduler(new Date());

    const updated = await prisma.emergencyRequest.findUniqueOrThrow({
      where: { id: reqRecord.id },
    });
    expect(updated.state).toBe("RELEASED");
    expect(updated.releasedAt).not.toBeNull();
  });
});
