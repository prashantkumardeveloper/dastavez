import { z } from "zod";

export const DOCUMENT_CATEGORY_ENUM = z.enum([
  "IDENTITY",
  "EDUCATION",
  "FINANCIAL",
  "INSURANCE",
  "MEDICAL",
  "PROPERTY",
  "VEHICLE",
  "LEGAL",
  "EMPLOYMENT",
  "OTHER",
]);

export const RENEWAL_STATUS_ENUM = z.enum([
  "ACTIVE",
  "RENEWAL_IN_PROGRESS",
  "RENEWED",
  "NOT_APPLICABLE",
]);

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  password: z.string().min(8, "Account password must be at least 8 characters").max(128),
  publicKey: z.string().min(20),
  encryptedPrivateKey: z.string().min(20),
  privateKeyNonce: z.string().min(12),
  recoveryConfig: z.object({
    kdfAlgorithm: z.literal("ARGON2ID"),
    kdfSalt: z.string().min(16),
    kdfMemoryKiB: z.number().int().min(1024),
    kdfIterations: z.number().int().min(1),
    kdfParallelism: z.number().int().min(1),
    wrappedVaultKey: z.string().min(16),
    wrapNonce: z.string().min(12),
    recoveryWrappedVaultKey: z.string().min(16),
    recoveryWrapNonce: z.string().min(12),
    recoveryKeyFingerprint: z.string().min(8),
  }),
});

export const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16),
  newPassword: z.string().min(8).max(128),
});

export const createDocumentSchema = z.object({
  familyId: z.string().cuid().optional().nullable(),
  encryptedFileBase64: z.string().min(4),
  fileNonce: z.string().min(12),
  wrappedDek: z.string().min(12),
  dekNonce: z.string().min(12),
  checksumSha256: z.string().length(64),
  encryptedMetadata: z.string().min(12),
  metaNonce: z.string().min(12),
  category: DOCUMENT_CATEGORY_ENUM,
  issueDate: z.string().datetime({ offset: true }).optional().nullable().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable()),
  expiryDate: z.string().datetime({ offset: true }).optional().nullable().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable()),
  renewalStatus: RENEWAL_STATUS_ENUM.default("ACTIVE"),
  ocrProcessed: z.boolean().default(false),
});

export const updateDocumentSchema = z.object({
  encryptedMetadata: z.string().min(12).optional(),
  metaNonce: z.string().min(12).optional(),
  wrappedDek: z.string().min(12).optional(),
  dekNonce: z.string().min(12).optional(),
  category: DOCUMENT_CATEGORY_ENUM.optional(),
  issueDate: z.string().optional().nullable(),
  expiryDate: z.string().optional().nullable(),
  renewalStatus: RENEWAL_STATUS_ENUM.optional(),
  renewalChecklist: z
    .array(
      z.object({
        id: z.string(),
        label: z.string().max(200),
        completed: z.boolean(),
      })
    )
    .optional(),
});

export const createFamilySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional(),
  wrappedFamilyKey: z.string().min(16),
  wrappedKeyNonce: z.string().min(12),
});

export const inviteFamilyMemberSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  role: z.enum(["EDITOR", "VIEWER"]),
  sealedFamilyKey: z.string().optional(),
});

export const emergencyContactSchema = z.object({
  nomineeName: z.string().trim().min(2).max(100),
  nomineeEmail: z.string().trim().email().toLowerCase(),
  relationship: z.string().trim().min(2).max(60),
  waitingPeriodHours: z.coerce.number().int().min(1).max(720).default(72),
  familyId: z.string().cuid().optional().nullable(),
  sealedVaultKey: z.string().optional(),
  notes: z.string().trim().max(300).optional(),
});

export const emergencyRequestActionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "VETO", "CLAIM"]),
  decisionNote: z.string().trim().max(400).optional(),
});

export const createShareLinkSchema = z.object({
  title: z.string().trim().min(2).max(120),
  documentIds: z.array(z.string().cuid()).min(1),
  packId: z.string().cuid().optional().nullable(),
  encryptedPayloadBase64: z.string().min(4),
  payloadNonce: z.string().min(12),
  passphraseProtected: z.boolean().default(false),
  shareSalt: z.string().optional().nullable(),
  maxViews: z.coerce.number().int().min(1).max(100).optional().nullable(),
  expiresInHours: z.coerce.number().int().min(1).max(720).default(72),
});

export const createDocumentPackSchema = z.object({
  title: z.string().trim().min(2).max(120),
  packType: z.enum(["LOAN", "VISA", "INSURANCE", "CUSTOM"]),
  description: z.string().trim().max(400).optional(),
  documentIds: z.array(z.string().cuid()).min(1),
  encryptedManifest: z.string().min(12),
  manifestNonce: z.string().min(12),
});
