import React, { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { NormalizedCriterion } from "../../../utils/debateScoring";

/** The first sentence of an AI explanation: the one line a card shows before "Chi tiết". */
export function firstSentence(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^.+?[.!?…](?=\s|$)/);
  return (match ? match[0] : trimmed).trim();
}

const cardBase = "rounded-2xl border border-slate-300 dark:border-slate-800 bg-slate-100 dark:bg-[#081020]";

/** Each round's score and reasoning of a criterion: "Mở đầu 3/5: …", in round order. */
const CriterionRounds: React.FC<{ criterion: NormalizedCriterion; id?: string }> = ({ criterion: c, id }) => (
  <ul id={id} data-testid={`criterion-rounds-${c.key}`} className="space-y-1.5">
    {(c.rounds ?? []).map((r) => (
      <li key={r.stage} className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-300">
        <span className="font-semibold text-slate-900 dark:text-slate-100">
          {r.label} {r.score === null ? "—" : `${r.score}/${r.maxScore}`}
        </span>
        {r.reasoning ? `: ${r.reasoning}` : ""}
      </li>
    ))}
  </ul>
);

/**
 * One rubric criterion: score and bar. Over the whole debate: the Backend's note as the main line and each round's
 * reasoning behind "Chi tiết", or the rounds at once when there is no note. A single round: its own reasoning.
 */
export const CriterionCard: React.FC<{ criterion: NormalizedCriterion }> = ({ criterion: c }) => {
  const [open, setOpen] = useState(false);
  const roundsId = useId();
  const pct = c.score !== null ? Math.min(100, Math.max(0, Math.round((c.score / c.maxScore) * 100))) : 0;
  const reasoning = c.reasoning?.trim() ?? "";
  const summary = reasoning ? firstSentence(reasoning) : "";
  const hasMore = reasoning.length > summary.length;
  const hasRounds = (c.rounds?.length ?? 0) > 0;
  const hasNote = c.note !== undefined && c.note !== null;
  return (
    <div data-testid={`criterion-card-${c.key}`} className={`${cardBase} p-4 space-y-2`}>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-bold text-slate-900 dark:text-slate-100 truncate" title={c.label}>
          {c.label}
        </span>
        <span className="font-mono font-bold text-[#0A4FB4] dark:text-[#60A5FA] shrink-0">
          {c.score === null ? "—" : `${c.score}/${c.maxScore}`}
        </span>
      </div>
      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
        <div className="h-full rounded-full bg-[#0B5ED7] dark:bg-[#60A5FA]" style={{ width: `${pct}%` }} />
      </div>
      {c.score === null ? (
        <p className="text-xs text-slate-600">Chưa chấm</p>
      ) : c.rounds !== undefined ? (
        // Whole debate: never a round's reasoning next to the average
        hasNote ? (
          <>
            {c.note && (
              <p data-testid={`criterion-note-${c.key}`} className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-300">
                {c.note}
              </p>
            )}
            {hasRounds && (
              <>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={roundsId}
                  onClick={() => setOpen((v) => !v)}
                  className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full text-xs font-semibold text-[#0A4FB4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7]/40 dark:text-[#60A5FA]"
                >
                  Chi tiết
                  <ChevronDown
                    size={13}
                    aria-hidden="true"
                    className={`transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
                  />
                </button>
                {open && <CriterionRounds criterion={c} id={roundsId} />}
              </>
            )}
          </>
        ) : (
          hasRounds && <CriterionRounds criterion={c} />
        )
      ) : (
        <>
          {summary && (
            <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-1" title={summary}>
              {summary}
            </p>
          )}
          {hasMore && (
            <details className="group text-xs">
              <summary className="list-none cursor-pointer inline-flex items-center gap-1 font-semibold text-[#0A4FB4] dark:text-[#60A5FA] [&::-webkit-details-marker]:hidden">
                Chi tiết
                <ChevronDown size={13} className="transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{reasoning}</p>
            </details>
          )}
        </>
      )}
    </div>
  );
};

const TONES = {
  blue: { title: "text-blue-800 dark:text-blue-400", dot: "text-[#0A4FB4]" },
  amber: { title: "text-amber-800 dark:text-amber-400", dot: "text-amber-600" },
  emerald: { title: "text-emerald-800 dark:text-emerald-400", dot: "text-emerald-600" },
} as const;

/** Strengths / improvements / suggestions: the first `limit` items, the rest behind "+N ý khác". */
export const InsightCard: React.FC<{
  title: string;
  icon: React.ReactNode;
  tone: keyof typeof TONES;
  items: string[];
  limit?: number;
  testId?: string;
}> = ({ title, icon, tone, items, limit = 3, testId }) => {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, limit);
  const hidden = items.length - shown.length;
  const t = TONES[tone];
  return (
    <div data-testid={testId} className={`${cardBase} p-4 space-y-2.5`}>
      <h3 className={`text-sm font-bold flex items-center gap-1.5 ${t.title}`}>
        {icon}
        {title}
      </h3>
      <ul className="space-y-1.5">
        {items.length === 0 && <li className="text-sm text-slate-600">Chưa có dữ liệu.</li>}
        {shown.map((item, i) => (
          <li key={i} className="text-sm text-slate-800 dark:text-slate-300 leading-relaxed flex items-start gap-2">
            <span className={`font-bold ${t.dot}`} aria-hidden="true">•</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
      {(hidden > 0 || (expanded && items.length > limit)) && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="text-xs font-semibold text-[#0A4FB4] dark:text-[#60A5FA] hover:underline cursor-pointer"
        >
          {expanded ? "Thu gọn" : `+${hidden} ý khác`}
        </button>
      )}
    </div>
  );
};

/** A small clickable tile summarising one detail panel (delivery, evidence, camera). */
export const SummaryTile: React.FC<{
  icon: React.ReactNode;
  title: string;
  value: string;
  active: boolean;
  onClick: () => void;
  testId?: string;
  controls?: string;
}> = ({ icon, title, value, active, onClick, testId, controls }) => (
  <button
    type="button"
    data-testid={testId}
    onClick={onClick}
    aria-expanded={active}
    aria-controls={controls}
    className={`p-4 rounded-2xl border text-left transition-all flex items-center gap-3 cursor-pointer ${
      active
        ? "border-[#0B5ED7] bg-[#EAF2FF] dark:bg-blue-950/40 ring-2 ring-[#0B5ED7]/25"
        : "border-slate-300 dark:border-slate-800 bg-white dark:bg-[#0C1627] hover:border-[#0B5ED7]/50"
    }`}
  >
    <span className="w-9 h-9 rounded-xl bg-[#EAF2FF] dark:bg-blue-950/60 text-[#0A4FB4] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
      {icon}
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 truncate">{title}</span>
      <span className="block text-sm font-black text-slate-900 dark:text-slate-100 truncate">{value}</span>
    </span>
    <ChevronDown
      size={16}
      className={`shrink-0 text-slate-600 transition-transform ${active ? "rotate-180" : ""}`}
      aria-hidden="true"
    />
  </button>
);
