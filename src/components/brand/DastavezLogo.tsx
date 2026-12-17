import { cn } from "@/lib/utils";
import { DEVELOPER_CONFIG } from "@/config/developer";

export function DastavezLogo({
  className,
  showTagline = false,
  size = "md",
}: {
  className?: string;
  showTagline?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const iconSize = size === "sm" ? "h-8 w-8" : size === "lg" ? "h-11 w-11" : "h-9 w-9";
  const textSize = size === "sm" ? "text-lg" : size === "lg" ? "text-2xl" : "text-xl";

  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(iconSize, "shrink-0")}
        aria-hidden="true"
      >
        <rect width="40" height="40" rx="11" className="fill-slate-900 dark:fill-emerald-500/15" />
        <rect
          x="1"
          y="1"
          width="38"
          height="38"
          rx="10"
          className="stroke-slate-700/40 dark:stroke-emerald-400/40"
          strokeWidth="1.2"
        />
        <path
          d="M20 7.5L10.5 11.7V19.6C10.5 25.8 14.55 31.35 20 33C25.45 31.35 29.5 25.8 29.5 19.6V11.7L20 7.5Z"
          className="stroke-emerald-400 dark:stroke-emerald-400"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <rect
          x="15.5"
          y="18.2"
          width="9"
          height="7"
          rx="1.8"
          className="fill-emerald-500/20 stroke-sky-300 dark:stroke-emerald-300"
          strokeWidth="1.6"
        />
        <path
          d="M17.5 18.2V16.2C17.5 14.82 18.62 13.7 20 13.7C21.38 13.7 22.5 14.82 22.5 16.2V18.2"
          className="stroke-sky-300 dark:stroke-emerald-300"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
      <div className="flex flex-col leading-none">
        <span className={cn("font-bold tracking-tight text-slate-900 dark:text-white", textSize)}>
          {DEVELOPER_CONFIG.appName}
        </span>
        {showTagline && (
          <span className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Zero-Knowledge Family Vault
          </span>
        )}
      </div>
    </div>
  );
}
