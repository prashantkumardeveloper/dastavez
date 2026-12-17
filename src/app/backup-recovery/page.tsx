"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileArchive,
  KeyRound,
  RotateCcw,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useVault } from "@/components/providers/vault-provider";
import { useToast } from "@/components/providers/toast-provider";
import { recoverVaultWithRecoveryKey } from "@/lib/crypto";
import { formatBytes, formatDate } from "@/lib/utils";
import type { DocumentApiRecord } from "../documents/page";

export default function BackupRecoveryPage() {
  const { recoveryConfig, refreshSession, unlockWithRawKeys } = useVault();
  const { toast } = useToast();

  const [docs, setDocs] = useState<DocumentApiRecord[]>([]);
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const [recoveryKeyInput, setRecoveryKeyInput] = useState("");
  const [newVaultPassphrase, setNewVaultPassphrase] = useState("");
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    fetch("/api/documents?scope=personal", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.documents) setDocs(d.documents);
      })
      .catch(() => {});
  }, []);

  const handleExport = async (includeBlobs: boolean) => {
    setExporting(true);
    try {
      const res = await fetch(`/api/vault/backup?includeBlobs=${includeBlobs}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        toast({ title: "Export Failed", type: "error" });
        return;
      }
      const data = await res.json();
      const jsonBlob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(jsonBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = includeBlobs
        ? `dastavez-full-encrypted-backup-${new Date().toISOString().slice(0, 10)}.json`
        : `dastavez-metadata-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast({
        title: includeBlobs ? "Full Encrypted Backup Downloaded" : "Metadata Export Downloaded",
        description: "All sensitive payloads remain AES-256-GCM encrypted in the archive.",
        type: "success",
      });
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadEncryptedBlob = async (doc: DocumentApiRecord) => {
    const res = await fetch(`/api/documents/${doc.id}/blob`);
    if (!res.ok) return;
    const blob = new Blob([await res.arrayBuffer()], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dastavez-${doc.id}.enc`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleRestoreFile = async (file: File | null) => {
    if (!file) return;
    setRestoring(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch("/api/vault/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Restore Failed", description: json.error, type: "error" });
        return;
      }
      toast({
        title: "Encrypted Backup Restored",
        description: `Restored ${json.restoredCount} encrypted document(s) into your vault.`,
        type: "success",
      });
      const dRes = await fetch("/api/documents?scope=personal", { cache: "no-store" });
      if (dRes.ok) {
        const dj = await dRes.json();
        setDocs(dj.documents ?? []);
      }
    } catch {
      toast({ title: "Invalid backup archive file", type: "error" });
    } finally {
      setRestoring(false);
    }
  };

  const handleRecoveryRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryConfig) {
      toast({ title: "Recovery configuration unavailable", type: "error" });
      return;
    }
    setRecovering(true);
    try {
      const recovered = await recoverVaultWithRecoveryKey(
        recoveryKeyInput,
        recoveryConfig,
        newVaultPassphrase
      );

      const res = await fetch("/api/vault/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kdfSalt: recovered.newKdfSalt,
          kdfMemoryKiB: recovered.params.memoryKiB,
          kdfIterations: recovered.params.iterations,
          kdfParallelism: recovered.params.parallelism,
          wrappedVaultKey: recovered.newWrappedVaultKey,
          wrapNonce: recovered.newWrapNonce,
        }),
      });
      if (!res.ok) {
        toast({ title: "Server update failed", type: "error" });
        return;
      }

      unlockWithRawKeys(recovered.vaultKey);
      await refreshSession();
      setRecoveryKeyInput("");
      setNewVaultPassphrase("");
      toast({
        title: "Vault Recovered & Re-wrapped",
        description: "Your Vault Key was restored locally and protected with your new passphrase.",
        type: "success",
      });
    } catch (err) {
      toast({
        title: "Recovery Key Verification Failed",
        description: err instanceof Error ? err.message : "Invalid Recovery Key.",
        type: "error",
      });
    } finally {
      setRecovering(false);
    }
  };

  return (
    <AppShell
      title="Backup & Recovery"
      subtitle="Export encrypted vault archives, restore backups, and recover access using your Recovery Key"
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Recovery Key Status & Vault Restore */}
        <div className="space-y-6 lg:col-span-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-emerald-600" />
                  Recovery Key Status
                </CardTitle>
                {recoveryConfig?.recoveryKeyFingerprint ? (
                  <Badge className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" /> Active Backup Configured
                  </Badge>
                ) : (
                  <Badge className="border-amber-500/30 bg-amber-500/10 text-amber-700">
                    Not Configured
                  </Badge>
                )}
              </div>
              <CardDescription>
                Key Version: v{recoveryConfig?.keyVersion ?? 1} • Fingerprint:{" "}
                <span className="font-mono">
                  {recoveryConfig?.recoveryKeyFingerprint ?? "Unavailable"}
                </span>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <p>
                Last Key Rotation:{" "}
                {recoveryConfig?.rotatedAt ? formatDate(recoveryConfig.rotatedAt) : "Original v1"}
              </p>
              <p>
                Last Recovery Verification:{" "}
                {recoveryConfig?.recoveryVerifiedAt
                  ? formatDate(recoveryConfig.recoveryVerifiedAt)
                  : "Not yet exercised"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <RotateCcw className="h-4 w-4 text-sky-600" />
                Restore Vault Using Printable Recovery Key
              </CardTitle>
              <CardDescription>
                Forgot your Master Vault Passphrase? Unwrap your Vault Key locally with your `DAST-...`
                recovery sheet and set a new passphrase.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleRecoveryRestore} className="space-y-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium">
                    256-Bit Recovery Key
                  </label>
                  <Input
                    value={recoveryKeyInput}
                    onChange={(e) => setRecoveryKeyInput(e.target.value)}
                    placeholder="DAST-XXXX-XXXX-XXXX-..."
                    className="font-mono text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">
                    New Master Vault Passphrase (min 8 chars)
                  </label>
                  <Input
                    type="password"
                    value={newVaultPassphrase}
                    onChange={(e) => setNewVaultPassphrase(e.target.value)}
                    minLength={8}
                    required
                  />
                </div>
                <Button type="submit" variant="emerald" className="w-full" disabled={recovering}>
                  <ShieldCheck className="h-4 w-4" />
                  {recovering ? "Recovering Locally..." : "Recover Vault & Set New Passphrase"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Export & Restore */}
        <div className="space-y-6 lg:col-span-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileArchive className="h-4 w-4 text-emerald-600" />
                Export & Restore Encrypted Vault
              </CardTitle>
              <CardDescription>
                Portable zero-knowledge backups (`dastavez-backup-v1`)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Button
                  variant="emerald"
                  onClick={() => void handleExport(true)}
                  disabled={exporting}
                >
                  <Download className="h-4 w-4" />
                  Export Full Encrypted Vault
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void handleExport(false)}
                  disabled={exporting}
                >
                  <Download className="h-4 w-4" />
                  Export Metadata Only
                </Button>
              </div>

              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 p-6 text-xs font-semibold text-slate-700 hover:border-emerald-500 dark:border-slate-700 dark:text-slate-300">
                <Upload className="h-4 w-4 text-emerald-600" />
                <span>
                  {restoring ? "Restoring Encrypted Backup..." : "Restore from Encrypted Backup (.json)"}
                </span>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => void handleRestoreFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Download Individual Encrypted Files (.enc)</CardTitle>
              <CardDescription>
                Raw AES-256-GCM ciphertexts as stored in object storage
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {docs.length === 0 ? (
                <p className="text-xs text-slate-500">No personal documents available.</p>
              ) : (
                docs.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div>
                      <p className="font-semibold">
                        {doc.metadata?.category ?? "DOCUMENT"} • {doc.id.slice(0, 10)}...
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {formatBytes(doc.encryptedSize)} • SHA256: {doc.checksumSha256.slice(0, 12)}...
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleDownloadEncryptedBlob(doc)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      .enc
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
