"use client";

import { useState } from "react";
import { KeyRound, Save, UserCheck } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useVault } from "@/components/providers/vault-provider";
import { useToast } from "@/components/providers/toast-provider";

const AVATAR_SWATCHES = ["#1e3a8a", "#047857", "#0f766e", "#4338ca", "#0369a1", "#be123c"];

export default function ProfileSettingsPage() {
  const { user, refreshSession } = useVault();
  const { toast } = useToast();

  const [nameDraft, setName] = useState<string | null>(null);
  const [phoneDraft, setPhone] = useState<string | null>(null);
  const [avatarDraft, setAvatarColor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const name = nameDraft ?? user?.name ?? "";
  const phone = phoneDraft ?? user?.phone ?? "";
  const avatarColor = avatarDraft ?? user?.avatarColor ?? "#1e3a8a";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone: phone || null, avatarColor }),
      });
      if (!res.ok) {
        toast({ title: "Profile update failed", type: "error" });
        return;
      }
      await refreshSession();
      toast({ title: "Profile Updated", type: "success" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Profile Settings"
      subtitle="Manage your personal identity details and inspect your X25519 public key"
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-emerald-600" />
              Account Profile
            </CardTitle>
            <CardDescription>Visible to invited family members and nominees</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium">Full Name</label>
                <Input value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium">Email Address</label>
                <Input value={user?.email ?? ""} disabled />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium">Phone Number</label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 ..." />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium">Avatar Color</label>
                <div className="flex gap-2">
                  {AVATAR_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setAvatarColor(c)}
                      className={`h-8 w-8 rounded-full border-2 ${
                        avatarColor === c ? "border-slate-900 dark:border-white scale-110" : "border-transparent"
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <Button type="submit" variant="emerald" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? "Saving..." : "Save Profile"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-sky-600" />
              Public Cryptographic Identity
            </CardTitle>
            <CardDescription>
              Used by family owners & nominees to seal keys for you via libsodium X25519
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
              <p className="text-[11px] font-semibold text-slate-500">X25519 Public Key (Base64)</p>
              <p className="mt-1 break-all font-mono text-[11px]">
                {user?.publicKey ?? "Not generated"}
              </p>
            </div>
            <p className="text-slate-500">
              Your corresponding X25519 private key is encrypted with your personal Vault Key and
              decrypted only in browser memory.
            </p>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
