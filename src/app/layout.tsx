import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { ToastProvider } from "@/components/providers/toast-provider";
import { VaultProvider } from "@/components/providers/vault-provider";
import { DEVELOPER_CONFIG } from "@/config/developer";

export const metadata: Metadata = {
  title: `${DEVELOPER_CONFIG.appName} – ${DEVELOPER_CONFIG.tagline}`,
  description: DEVELOPER_CONFIG.description,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-background text-foreground selection:bg-emerald-500/20">
        <ThemeProvider>
          <ToastProvider>
            <VaultProvider>{children}</VaultProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
