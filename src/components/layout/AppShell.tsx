"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Bell,
  CalendarClock,
  CheckSquare,
  FilePlus2,
  Files,
  FolderArchive,
  HelpCircle,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Moon,
  PackageCheck,
  Settings,
  Share2,
  Shield,
  ShieldAlert,
  Sun,
  Unlock,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheme } from "@/components/providers/theme-provider";
import { useVault } from "@/components/providers/vault-provider";
import { DastavezLogo } from "@/components/brand/DastavezLogo";
import { DeveloperFooter } from "@/components/brand/DeveloperFooter";
import { VaultUnlockModal } from "@/components/vault/VaultUnlockModal";
import { Button } from "@/components/ui/button";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/documents", label: "My Documents", icon: Files },
      { href: "/documents/upload", label: "Upload Document", icon: FilePlus2 },
      { href: "/expiry-calendar", label: "Expiry Calendar", icon: CalendarClock },
      { href: "/renewal-checklist", label: "Renewal Checklist", icon: CheckSquare },
    ],
  },
  {
    label: "Family & Continuity",
    items: [
      { href: "/family-vault", label: "Family Vault", icon: Shield },
      { href: "/family-members", label: "Family Members", icon: Users },
      { href: "/emergency-access", label: "Emergency Access", icon: ShieldAlert },
    ],
  },
  {
    label: "Sharing & Audit",
    items: [
      { href: "/sharing", label: "Secure Sharing", icon: Share2 },
      { href: "/document-packs", label: "Document Packs", icon: PackageCheck },
      { href: "/activity-logs", label: "Activity Logs", icon: Activity },
      { href: "/backup-recovery", label: "Backup & Recovery", icon: FolderArchive },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/notifications", label: "Notifications", icon: Bell },
      { href: "/settings/profile", label: "Profile Settings", icon: UserCheck },
      { href: "/settings/security", label: "Security Settings", icon: Settings },
      { href: "/help", label: "Help & Support", icon: HelpCircle },
    ],
  },
];

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { user, loadingSession, isVaultUnlocked, lockVault, logout, unreadNotifications } =
    useVault();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);

  useEffect(() => {
    if (!loadingSession && !user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [loadingSession, user, router, pathname]);

  if (loadingSession || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <DastavezLogo size="lg" />
          <p className="text-sm text-slate-500">Verifying encrypted session...</p>
        </div>
      </div>
    );
  }

  const renderSidebarLinks = (onNavigate?: () => void) => (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {group.label}
          </p>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href ||
                (item.href !== "/documents" &&
                  item.href !== "/dashboard" &&
                  pathname.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-slate-900 text-white shadow-xs dark:bg-emerald-500/15 dark:text-emerald-300"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.href === "/notifications" && unreadNotifications > 0 && (
                    <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {unreadNotifications}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-950 lg:flex">
        <div className="flex h-16 items-center border-b border-slate-200/80 px-5 dark:border-slate-800">
          <Link href="/dashboard">
            <DastavezLogo size="sm" showTagline />
          </Link>
        </div>
        {renderSidebarLinks()}
        <div className="border-t border-slate-200/80 p-3 dark:border-slate-800">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                style={{ backgroundColor: user.avatarColor || "#1e3a8a" }}
              >
                {user.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {user.name}
                </p>
                <p className="truncate text-[11px] text-slate-500">{user.email}</p>
              </div>
            </div>
            <button
              onClick={() => void logout().then(() => router.push("/login"))}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 flex w-72 flex-col bg-white dark:bg-slate-950">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
              <DastavezLogo size="sm" />
              <button
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderSidebarLinks(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/85 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-white sm:text-lg">
                {title}
              </h1>
              {subtitle && (
                <p className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {isVaultUnlocked ? (
              <button
                onClick={lockVault}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                title="Vault unlocked in browser memory. Click to lock."
              >
                <Unlock className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Vault Unlocked</span>
              </button>
            ) : (
              <button
                onClick={() => setUnlockModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Unlock Vault</span>
              </button>
            )}

            <Link href="/documents/upload" className="hidden sm:inline-flex">
              <Button size="sm" variant="emerald">
                <FilePlus2 className="h-3.5 w-3.5" />
                Upload
              </Button>
            </Link>

            <Link
              href="/notifications"
              className="relative rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white">
                  {unreadNotifications}
                </span>
              )}
            </Link>

            <button
              onClick={toggleTheme}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Vault Locked Banner */}
        {!isVaultUnlocked && (
          <div className="border-b border-amber-200 bg-amber-50/90 px-4 py-2.5 dark:border-amber-900/50 dark:bg-amber-950/30 sm:px-6">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-2 text-amber-800 dark:text-amber-200">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Your vault is currently locked in this tab. Unlock with your Master Vault
                  Passphrase to decrypt document titles and files locally.
                </span>
              </span>
              <Button size="sm" variant="primary" onClick={() => setUnlockModalOpen(true)}>
                Unlock Now
              </Button>
            </div>
          </div>
        )}

        {/* Page Body */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
          {actions && <div className="mb-5 flex flex-wrap items-center justify-end gap-2">{actions}</div>}
          {children}
        </main>

        <DeveloperFooter compact />
      </div>

      <VaultUnlockModal open={unlockModalOpen} onOpenChange={setUnlockModalOpen} />
    </div>
  );
}
