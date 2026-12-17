"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Lock } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useVault } from "@/components/providers/vault-provider";
import { getCategoryMeta } from "@/lib/constants/categories";
import { formatDate, getExpiryStatusInfo } from "@/lib/utils";
import type { DocumentApiRecord } from "../documents/page";

export default function ExpiryCalendarPage() {
  const { isVaultUnlocked, decryptDocMeta } = useVault();
  const [docs, setDocs] = useState<DocumentApiRecord[]>([]);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [cursor, setCursor] = useState<Date>(() => new Date(2026, 0, 1));

  useEffect(() => {
    const now = new Date();
    queueMicrotask(() => setCursor(new Date(now.getFullYear(), now.getMonth(), 1)));
  }, []);

  useEffect(() => {
    fetch("/api/documents", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.documents) setDocs(d.documents);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isVaultUnlocked) {
      return;
    }
    let cancelled = false;
    (async () => {
      const next: Record<string, string> = {};
      for (const d of docs) {
        const meta = await decryptDocMeta(d);
        if (meta?.title) next[d.id] = meta.title;
      }
      if (!cancelled) setTitles(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [isVaultUnlocked, docs, decryptDocMeta]);

  const activeTitles = isVaultUnlocked ? titles : {};
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startWeekday = new Date(year, month, 1).getDay();

  const docsByDay = useMemo(() => {
    const y = cursor.getFullYear();
    const m = cursor.getMonth();
    const map: Record<number, DocumentApiRecord[]> = {};
    for (const d of docs) {
      if (!d.metadata?.expiryDate) continue;
      const dt = new Date(d.metadata.expiryDate);
      if (dt.getUTCFullYear() === y && dt.getUTCMonth() === m) {
        const day = dt.getUTCDate();
        map[day] = map[day] ?? [];
        map[day].push(d);
      }
    }
    return map;
  }, [docs, cursor]);

  const docsWithExpiry = useMemo(
    () =>
      docs
        .filter((d) => d.metadata?.expiryDate)
        .sort(
          (a, b) =>
            new Date(a.metadata!.expiryDate!).getTime() -
            new Date(b.metadata!.expiryDate!).getTime()
        ),
    [docs]
  );

  return (
    <AppShell
      title="Document Expiry Calendar"
      subtitle="Track 90-day, 30-day, 7-day, and overdue renewal dates at a glance"
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>
              {cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
            </CardTitle>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                onClick={() => setCursor(new Date(year, month - 1, 1))}
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const now = new Date();
                  setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
                }}
              >
                Today
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={() => setCursor(new Date(year, month + 1, 1))}
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase text-slate-400">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="py-2">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: startWeekday }).map((_, i) => (
                <div key={`empty-${i}`} className="h-24 rounded-xl bg-slate-50/40 dark:bg-slate-900/20" />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const dayDocs = docsByDay[day] ?? [];
                return (
                  <div
                    key={day}
                    className="flex h-24 flex-col rounded-xl border border-slate-200/80 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <span className="font-mono text-[11px] font-semibold text-slate-500">
                      {day}
                    </span>
                    <div className="mt-1 space-y-1 overflow-y-auto">
                      {dayDocs.map((d) => {
                        const cat = getCategoryMeta(d.metadata?.category ?? "OTHER");
                        return (
                          <Link
                            key={d.id}
                            href={`/documents/${d.id}`}
                            className="block truncate rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-white"
                            style={{ backgroundColor: cat.color }}
                          >
                            {activeTitles[d.id] ?? cat.shortLabel}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>All Scheduled Expiries</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {docsWithExpiry.length === 0 ? (
              <p className="text-xs text-slate-500">No documents currently have an expiry date set.</p>
            ) : (
              docsWithExpiry.map((d) => {
                const status = getExpiryStatusInfo(d.metadata?.expiryDate, d.metadata?.renewalStatus);
                const cat = getCategoryMeta(d.metadata?.category ?? "OTHER");
                return (
                  <Link
                    key={d.id}
                    href={`/documents/${d.id}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 p-3 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 truncate text-xs font-semibold">
                        {!activeTitles[d.id] && <Lock className="h-3 w-3 text-slate-400" />}
                        <span>{activeTitles[d.id] ?? cat.label}</span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatDate(d.metadata?.expiryDate)}
                      </p>
                    </div>
                    <Badge className={status.badgeClass}>{status.label}</Badge>
                  </Link>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
