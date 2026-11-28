import React from "react";
import { motion } from "framer-motion";

export interface IllustratedPageBannerProps {
  title: string;
  description: string;
  backgroundImage: string;
  backgroundAlt?: string;
  badge?: React.ReactNode;
  primaryAction?: React.ReactNode;
  secondaryAction?: React.ReactNode;
  foregroundIllustration?: React.ReactNode;
  theme?: "dark" | "light";
  className?: string;
}

/**
 * Shared ADPP V4/V5 Illustrated Page Banner:
 * - Desktop height ~210-250px, compact on mobile
 * - Background 3D banner right-aligned with left-to-right readability scrim
 * - Supports primary/secondary actions, status badge, and optional Mascot/foreground element
 */
export const IllustratedPageBanner: React.FC<IllustratedPageBannerProps> = ({
  title,
  description,
  backgroundImage,
  backgroundAlt = "",
  badge,
  primaryAction,
  secondaryAction,
  foregroundIllustration,
  theme = "dark",
  className = "",
}) => {
  const isDark = theme === "dark";

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={`relative overflow-hidden rounded-3xl border shadow-lg ${
        isDark
          ? "border-indigo-900/60 bg-[#0F172A] text-white"
          : "border-indigo-200/80 bg-indigo-50/80 text-slate-900 dark:border-indigo-800/50 dark:bg-slate-900 dark:text-white"
      } ${className}`}
    >
      {/* Background 3D Banner Image */}
      <img
        src={backgroundImage}
        alt={backgroundAlt}
        aria-hidden={backgroundAlt === ""}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-90 sm:opacity-100"
      />

      {/* Readability Scrim (Left text area clear, right 3D focal area visible) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          isDark
            ? "bg-gradient-to-r from-[#0B132B]/95 via-[#172554]/85 to-transparent sm:via-[#172554]/70"
            : "bg-gradient-to-r from-white/95 via-white/85 to-white/15 dark:from-slate-950/95 dark:via-slate-950/85 dark:to-slate-950/20"
        }`}
      />

      <div className="relative z-10 grid min-h-[196px] sm:min-h-[224px] grid-cols-1 items-center gap-6 px-6 py-6 sm:px-8 md:grid-cols-12">
        <div className="space-y-3 md:col-span-8 lg:col-span-7">
          {badge && <div>{badge}</div>}

          <h1 className="text-2xl sm:text-3xl lg:text-[32px] font-semibold leading-tight tracking-tight">
            {title}
          </h1>

          <p
            className={`max-w-xl text-sm sm:text-base leading-relaxed ${
              isDark ? "text-slate-200" : "text-slate-600 dark:text-slate-300"
            }`}
          >
            {description}
          </p>

          {(primaryAction || secondaryAction) && (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {primaryAction}
              {secondaryAction}
            </div>
          )}
        </div>

        {foregroundIllustration && (
          <div className="hidden md:flex md:col-span-4 lg:col-span-5 items-center justify-end">
            {foregroundIllustration}
          </div>
        )}
      </div>
    </motion.section>
  );
};

export default IllustratedPageBanner;
