"use client";

import { Suspense, use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Download,
  Eye,
  Lock,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useVault } from "@/components/providers/vault-provider";
import { useToast } from "@/components/providers/toast-provider";
import { DOCUMENT_CATEGORIES, getCategoryMeta } from "@/lib/constants/categories";
import {
  decryptDocumentMetadata,
  encryptJson,
  type SensitiveDocumentMetadata,
} from "@/lib/crypto";
import { formatBytes, formatDate, getExpiryStatusInfo } from "@/lib/utils";
import type { DocumentApiRecord } from "../page";

function DocumentDetailsInner({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { isVaultUnlocked, resolveKeyForDocument, decryptDocFile } = useVault();
  const { toast } = useToast();

  const [doc, setDoc] = useState<DocumentApiRecord | null>(null);
  const [role, setRole] = useState<string>("OWNER");
  const [loading, setLoading] = useState(true);
  const [decMeta, setDecMeta] = useState<SensitiveDocumentMetadata | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [category, setCategory] = useState("OTHER");
  const [issueDate, setIssueDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [renewalStatus, setRenewalStatus] = useState("ACTIVE");

  const [saving, setSaving] = useState(false);
  const [decryptingPreview, setDecryptingPreview] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMime, setPreviewMime] = useState<string>("");
  const previewUrlRef = useRef<string | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadDocument = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/documents/${id}`, { cache: "no-store" });
      if (!res.ok) {
        router.push("/documents");
        return;
      }
      const json = await res.json();
      setDoc(json.document);
      setRole(json.role || "OWNER");
      if (json.document?.metadata) {
        setCategory(json.document.metadata.category);
        setIssueDate(
          json.document.metadata.issueDate ? json.document.metadata.issueDate.slice(0, 10) : ""
        );
        setExpiryDate(
          json.document.metadata.expiryDate ? json.document.metadata.expiryDate.slice(0, 10) : ""
        );
        setRenewalStatus(json.document.metadata.renewalStatus);
      }
    } finally {
      setLoading(false);
    }
  }, [id, router]);

  useEffect(() => {
    let active = true;
    fetch(`/api/documents/${id}`, { cache: "no-store" })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          router.push("/documents");
          return;
        }
        const json = await res.json();
        if (!active) return;
        setDoc(json.document);
        setRole(json.role || "OWNER");
        if (json.document?.metadata) {
          setCategory(json.document.metadata.category);
          setIssueDate(
            json.document.metadata.issueDate ? json.document.metadata.issueDate.slice(0, 10) : ""
          );
          setExpiryDate(
            json.document.metadata.expiryDate ? json.document.metadata.expiryDate.slice(0, 10) : ""
          );
          setRenewalStatus(json.document.metadata.renewalStatus);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, [id, router]);

  useEffect(() => {
    if (!isVaultUnlocked || !doc || !doc.metadata) {
      return;
    }
    let cancelled = false;
    (async () => {
      const key = await resolveKeyForDocument(doc.familyId);
      if (!key || !doc.metadata) return;
      try {
        const res = await decryptDocumentMetadata(
          key,
          doc.wrappedDek,
          doc.dekNonce,
          doc.metadata.encryptedMetadata,
          doc.metadata.metaNonce
        );
        if (!cancelled) {
          setDecMeta(res.metadata);
          setTitle(res.metadata.title);
          setDescription(res.metadata.description || "");
          setNotes(res.metadata.notes || "");
        }
      } catch {
        // Unable to unwrap key
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isVaultUnlocked, doc, resolveKeyForDocument]);

  const activeDecMeta = isVaultUnlocked ? decMeta : null;

  const handlePreview = async () => {
    if (!doc) return;
    setDecryptingPreview(true);
    try {
      const { fileBytes, metadata } = await decryptDocFile(doc);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);

      const blob = new Blob([new Uint8Array(fileBytes)], {
        type: metadata.mimeType || "application/octet-stream",
      });
      const url = URL.createObjectURL(blob);
      previewUrlRef.current = url;
      setPreviewUrl(url);
      setPreviewMime(metadata.mimeType || "");
      toast({
        title: "Decrypted in Browser Memory",
        description: "Preview exists only locally while open.",
        type: "success",
      });
    } catch (err) {
      toast({
        title: "Decryption Failed",
        description: err instanceof Error ? err.message : "Unlock your vault first.",
        type: "error",
      });
    } finally {
      setDecryptingPreview(false);
    }
  };

  const handleDownload = async () => {
    if (!doc) return;
    try {
      const { fileBytes, metadata } = await decryptDocFile(doc);
      const blob = new Blob([new Uint8Array(fileBytes)], {
        type: metadata.mimeType || "application/octet-stream",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = metadata.originalFileName || `${metadata.title || "document"}.bin`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast({
        title: "Download Failed",
        description: err instanceof Error ? err.message : "Unlock your vault first.",
        type: "error",
      });
    }
  };

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doc || !doc.metadata) return;
    setSaving(true);
    try {
      let encryptedMetadata: string | undefined;
      let metaNonce: string | undefined;

      if (isVaultUnlocked && decMeta) {
        const key = await resolveKeyForDocument(doc.familyId);
        if (key) {
          const { dek } = await decryptDocumentMetadata(
            key,
            doc.wrappedDek,
            doc.dekNonce,
            doc.metadata.encryptedMetadata,
            doc.metadata.metaNonce
          );
          const reencrypted = await encryptJson(dek, {
            ...decMeta,
            title: title.trim(),
            description: description.trim(),
            notes: notes.trim() || undefined,
          });
          encryptedMetadata = reencrypted.ciphertextBase64;
          metaNonce = reencrypted.nonce;
        }
      }

      const res = await fetch(`/api/documents/${doc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(encryptedMetadata ? { encryptedMetadata, metaNonce } : {}),
          category,
          issueDate: issueDate || null,
          expiryDate: expiryDate || null,
          renewalStatus,
        }),
      });
      if (!res.ok) {
        const json = await res.json();
        toast({ title: "Update failed", description: json.error, type: "error" });
        return;
      }
      toast({ title: "Document Metadata Saved", type: "success" });
      await loadDocument();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!doc) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/documents/${doc.id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json();
        toast({ title: "Delete Failed", description: json.error, type: "error" });
        return;
      }
      toast({ title: "Document Permanently Deleted", type: "info" });
      router.push("/documents");
    } finally {
      setDeleting(false);
    }
  };

  if (loading || !doc) {
    return (
      <AppShell title="Document Details">
        <Skeleton className="h-96" />
      </AppShell>
    );
  }

  const cat = getCategoryMeta(doc.metadata?.category ?? "OTHER");
  const expiryInfo = getExpiryStatusInfo(doc.metadata?.expiryDate, doc.metadata?.renewalStatus);
  const canEdit = role === "OWNER" || role === "EDITOR";

  return (
    <AppShell
      title={activeDecMeta?.title ?? `Encrypted ${cat.shortLabel} Document`}
      subtitle={`Checksum SHA-256: ${doc.checksumSha256.slice(0, 16)}... • ${formatBytes(doc.encryptedSize)}`}
      actions={
        <div className="flex flex-wrap gap-2">
          <Link href="/documents">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4" />
              Back to Vault
            </Button>
          </Link>
          <Button variant="outline" size="sm" onClick={handlePreview} disabled={decryptingPreview}>
            <Eye className="h-4 w-4" />
            {decryptingPreview ? "Decrypting..." : "Decrypt & Preview"}
          </Button>
          <Button variant="emerald" size="sm" onClick={handleDownload}>
            <Download className="h-4 w-4" />
            Download Decrypted
          </Button>
          {role === "OWNER" && (
            <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
          )}
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Document Metadata</CardTitle>
                <div className="flex gap-2">
                  <Badge className={cat.badgeClass}>{cat.label}</Badge>
                  <Badge className={expiryInfo.badgeClass}>{expiryInfo.label}</Badge>
                </div>
              </div>
              <CardDescription>
                Role: <strong>{role}</strong> • Uploaded {formatDate(doc.createdAt)}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveMetadata} className="space-y-4">
                {isVaultUnlocked ? (
                  <>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium">
                        Document Title (Encrypted)
                      </label>
                      <Input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        disabled={!canEdit}
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium">
                        Description (Encrypted)
                      </label>
                      <Input
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        disabled={!canEdit}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium">
                        Private Notes (Encrypted)
                      </label>
                      <Textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        disabled={!canEdit}
                      />
                    </div>
                  </>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                    <Lock className="h-4 w-4 shrink-0" />
                    Unlock your vault from the header to view or edit encrypted title and notes.
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium">Category</label>
                    <Select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      disabled={!canEdit}
                    >
                      {DOCUMENT_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium">Renewal Status</label>
                    <Select
                      value={renewalStatus}
                      onChange={(e) => setRenewalStatus(e.target.value)}
                      disabled={!canEdit}
                    >
                      <option value="ACTIVE">Active</option>
                      <option value="RENEWAL_IN_PROGRESS">Renewal In Progress</option>
                      <option value="RENEWED">Renewed</option>
                      <option value="NOT_APPLICABLE">Not Applicable</option>
                    </Select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium">Issue Date</label>
                    <Input
                      type="date"
                      value={issueDate}
                      onChange={(e) => setIssueDate(e.target.value)}
                      disabled={!canEdit}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium">Expiry Date</label>
                    <Input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      disabled={!canEdit}
                    />
                  </div>
                </div>

                {canEdit && (
                  <Button type="submit" variant="emerald" disabled={saving}>
                    <Save className="h-4 w-4" />
                    {saving ? "Encrypting & Saving..." : "Save Changes"}
                  </Button>
                )}
              </form>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Browser-Only Decrypted Preview
              </CardTitle>
              <CardDescription>
                {decMeta ? `Original file: ${decMeta.originalFileName}` : "Decrypt locally to preview"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {previewUrl ? (
                <div className="space-y-3">
                  {previewMime.startsWith("image/") ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewUrl}
                      alt={decMeta?.title || "Decrypted document preview"}
                      className="max-h-96 w-full rounded-xl border border-slate-200 object-contain dark:border-slate-700"
                    />
                  ) : previewMime === "application/pdf" ? (
                    <iframe
                      src={previewUrl}
                      title="Decrypted PDF preview"
                      className="h-96 w-full rounded-xl border border-slate-200 dark:border-slate-700"
                    />
                  ) : (
                    <div className="rounded-xl border border-slate-200 p-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
                      Binary file decrypted in browser memory ({previewMime}). Click{" "}
                      <strong>Download Decrypted</strong> to open locally.
                    </div>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      URL.revokeObjectURL(previewUrl);
                      previewUrlRef.current = null;
                      setPreviewUrl(null);
                    }}
                  >
                    Clear Memory Preview
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
                  <Lock className="h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-xs text-slate-500">
                    Ciphertext stays encrypted until you click Decrypt & Preview.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-4"
                    onClick={handlePreview}
                    disabled={decryptingPreview}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Decrypt Now
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Permanently Delete Encrypted Document?"
        description="This deletes both the encrypted object blob and metadata from Dastavez. This action cannot be undone."
        confirmLabel="Delete Forever"
        loading={deleting}
        onConfirm={handleDelete}
      />
    </AppShell>
  );
}

export default function DocumentDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background p-8">
          <Skeleton className="mx-auto h-96 max-w-5xl" />
        </div>
      }
    >
      <DocumentDetailsInner params={params} />
    </Suspense>
  );
}
