"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  FileScan,
  FileUp,
  Info,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useVault } from "@/components/providers/vault-provider";
import { useToast } from "@/components/providers/toast-provider";
import { DOCUMENT_CATEGORIES, type DocumentCategoryValue } from "@/lib/constants/categories";
import { encryptDocumentForUpload, toBase64 } from "@/lib/crypto";
import { analyzeOcrText, type OcrSuggestionResult } from "@/lib/ocr/analyzer";
import { formatBytes } from "@/lib/utils";

interface FamilyOption {
  id: string;
  name: string;
}

export default function UploadDocumentPage() {
  const router = useRouter();
  const { isVaultUnlocked, resolveKeyForDocument } = useVault();
  const { toast } = useToast();

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [category, setCategory] = useState<DocumentCategoryValue>("IDENTITY");
  const [issueDate, setIssueDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [familyId, setFamilyId] = useState<string>("");
  const [families, setFamilies] = useState<FamilyOption[]>([]);

  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrSuggestion, setOcrSuggestion] = useState<OcrSuggestionResult | null>(null);
  const [ocrConfirmed, setOcrConfirmed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/families")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.families) setFamilies(d.families);
      })
      .catch(() => {});
  }, []);

  const handleFileChange = (selected: File | null) => {
    setFile(selected);
    setOcrSuggestion(null);
    setOcrConfirmed(false);
    setError(null);
    if (selected && !title) {
      setTitle(selected.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
    }
  };

  const runBrowserOcr = async () => {
    if (!file) return;
    const isImage = file.type.startsWith("image/");
    if (!isImage) {
      // For PDF/DOCX, run local filename heuristic without server call; Tesseract works on image canvases
      const suggestion = analyzeOcrText(file.name, file.name);
      setOcrSuggestion(suggestion);
      toast({
        title: "Local Heuristic Analysis Complete",
        description:
          "Browser image OCR (Tesseract.js) runs directly on JPG/PNG images. For PDF/DOCX, filename cues were analyzed locally.",
        type: "info",
      });
      return;
    }

    setOcrRunning(true);
    setOcrProgress(5);
    try {
      const Tesseract = await import("tesseract.js");
      const result = await Tesseract.recognize(file, "eng", {
        logger: (m) => {
          if (typeof m.progress === "number") {
            setOcrProgress(Math.round(m.progress * 100));
          }
        },
      });
      const text = result.data.text || "";
      const suggestion = analyzeOcrText(text, file.name);
      setOcrSuggestion(suggestion);
      toast({
        title: "Local Browser OCR Complete",
        description: "Review and confirm suggestions below. Raw OCR text stays in your browser.",
        type: "success",
      });
    } catch (err) {
      toast({
        title: "OCR failed",
        description: err instanceof Error ? err.message : "Could not process image locally.",
        type: "error",
      });
    } finally {
      setOcrRunning(false);
    }
  };

  const applyOcrSuggestions = () => {
    if (!ocrSuggestion) return;
    setCategory(ocrSuggestion.suggestedCategory);
    if (ocrSuggestion.suggestedTitle && !title) setTitle(ocrSuggestion.suggestedTitle);
    if (ocrSuggestion.suggestedIssueDate) setIssueDate(ocrSuggestion.suggestedIssueDate);
    if (ocrSuggestion.suggestedExpiryDate) setExpiryDate(ocrSuggestion.suggestedExpiryDate);
    setOcrConfirmed(true);
    toast({
      title: "OCR Suggestions Applied",
      description: "Verify the fields before encrypting and uploading.",
      type: "info",
    });
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isVaultUnlocked) {
      setError("Please unlock your zero-knowledge vault using the top bar button first.");
      return;
    }
    if (!file) {
      setError("Select a document file (PDF, JPG, PNG, DOCX).");
      return;
    }

    const targetKey = await resolveKeyForDocument(familyId || null);
    if (!targetKey) {
      setError(
        familyId
          ? "You do not have an unwrapped Family Vault Key for this family yet."
          : "Vault Key is not available in memory."
      );
      return;
    }

    setUploading(true);
    try {
      const arrayBuf = await file.arrayBuffer();
      const fileBytes = new Uint8Array(arrayBuf);

      const encrypted = await encryptDocumentForUpload(targetKey, fileBytes, {
        title: title.trim(),
        description: description.trim(),
        originalFileName: file.name,
        mimeType: file.type || "application/octet-stream",
        fileSize: file.size,
        notes: notes.trim() || undefined,
      });

      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          familyId: familyId || null,
          encryptedFileBase64: toBase64(encrypted.encryptedFile),
          fileNonce: encrypted.fileNonce,
          wrappedDek: encrypted.wrappedDek,
          dekNonce: encrypted.dekNonce,
          checksumSha256: encrypted.checksumSha256,
          encryptedMetadata: encrypted.encryptedMetadata,
          metaNonce: encrypted.metaNonce,
          category,
          issueDate: issueDate || null,
          expiryDate: expiryDate || null,
          renewalStatus: "ACTIVE",
          ocrProcessed: Boolean(ocrSuggestion),
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Upload failed.");
        return;
      }

      toast({
        title: "Document Encrypted & Stored",
        description: "File and title were encrypted in your browser before upload.",
        type: "success",
      });
      router.push(`/documents/${json.document.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Encryption or upload error.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <AppShell
      title="Upload & Encrypt Document"
      subtitle="AES-256-GCM browser-side encryption + optional local Tesseract.js OCR"
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleUpload} className="space-y-6 lg:col-span-8">
          <Card>
            <CardHeader>
              <CardTitle>1. Select File & Run Local OCR</CardTitle>
              <CardDescription>
                Supported formats: PDF, JPG, PNG, DOCX (max 25 MB encrypted). Encrypted locally
                before leaving your device.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-8 text-center transition-colors hover:border-emerald-500 dark:border-slate-700 dark:bg-slate-950/40">
                <FileUp className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                  {file ? file.name : "Choose a document from your device"}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {file
                    ? `${formatBytes(file.size)} • ${file.type || "Document"}`
                    : "PDF, JPG, PNG, WebP, or DOCX"}
                </p>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,application/pdf,image/*,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="hidden"
                  onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                />
              </label>

              {file && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 dark:border-sky-900/50 dark:bg-sky-950/30">
                  <div className="flex items-center gap-2.5 text-xs text-sky-900 dark:text-sky-200">
                    <FileScan className="h-4 w-4 shrink-0" />
                    <span>
                      Run <strong>Tesseract.js OCR</strong> in your browser to suggest category &
                      dates (never uploaded).
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={runBrowserOcr}
                    disabled={ocrRunning}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-sky-600" />
                    {ocrRunning ? `Scanning (${ocrProgress}%)...` : "Analyze Locally with OCR"}
                  </Button>
                </div>
              )}

              {ocrSuggestion && (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-emerald-600" />
                      <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        Local OCR Suggestions (Confidence: {ocrSuggestion.confidence})
                      </span>
                    </div>
                    {ocrConfirmed ? (
                      <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> Confirmed
                      </Badge>
                    ) : (
                      <Button type="button" size="sm" variant="emerald" onClick={applyOcrSuggestions}>
                        Review & Apply Suggestions
                      </Button>
                    )}
                  </div>
                  <div className="mt-3 grid gap-2 text-xs text-slate-600 dark:text-slate-300 sm:grid-cols-3">
                    <div>
                      <span className="text-slate-400">Category:</span>{" "}
                      <strong>{ocrSuggestion.suggestedCategory}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Issue Date:</span>{" "}
                      <strong className="font-mono">{ocrSuggestion.suggestedIssueDate ?? "Not detected"}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Expiry Date:</span>{" "}
                      <strong className="font-mono">{ocrSuggestion.suggestedExpiryDate ?? "Not detected"}</strong>
                    </div>
                  </div>
                  {ocrSuggestion.detectedPatterns.length > 0 && (
                    <p className="mt-2 text-[11px] text-slate-500">
                      Matched patterns: {ocrSuggestion.detectedPatterns.join(" • ")}
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>2. Document Details & Expiry Tracking</CardTitle>
              <CardDescription>
                Title, description, and notes are encrypted. Category and dates enable reminders.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium">
                    Document Title <span className="text-emerald-600">(Encrypted)</span>
                  </label>
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Indian Passport - Aarav"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">
                    Vault Space
                  </label>
                  <Select value={familyId} onChange={(e) => setFamilyId(e.target.value)}>
                    <option value="">Personal Zero-Knowledge Vault</option>
                    {families.map((f) => (
                      <option key={f.id} value={f.id}>
                        Family: {f.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Description <span className="text-emerald-600">(Encrypted)</span>
                </label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Issuing authority, policy holder, or storage location note"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium">
                    Category <span className="text-sky-600">(Reminder Metadata)</span>
                  </label>
                  <Select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as DocumentCategoryValue)}
                  >
                    {DOCUMENT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Issue Date</label>
                  <Input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">
                    Expiry Date <span className="text-sky-600">(Triggers 90/30/7d)</span>
                  </label>
                  <Input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Private Notes <span className="text-emerald-600">(Encrypted)</span>
                </label>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Renewal portal URL, agent phone, or nominee instructions..."
                />
              </div>

              {error && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
                  {error}
                </p>
              )}

              <Button type="submit" variant="emerald" size="lg" className="w-full" disabled={uploading}>
                <Lock className="h-4 w-4" />
                {uploading ? "Encrypting & Uploading..." : "Encrypt in Browser & Upload to Vault"}
              </Button>
            </CardContent>
          </Card>
        </form>

        {/* Transparency Sidebar */}
        <div className="space-y-4 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Zero-Knowledge Guarantee
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <p>
                <strong>Before upload:</strong> Your browser mints a random 256-bit Document
                Encryption Key (DEK), encrypts your file + title + description + notes using
                AES-256-GCM, and wraps the DEK with your Vault Key.
              </p>
              <p>
                <strong>OCR Privacy:</strong> Tesseract.js extracts text locally in RAM. Raw OCR
                text is discarded immediately after you review the category and date suggestions.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Info className="h-4 w-4 text-sky-600" />
                Reminder Metadata Disclosure
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              To send automated 90-day, 30-day, 7-day, and expired alerts while your vault is
              locked, only the selected <strong>category</strong> and optional{" "}
              <strong>issue/expiry dates</strong> are stored in plaintext on the server.
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
