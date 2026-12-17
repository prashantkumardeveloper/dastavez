import { describe, expect, it } from "vitest";
import {
  canNomineeRetrieveKey,
  EmergencyTransitionError,
  TERMINAL_EMERGENCY_STATES,
  transitionEmergencyRequest,
} from "@/lib/emergency/state-machine";

describe("Emergency Access State Machine", () => {
  const t0 = new Date("2026-06-01T10:00:00.000Z");

  it("transitions PENDING -> WAITING_PERIOD -> RELEASED after waiting period elapses", () => {
    const waitRes = transitionEmergencyRequest({
      currentState: "PENDING",
      action: "START_WAITING_PERIOD",
      actorRole: "NOMINEE",
      now: t0,
      waitingPeriodHours: 48,
    });

    expect(waitRes.nextState).toBe("WAITING_PERIOD");
    expect(waitRes.waitUntil?.toISOString()).toBe("2026-06-03T10:00:00.000Z");

    // Cannot release 1 second early
    expect(() =>
      transitionEmergencyRequest({
        currentState: "WAITING_PERIOD",
        action: "RELEASE_AFTER_WAIT",
        actorRole: "SCHEDULER",
        now: new Date("2026-06-03T09:59:59.000Z"),
        waitingPeriodHours: 48,
        waitUntil: waitRes.waitUntil,
      })
    ).toThrow(EmergencyTransitionError);

    // Releases cleanly at waitUntil
    const releaseRes = transitionEmergencyRequest({
      currentState: "WAITING_PERIOD",
      action: "RELEASE_AFTER_WAIT",
      actorRole: "SCHEDULER",
      now: new Date("2026-06-03T10:00:00.000Z"),
      waitingPeriodHours: 48,
      waitUntil: waitRes.waitUntil,
    });
    expect(releaseRes.nextState).toBe("RELEASED");
    expect(releaseRes.auditAction).toBe("EMERGENCY_ACCESS_RELEASED");
  });

  it("allows owner to APPROVE, REJECT, or VETO, and enforces actor RBAC", () => {
    // Nominee cannot approve or veto
    expect(() =>
      transitionEmergencyRequest({
        currentState: "WAITING_PERIOD",
        action: "APPROVE",
        actorRole: "NOMINEE",
        now: t0,
        waitingPeriodHours: 72,
      })
    ).toThrow(EmergencyTransitionError);

    expect(() =>
      transitionEmergencyRequest({
        currentState: "WAITING_PERIOD",
        action: "VETO",
        actorRole: "NOMINEE",
        now: t0,
        waitingPeriodHours: 72,
      })
    ).toThrow(EmergencyTransitionError);

    // Owner approves -> APPROVED -> Nominee claims -> RELEASED
    const approved = transitionEmergencyRequest({
      currentState: "WAITING_PERIOD",
      action: "APPROVE",
      actorRole: "OWNER",
      now: t0,
      waitingPeriodHours: 72,
    });
    expect(approved.nextState).toBe("APPROVED");

    const claimed = transitionEmergencyRequest({
      currentState: "APPROVED",
      action: "CLAIM_APPROVED",
      actorRole: "NOMINEE",
      now: new Date("2026-06-02T10:00:00.000Z"),
      waitingPeriodHours: 72,
      expiresAt: approved.expiresAt,
    });
    expect(claimed.nextState).toBe("RELEASED");

    // Owner rejects from PENDING
    const rejected = transitionEmergencyRequest({
      currentState: "PENDING",
      action: "REJECT",
      actorRole: "OWNER",
      now: t0,
      waitingPeriodHours: 72,
    });
    expect(rejected.nextState).toBe("REJECTED");

    // Owner vetoes during WAITING_PERIOD
    const vetoed = transitionEmergencyRequest({
      currentState: "WAITING_PERIOD",
      action: "VETO",
      actorRole: "OWNER",
      now: t0,
      waitingPeriodHours: 72,
    });
    expect(vetoed.nextState).toBe("VETOED");
  });

  it("supports EXPIRATION transitions and blocks all transitions from terminal states", () => {
    const expired = transitionEmergencyRequest({
      currentState: "APPROVED",
      action: "EXPIRE",
      actorRole: "SCHEDULER",
      now: t0,
      waitingPeriodHours: 72,
    });
    expect(expired.nextState).toBe("EXPIRED");

    for (const terminal of TERMINAL_EMERGENCY_STATES) {
      expect(() =>
        transitionEmergencyRequest({
          currentState: terminal,
          action: "APPROVE",
          actorRole: "OWNER",
          now: t0,
          waitingPeriodHours: 72,
        })
      ).toThrow(EmergencyTransitionError);
    }
  });

  it("gates key retrieval strictly to APPROVED and RELEASED states", () => {
    expect(canNomineeRetrieveKey("PENDING")).toBe(false);
    expect(canNomineeRetrieveKey("WAITING_PERIOD")).toBe(false);
    expect(canNomineeRetrieveKey("REJECTED")).toBe(false);
    expect(canNomineeRetrieveKey("VETOED")).toBe(false);
    expect(canNomineeRetrieveKey("EXPIRED")).toBe(false);
    expect(canNomineeRetrieveKey("APPROVED")).toBe(true);
    expect(canNomineeRetrieveKey("RELEASED")).toBe(true);
  });
});
