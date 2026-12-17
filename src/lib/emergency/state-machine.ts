export type EmergencyState =
  | "PENDING"
  | "WAITING_PERIOD"
  | "APPROVED"
  | "REJECTED"
  | "VETOED"
  | "RELEASED"
  | "EXPIRED";

export type EmergencyAction =
  | "START_WAITING_PERIOD"
  | "APPROVE"
  | "REJECT"
  | "VETO"
  | "RELEASE_AFTER_WAIT"
  | "CLAIM_APPROVED"
  | "EXPIRE";

export type EmergencyActorRole = "OWNER" | "NOMINEE" | "SCHEDULER";

export interface EmergencyTransitionInput {
  currentState: EmergencyState;
  action: EmergencyAction;
  actorRole: EmergencyActorRole;
  now?: Date;
  waitingPeriodHours: number;
  waitUntil?: Date | null;
  expiresAt?: Date | null;
}

export interface EmergencyTransitionResult {
  nextState: EmergencyState;
  waitStartedAt?: Date;
  waitUntil?: Date;
  reviewedAt?: Date;
  releasedAt?: Date;
  expiresAt?: Date;
  auditAction: string;
}

export const TERMINAL_EMERGENCY_STATES: ReadonlySet<EmergencyState> = new Set([
  "REJECTED",
  "VETOED",
  "RELEASED",
  "EXPIRED",
]);

const ALLOWED_TRANSITIONS: Record<
  EmergencyState,
  Partial<Record<EmergencyAction, { nextState: EmergencyState; roles: EmergencyActorRole[]; auditAction: string }>>
> = {
  PENDING: {
    START_WAITING_PERIOD: {
      nextState: "WAITING_PERIOD",
      roles: ["OWNER", "NOMINEE", "SCHEDULER"],
      auditAction: "EMERGENCY_WAITING_PERIOD_STARTED",
    },
    APPROVE: {
      nextState: "APPROVED",
      roles: ["OWNER"],
      auditAction: "EMERGENCY_ACCESS_APPROVED",
    },
    REJECT: {
      nextState: "REJECTED",
      roles: ["OWNER"],
      auditAction: "EMERGENCY_ACCESS_REJECTED",
    },
    VETO: {
      nextState: "VETOED",
      roles: ["OWNER"],
      auditAction: "EMERGENCY_ACCESS_VETOED",
    },
    EXPIRE: {
      nextState: "EXPIRED",
      roles: ["SCHEDULER", "OWNER"],
      auditAction: "EMERGENCY_ACCESS_EXPIRED",
    },
  },
  WAITING_PERIOD: {
    APPROVE: {
      nextState: "APPROVED",
      roles: ["OWNER"],
      auditAction: "EMERGENCY_ACCESS_APPROVED",
    },
    VETO: {
      nextState: "VETOED",
      roles: ["OWNER"],
      auditAction: "EMERGENCY_ACCESS_VETOED",
    },
    REJECT: {
      nextState: "REJECTED",
      roles: ["OWNER"],
      auditAction: "EMERGENCY_ACCESS_REJECTED",
    },
    RELEASE_AFTER_WAIT: {
      nextState: "RELEASED",
      roles: ["SCHEDULER", "NOMINEE"],
      auditAction: "EMERGENCY_ACCESS_RELEASED",
    },
    EXPIRE: {
      nextState: "EXPIRED",
      roles: ["SCHEDULER", "OWNER"],
      auditAction: "EMERGENCY_ACCESS_EXPIRED",
    },
  },
  APPROVED: {
    CLAIM_APPROVED: {
      nextState: "RELEASED",
      roles: ["NOMINEE"],
      auditAction: "EMERGENCY_ACCESS_RELEASED",
    },
    VETO: {
      nextState: "VETOED",
      roles: ["OWNER"],
      auditAction: "EMERGENCY_ACCESS_VETOED",
    },
    EXPIRE: {
      nextState: "EXPIRED",
      roles: ["SCHEDULER", "OWNER"],
      auditAction: "EMERGENCY_ACCESS_EXPIRED",
    },
  },
  REJECTED: {},
  VETOED: {},
  RELEASED: {},
  EXPIRED: {},
};

export class EmergencyTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmergencyTransitionError";
  }
}

export function transitionEmergencyRequest(
  input: EmergencyTransitionInput
): EmergencyTransitionResult {
  const now = input.now ?? new Date();
  const stateMap = ALLOWED_TRANSITIONS[input.currentState];
  const rule = stateMap?.[input.action];

  if (!rule) {
    throw new EmergencyTransitionError(
      `Invalid emergency access transition: cannot apply "${input.action}" from state "${input.currentState}".`
    );
  }

  if (!rule.roles.includes(input.actorRole)) {
    throw new EmergencyTransitionError(
      `Actor role "${input.actorRole}" is not authorized to perform "${input.action}".`
    );
  }

  if (input.action === "RELEASE_AFTER_WAIT") {
    if (!input.waitUntil) {
      throw new EmergencyTransitionError("Cannot release request without a configured waitUntil timestamp.");
    }
    if (now.getTime() < input.waitUntil.getTime()) {
      throw new EmergencyTransitionError(
        `Waiting period has not elapsed yet. Release allowed after ${input.waitUntil.toISOString()}.`
      );
    }
  }

  if (input.action === "CLAIM_APPROVED" && input.expiresAt && now.getTime() > input.expiresAt.getTime()) {
    throw new EmergencyTransitionError("Approved emergency access window has expired.");
  }

  const result: EmergencyTransitionResult = {
    nextState: rule.nextState,
    auditAction: rule.auditAction,
  };

  if (rule.nextState === "WAITING_PERIOD") {
    const hours = Math.max(1, input.waitingPeriodHours);
    result.waitStartedAt = now;
    result.waitUntil = new Date(now.getTime() + hours * 60 * 60 * 1000);
    // Retrieval window expires 30 days after waitUntil if unclaimed/unprocessed
    result.expiresAt = new Date(result.waitUntil.getTime() + 30 * 24 * 60 * 60 * 1000);
  }

  if (rule.nextState === "APPROVED") {
    result.reviewedAt = now;
    result.expiresAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  }

  if (rule.nextState === "REJECTED" || rule.nextState === "VETOED") {
    result.reviewedAt = now;
  }

  if (rule.nextState === "RELEASED") {
    result.releasedAt = now;
  }

  if (rule.nextState === "EXPIRED") {
    result.expiresAt = now;
  }

  return result;
}

export function canNomineeRetrieveKey(state: EmergencyState): boolean {
  return state === "APPROVED" || state === "RELEASED";
}
