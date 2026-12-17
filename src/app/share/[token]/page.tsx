"use client";

import { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import { Download, Lock, ShieldCheck, Unlock } from "lucide-react";
import { DastavezLogo } from "@/components/brand/DastavezLogo";
import { DeveloperFooter } from "@/components/brand/DeveloperFooter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { decryptShareBundle, fromBase64, type SharedBundlePayload } from "@/lib/crypto";
import { formatDate } from "@/lib/utils";

interface SharePublicInfo {
  id: string;
  title: string;
  payloadNonce: string;
  passphraseProtected: boolean;
  shareSalt: string | null;
  expiresAt: string;
  owner: { name: string };
}

function PublicShareViewerInner({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [info, setInfo] = useState<SharePublicInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [passphrase, setPassphrase] = useState("");
  const [bundle, setBundle] = useState<SharedBundlePayload | null>(null);
  const [decrypting, setDecrypting] = useState(false);

  useEffect(() => {
    fetch(`/api/shares/public/${token}`, { cache: "no-store" })
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) {
          setError(json.error || "Share link unavailable.");
        } else {
          setInfo(json.share);
        }
      })
      .catch(() => setError("Network error loading share link."));
  }, [token]);

  const handleDecrypt = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!info) return;
    setDecrypting(true);
    setError(null);

    try {
      const hash = window.location.hash;
      const match = hash.match(/k=([^&]+)/);
      const fragmentKey = match ? match[1] : null;

      const blobRes = await fetch(`/api/shares/public/${token}/blob`, { cache: "no-store" });
      if (!blobRes.ok) {
        const j = await blobRes.json().catch(() => ({}));
        setError(j.error || "Failed to download encrypted share payload.");
        return;
      }

      const encryptedPayload = new Uint8Array(await blobRes.arrayBuffer());
      const decrypted = await decryptShareBundle(encryptedPayload, info.payloadNonce, {
        fragmentKey,
        passphrase: passphrase || null,
        shareSalt: info.shareSalt,
      });

      setBundle(decrypted);
    } catch {
      setError("Decryption failed. Check your passphrase or ensure the full share URL fragment was preserved.");
    } finally {
      setDecrypting(false);
    }
  };

  const downloadItem = (item: SharedBundlePayload["items"][number]) => {
    const bytes = fromBase64(item.fileBase64);
    const blob = new Blob([new Uint8Array(bytes)], {
      type: item.mimeType || "application/octet-stream",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = item.originalFileName || `${item.title}.bin`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="flex min-h-screen flex-col bg-vault-grid bg-background">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4">
          <Link href="/">
            <DastavezLogo size="sm" showTagline />
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
            <ShieldCheck className="h-4 w-4" />
            Browser-Only Decryption
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12">
        {error && !info ? (
          <Card className="p-8 text-center">
            <Lock className="mx-auto h-10 w-10 text-rose-500" />
            <h1 className="mt-4 text-xl font-bold">Share Link Unavailable</h1>
            <p className="mt-2 text-sm text-slate-500">{error}</p>
          </Card>
        ) : !info ? (
          <Card className="p-8 text-center text-sm text-slate-500">
            Verifying encrypted share link...
          </Card>
        ) : bundle ? (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2 text-emerald-600">
                <Unlock className="h-5 w-5" />
                <CardTitle>{bundle.title}</CardTitle>
              </div>
              <CardDescription>
                Shared by {info.owner.name} • Decrypted locally in your browser
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {bundle.items.map((item) => (
                <div
                  key={item.documentId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div>
                    <p className="text-sm font-semibold">{item.title}</p>
                    <p className="text-xs text-slate-500">
                      {item.originalFileName} • {item.category}
                    </p>
                  </div>
                  <Button size="sm" variant="emerald" onClick={() => downloadItem(item)}>
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        ) : (
          <Card className="mx-auto max-w-md">
            <CardHeader>
              <CardTitle>{info.title}</CardTitle>
              <CardDescription>
                Shared by {info.owner.name} • Expires {formatDate(info.expiresAt)}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleDecrypt} className="space-y-4">
                {info.passphraseProtected ? (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium">
                      Enter Share Passphrase
                    </label>
                    <Input
                      type="password"
                      value={passphrase}
                      onChange={(e) => setPassphrase(e.target.value)}
                      placeholder="Required to derive decryption key"
                      required
                    />
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Click below to fetch the encrypted bundle and decrypt it locally using the URL
                    fragment key.
                  </p>
                )}

                {error && <p className="text-xs text-rose-600">{error}</p>}

                <Button type="submit" variant="emerald" className="w-full" disabled={decrypting}>
                  <Unlock className="h-4 w-4" />
                  {decrypting ? "Decrypting Locally..." : "Decrypt & View Shared Documents"}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </main>
      <DeveloperFooter compact />
    </div>
  );
}

export default function PublicShareViewerPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background text-sm text-slate-500">
          Loading encrypted share viewer...
        </div>
      }
    >
      <PublicShareViewerInner params={params} />
    </Suspense>
  );
}
