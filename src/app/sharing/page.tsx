"use client";

import { useCallback, useEffect, useState } from "react";
import { Ban, Check, Copy, Link2, Lock, Share2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useVault } from "@/components/providers/vault-provider";
import { useToast } from "@/components/providers/toast-provider";
import { encryptShareBundle, toBase64, type SharedDocumentPayloadItem } from "@/lib/crypto";
import { formatDate } from "@/lib/utils";
import type { DocumentApiRecord } from "../documents/page";

interface ShareLinkRecord {
  id: string;
  shareToken: string;
  title: string;
  passphraseProtected: boolean;
  maxViews: number | null;
  viewCount: number;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export default function SecureSharingPage() {
  const { isVaultUnlocked, decryptDocFile, decryptDocMeta } = useVault();
  const { toast } = useToast();

  const [docs, setDocs] = useState<DocumentApiRecord[]>([]);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [shares, setShares] = useState<ShareLinkRecord[]>([]);

  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [shareTitle, setShareTitle] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [expiresHours, setExpiresHours] = useState("72");
  const [maxViews, setMaxViews] = useState("5");
  const [creating, setCreating] = useState(false);
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadData = useCallback(async () => {
    const [dRes, sRes] = await Promise.all([
      fetch("/api/documents", { cache: "no-store" }),
      fetch("/api/shares", { cache: "no-store" }),
    ]);
    if (dRes.ok) {
      const dj = await dRes.json();
      setDocs(dj.documents ?? []);
    }
    if (sRes.ok) {
      const sj = await sRes.json();
      setShares(sj.shareLinks ?? []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/documents", { cache: "no-store" }),
      fetch("/api/shares", { cache: "no-store" }),
    ])
      .then(async ([dRes, sRes]) => {
        if (!active) return;
        if (dRes.ok) {
          const dj = await dRes.json();
          if (active) setDocs(dj.documents ?? []);
        }
        if (sRes.ok) {
          const sj = await sRes.json();
          if (active) setShares(sj.shareLinks ?? []);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isVaultUnlocked) return;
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

  const toggleDoc = (id: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreateShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isVaultUnlocked) {
      toast({ title: "Unlock Vault First", type: "warning" });
      return;
    }
    if (selectedDocIds.length === 0) {
      toast({ title: "Select at least one document", type: "warning" });
      return;
    }

    setCreating(true);
    try {
      const items: SharedDocumentPayloadItem[] = [];
      for (const id of selectedDocIds) {
        const doc = docs.find((d) => d.id === id);
        if (!doc) continue;
        const { fileBytes, metadata } = await decryptDocFile(doc);
        items.push({
          documentId: doc.id,
          title: metadata.title,
          originalFileName: metadata.originalFileName,
          mimeType: metadata.mimeType,
          category: doc.metadata?.category ?? "OTHER",
          fileBase64: toBase64(fileBytes),
        });
      }

      const encrypted = await encryptShareBundle(
        {
          title: shareTitle.trim(),
          createdAt: new Date().toISOString(),
          items,
        },
        passphrase.trim() || undefined
      );

      const res = await fetch("/api/shares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: shareTitle.trim(),
          documentIds: selectedDocIds,
          encryptedPayloadBase64: toBase64(encrypted.encryptedPayload),
          payloadNonce: encrypted.payloadNonce,
          passphraseProtected: encrypted.passphraseProtected,
          shareSalt: encrypted.shareSalt,
          maxViews: maxViews ? Number(maxViews) : null,
          expiresInHours: Number(expiresHours),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Share Creation Failed", description: json.error, type: "error" });
        return;
      }

      const origin = window.location.origin;
      const fullUrl = encrypted.fragmentKey
        ? `${origin}/share/${json.shareLink.shareToken}#k=${encrypted.fragmentKey}`
        : `${origin}/share/${json.shareLink.shareToken}`;

      setCreatedUrl(fullUrl);
      setShareTitle("");
      setPassphrase("");
      setSelectedDocIds([]);
      toast({
        title: "Encrypted Share Link Ready",
        description: encrypted.passphraseProtected
          ? "Protected with your share passphrase."
          : "Decryption key embedded in URL fragment (#k=) — never sent to server.",
        type: "success",
      });
      await loadData();
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    const res = await fetch(`/api/shares/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ title: "Share Link Revoked", type: "info" });
      await loadData();
    }
  };

  return (
    <AppShell
      title="Secure Document Sharing"
      subtitle="Zero-knowledge temporary share links with passphrase protection, expiry, and instant revocation"
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Share2 className="h-4 w-4 text-emerald-600" />
              Generate Temporary Encrypted Link
            </CardTitle>
            <CardDescription>
              Selected files are decrypted in memory and re-encrypted with a dedicated Share Key.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateShare} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium">Share Link Title</label>
                <Input
                  value={shareTitle}
                  onChange={(e) => setShareTitle(e.target.value)}
                  placeholder="e.g., HDFC Bank Loan Verification Docs"
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Select Documents ({selectedDocIds.length} selected)
                </label>
                <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2.5 dark:border-slate-800">
                  {docs.length === 0 ? (
                    <p className="text-xs text-slate-500">Upload documents first to share them.</p>
                  ) : (
                    docs.map((d) => (
                      <label
                        key={d.id}
                        className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <input
                          type="checkbox"
                          checked={selectedDocIds.includes(d.id)}
                          onChange={() => toggleDoc(d.id)}
                        />
                        <span className="truncate font-medium">
                          {titles[d.id] ?? `${d.metadata?.category ?? "DOC"} (${d.id.slice(0, 6)})`}
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium">
                    Share Passphrase (Optional)
                  </label>
                  <Input
                    type="password"
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    placeholder="Empty = URL #k= key"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Expires In</label>
                  <Select value={expiresHours} onChange={(e) => setExpiresHours(e.target.value)}>
                    <option value="24">24 Hours</option>
                    <option value="72">3 Days</option>
                    <option value="168">7 Days</option>
                    <option value="720">30 Days</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Max Views</label>
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={maxViews}
                    onChange={(e) => setMaxViews(e.target.value)}
                  />
                </div>
              </div>

              <Button type="submit" variant="emerald" className="w-full" disabled={creating}>
                <Lock className="h-4 w-4" />
                {creating ? "Encrypting Share Bundle..." : "Create Encrypted Share Link"}
              </Button>
            </form>

            {createdUrl && (
              <div className="mt-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4">
                <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  Secure Share URL (Copy Now)
                </p>
                <p className="mt-1 break-all font-mono text-[11px] text-slate-700 dark:text-slate-300">
                  {createdUrl}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-3"
                  onClick={() => {
                    void navigator.clipboard.writeText(createdUrl);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied!" : "Copy Share URL"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-sky-600" />
              Active & Past Share Links ({shares.length})
            </CardTitle>
            <CardDescription>Monitor views and revoke links immediately</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {shares.length === 0 ? (
              <p className="text-xs text-slate-500">No sharing links created yet.</p>
            ) : (
              shares.map((s) => {
                const isExpired = new Date(s.expiresAt) < new Date();
                const isRevoked = Boolean(s.revokedAt);
                return (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {s.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Views: {s.viewCount}
                        {s.maxViews ? `/${s.maxViews}` : ""} • Expires {formatDate(s.expiresAt)} •{" "}
                        {s.passphraseProtected ? "Passphrase Protected" : "URL Fragment Key"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {isRevoked ? (
                        <Badge className="border-rose-500/30 bg-rose-500/10 text-rose-600">
                          Revoked
                        </Badge>
                      ) : isExpired ? (
                        <Badge className="border-amber-500/30 bg-amber-500/10 text-amber-600">
                          Expired
                        </Badge>
                      ) : (
                        <Button size="sm" variant="danger" onClick={() => void handleRevoke(s.id)}>
                          <Ban className="h-3.5 w-3.5" />
                          Revoke
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
