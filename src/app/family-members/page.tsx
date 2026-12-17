"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, KeyRound, Mail, Trash2, UserPlus, Users, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useVault } from "@/components/providers/vault-provider";
import { useToast } from "@/components/providers/toast-provider";
import { sealForPublicKey } from "@/lib/crypto";

interface FamilyWithMembers {
  id: string;
  name: string;
  ownerId: string;
  members: Array<{
    id: string;
    invitedEmail: string;
    role: "OWNER" | "EDITOR" | "VIEWER";
    status: "PENDING" | "ACTIVE" | "REVOKED";
    user: { id: string; name: string; email: string; publicKey: string | null } | null;
  }>;
}

interface PendingInvite {
  id: string;
  role: string;
  family: { id: string; name: string; description: string | null; owner: { name: string; email: string } };
}

export default function FamilyMembersPage() {
  const { user, familyKeys, isVaultUnlocked } = useVault();
  const { toast } = useToast();

  const [families, setFamilies] = useState<FamilyWithMembers[]>([]);
  const [pendingInvites, setPendingInvites] = useState<PendingInvite[]>([]);
  const [selectedFamilyId, setSelectedFamilyId] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"EDITOR" | "VIEWER">("VIEWER");
  const [inviting, setInviting] = useState(false);

  const [removeTarget, setRemoveTarget] = useState<{ familyId: string; memberId: string; email: string } | null>(null);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/families", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setFamilies(json.families ?? []);
      setPendingInvites(json.pendingInvitations ?? []);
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
        setPendingInvites(json.pendingInvitations ?? []);
        if (json.families?.length > 0) {
          setSelectedFamilyId((prev) => prev || json.families[0].id);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFamilyId) return;
    setInviting(true);
    try {
      // First invite on server; if target user exists with a publicKey, seal familyKey in browser
      const res = await fetch(`/api/families/${selectedFamilyId}/invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Invitation Failed", description: json.error, type: "error" });
        return;
      }

      const famKey = familyKeys[selectedFamilyId];
      if (json.recipientPublicKey && famKey) {
        const sealedFamilyKey = await sealForPublicKey(famKey, json.recipientPublicKey);
        await fetch(`/api/families/${selectedFamilyId}/members/${json.member.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sealedFamilyKey }),
        });
        toast({
          title: "Invited & Family Key Sealed",
          description: `Family Vault Key sealed with ${inviteEmail}'s X25519 public key.`,
          type: "success",
        });
      } else {
        toast({
          title: "Invitation Sent",
          description:
            "Once the member registers, click 'Seal Key' beside their name to grant zero-knowledge decryption.",
          type: "info",
        });
      }

      setInviteEmail("");
      await loadData();
    } finally {
      setInviting(false);
    }
  };

  const handleSealKeyForMember = async (
    familyId: string,
    memberId: string,
    publicKey: string | null
  ) => {
    if (!isVaultUnlocked || !familyKeys[familyId]) {
      toast({
        title: "Unlock Vault Required",
        description: "Unlock your vault first to unwrap and re-seal the Family Vault Key.",
        type: "warning",
      });
      return;
    }
    if (!publicKey) {
      toast({
        title: "Member Not Registered Yet",
        description: "The member must create a Dastavez account to generate their X25519 keypair.",
        type: "warning",
      });
      return;
    }

    const sealedFamilyKey = await sealForPublicKey(familyKeys[familyId], publicKey);
    const res = await fetch(`/api/families/${familyId}/members/${memberId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sealedFamilyKey }),
    });
    if (res.ok) {
      toast({ title: "Family Vault Key Sealed for Member", type: "success" });
      await loadData();
    }
  };

  const handleRoleChange = async (
    familyId: string,
    memberId: string,
    role: "EDITOR" | "VIEWER"
  ) => {
    const res = await fetch(`/api/families/${familyId}/members/${memberId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    if (res.ok) {
      toast({ title: `Role updated to ${role}`, type: "success" });
      await loadData();
    }
  };

  const handleRespondInvite = async (memberId: string, decision: "ACCEPT" | "DECLINE") => {
    const res = await fetch(`/api/families/invitations/${memberId}/respond`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      toast({
        title: decision === "ACCEPT" ? "Joined Family Vault" : "Invitation Declined",
        type: decision === "ACCEPT" ? "success" : "info",
      });
      await loadData();
    }
  };

  const handleRemoveMember = async () => {
    if (!removeTarget) return;
    const res = await fetch(
      `/api/families/${removeTarget.familyId}/members/${removeTarget.memberId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      toast({ title: "Member Removed", type: "info" });
      setRemoveTarget(null);
      await loadData();
    }
  };

  return (
    <AppShell
      title="Family Members & Permissions"
      subtitle="Invite trusted family members with Owner, Editor, or Viewer RBAC and X25519 key sealing"
    >
      <div className="space-y-6">
        {/* Pending Invitations */}
        {pendingInvites.length > 0 && (
          <Card className="border-emerald-500/30 bg-emerald-500/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-emerald-600" />
                Pending Family Invitations ({pendingInvites.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {pendingInvites.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <p className="text-sm font-semibold">
                      {inv.family.name} <Badge className="ml-2 border-sky-500/20 bg-sky-500/10 text-sky-700 dark:text-sky-300">{inv.role}</Badge>
                    </p>
                    <p className="text-xs text-slate-500">
                      Invited by {inv.family.owner.name} ({inv.family.owner.email})
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="emerald"
                      onClick={() => void handleRespondInvite(inv.id, "ACCEPT")}
                    >
                      <Check className="h-3.5 w-3.5" />
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleRespondInvite(inv.id, "DECLINE")}
                    >
                      <X className="h-3.5 w-3.5" />
                      Decline
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Invite Form */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-sky-600" />
              Invite Family Member
            </CardTitle>
            <CardDescription>
              Editors can upload and update documents. Viewers can decrypt and inspect documents
              only.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {families.filter((f) => f.ownerId === user?.id).length === 0 ? (
              <p className="text-xs text-slate-500">
                Create a Family Space in <a href="/family-vault" className="text-emerald-600 underline">Family Vault</a> first to invite members.
              </p>
            ) : (
              <form onSubmit={handleInvite} className="grid gap-3 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <Select
                    value={selectedFamilyId}
                    onChange={(e) => setSelectedFamilyId(e.target.value)}
                  >
                    {families
                      .filter((f) => f.ownerId === user?.id)
                      .map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                  </Select>
                </div>
                <div className="sm:col-span-4">
                  <Input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="family.member@example.com"
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <Select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as "EDITOR" | "VIEWER")}
                  >
                    <option value="VIEWER">Viewer</option>
                    <option value="EDITOR">Editor</option>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Button type="submit" variant="emerald" className="w-full" disabled={inviting}>
                    {inviting ? "Inviting..." : "Send Invite"}
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>

        {/* Roster Per Family */}
        {families.map((fam) => {
          const isOwner = fam.ownerId === user?.id;
          return (
            <Card key={fam.id}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-emerald-600" />
                  {fam.name}
                </CardTitle>
                <CardDescription>
                  {fam.members.length} member(s) • X25519 end-to-end key distribution
                </CardDescription>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 dark:divide-slate-800">
                {fam.members.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {m.user?.name ?? m.invitedEmail}
                      </p>
                      <p className="text-xs text-slate-500">
                        {m.invitedEmail} • Status: <strong>{m.status}</strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {m.role === "OWNER" ? (
                        <Badge className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                          OWNER
                        </Badge>
                      ) : isOwner ? (
                        <>
                          <Select
                            value={m.role}
                            onChange={(e) =>
                              void handleRoleChange(
                                fam.id,
                                m.id,
                                e.target.value as "EDITOR" | "VIEWER"
                              )
                            }
                            className="h-8 w-28 text-xs"
                          >
                            <option value="VIEWER">VIEWER</option>
                            <option value="EDITOR">EDITOR</option>
                          </Select>
                          {m.user?.publicKey && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                void handleSealKeyForMember(fam.id, m.id, m.user?.publicKey ?? null)
                              }
                            >
                              <KeyRound className="h-3.5 w-3.5 text-sky-600" />
                              Seal Key
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setRemoveTarget({
                                familyId: fam.id,
                                memberId: m.id,
                                email: m.invitedEmail,
                              })
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                          </Button>
                        </>
                      ) : (
                        <Badge className="border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {m.role}
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onOpenChange={(o) => !o && setRemoveTarget(null)}
        title="Remove Family Member?"
        description={`Remove ${removeTarget?.email ?? "this member"} and delete their wrapped Family Vault Key?`}
        confirmLabel="Remove Member"
        onConfirm={handleRemoveMember}
      />
    </AppShell>
  );
}
