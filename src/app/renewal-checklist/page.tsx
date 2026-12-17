"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, CheckSquare, Lock } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { useVault } from "@/components/providers/vault-provider";
import { useToast } from "@/components/providers/toast-provider";
import { getCategoryMeta } from "@/lib/constants/categories";
import { daysUntil, formatDate, getExpiryStatusInfo } from "@/lib/utils";
import type { DocumentApiRecord } from "../documents/page";

interface ChecklistItem {
  id: string;
  label: string;
  completed: boolean;
}

export default function RenewalChecklistPage() {
  const { isVaultUnlocked, decryptDocMeta } = useVault();
  const { toast } = useToast();
  const [docs, setDocs] = useState<DocumentApiRecord[]>([]);
  const [titles, setTitles] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const res = await fetch("/api/documents", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setDocs(json.documents ?? []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/documents", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json) setDocs(json.documents ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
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

  const renewalTargets = docs.filter((d) => {
    const days = daysUntil(d.metadata?.expiryDate);
    return days !== null && days <= 90;
  });

  const toggleStep = async (doc: DocumentApiRecord, items: ChecklistItem[], idx: number) => {
    const updated = items.map((item, i) =>
      i === idx ? { ...item, completed: !item.completed } : item
    );
    const res = await fetch(`/api/documents/${doc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        renewalChecklist: updated,
        renewalStatus: "RENEWAL_IN_PROGRESS",
      }),
    });
    if (res.ok) {
      await load();
    }
  };

  const markRenewed = async (docId: string) => {
    const res = await fetch(`/api/documents/${docId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ renewalStatus: "RENEWED" }),
    });
    if (res.ok) {
      toast({
        title: "Marked as Renewed",
        description: "Update the new expiry date once you upload the renewed document.",
        type: "success",
      });
      await load();
    }
  };

  return (
    <AppShell
      title="Renewal Checklist"
      subtitle="Actionable step-by-step checklists for documents expiring within 90 days or overdue"
    >
      {renewalTargets.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No Urgent Renewals"
          description="Documents expiring within 90 days or already expired will automatically appear here with category-specific preparation steps."
          actionLabel="View All Documents"
          actionHref="/documents"
        />
      ) : (
        <div className="space-y-4">
          {renewalTargets.map((doc) => {
            const cat = getCategoryMeta(doc.metadata?.category ?? "OTHER");
            const status = getExpiryStatusInfo(doc.metadata?.expiryDate, doc.metadata?.renewalStatus);
            const items: ChecklistItem[] =
              doc.metadata?.renewalChecklist && doc.metadata.renewalChecklist.length > 0
                ? doc.metadata.renewalChecklist
                : cat.defaultChecklist.map((label, i) => ({
                    id: `${doc.id}-${i}`,
                    label,
                    completed: false,
                  }));

            return (
              <Card key={doc.id}>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      {!activeTitles[doc.id] && <Lock className="h-4 w-4 text-slate-400" />}
                      <Link href={`/documents/${doc.id}`} className="hover:underline">
                        {activeTitles[doc.id] ?? `Encrypted ${cat.shortLabel} Document`}
                      </Link>
                    </CardTitle>
                    <CardDescription>
                      {cat.label} • Expiry: {formatDate(doc.metadata?.expiryDate)}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className={status.badgeClass}>{status.label}</Badge>
                    {doc.metadata?.renewalStatus !== "RENEWED" && (
                      <Button
                        size="sm"
                        variant="emerald"
                        onClick={() => markRenewed(doc.id)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Renewed
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  {items.map((step, idx) => (
                    <label
                      key={step.id}
                      className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-100 px-3.5 py-2.5 text-sm hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
                    >
                      <input
                        type="checkbox"
                        checked={step.completed}
                        onChange={() => void toggleStep(doc, items, idx)}
                        className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                      />
                      <span
                        className={
                          step.completed
                            ? "text-slate-400 line-through"
                            : "text-slate-800 dark:text-slate-200"
                        }
                      >
                        {step.label}
                      </span>
                    </label>
                  ))}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
