import React, { useState } from "react";
import { Bookmark, BookmarkCheck, Copy, ExternalLink, Link2 } from "lucide-react";
import type { EvidenceFact } from "../../types";
import { citationText, relevanceLabel, safeArticleUrl, sourceLine } from "../../utils/evidenceBank";

export interface EvidenceCardProps {
  fact: EvidenceFact;
  /** The room's narrow panel: 3 lines, no copy button. */
  compact?: boolean;
  /** Same url as the card right before. */
  sameArticle?: boolean;
  /** Show the topic badge (hidden in the room, where the topic is the motion's). */
  showTopic?: boolean;
  onToggleSave: (fact: EvidenceFact) => void;
  /** Called after the citation was copied (true) or could not be (false). */
  onCopied?: (ok: boolean) => void;
}

/** Beyond this, the text is clamped and "Xem thêm" opens it. */
const LONG_TEXT = { full: 260, compact: 170 };

const iconButton =
  "inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-(--t-fast) focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30";

const EvidenceCard: React.FC<EvidenceCardProps> = ({
  fact,
  compact = false,
  sameArticle = false,
  showTopic = true,
  onToggleSave,
  onCopied,
}) => {
  const [expanded, setExpanded] = useState(false);
  const isLong = fact.content.length > (compact ? LONG_TEXT.compact : LONG_TEXT.full);
  const clamp = compact ? "line-clamp-3" : "line-clamp-4";
  const relevance = relevanceLabel(fact.score);
  const source = sourceLine(fact);
  const shortName = fact.content.length > 60 ? `${fact.content.slice(0, 60)}…` : fact.content;
  const contentId = `evidence-${fact.factId}-content`;
  const articleUrl = safeArticleUrl(fact.url);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(citationText(fact));
      onCopied?.(true);
    } catch {
      onCopied?.(false);
    }
  };

  return (
    <article
      data-testid={`evidence-card-${fact.factId}`}
      className={`flex flex-col gap-(--s-3) rounded-ap-lg bg-elevated shadow-ap-sm ${compact ? "p-(--s-4)" : "p-(--s-5)"}`}
    >
      {(showTopic || relevance || sameArticle) && (
        <div className="flex flex-wrap items-center gap-(--s-2) text-(length:--text-caption)">
          {showTopic && (
            <span className="rounded-ap-pill bg-accent-soft px-(--s-3) py-0.5 font-medium text-accent">{fact.topicLabel}</span>
          )}
          {relevance && (
            <span data-testid="evidence-relevance" className="rounded-ap-pill bg-ap-success/12 px-(--s-3) py-0.5 font-medium text-ap-success">
              {relevance}
            </span>
          )}
          {sameArticle && (
            <span data-testid="evidence-same-article" className="inline-flex items-center gap-1 text-label-tertiary">
              <Link2 size={12} aria-hidden="true" />
              Cùng bài báo
            </span>
          )}
        </div>
      )}

      <div>
        <p
          id={contentId}
          className={`whitespace-pre-line text-label ${compact ? "text-(length:--text-callout) leading-(--leading-body)" : "text-(length:--text-body) leading-(--leading-body)"} ${
            isLong && !expanded ? clamp : ""
          }`}
        >
          {fact.content}
        </p>
        {isLong && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={contentId}
            onClick={() => setExpanded((v) => !v)}
            className="mt-1 min-h-9 cursor-pointer rounded-ap-sm text-(length:--text-callout) font-medium text-accent hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
          >
            {expanded ? "Thu gọn" : "Xem thêm"}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-(--s-3) gap-y-(--s-2)">
        <p className="min-w-0 truncate text-(length:--text-caption) text-label-secondary" title={fact.citation || undefined}>
          {source || fact.citation || "Không rõ nguồn"}
        </p>

        <div className="-mr-(--s-2) flex items-center">
          {articleUrl && (
            <a
              href={articleUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Đọc bài gốc${fact.publisher ? ` trên ${fact.publisher}` : ""} (mở tab mới)`}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-ap-pill px-(--s-3) text-(length:--text-callout) font-medium text-accent transition-colors duration-(--t-fast) hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
            >
              <ExternalLink size={15} aria-hidden="true" />
              <span>Đọc bài gốc</span>
            </a>
          )}
          {!compact && (
            <button
              type="button"
              onClick={() => void copy()}
              aria-label="Sao chép trích dẫn"
              title="Sao chép trích dẫn"
              className={`${iconButton} text-label-secondary hover:bg-canvas-secondary hover:text-label`}
            >
              <Copy size={17} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleSave(fact)}
            aria-pressed={fact.isSaved}
            aria-label={fact.isSaved ? `Bỏ lưu dẫn chứng: ${shortName}` : `Lưu dẫn chứng: ${shortName}`}
            title={fact.isSaved ? "Bỏ lưu" : "Lưu dẫn chứng"}
            className={`${iconButton} ${
              fact.isSaved ? "text-accent hover:bg-accent-soft" : "text-label-secondary hover:bg-canvas-secondary hover:text-label"
            }`}
          >
            {fact.isSaved ? <BookmarkCheck size={18} aria-hidden="true" /> : <Bookmark size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </article>
  );
};

/** A placeholder card while loading. */
export const EvidenceCardSkeleton: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div aria-hidden="true" className={`space-y-(--s-3) rounded-ap-lg bg-elevated shadow-ap-sm ${compact ? "p-(--s-4)" : "p-(--s-5)"}`}>
    {!compact && <div className="h-5 w-24 animate-pulse rounded-ap-pill bg-canvas-secondary motion-reduce:animate-none" />}
    <div className="h-4 w-full animate-pulse rounded bg-canvas-secondary motion-reduce:animate-none" />
    <div className="h-4 w-11/12 animate-pulse rounded bg-canvas-secondary motion-reduce:animate-none" />
    <div className="h-4 w-3/4 animate-pulse rounded bg-canvas-secondary motion-reduce:animate-none" />
    <div className="h-3 w-40 animate-pulse rounded bg-canvas-secondary motion-reduce:animate-none" />
  </div>
);

export default EvidenceCard;
