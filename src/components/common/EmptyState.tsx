import React from "react";
import AdppMascot from "./AdppMascot";
import emptyState3D from "../../assets/images/empty-state-3d.webp";

export interface EmptyStateProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  variant?: "illustration" | "mascot";
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  action,
  variant = "mascot",
  className = "",
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-3xl border border-slate-200/80 bg-white/90 px-6 py-10 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900/90 ${className}`}
    >
      {variant === "illustration" ? (
        <img
          src={emptyState3D}
          alt={title}
          className="mb-4 h-32 w-auto rounded-2xl object-contain"
        />
      ) : (
        <div className="mb-4">
          <AdppMascot mood="empty" size="md" />
        </div>
      )}
      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
        {title}
      </h3>
      {description && (
        <p className="mt-1.5 max-w-md text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
};

export default EmptyState;
