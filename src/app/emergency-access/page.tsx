"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Download,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useVault } from "@/components/providers/vault-provider";
import { useToast } from "@/components/providers/toast-provider";
import {
  decryptDocumentFromStorage,
  sealForPublicKey,
  unsealWithKeyPair,
} from "@/lib/crypto";
import { formatDate } from "@/lib/utils";
import type { DocumentApiRecord } from "../documents/page";

interface EmergencyRequestRecord {
  id: string;
  state: string;
  reason: string;
  waitingPeriodHours: number;
  waitUntil: string | null;
  releasedAt: string | null;
  createdAt: string;
}

interface EmergencyContactRecord {
  id: string;
  nomineeName: string;
  nomineeEmail: string;
  relationship: string;
  waitingPeriodHours: number;
  status: string;
  nomineePublicKey: string | null;
  wrappedVaultKeyId: string | null;
  nominee?: { id: string; name: string; email: string; publicKey: string | null } | null;
  owner?: { id: string; name: string; email: string };
  requests: EmergencyRequestRecord[];
}

export default function EmergencyAccessPage() {
  const { user, isVaultUnlocked, vaultKey, privateKey } = useVault();
  const { toast } = useToast();

  const [ownedContacts, setOwnedContacts] = useState<EmergencyContactRecord[]>([]);
  const [nomineeDesignations, setNomineeDesignations] = useState<EmergencyContactRecord[]>([]);

  const [nomineeName, setNomineeName] = useState("");
  const [nomineeEmail, setNomineeEmail] = useState("");
  const [relationship, setRelationship] = useState("Spouse / Sibling");
  const [waitingHours, setWaitingHours] = useState("72");
  const [adding, setAdding] = useState(false);

  const [requestReason, setRequestReason] = useState("");
  const [releasedVaultDocs, setReleasedVaultDocs] = useState<{
    ownerName: string;
    unsealedVaultKey: Uint8Array;
    documents: DocumentApiRecord[];
  } | null>(null);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/emergency", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setOwnedContacts(json.ownedContacts ?? []);
      setNomineeDesignations(json.nomineeDesignations ?? []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/emergency", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !json) return;
        setOwnedContacts(json.ownedContacts ?? []);
        setNomineeDesignations(json.nomineeDesignations ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdding(true);
    try {
      const res = await fetch("/api/emergency/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nomineeName,
          nomineeEmail,
          relationship,
          waitingPeriodHours: Number(waitingHours),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Failed to add nominee", description: json.error, type: "error" });
        return;
      }

      if (json.nomineePublicKey && vaultKey) {
        const sealedVaultKey = await sealForPublicKey(vaultKey, json.nomineePublicKey);
        await fetch(`/api/emergency/contacts/${json.contact.id}/seal-key`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sealedVaultKey }),
        });
        toast({
          title: "Nominee Added & Vault Key Sealed",
          description: "Your Vault Key was sealed locally for their X25519 public key.",
          type: "success",
        });
      } else {
        toast({
          title: "Nominee Added",
          description:
            "Once your nominee registers (or once you unlock your vault), click 'Seal Vault Key' to finish wrapping.",
          type: "info",
        });
      }

      setNomineeName("");
      setNomineeEmail("");
      await loadData();
    } finally {
      setAdding(false);
    }
  };

  const handleSealKey = async (contact: EmergencyContactRecord) => {
    if (!vaultKey) {
      toast({ title: "Unlock Vault First", type: "warning" });
      return;
    }
    const pub = contact.nominee?.publicKey || contact.nomineePublicKey;
    if (!pub) {
      toast({
        title: "Nominee Public Key Unavailable",
        description: "Nominee must create an account first.",
        type: "warning",
      });
      return;
    }

    const sealedVaultKey = await sealForPublicKey(vaultKey, pub);
    const res = await fetch(`/api/emergency/contacts/${contact.id}/seal-key`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sealedVaultKey }),
    });
    if (res.ok) {
      toast({ title: "Vault Key Sealed for Nominee", type: "success" });
      await loadData();
    }
  };

  const handleSubmitEmergencyRequest = async (contactId: string) => {
    const reason = requestReason.trim() || "Emergency family document access required";
    const res = await fetch("/api/emergency/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emergencyContactId: contactId, reason }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Request Error", description: json.error, type: "error" });
      return;
    }
    setRequestReason("");
    toast({
      title: "Emergency Request Submitted",
      description: `Waiting period started. Owner notified immediately.`,
      type: "info",
    });
    await loadData();
  };

  const handleRequestAction = async (
    requestId: string,
    action: "APPROVE" | "REJECT" | "VETO" | "CLAIM"
  ) => {
    const res = await fetch(`/api/emergency/requests/${requestId}/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Action Failed", description: json.error, type: "error" });
      return;
    }
    toast({ title: `Request updated: ${json.request.state}`, type: "success" });
    await loadData();
  };

  const handleRetrieveAndDecrypt = async (requestId: string, ownerName: string) => {
    if (!isVaultUnlocked || !privateKey || !user?.publicKey) {
      toast({
        title: "Unlock Your Vault First",
        description: "Unlock your own vault so your X25519 private key is loaded in memory.",
        type: "warning",
      });
      return;
    }

    const res = await fetch(`/api/emergency/requests/${requestId}/key`, { cache: "no-store" });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Retrieval Blocked", description: json.error, type: "error" });
      return;
    }

    const unsealedVaultKey = await unsealWithKeyPair(
      json.sealedVaultKey,
      user.publicKey,
      privateKey
    );

    setReleasedVaultDocs({
      ownerName,
      unsealedVaultKey,
      documents: json.documents ?? [],
    });
    toast({
      title: "Emergency Vault Key Unsealed Locally",
      description: "You can now decrypt and download the released documents below.",
      type: "success",
    });
    await loadData();
  };

  const downloadEmergencyDoc = async (doc: DocumentApiRecord) => {
    if (!releasedVaultDocs || !doc.metadata) return;
    const blobRes = await fetch(`/api/documents/${doc.id}/blob`);
    if (!blobRes.ok) return;
    const encryptedBytes = new Uint8Array(await blobRes.arrayBuffer());
    const { fileBytes, metadata } = await decryptDocumentFromStorage(
      releasedVaultDocs.unsealedVaultKey,
      encryptedBytes,
      doc.fileNonce,
      doc.wrappedDek,
      doc.dekNonce,
      doc.metadata.encryptedMetadata,
      doc.metadata.metaNonce
    );
    const blob = new Blob([new Uint8Array(fileBytes)], {
      type: metadata.mimeType || "application/octet-stream",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = metadata.originalFileName || "emergency-document.bin";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <AppShell
      title="Emergency Access System"
      subtitle="Zero-knowledge X25519 key wrapping with configurable waiting period and owner veto"
    >
      <div className="space-y-6">
        {/* Architecture Notice */}
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <strong>Security Architecture Disclosure:</strong> Your Vault Key is sealed locally
              for your nominee&apos;s X25519 public key (`libsodium`), and nominee private keys
              never touch the server in plaintext. However, waiting-period countdowns and releases
              are enforced by our backend scheduler rather than a cryptographic time-lock, so
              timing enforcement requires trusting the application server.
            </div>
          </div>
        </div>

        {/* Add Nominee */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-emerald-600" />
              Designate Trusted Emergency Nominee
            </CardTitle>
            <CardDescription>
              Configure a waiting period (1–720 hours) during which you can veto any unexpected
              request.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddContact} className="grid gap-3 sm:grid-cols-12">
              <Input
                className="sm:col-span-3"
                value={nomineeName}
                onChange={(e) => setNomineeName(e.target.value)}
                placeholder="Nominee Full Name"
                required
              />
              <Input
                type="email"
                className="sm:col-span-3"
                value={nomineeEmail}
                onChange={(e) => setNomineeEmail(e.target.value)}
                placeholder="nominee@example.com"
                required
              />
              <Input
                className="sm:col-span-3"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                placeholder="Relationship"
                required
              />
              <Input
                type="number"
                min={1}
                max={720}
                className="sm:col-span-1"
                value={waitingHours}
                onChange={(e) => setWaitingHours(e.target.value)}
                title="Waiting period in hours"
                required
              />
              <Button type="submit" variant="emerald" className="sm:col-span-2" disabled={adding}>
                {adding ? "Saving..." : "Add Nominee"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Owner View: My Nominees & Incoming Requests */}
        <Card>
          <CardHeader>
            <CardTitle>Your Trusted Nominees ({ownedContacts.length})</CardTitle>
            <CardDescription>
              Manage sealed vault keys and approve, reject, or veto emergency requests
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {ownedContacts.length === 0 ? (
              <p className="text-xs text-slate-500">No emergency nominees configured yet.</p>
            ) : (
              ownedContacts.map((c) => (
                <div
                  key={c.id}
                  className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {c.nomineeName}{" "}
                        <span className="text-xs font-normal text-slate-500">
                          ({c.relationship})
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">
                        {c.nomineeEmail} • Wait Window: <strong>{c.waitingPeriodHours}h</strong> •{" "}
                        {c.wrappedVaultKeyId ? (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            Vault Key Sealed (X25519)
                          </span>
                        ) : (
                          <span className="text-amber-600">Key Not Sealed Yet</span>
                        )}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {!c.wrappedVaultKeyId && (c.nominee?.publicKey || c.nomineePublicKey) && (
                        <Button size="sm" variant="outline" onClick={() => void handleSealKey(c)}>
                          <KeyRound className="h-3.5 w-3.5 text-sky-600" />
                          Seal Vault Key
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await fetch(`/api/emergency/contacts?id=${c.id}`, { method: "DELETE" });
                          await loadData();
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    </div>
                  </div>

                  {c.requests.length > 0 && (
                    <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      {c.requests.map((r) => (
                        <div
                          key={r.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-950"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <Badge className="border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300">
                                {r.state}
                              </Badge>
                              <span className="text-slate-500">
                                Requested {formatDate(r.createdAt)}
                              </span>
                              {r.waitUntil && (
                                <span className="font-mono text-amber-600">
                                  Wait until: {new Date(r.waitUntil).toLocaleString()}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-slate-700 dark:text-slate-300">
                              Reason: {r.reason}
                            </p>
                          </div>

                          {(r.state === "PENDING" || r.state === "WAITING_PERIOD" || r.state === "APPROVED") && (
                            <div className="flex gap-2">
                              {r.state !== "APPROVED" && (
                                <Button
                                  size="sm"
                                  variant="emerald"
                                  onClick={() => void handleRequestAction(r.id, "APPROVE")}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Approve Now
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => void handleRequestAction(r.id, "VETO")}
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Veto
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Nominee View: Vaults Where I Am Designated */}
        <Card>
          <CardHeader>
            <CardTitle>Vaults Where You Are Designated Nominee ({nomineeDesignations.length})</CardTitle>
            <CardDescription>
              Submit an emergency request or unseal a released vault key locally
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {nomineeDesignations.length === 0 ? (
              <p className="text-xs text-slate-500">
                Nobody has designated you as an emergency nominee yet.
              </p>
            ) : (
              nomineeDesignations.map((des) => {
                const latest = des.requests[0];
                const canRetrieve = latest && (latest.state === "APPROVED" || latest.state === "RELEASED");
                return (
                  <div
                    key={des.id}
                    className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {des.owner?.name} ({des.owner?.email})
                        </p>
                        <p className="text-xs text-slate-500">
                          Waiting Period: {des.waitingPeriodHours} hours •{" "}
                          {des.wrappedVaultKeyId ? "Sealed Key Ready" : "Awaiting Owner Key Wrap"}
                        </p>
                      </div>

                      {!latest || ["REJECTED", "VETOED", "EXPIRED"].includes(latest.state) ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <Input
                            value={requestReason}
                            onChange={(e) => setRequestReason(e.target.value)}
                            placeholder="Reason for emergency access..."
                            className="h-8 w-56 text-xs"
                          />
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={!des.wrappedVaultKeyId}
                            onClick={() => void handleSubmitEmergencyRequest(des.id)}
                          >
                            <Clock className="h-3.5 w-3.5" />
                            Request Access
                          </Button>
                        </div>
                      ) : canRetrieve ? (
                        <Button
                          size="sm"
                          variant="emerald"
                          onClick={() =>
                            void handleRetrieveAndDecrypt(latest.id, des.owner?.name || "Owner")
                          }
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Unseal & Decrypt Vault
                        </Button>
                      ) : (
                        <Badge className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300">
                          {latest.state} — Wait until{" "}
                          {latest.waitUntil ? new Date(latest.waitUntil).toLocaleString() : "TBD"}
                        </Badge>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {releasedVaultDocs && (
          <Card className="border-emerald-500/40">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                <Lock className="h-4 w-4" />
                Released Emergency Vault — {releasedVaultDocs.ownerName}
              </CardTitle>
              <CardDescription>
                Vault Key unsealed locally using your X25519 private key. Download decrypted records
                below.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {releasedVaultDocs.documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                >
                  <div>
                    <p className="text-sm font-semibold">{doc.metadata?.category ?? "DOCUMENT"}</p>
                    <p className="text-xs text-slate-500">
                      Uploaded {formatDate(doc.createdAt)} • Expiry:{" "}
                      {formatDate(doc.metadata?.expiryDate)}
                    </p>
                  </div>
                  <Button size="sm" variant="emerald" onClick={() => void downloadEmergencyDoc(doc)}>
                    <Download className="h-3.5 w-3.5" />
                    Decrypt & Download
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
