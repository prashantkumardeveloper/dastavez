"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Clock,
  FilePlus2,
  Files,
  Lock,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useVault } from "@/components/providers/vault-provider";
import { useToast } from "@/components/providers/toast-provider";
import { getCategoryMeta } from "@/lib/constants/categories";
import { formatDate, getExpiryStatusInfo } from "@/lib/utils";

interface DashboardData {
  stats: {
    totalDocuments: number;
    activeDocuments: number;
    expiringSoon: number;
    expiredDocuments: number;
    familyMembersCount: number;
    unreadNotifications: number;
  };
  categoryBreakdown: Array<{ category: string; count: number }>;
  expiryTimeline: Array<{ month: string; count: number }>;
  upcomingExpiries: Array<{
    documentId: string;
    category: string;
    expiryDate: string;
    daysRemaining: number;
    familyName: string | null;
    renewalStatus: string;
    wrappedDek: string;
    dekNonce: string;
    encryptedMetadata: string;
    metaNonce: string;
    familyId: string | null;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    targetType: string;
    createdAt: string;
    actor: { id: string; name: string; email: string };
  }>;
}

export default function DashboardPage() {
  const { isVaultUnlocked, decryptDocMeta, refreshSession } = useVault();
  const { toast } = useToast();

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningScheduler, setRunningScheduler] = useState(false);
  const [decryptedTitles, setDecryptedTitles] = useState<Record<string, string>>({});

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as DashboardData;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/dashboard", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: DashboardData | null) => {
        if (active && json) setData(json);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isVaultUnlocked || !data?.upcomingExpiries) {
      return;
    }
    let cancelled = false;
    (async () => {
      const next: Record<string, string> = {};
      for (const item of data.upcomingExpiries) {
        const meta = await decryptDocMeta({
          familyId: item.familyId,
          wrappedDek: item.wrappedDek,
          dekNonce: item.dekNonce,
          metadata: {
            encryptedMetadata: item.encryptedMetadata,
            metaNonce: item.metaNonce,
          },
        });
        if (meta?.title) next[item.documentId] = meta.title;
      }
      if (!cancelled) setDecryptedTitles(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [isVaultUnlocked, data, decryptDocMeta]);

  const visibleTitles = isVaultUnlocked ? decryptedTitles : {};

  const handleRunReminderScan = async () => {
    setRunningScheduler(true);
    try {
      const res = await fetch("/api/cron/reminders", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Scheduler Error", description: json.error, type: "error" });
        return;
      }
      toast({
        title: "Expiry & Emergency Scan Complete",
        description: `Checked ${json.summary.checkedDocuments} document(s); created ${json.summary.remindersCreated} new alert(s).`,
        type: "success",
      });
      await Promise.all([loadDashboard(), refreshSession()]);
    } finally {
      setRunningScheduler(false);
    }
  };

  const maxCategoryCount = Math.max(1, ...(data?.categoryBreakdown.map((c) => c.count) ?? [1]));
  const maxTimelineCount = Math.max(1, ...(data?.expiryTimeline.map((t) => t.count) ?? [1]));

  return (
    <AppShell
      title="Family Vault Dashboard"
      subtitle="Real-time encrypted document metrics, renewal timelines, and audit overview"
      actions={
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRunReminderScan}
            disabled={runningScheduler}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${runningScheduler ? "animate-spin" : ""}`} />
            {runningScheduler ? "Scanning..." : "Run Expiry Scan"}
          </Button>
          <Link href="/documents/upload">
            <Button variant="emerald" size="sm">
              <FilePlus2 className="h-3.5 w-3.5" />
              Encrypt & Upload
            </Button>
          </Link>
        </>
      }
    >
      {loading || !data ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Skeleton className="h-72" />
            <Skeleton className="h-72" />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* KPI Stat Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              {
                label: "Total Documents",
                value: data.stats.totalDocuments,
                icon: Files,
                tone: "text-slate-900 dark:text-white",
                bg: "bg-slate-900/5 dark:bg-slate-800",
              },
              {
                label: "Active Documents",
                value: data.stats.activeDocuments,
                icon: CheckCircle2,
                tone: "text-emerald-600 dark:text-emerald-400",
                bg: "bg-emerald-500/10",
              },
              {
                label: "Expiring Soon",
                value: data.stats.expiringSoon,
                icon: Clock,
                tone: "text-amber-600 dark:text-amber-400",
                bg: "bg-amber-500/10",
              },
              {
                label: "Expired",
                value: data.stats.expiredDocuments,
                icon: AlertTriangle,
                tone: "text-rose-600 dark:text-rose-400",
                bg: "bg-rose-500/10",
              },
              {
                label: "Family Members",
                value: data.stats.familyMembersCount,
                icon: Users,
                tone: "text-sky-600 dark:text-sky-400",
                bg: "bg-sky-500/10",
              },
            ].map((stat, idx) => {
              const Icon = stat.icon;
              return (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.04 }}
                >
                  <Card className="p-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {stat.label}
                      </span>
                      <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${stat.bg}`}>
                        <Icon className={`h-4 w-4 ${stat.tone}`} />
                      </div>
                    </div>
                    <p className={`mt-3 text-2xl font-bold tracking-tight ${stat.tone}`}>
                      {stat.value}
                    </p>
                  </Card>
                </motion.div>
              );
            })}
          </div>

          {/* Charts Row */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Documents by Category</CardTitle>
                <CardDescription>
                  Encrypted vault distribution across your 10 document categories
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.categoryBreakdown.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">
                    No documents uploaded yet. Upload your first encrypted document to view analytics.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {data.categoryBreakdown.map((item) => {
                      const meta = getCategoryMeta(item.category);
                      const pct = Math.round((item.count / maxCategoryCount) * 100);
                      return (
                        <div key={item.category} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              {meta.label}
                            </span>
                            <span className="font-mono font-semibold text-slate-900 dark:text-white">
                              {item.count}
                            </span>
                          </div>
                          <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{ width: `${pct}%`, backgroundColor: meta.color }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>6-Month Expiry Forecast</CardTitle>
                  <CardDescription>
                    Documents reaching renewal date over the next 6 months
                  </CardDescription>
                </div>
                <Link
                  href="/expiry-calendar"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400"
                >
                  Calendar <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </CardHeader>
              <CardContent>
                <div className="flex h-48 items-end justify-between gap-3 pt-4">
                  {data.expiryTimeline.map((bucket) => {
                    const heightPct = Math.max(8, Math.round((bucket.count / maxTimelineCount) * 100));
                    return (
                      <div key={bucket.month} className="flex flex-1 flex-col items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {bucket.count}
                        </span>
                        <div className="flex h-32 w-full items-end rounded-xl bg-slate-100/80 p-1 dark:bg-slate-800/70">
                          <div
                            className="w-full rounded-lg bg-gradient-to-t from-slate-900 to-emerald-500 transition-all duration-500 dark:from-emerald-600 dark:to-sky-400"
                            style={{ height: bucket.count === 0 ? "6%" : `${heightPct}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] text-slate-500">
                          {bucket.month.slice(2)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Upcoming Renewal Reminders & Recent Activity */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <BellRing className="h-4 w-4 text-amber-500" />
                    Upcoming Renewal Reminders
                  </CardTitle>
                  <CardDescription>
                    90-day, 30-day, 7-day, and expired alerts with live countdown
                  </CardDescription>
                </div>
                <Link href="/renewal-checklist">
                  <Button variant="ghost" size="sm">
                    Checklist
                  </Button>
                </Link>
              </CardHeader>
              <CardContent>
                {data.upcomingExpiries.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800">
                    No documents expiring in the next 90 days.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.upcomingExpiries.map((item) => {
                      const cat = getCategoryMeta(item.category);
                      const status = getExpiryStatusInfo(item.expiryDate, item.renewalStatus);
                      const title = visibleTitles[item.documentId];
                      return (
                        <Link
                          key={item.documentId}
                          href={`/documents/${item.documentId}`}
                          className="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {!title && <Lock className="h-3.5 w-3.5 text-slate-400" />}
                              <span>{title ?? `Encrypted ${cat.shortLabel} Document`}</span>
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {cat.label} • Expires {formatDate(item.expiryDate)}
                              {item.familyName ? ` • ${item.familyName}` : ""}
                            </p>
                          </div>
                          <Badge className={status.badgeClass}>{status.label}</Badge>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-sky-500" />
                    Recent Activity
                  </CardTitle>
                  <CardDescription>Zero-knowledge safe audit trail</CardDescription>
                </div>
                <Link href="/activity-logs">
                  <Button variant="ghost" size="sm">
                    View All
                  </Button>
                </Link>
              </CardHeader>
              <CardContent>
                {data.recentActivity.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">No activity logged yet.</p>
                ) : (
                  <div className="space-y-3">
                    {data.recentActivity.slice(0, 6).map((log) => (
                      <div
                        key={log.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 p-2.5 text-xs dark:border-slate-800"
                      >
                        <div>
                          <p className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                            {log.action.replace(/_/g, " ")}
                          </p>
                          <p className="mt-0.5 text-slate-500">
                            by {log.actor.name} • {log.targetType}
                          </p>
                        </div>
                        <span className="shrink-0 text-[11px] text-slate-400">
                          {formatDate(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Quick Actions Footer Banner */}
          <div className="grid gap-4 sm:grid-cols-3">
            <Link
              href="/expiry-calendar"
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 hover:border-sky-300 dark:border-slate-800 dark:bg-slate-900"
            >
              <CalendarClock className="h-6 w-6 text-sky-600" />
              <div>
                <p className="text-sm font-semibold">Expiry Calendar</p>
                <p className="text-xs text-slate-500">Monthly view of upcoming renewals</p>
              </div>
            </Link>
            <Link
              href="/emergency-access"
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900"
            >
              <ShieldCheck className="h-6 w-6 text-emerald-600" />
              <div>
                <p className="text-sm font-semibold">Emergency Continuity</p>
                <p className="text-xs text-slate-500">Configure trusted nominees & wait periods</p>
              </div>
            </Link>
            <Link
              href="/document-packs"
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900"
            >
              <Files className="h-6 w-6 text-indigo-600" />
              <div>
                <p className="text-sm font-semibold">Loan & Visa Packs</p>
                <p className="text-xs text-slate-500">One-click encrypted sharing bundles</p>
              </div>
            </Link>
          </div>
        </div>
      )}
    </AppShell>
  );
}
