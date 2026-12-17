"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { useVault } from "@/components/providers/vault-provider";
import { useToast } from "@/components/providers/toast-provider";

interface NotificationRecord {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export default function NotificationsPage() {
  const { refreshSession } = useVault();
  const { toast } = useToast();
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [scanning, setScanning] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/notifications", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setNotifications(json.notifications ?? []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/notifications", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json) setNotifications(json.notifications ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const markAllRead = async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    await Promise.all([load(), refreshSession()]);
  };

  const runScan = async () => {
    setScanning(true);
    try {
      const res = await fetch("/api/cron/reminders", { method: "POST" });
      const json = await res.json();
      if (res.ok) {
        toast({
          title: "Reminder Scheduler Ran",
          description: `Created ${json.summary.remindersCreated} new alert(s), skipped ${json.summary.duplicatesSkipped} duplicate(s).`,
          type: "success",
        });
        await Promise.all([load(), refreshSession()]);
      }
    } finally {
      setScanning(false);
    }
  };

  return (
    <AppShell
      title="Notification Center"
      subtitle="Idempotent 90/30/7-day expiry reminders, family invitations, and emergency alerts"
      actions={
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={runScan} disabled={scanning}>
            <RefreshCw className={`h-3.5 w-3.5 ${scanning ? "animate-spin" : ""}`} />
            Check Reminders Now
          </Button>
          <Button variant="emerald" size="sm" onClick={markAllRead}>
            <CheckCheck className="h-3.5 w-3.5" />
            Mark All Read
          </Button>
        </div>
      }
    >
      {notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="All caught up"
          description="You have no notifications yet. Upload documents with expiry dates or run a reminder scan."
        />
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <Card
              key={n.id}
              className={`p-4 ${
                !n.readAt ? "border-emerald-500/35 bg-emerald-500/[0.03]" : ""
              }`}
            >
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-0">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge className="border-sky-500/20 bg-sky-500/10 text-sky-700 dark:text-sky-300">
                      {n.type.replace(/_/g, " ")}
                    </Badge>
                    {!n.readAt && (
                      <span className="h-2 w-2 rounded-full bg-emerald-500" aria-label="Unread" />
                    )}
                    <span className="text-xs text-slate-400">
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <h4 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                    {n.title}
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
                </div>
                {n.link && (
                  <Link href={n.link}>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await fetch("/api/notifications", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ id: n.id }),
                        });
                        void refreshSession();
                      }}
                    >
                      Inspect
                    </Button>
                  </Link>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
