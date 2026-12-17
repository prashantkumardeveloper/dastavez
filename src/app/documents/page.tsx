"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Eye,
  FilePlus2,
  Files,
  Lock,
  Search,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useVault } from "@/components/providers/vault-provider";
import { DOCUMENT_CATEGORIES, getCategoryMeta } from "@/lib/constants/categories";
import type { SensitiveDocumentMetadata } from "@/lib/crypto";
import { daysUntil, formatBytes, formatDate, getExpiryStatusInfo } from "@/lib/utils";

export interface DocumentApiRecord {
  id: string;
  ownerId: string;
  familyId: string | null;
  encryptedSize: number;
  fileNonce: string;
  wrappedDek: string;
  dekNonce: string;
  checksumSha256: string;
  ocrProcessed: boolean;
  createdAt: string;
  family: { id: string; name: string } | null;
  owner: { id: string; name: string; email: string };
  metadata: {
    encryptedMetadata: string;
    metaNonce: string;
    category: string;
    issueDate: string | null;
    expiryDate: string | null;
    renewalStatus: string;
    renewalChecklist?: Array<{ id: string; label: string; completed: boolean }> | null;
  } | null;
}

export default function MyDocumentsPage() {
  const { isVaultUnlocked, decryptDocMeta } = useVault();
  const [docs, setDocs] = useState<DocumentApiRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [decryptedMap, setDecryptedMap] = useState<Record<string, SensitiveDocumentMetadata>>({});

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [scopeFilter, setScopeFilter] = useState("all");

  useEffect(() => {
    let active = true;
    fetch(`/api/documents?scope=${scopeFilter}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json) setDocs(json.documents ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scopeFilter]);

  useEffect(() => {
    if (!isVaultUnlocked) {
      return;
    }
    let cancelled = false;
    (async () => {
      const next: Record<string, SensitiveDocumentMetadata> = {};
      for (const doc of docs) {
        const meta = await decryptDocMeta(doc);
        if (meta) next[doc.id] = meta;
      }
      if (!cancelled) setDecryptedMap(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [isVaultUnlocked, docs, decryptDocMeta]);

  const activeDecryptedMap = useMemo(
    () => (isVaultUnlocked ? decryptedMap : {}),
    [isVaultUnlocked, decryptedMap]
  );

  const filteredDocs = useMemo(() => {
    return docs.filter((doc) => {
      const cat = doc.metadata?.category ?? "OTHER";
      if (categoryFilter !== "ALL" && cat !== categoryFilter) return false;

      const days = daysUntil(doc.metadata?.expiryDate);
      const renewed = doc.metadata?.renewalStatus === "RENEWED";
      if (statusFilter === "EXPIRING" && (days === null || days < 0 || days > 90 || renewed)) {
        return false;
      }
      if (statusFilter === "EXPIRED" && (days === null || days >= 0 || renewed)) {
        return false;
      }
      if (statusFilter === "ACTIVE" && days !== null && days < 0 && !renewed) {
        return false;
      }

      if (search.trim()) {
        const q = search.toLowerCase();
        const dec = activeDecryptedMap[doc.id];
        const haystack = [
          dec?.title ?? "",
          dec?.description ?? "",
          dec?.originalFileName ?? "",
          getCategoryMeta(cat).label,
          doc.family?.name ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [docs, categoryFilter, statusFilter, search, activeDecryptedMap]);

  return (
    <AppShell
      title="My Documents"
      subtitle="Search and manage browser-encrypted personal and family records"
      actions={
        <Link href="/documents/upload">
          <Button variant="emerald" size="sm">
            <FilePlus2 className="h-4 w-4" />
            Encrypt & Upload Document
          </Button>
        </Link>
      }
    >
      {/* Filters Bar */}
      <Card className="mb-6 p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isVaultUnlocked
                  ? "Search decrypted titles, filenames, or categories..."
                  : "Unlock vault to search encrypted titles..."
              }
              className="pl-9"
            />
          </div>
          <div className="md:col-span-3">
            <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="ALL">All Categories</option>
              {DOCUMENT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="md:col-span-2">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="EXPIRING">Expiring (&le;90d)</option>
              <option value="EXPIRED">Expired</option>
            </Select>
          </div>
          <div className="md:col-span-2">
            <Select value={scopeFilter} onChange={(e) => setScopeFilter(e.target.value)}>
              <option value="all">Personal + Family</option>
              <option value="personal">Personal Only</option>
              <option value="family">Family Vaults</option>
            </Select>
          </div>
        </div>
      </Card>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44" />
          ))}
        </div>
      ) : filteredDocs.length === 0 ? (
        <EmptyState
          icon={Files}
          title={docs.length === 0 ? "Your encrypted vault is empty" : "No matching documents"}
          description={
            docs.length === 0
              ? "Upload passports, insurance policies, deeds, or medical files. Everything is AES-256-GCM encrypted in your browser before leaving your device."
              : "Try adjusting your category, expiry status, or search filter."
          }
          actionLabel="Upload First Document"
          actionHref="/documents/upload"
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredDocs.map((doc) => {
            const cat = getCategoryMeta(doc.metadata?.category ?? "OTHER");
            const dec = activeDecryptedMap[doc.id];
            const expiryInfo = getExpiryStatusInfo(
              doc.metadata?.expiryDate,
              doc.metadata?.renewalStatus
            );

            return (
              <Card
                key={doc.id}
                className="flex flex-col justify-between p-5 transition-shadow hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Badge className={cat.badgeClass}>{cat.shortLabel}</Badge>
                    <Badge className={expiryInfo.badgeClass}>{expiryInfo.label}</Badge>
                  </div>

                  <h3 className="mt-3 flex items-center gap-1.5 text-base font-bold text-slate-900 dark:text-white">
                    {dec ? (
                      <Unlock className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                    )}
                    <span className="truncate">
                      {dec?.title ?? `Encrypted ${cat.shortLabel} Record`}
                    </span>
                  </h3>

                  <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                    {dec?.description ||
                      (dec
                        ? dec.originalFileName
                        : "Title & description encrypted with AES-256-GCM. Unlock vault to read.")}
                  </p>
                </div>

                <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Expiry: {formatDate(doc.metadata?.expiryDate)}</span>
                    <span className="font-mono">{formatBytes(doc.encryptedSize)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      {doc.family ? doc.family.name : "Personal Vault"}
                    </span>
                    <Link href={`/documents/${doc.id}`}>
                      <Button size="sm" variant="outline">
                        <Eye className="h-3.5 w-3.5" />
                        Open
                      </Button>
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
