import { describe, expect, it } from "vitest";
import { classifyExpiryReminder } from "@/lib/scheduler/expiry";
import { analyzeOcrText, extractNormalizedDates } from "@/lib/ocr/analyzer";
import {
  createDocumentSchema,
  emergencyContactSchema,
  registerSchema,
} from "@/lib/validation/schemas";

describe("Expiry Thresholds, OCR Analyzer & Input Validation", () => {
  it("classifies 90-day, 30-day, 7-day, and expired thresholds accurately", () => {
    const now = new Date("2026-06-01T12:00:00Z");

    expect(classifyExpiryReminder(new Date("2026-12-01T00:00:00Z"), now)).toBeNull();
    expect(classifyExpiryReminder(new Date("2026-08-25T00:00:00Z"), now)?.reminderType).toBe("DAYS_90");
    expect(classifyExpiryReminder(new Date("2026-06-25T00:00:00Z"), now)?.reminderType).toBe("DAYS_30");
    expect(classifyExpiryReminder(new Date("2026-06-05T00:00:00Z"), now)?.reminderType).toBe("DAYS_7");
    expect(classifyExpiryReminder(new Date("2026-05-30T00:00:00Z"), now)?.reminderType).toBe("EXPIRED");
  });

  it("extracts normalized dates and suggests document categories locally from OCR text", () => {
    const samplePassportOcr = `
      REPUBLIC OF INDIA - PASSPORT
      Date of Issue: 12/04/2020
      Date of Expiry: 11 Apr 2030
      Date of Birth: 1994-08-19
    `;
    const dates = extractNormalizedDates(samplePassportOcr);
    expect(dates).toEqual(["1994-08-19", "2020-04-12", "2030-04-11"]);

    const analysis = analyzeOcrText(samplePassportOcr, "passport_scan_front.png");
    expect(analysis.suggestedCategory).toBe("IDENTITY");
    expect(analysis.suggestedIssueDate).toBe("2020-04-12");
    expect(analysis.suggestedExpiryDate).toBe("2030-04-11");
    expect(analysis.suggestedTitle).toBe("passport scan front");

    const insuranceOcr = `
      Comprehensive Health Insurance Policy
      Policy Number: HLT-883920
      Sum Insured: INR 15,00,000
      Valid Until: 2027-01-15
    `;
    const insAnalysis = analyzeOcrText(insuranceOcr);
    expect(insAnalysis.suggestedCategory).toBe("INSURANCE");
    expect(insAnalysis.suggestedExpiryDate).toBe("2027-01-15");
  });

  it("enforces Zod validation for registration, document upload, and emergency contacts", () => {
    expect(
      registerSchema.safeParse({
        name: "A",
        email: "not-an-email",
        password: "short",
      }).success
    ).toBe(false);

    expect(
      createDocumentSchema.safeParse({
        encryptedFileBase64: "AAAA",
        fileNonce: "123456789012",
        wrappedDek: "123456789012",
        dekNonce: "123456789012",
        checksumSha256: "a".repeat(64),
        encryptedMetadata: "123456789012",
        metaNonce: "123456789012",
        category: "IDENTITY",
        expiryDate: "2030-01-01",
      }).success
    ).toBe(true);

    expect(
      emergencyContactSchema.safeParse({
        nomineeName: "Riya Sharma",
        nomineeEmail: "riya@example.com",
        relationship: "Sister",
        waitingPeriodHours: 0, // Must be >= 1
      }).success
    ).toBe(false);
  });
});
