export const DOCUMENT_CATEGORIES = [
  {
    value: "IDENTITY",
    label: "Identity Documents",
    shortLabel: "Identity",
    description: "Passports, National IDs, Birth Certificates, Driver Licenses",
    color: "#1e3a8a",
    badgeClass: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20",
    defaultChecklist: [
      "Verify current residential address proof",
      "Keep digital scan of old document before renewal",
      "Book official renewal appointment 60 days prior",
      "Update linked bank and travel profiles after renewal",
    ],
  },
  {
    value: "EDUCATION",
    label: "Education Certificates",
    shortLabel: "Education",
    description: "Degrees, Transcripts, Certifications, Diplomas",
    color: "#4338ca",
    badgeClass: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20",
    defaultChecklist: [
      "Verify attestation or apostille validity",
      "Check professional license CE credits",
      "Download certified digital transcript",
    ],
  },
  {
    value: "FINANCIAL",
    label: "Financial Documents",
    shortLabel: "Financial",
    description: "Tax Returns, Bank Statements, Investment Deeds, Loan Agreements",
    color: "#047857",
    badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
    defaultChecklist: [
      "Export annual tax & interest certificates",
      "Confirm nominee details on account",
      "Review fixed deposit / bond maturity instructions",
    ],
  },
  {
    value: "INSURANCE",
    label: "Insurance",
    shortLabel: "Insurance",
    description: "Health, Life, Home, and Term Policies",
    color: "#0f766e",
    badgeClass: "bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/20",
    defaultChecklist: [
      "Compare renewal premium quote before grace period",
      "Verify covered family members & sum insured",
      "Update beneficiary / nominee contact details",
      "Download updated policy schedule & cashless card",
    ],
  },
  {
    value: "MEDICAL",
    label: "Medical Documents",
    shortLabel: "Medical",
    description: "Immunizations, Prescriptions, Diagnostic Reports, Health Cards",
    color: "#be123c",
    badgeClass: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
    defaultChecklist: [
      "Schedule annual preventive checkup",
      "Confirm vaccination booster due dates",
      "Update emergency medical allergies summary",
    ],
  },
  {
    value: "PROPERTY",
    label: "Property Documents",
    shortLabel: "Property",
    description: "Title Deeds, Lease Agreements, Property Tax Receipts, NOCs",
    color: "#b45309",
    badgeClass: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
    defaultChecklist: [
      "Pay annual municipal property tax",
      "Review lease renewal notice period (60-90 days)",
      "Archive latest utility & society NOC",
    ],
  },
  {
    value: "VEHICLE",
    label: "Vehicle Documents",
    shortLabel: "Vehicle",
    description: "Registration Certificates, Motor Insurance, PUC, Permits",
    color: "#0369a1",
    badgeClass: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20",
    defaultChecklist: [
      "Renew motor insurance before policy lapse",
      "Complete emissions / PUC check",
      "Verify fitness & registration validity",
    ],
  },
  {
    value: "LEGAL",
    label: "Legal Documents",
    shortLabel: "Legal",
    description: "Wills, Power of Attorney, Affidavits, Contracts",
    color: "#6d28d9",
    badgeClass: "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/20",
    defaultChecklist: [
      "Review witness & notary validity",
      "Confirm executor / emergency nominee alignment",
      "Schedule legal review if family circumstances changed",
    ],
  },
  {
    value: "EMPLOYMENT",
    label: "Employment Documents",
    shortLabel: "Employment",
    description: "Offer Letters, Work Visas, Experience Letters, NDAs",
    color: "#334155",
    badgeClass: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20",
    defaultChecklist: [
      "Check work permit / visa renewal timeline",
      "Verify employer sponsorship documentation",
      "Archive latest compensation & tax forms",
    ],
  },
  {
    value: "OTHER",
    label: "Other Documents",
    shortLabel: "Other",
    description: "Warranties, Memberships, Misc Family Records",
    color: "#475569",
    badgeClass: "bg-zinc-500/10 text-zinc-700 dark:text-zinc-300 border-zinc-500/20",
    defaultChecklist: [
      "Confirm whether renewal is required",
      "Archive receipt or confirmation",
    ],
  },
] as const;

export type DocumentCategoryValue = (typeof DOCUMENT_CATEGORIES)[number]["value"];

export function getCategoryMeta(category: string) {
  return (
    DOCUMENT_CATEGORIES.find((c) => c.value === category) ??
    DOCUMENT_CATEGORIES[DOCUMENT_CATEGORIES.length - 1]
  );
}

export const PACK_TEMPLATES = [
  {
    type: "LOAN" as const,
    title: "Home / Personal Loan Application Pack",
    description: "Bundle identity proof, income/tax records, employment letter, and property papers.",
    recommendedCategories: ["IDENTITY", "FINANCIAL", "EMPLOYMENT", "PROPERTY"] as DocumentCategoryValue[],
  },
  {
    type: "VISA" as const,
    title: "International Visa Application Pack",
    description: "Passport, travel insurance, financial statements, and employment verification.",
    recommendedCategories: ["IDENTITY", "INSURANCE", "FINANCIAL", "EMPLOYMENT"] as DocumentCategoryValue[],
  },
  {
    type: "INSURANCE" as const,
    title: "Insurance Claim & Medical Pack",
    description: "Policy schedule, medical reports, prescriptions, and policyholder identity proof.",
    recommendedCategories: ["INSURANCE", "MEDICAL", "IDENTITY"] as DocumentCategoryValue[],
  },
  {
    type: "CUSTOM" as const,
    title: "Custom Family Document Pack",
    description: "Select any custom combination of documents from your encrypted vault.",
    recommendedCategories: [] as DocumentCategoryValue[],
  },
] as const;
