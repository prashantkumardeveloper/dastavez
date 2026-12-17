import type { DocumentCategoryValue } from "@/lib/constants/categories";

export interface OcrSuggestionResult {
  suggestedCategory: DocumentCategoryValue;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  suggestedTitle: string | null;
  suggestedIssueDate: string | null; // YYYY-MM-DD
  suggestedExpiryDate: string | null; // YYYY-MM-DD
  detectedPatterns: string[];
  extractedDates: string[];
}

const CATEGORY_KEYWORDS: Record<DocumentCategoryValue, string[]> = {
  IDENTITY: [
    "passport",
    "republic of",
    "national id",
    "aadhaar",
    "driving licence",
    "driver license",
    "birth certificate",
    "citizenship",
    "identity card",
    "date of birth",
  ],
  EDUCATION: [
    "university",
    "bachelor",
    "master of",
    "transcript",
    "diploma",
    "degree",
    "certificate of graduation",
    "academic",
    "cgpa",
    "gpa",
  ],
  FINANCIAL: [
    "tax return",
    "income tax",
    "bank statement",
    "account number",
    "balance",
    "pan card",
    "permanent account number",
    "investment",
    "loan agreement",
    "ifsc",
  ],
  INSURANCE: [
    "policy number",
    "insurance",
    "sum insured",
    "premium",
    "policyholder",
    "coverage",
    "health plan",
    "term life",
    "claim",
  ],
  MEDICAL: [
    "prescription",
    "diagnosis",
    "patient",
    "hospital",
    "vaccination",
    "immunization",
    "blood group",
    "physician",
    "laboratory",
    "clinical",
  ],
  PROPERTY: [
    "title deed",
    "lease agreement",
    "landlord",
    "tenant",
    "property tax",
    "parcel",
    "square feet",
    "conveyance",
    "mortgage",
    "real estate",
  ],
  VEHICLE: [
    "registration certificate",
    "chassis",
    "engine no",
    "vehicle",
    "motor",
    "vin",
    "license plate",
    "pollution under control",
    "puc",
  ],
  LEGAL: [
    "affidavit",
    "power of attorney",
    "last will",
    "notary",
    "hereby",
    "witness",
    "agreement",
    "jurisdiction",
    "court",
  ],
  EMPLOYMENT: [
    "offer letter",
    "employment",
    "salary",
    "employee id",
    "work permit",
    "visa",
    "human resources",
    "designation",
    "payroll",
  ],
  OTHER: [],
};

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function toIsoDate(year: number, month: number, day: number): string | null {
  if (year < 1940 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function extractNormalizedDates(text: string): string[] {
  const results = new Set<string>();

  // YYYY-MM-DD or YYYY/MM/DD
  for (const m of text.matchAll(/\b(19\d{2}|20\d{2})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])\b/g)) {
    const iso = toIsoDate(Number(m[1]), Number(m[2]), Number(m[3]));
    if (iso) results.add(iso);
  }

  // DD/MM/YYYY or DD-MM-YYYY
  for (const m of text.matchAll(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](19\d{2}|20\d{2})\b/g)) {
    const iso = toIsoDate(Number(m[3]), Number(m[2]), Number(m[1]));
    if (iso) results.add(iso);
  }

  // DD Mon YYYY (e.g., 14 Aug 2028)
  for (const m of text.matchAll(
    /\b(0?[1-9]|[12]\d|3[01])\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(19\d{2}|20\d{2})\b/gi
  )) {
    const month = MONTH_MAP[m[2].toLowerCase()];
    if (month) {
      const iso = toIsoDate(Number(m[3]), month, Number(m[1]));
      if (iso) results.add(iso);
    }
  }

  return Array.from(results).sort();
}

/**
 * Analyzes OCR text locally in the browser and returns metadata suggestions.
 * Extracted text MUST NEVER be transmitted to the backend.
 */
export function analyzeOcrText(rawText: string, fileName?: string): OcrSuggestionResult {
  const lower = rawText.toLowerCase();
  const detectedPatterns: string[] = [];

  let bestCategory: DocumentCategoryValue = "OTHER";
  let bestScore = 0;

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS) as Array<
    [DocumentCategoryValue, string[]]
  >) {
    if (category === "OTHER") continue;
    let score = 0;
    for (const kw of keywords) {
      if (lower.includes(kw)) {
        score += 1;
        detectedPatterns.push(`Keyword: "${kw}"`);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestCategory = category;
    }
  }

  // Look for labeled dates near "issue" and "expiry"
  const lines = rawText.split(/\r?\n/);
  let suggestedIssueDate: string | null = null;
  let suggestedExpiryDate: string | null = null;

  for (const line of lines) {
    const lineLower = line.toLowerCase();
    const datesInLine = extractNormalizedDates(line);
    if (datesInLine.length === 0) continue;

    if (!suggestedExpiryDate && /(expir|valid till|valid thru|valid until|due date|maturity|renewal)/i.test(lineLower)) {
      suggestedExpiryDate = datesInLine[datesInLine.length - 1];
      detectedPatterns.push(`Expiry label matched: "${line.trim().slice(0, 48)}"`);
    } else if (!suggestedIssueDate && /(issue|issued|effective|commencement|start date)/i.test(lineLower)) {
      suggestedIssueDate = datesInLine[0];
      detectedPatterns.push(`Issue label matched: "${line.trim().slice(0, 48)}"`);
    }
  }

  const allDates = extractNormalizedDates(rawText);
  if (!suggestedIssueDate && allDates.length >= 2) {
    suggestedIssueDate = allDates[0];
  }
  if (!suggestedExpiryDate && allDates.length >= 1) {
    const futureOrLatest = allDates[allDates.length - 1];
    if (futureOrLatest !== suggestedIssueDate) {
      suggestedExpiryDate = futureOrLatest;
    }
  }

  let suggestedTitle: string | null = null;
  if (fileName) {
    suggestedTitle = fileName
      .replace(/\.[^.]+$/, "")
      .replace(/[_-]+/g, " ")
      .trim();
  }

  const confidence: OcrSuggestionResult["confidence"] =
    bestScore >= 3 ? "HIGH" : bestScore >= 1 ? "MEDIUM" : "LOW";

  return {
    suggestedCategory: bestCategory,
    confidence,
    suggestedTitle: suggestedTitle || null,
    suggestedIssueDate,
    suggestedExpiryDate,
    detectedPatterns: Array.from(new Set(detectedPatterns)).slice(0, 6),
    extractedDates: allDates,
  };
}
