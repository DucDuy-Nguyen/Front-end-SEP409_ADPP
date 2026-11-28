import React from "react";
import { LucideIcon } from "lucide-react";

export type StatCardTone = "indigo" | "cyan" | "emerald" | "amber" | "violet" | "slate";

export interface StatCardProps {
  label: string;
  value: string | number;
  icon: LucideIcon;
  tone?: StatCardTone;
  hint?: string;
  loading?: boolean;
}

const TONE_CLASSES: Record<StatCardTone, { card: string; iconBg: string }> = {
  indigo: {
    card: "bg-indigo-50/70 border-indigo-200/70 dark:bg-indigo-950/30 dark:border-indigo-800/50",
    iconBg: "bg-indigo-600 text-white",
  },
  cyan: {
    card: "bg-cyan-50/70 border-cyan-200/70 dark:bg-cyan-950/30 dark:border-cyan-800/50",
    iconBg: "bg-cyan-600 text-white",
  },
  emerald: {
    card: "bg-emerald-50/70 border-emerald-200/70 dark:bg-emerald-950/30 dark:border-emerald-800/50",
    iconBg: "bg-emerald-600 text-white",
  },
  amber: {
    card: "bg-amber-50/70 border-amber-200/70 dark:bg-amber-950/30 dark:border-amber-800/50",
    iconBg: "bg-amber-500 text-white",
  },
  violet: {
    card: "bg-violet-50/70 border-violet-200/70 dark:bg-violet-950/30 dark:border-violet-800/50",
    iconBg: "bg-violet-600 text-white",
  },
  slate: {
    card: "bg-white border-slate-200/80 dark:bg-slate-900 dark:border-slate-800",
    iconBg: "bg-slate-800 text-white dark:bg-slate-700",
  },
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  icon: Icon,
  tone = "slate",
  hint,
  loading = false,
}) => {
  const styles = TONE_CLASSES[tone];

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 transition-all hover:shadow-md ${styles.card}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
            {label}
          </p>
          {loading ? (
            <div className="mt-2 h-7 w-20 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-700" />
          ) : (
            <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
              {value}
            </p>
          )}
          {hint && (
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {hint}
            </p>
          )}
        </div>
        <span
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-xs ${styles.iconBg}`}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
    </div>
  );
};

export default StatCard;
