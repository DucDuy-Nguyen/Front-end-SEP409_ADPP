import React, { useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, ChevronRight, Cpu, Users, type LucideIcon } from "lucide-react";
import { Topic } from "../../types";
import { difficultyOf } from "../../utils/topicDifficulty";
import { normalizeTopicCategory, topicCategoryLabel } from "../../constants/topicCategories";
import {
  getCategoryTheme,
  resolveTopicIllustration,
  TOPIC_FALLBACK_IMAGE,
} from "../../utils/topicIllustration";

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  education: BookOpen,
  technology: Cpu,
  society: Users,
};

export interface TopicCardProps {
  topic: Topic;
  to: string;
  ctaLabel?: string;
  ctaTestId?: string;
  cardTestId?: string;
  layout?: "grid" | "list";
}

export const TopicCard: React.FC<TopicCardProps> = ({
  topic,
  to,
  ctaLabel = "Chi tiết",
  ctaTestId,
  cardTestId,
  layout = "grid",
}) => {
  const resolvedSrc = resolveTopicIllustration(topic);
  const [imgSrc, setImgSrc] = useState(resolvedSrc);

  const catCode = normalizeTopicCategory(topic.category) ?? "";
  const Icon = CATEGORY_ICONS[catCode] ?? BookOpen;
  const theme = getCategoryTheme(topic.category);
  const level = difficultyOf(topic.difficulty);
  const summary = topic.motion || topic.description || "";

  if (layout === "list") {
    return (
      <Link
        to={to}
        state={{ topic }}
        data-testid={ctaTestId || cardTestId}
        className={`group flex flex-col sm:flex-row items-stretch overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${theme.hoverBorder} focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/30`}
      >
        <div className={`relative w-full sm:w-52 aspect-video sm:aspect-auto shrink-0 overflow-hidden ${theme.coverBg}`}>
          <img
            src={imgSrc}
            alt={topic.title}
            loading="lazy"
            onError={() => setImgSrc(TOPIC_FALLBACK_IMAGE)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transform-none"
          />
        </div>
        <div className="flex flex-1 flex-col justify-between p-4 sm:p-5 gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${theme.badgeBg} ${theme.badgeText}`}
              >
                <Icon size={12} aria-hidden="true" />
                {topicCategoryLabel(topic.category)}
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                <span aria-hidden="true" className={`h-2 w-2 rounded-full ${level.dot}`} />
                {level.label}
              </span>
            </div>
            <h3 className="line-clamp-2 text-base font-semibold leading-snug text-slate-900 dark:text-white">
              {topic.title}
            </h3>
            {summary && (
              <p className="line-clamp-2 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {summary}
              </p>
            )}
          </div>
          <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-indigo-600 dark:text-cyan-400">
            <span>{ctaLabel}</span>
            <ChevronRight
              size={15}
              className="transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transform-none"
              aria-hidden="true"
            />
          </span>
        </div>
      </Link>
    );
  }

  return (
    <Link
      to={to}
      state={{ topic }}
      data-testid={ctaTestId || cardTestId}
      className={`group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:shadow-lg ${theme.hoverBorder} motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/30`}
    >
      {/* Top: 16:9 Cover Image with Category & Difficulty Badges */}
      <div className={`relative aspect-video w-full overflow-hidden ${theme.coverBg}`}>
        <img
          src={imgSrc}
          alt={topic.title}
          loading="lazy"
          onError={() => setImgSrc(TOPIC_FALLBACK_IMAGE)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transform-none"
        />
        <span
          className={`absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur-sm shadow-xs ${theme.badgeBg} ${theme.badgeText}`}
        >
          <Icon size={12} aria-hidden="true" />
          {topicCategoryLabel(topic.category)}
        </span>
        <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 dark:bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 backdrop-blur-sm shadow-xs">
          <span aria-hidden="true" className={`h-2 w-2 rounded-full ${level.dot}`} />
          {level.label}
        </span>
      </div>

      {/* Bottom: Compact Content & Footer CTA */}
      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5 gap-3">
        <div className="space-y-1.5">
          <h3 className="line-clamp-2 text-base font-semibold leading-snug text-slate-900 dark:text-white">
            {topic.title}
          </h3>
          {summary && (
            <p className="line-clamp-2 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {summary}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-indigo-600 dark:text-cyan-400">
            <span>{ctaLabel}</span>
            <ChevronRight
              size={15}
              className="transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transform-none"
              aria-hidden="true"
            />
          </span>
        </div>
      </div>
    </Link>
  );
};

export default TopicCard;
