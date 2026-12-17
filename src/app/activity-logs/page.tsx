"use client";

import { useEffect, useState } from "react";
import { Activity, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";

interface ActivityRecord {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  ipAddress: string | null;
  createdAt: string;
  actor: { id: string; name: string; email: string };
  family: { id: string; name: string } | null;
  metadata: Record<string, unknown> | null;
}

export default function ActivityLogsPage() {
  const [logs, setLogs] = useState<ActivityRecord[]>([]);
  const [actionFilter, setActionFilter] = useState("ALL");

  useEffect(() => {
    let active = true;
    fetch(`/api/activity?action=${actionFilter}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json) setLogs(json.logs ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [actionFilter]);

  return (
    <AppShell
      title="Activity & Audit Logs"
      subtitle="Immutable audit trail — strictly excludes sensitive document contents, titles, and encryption keys"
    >
      <div className="space-y-6">
        <Card className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Audit entries log event types & timestamps only—never filenames, OCR text, or keys.
            </div>
            <div className="w-60">
              <Select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}>
                <option value="ALL">All Events</option>
                <option value="DOCUMENT_UPLOADED">Document Uploaded</option>
                <option value="DOCUMENT_UPDATED">Document Updated</option>
                <option value="DOCUMENT_DELETED">Document Deleted</option>
                <option value="FAMILY_MEMBER_INVITED">Family Member Invited</option>
                <option value="SHARING_LINK_CREATED">Sharing Link Created</option>
                <option value="EMERGENCY_ACCESS_REQUESTED">Emergency Access Requested</option>
                <option value="EMERGENCY_ACCESS_RELEASED">Emergency Access Released</option>
              </Select>
            </div>
          </div>
        </Card>

        {logs.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No Audit Events Found"
            description="Actions across your personal and family vaults will appear here."
          />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Audit Timeline ({logs.length})</CardTitle>
              <CardDescription>Most recent 100 events</CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 dark:divide-slate-800">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className="border-slate-200 bg-slate-100 font-mono text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {log.action}
                      </Badge>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {log.actor.name}
                      </span>
                      <span className="text-slate-500">({log.actor.email})</span>
                      {log.family && (
                        <Badge className="border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                          {log.family.name}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-slate-500">
                      Target: {log.targetType}
                      {log.targetId ? ` (${log.targetId.slice(0, 10)}...)` : ""}
                      {log.ipAddress ? ` • IP: ${log.ipAddress}` : ""}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
