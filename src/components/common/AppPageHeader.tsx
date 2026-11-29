import React from "react";
import { LucideIcon } from "lucide-react";

export interface AppPageHeaderProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Consistent V4 Page Header across Debater, Organizer, and Admin portals.
 */
export const AppPageHeader: React.FC<AppPageHeaderProps> = ({
  title,
  subtitle,
  eyebrow,
  icon: Icon,
  actions,
  className = "",
}) => {
  return (
    <div
      className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-2 ${className}`}
    >
      <div className="space-y-1 min-w-0">
        {eyebrow && (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
            {Icon && <Icon className="h-3 w-3" />}
            <span>{eyebrow}</span>
          </div>
        )}
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white truncate">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
};

export default AppPageHeader;
