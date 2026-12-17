import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${value.toFixed(value >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatDate(dateInput?: string | Date | null): string {
  if (!dateInput) return "—";
  const dt = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function daysUntil(dateInput?: string | Date | null): number | null {
  if (!dateInput) return null;
  const dt = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(dt.getTime())) return null;
  const now = new Date();
  const startToday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const startTarget = Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
  return Math.round((startTarget - startToday) / (24 * 60 * 60 * 1000));
}

export function getExpiryStatusInfo(expiryDate?: string | Date | null, renewalStatus?: string) {
  if (renewalStatus === "RENEWED") {
    return {
      label: "Renewed",
      tone: "emerald" as const,
      badgeClass: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
    };
  }
  const days = daysUntil(expiryDate);
  if (days === null) {
    return {
      label: "No Expiry",
      tone: "slate" as const,
      badgeClass: "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20",
    };
  }
  if (days < 0) {
    return {
      label: `Expired ${Math.abs(days)}d ago`,
      tone: "rose" as const,
      badgeClass: "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25",
    };
  }
  if (days <= 7) {
    return {
      label: days === 0 ? "Expires Today" : `${days}d left (Urgent)`,
      tone: "rose" as const,
      badgeClass: "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25",
    };
  }
  if (days <= 30) {
    return {
      label: `${days}d left`,
      tone: "amber" as const,
      badgeClass: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
    };
  }
  if (days <= 90) {
    return {
      label: `${days}d left`,
      tone: "blue" as const,
      badgeClass: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25",
    };
  }
  return {
    label: `${days}d left`,
    tone: "emerald" as const,
    badgeClass: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  };
}
