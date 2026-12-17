"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Lock, PackageCheck, Share2, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useVault } from "@/components/providers/vault-provider";
import { useToast } from "@/components/providers/toast-provider";
import { PACK_TEMPLATES } from "@/lib/constants/categories";
import {
  encryptJson,
  encryptShareBundle,
  toBase64,
  type SharedDocumentPayloadItem,
} from "@/lib/crypto";
import { formatDate } from "@/lib/utils";
import type { DocumentApiRecord } from "../documents/page";

interface DocumentPackRecord {
  id: string;
  title: string;
  packType: "LOAN" | "VISA" | "INSURANCE" | "CUSTOM";
  description: string | null;
  documentIds: string[];
  createdAt: string;
}

export default function DocumentPacksPage() {
  const { isVaultUnlocked, vaultKey, decryptDocFile, decryptDocMeta } = useVault();
  const { toast } = useToast();

  const [packs, setPacks] = useState<DocumentPackRecord[]>([]);
  const [docs, setDocs] = useState<DocumentApiRecord[]>([]);
  const [titles, setTitles] = useState<Record<string, string>>({});

  const [packType, setPackType] = useState<"LOAN" | "VISA" | "INSURANCE" | "CUSTOM">("LOAN");
  const [title, setTitle] = useState("Home Loan Application Pack");
  const [description, setDescription] = useState("");
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const [sharedLink, setSharedLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadData = useCallback(async () => {
    const [pRes, dRes] = await Promise.all([
      fetch("/api/packs", { cache: "no-store" }),
      fetch("/api/documents", { cache: "no-store" }),
    ]);
    if (pRes.ok) {
      const pj = await pRes.json();
      setPacks(pj.packs ?? []);
    }
    if (dRes.ok) {
      const dj = await dRes.json();
      setDocs(dj.documents ?? []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/packs", { cache: "no-store" }),
      fetch("/api/documents", { cache: "no-store" }),
    ])
      .then(async ([pRes, dRes]) => {
        if (!active) return;
        if (pRes.ok) {
          const pj = await pRes.json();
          if (active) setPacks(pj.packs ?? []);
        }
        if (dRes.ok) {
          const dj = await dRes.json();
          if (active) setDocs(dj.documents ?? []);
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

  const applyTemplate = (type: "LOAN" | "VISA" | "INSURANCE" | "CUSTOM") => {
    setPackType(type);
    const tpl = PACK_TEMPLATES.find((t) => t.type === type);
    if (!tpl) return;
    setTitle(tpl.title);
    setDescription(tpl.description);
    if (tpl.recommendedCategories.length > 0) {
      const matched = docs
        .filter((d) =>
          tpl.recommendedCategories.includes((d.metadata?.category ?? "OTHER") as never)
        )
        .map((d) => d.id);
      setSelectedDocIds(matched);
    }
  };

  const handleCreatePack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vaultKey) {
      toast({ title: "Unlock Vault First", type: "warning" });
      return;
    }
    if (selectedDocIds.length === 0) {
      toast({ title: "Select at least one document", type: "warning" });
      return;
    }

    setCreating(true);
    try {
      const encrypted = await encryptJson(vaultKey, {
        title,
        packType,
        documentIds: selectedDocIds,
      });

      const res = await fetch("/api/packs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          packType,
          description,
          documentIds: selectedDocIds,
          encryptedManifest: encrypted.ciphertextBase64,
          manifestNonce: encrypted.nonce,
        }),
      });
      if (res.ok) {
        toast({ title: "Document Pack Saved", type: "success" });
        await loadData();
      }
    } finally {
      setCreating(false);
    }
  };

  const handleOneClickSharePack = async (pack: DocumentPackRecord) => {
    if (!isVaultUnlocked) {
      toast({ title: "Unlock Vault First", type: "warning" });
      return;
    }

    const items: SharedDocumentPayloadItem[] = [];
    for (const id of pack.documentIds) {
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

    if (items.length === 0) {
      toast({ title: "No accessible documents in this pack", type: "warning" });
      return;
    }

    const encrypted = await encryptShareBundle({
      title: pack.title,
      createdAt: new Date().toISOString(),
      items,
    });

    const res = await fetch("/api/shares", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: pack.title,
        packId: pack.id,
        documentIds: pack.documentIds,
        encryptedPayloadBase64: toBase64(encrypted.encryptedPayload),
        payloadNonce: encrypted.payloadNonce,
        passphraseProtected: false,
        expiresInHours: 72,
        maxViews: 10,
      }),
    });

    const json = await res.json();
    if (res.ok) {
      const url = `${window.location.origin}/share/${json.shareLink.shareToken}#k=${encrypted.fragmentKey}`;
      setSharedLink(url);
      toast({
        title: "One-Click Pack Encrypted & Shared",
        description: "72-hour encrypted share link generated.",
        type: "success",
      });
    }
  };

  return (
    <AppShell
      title="One-Click Document Packs"
      subtitle="Pre-bundle & encrypt documents for loan applications, visas, and insurance claims"
    >
      <div className="space-y-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PACK_TEMPLATES.map((tpl) => (
            <button
              key={tpl.type}
              type="button"
              onClick={() => applyTemplate(tpl.type)}
              className={`rounded-2xl border p-4 text-left transition-all ${
                packType === tpl.type
                  ? "border-emerald-500 bg-emerald-500/5"
                  : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900"
              }`}
            >
              <PackageCheck className="h-5 w-5 text-emerald-600" />
              <p className="mt-2 text-sm font-bold">{tpl.title}</p>
              <p className="mt-1 text-xs text-slate-500">{tpl.description}</p>
            </button>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle>Create Document Pack</CardTitle>
              <CardDescription>Bundle vault records into a reusable pack</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreatePack} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Pack Title"
                    required
                  />
                  <Select
                    value={packType}
                    onChange={(e) => setPackType(e.target.value as typeof packType)}
                  >
                    <option value="LOAN">Loan Application</option>
                    <option value="VISA">Visa Application</option>
                    <option value="INSURANCE">Insurance Claim</option>
                    <option value="CUSTOM">Custom Pack</option>
                  </Select>
                </div>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Purpose or recipient notes"
                />
                <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2.5 dark:border-slate-800">
                  {docs.map((d) => (
                    <label
                      key={d.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <input
                        type="checkbox"
                        checked={selectedDocIds.includes(d.id)}
                        onChange={() =>
                          setSelectedDocIds((prev) =>
                            prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                          )
                        }
                      />
                      <span className="truncate">
                        {titles[d.id] ?? `${d.metadata?.category ?? "DOC"} (${d.id.slice(0, 6)})`}
                      </span>
                    </label>
                  ))}
                </div>
                <Button type="submit" variant="emerald" className="w-full" disabled={creating}>
                  <Lock className="h-4 w-4" />
                  {creating ? "Creating Pack..." : "Save Encrypted Document Pack"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle>Saved Packs ({packs.length})</CardTitle>
              <CardDescription>Generate encrypted share links in one click</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {sharedLink && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    One-Click Pack Share URL
                  </p>
                  <p className="mt-1 break-all font-mono text-[11px]">{sharedLink}</p>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2"
                    onClick={() => {
                      void navigator.clipboard.writeText(sharedLink);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? "Copied" : "Copy Link"}
                  </Button>
                </div>
              )}

              {packs.length === 0 ? (
                <p className="text-xs text-slate-500">No document packs saved yet.</p>
              ) : (
                packs.map((pack) => (
                  <div
                    key={pack.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold">{pack.title}</p>
                        <Badge className="border-sky-500/20 bg-sky-500/10 text-sky-700 dark:text-sky-300">
                          {pack.packType}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500">
                        {pack.documentIds.length} document(s) • Created {formatDate(pack.createdAt)}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="emerald"
                        onClick={() => void handleOneClickSharePack(pack)}
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        One-Click Share
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await fetch(`/api/packs/${pack.id}`, { method: "DELETE" });
                          await loadData();
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    </div>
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
