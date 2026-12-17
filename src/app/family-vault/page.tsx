"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Eye, FilePlus2, Lock, Plus, Shield, Users } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { useVault } from "@/components/providers/vault-provider";
import { useToast } from "@/components/providers/toast-provider";
import { encryptBytes, generateAesKeyBytes, toBase64 } from "@/lib/crypto";
import { getCategoryMeta } from "@/lib/constants/categories";
import { formatDate } from "@/lib/utils";
import type { DocumentApiRecord } from "../documents/page";

interface FamilyRecord {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  owner: { id: string; name: string; email: string };
  members: Array<{
    id: string;
    invitedEmail: string;
    role: string;
    status: string;
    user: { id: string; name: string; email: string } | null;
  }>;
  _count: { documents: number };
}

export default function FamilyVaultPage() {
  const { isVaultUnlocked, vaultKey, decryptDocMeta, refreshSession } = useVault();
  const { toast } = useToast();

  const [families, setFamilies] = useState<FamilyRecord[]>([]);
  const [selectedFamilyId, setSelectedFamilyId] = useState<string | null>(null);
  const [docs, setDocs] = useState<DocumentApiRecord[]>([]);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [creating, setCreating] = useState(false);

  const loadFamilies = useCallback(async () => {
    const res = await fetch("/api/families", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setFamilies(json.families ?? []);
      if (!selectedFamilyId && json.families?.length > 0) {
        setSelectedFamilyId(json.families[0].id);
      }
    }
  }, [selectedFamilyId]);

  useEffect(() => {
    let active = true;
    fetch("/api/families", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !json) return;
        setFamilies(json.families ?? []);
        if (json.families?.length > 0) {
          setSelectedFamilyId((prev) => prev ?? json.families[0].id);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedFamilyId) {
      return;
    }
    let active = true;
    fetch(`/api/documents?familyId=${selectedFamilyId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.documents) setDocs(d.documents);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedFamilyId]);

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
  const activeDocs = selectedFamilyId ? docs : [];

  const handleCreateFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vaultKey) {
      toast({
        title: "Unlock Vault First",
        description: "Your Vault Key is required to wrap the new Family Vault Key.",
        type: "warning",
      });
      return;
    }

    setCreating(true);
    try {
      const familyKey = generateAesKeyBytes();
      const wrapped = await encryptBytes(vaultKey, familyKey);

      const res = await fetch("/api/families", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          description: newDesc,
          wrappedFamilyKey: toBase64(wrapped.ciphertext),
          wrappedKeyNonce: wrapped.nonce,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Creation Failed", description: json.error, type: "error" });
        return;
      }

      setNewName("");
      setNewDesc("");
      toast({
        title: "Family Space Created",
        description: "A dedicated 256-bit Family Vault Key was generated in your browser.",
        type: "success",
      });
      await loadFamilies();
      setSelectedFamilyId(json.family.id);
      await refreshSession();
    } finally {
      setCreating(false);
    }
  };

  return (
    <AppShell
      title="Family Vault"
      subtitle="Dedicated shared encrypted spaces with per-family 256-bit AES keys"
      actions={
        <div className="flex gap-2">
          <Link href="/family-members">
            <Button variant="outline" size="sm">
              <Users className="h-4 w-4" />
              Manage Members
            </Button>
          </Link>
          <Link href="/documents/upload">
            <Button variant="emerald" size="sm">
              <FilePlus2 className="h-4 w-4" />
              Upload to Family
            </Button>
          </Link>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Create & Switch Family Spaces */}
        <div className="space-y-6 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle>Create Family Space</CardTitle>
              <CardDescription>
                Generates an isolated Family Vault Key wrapped locally
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateFamily} className="space-y-3">
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Sharma Household Vault"
                  required
                />
                <Input
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Shared insurance, deeds & medical docs"
                />
                <Button type="submit" variant="emerald" className="w-full" disabled={creating}>
                  <Plus className="h-4 w-4" />
                  {creating ? "Creating..." : "Create Family Space"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Your Family Spaces ({families.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {families.length === 0 ? (
                <p className="text-xs text-slate-500">No family spaces yet.</p>
              ) : (
                families.map((fam) => (
                  <button
                    key={fam.id}
                    onClick={() => setSelectedFamilyId(fam.id)}
                    className={`w-full rounded-xl border p-3 text-left transition-colors ${
                      selectedFamilyId === fam.id
                        ? "border-emerald-500 bg-emerald-500/5"
                        : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {fam.name}
                      </span>
                      <Badge className="border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {fam._count.documents} docs
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {fam.members.filter((m) => m.status === "ACTIVE").length} active member(s)
                    </p>
                  </button>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Selected Family Documents */}
        <div className="lg:col-span-8">
          {!selectedFamilyId ? (
            <EmptyState
              icon={Shield}
              title="No Family Vault Selected"
              description="Create a family space on the left or accept a pending family invitation to start sharing encrypted documents."
            />
          ) : activeDocs.length === 0 ? (
            <EmptyState
              icon={Shield}
              title="No documents in this family vault yet"
              description="Upload documents and select this family space to share encrypted records with your invited family members."
              actionLabel="Upload Family Document"
              actionHref="/documents/upload"
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {activeDocs.map((doc) => {
                const cat = getCategoryMeta(doc.metadata?.category ?? "OTHER");
                return (
                  <Card key={doc.id} className="p-5">
                    <div className="flex items-center justify-between">
                      <Badge className={cat.badgeClass}>{cat.label}</Badge>
                      <span className="text-xs text-slate-400">{formatDate(doc.createdAt)}</span>
                    </div>
                    <h3 className="mt-3 flex items-center gap-1.5 text-base font-bold text-slate-900 dark:text-white">
                      {!activeTitles[doc.id] && <Lock className="h-3.5 w-3.5 text-amber-500" />}
                      <span className="truncate">{activeTitles[doc.id] ?? `Encrypted ${cat.shortLabel}`}</span>
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Uploaded by {doc.owner.name}
                    </p>
                    <div className="mt-4 flex justify-end">
                      <Link href={`/documents/${doc.id}`}>
                        <Button size="sm" variant="outline">
                          <Eye className="h-3.5 w-3.5" />
                          Inspect & Decrypt
                        </Button>
                      </Link>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
