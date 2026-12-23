import React, { useEffect, useId, useRef, useState } from "react";
import { Check } from "lucide-react";
import {
  AI_DIFFICULTY_LEVELS,
  AI_DIFFICULTY_NOTE,
  AIDifficultyLevel,
  AiDifficultyInfo,
  describeAiDifficulty,
  getAiDifficultyInfo,
} from "../../constants/aiDifficulty";

/** 1 / 2 / 3 filled bars of rising height: the level reads from the count and shape, not only from color. */
export const DifficultyBars: React.FC<{ rank: number; className?: string }> = ({ rank, className = "" }) => (
  <span aria-hidden="true" className={`inline-flex items-end gap-0.5 ${className}`}>
    {[1, 2, 3].map((bar) => (
      <span
        key={bar}
        className={`w-1 rounded-full ${bar === 1 ? "h-1.5" : bar === 2 ? "h-2.5" : "h-3.5"} ${
          bar <= rank ? "bg-current" : "bg-label-tertiary/30"
        }`}
      />
    ))}
  </span>
);

/**
 * "Phù hợp với" + the bullet points of a level: the body of a card and of the popover. Only spans, since it sits
 * inside a <label> (phrasing content); the list keeps its semantics through role="list".
 */
const DifficultyDetails: React.FC<{ info: AiDifficultyInfo }> = ({ info }) => (
  <>
    <span className="block text-(length:--text-caption) text-label-secondary">
      <span className="font-medium text-label">Phù hợp với:</span> {info.suitableFor}
    </span>
    <span role="list" className="block space-y-1 text-(length:--text-caption) leading-snug text-label-secondary">
      {info.points.map((point) => (
        <span role="listitem" key={point} className="flex gap-(--s-2)">
          <span aria-hidden="true" className="mt-[0.45em] h-1 w-1 shrink-0 rounded-full bg-label-tertiary" />
          <span>{point}</span>
        </span>
      ))}
    </span>
  </>
);

interface AiDifficultyCardsProps {
  /** Distinguishes the radio group when the panel is on the page twice. */
  name: string;
  value: AIDifficultyLevel;
  onChange: (level: AIDifficultyLevel) => void;
  legendClassName?: string;
}

/**
 * The 3 AI levels as choice cards: a native radio group (arrow keys move the choice, Tab enters / leaves it).
 * Side by side when the container is wide enough, stacked otherwise.
 */
export const AiDifficultyCards: React.FC<AiDifficultyCardsProps> = ({ name, value, onChange, legendClassName }) => {
  const noteId = useId();
  return (
    <fieldset className="@container space-y-(--s-2)" aria-describedby={noteId}>
      <legend className={legendClassName ?? "mb-(--s-2) text-(length:--text-caption) font-medium text-label-secondary"}>
        Độ khó của AI
      </legend>
      <div className="grid grid-cols-1 gap-(--s-2) @xl:grid-cols-3">
        {AI_DIFFICULTY_LEVELS.map((info) => {
          const checked = value === info.label;
          return (
            <label
              key={info.value}
              data-testid={`difficulty-card-${info.value}`}
              className={`relative flex cursor-pointer flex-col gap-(--s-2) rounded-ap-lg border-2 p-(--s-3) transition-[background-color,border-color,box-shadow] duration-(--t-fast) ease-ap has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-accent/30 ${
                checked
                  ? "border-accent bg-accent-soft shadow-ap-sm"
                  : "border-transparent bg-canvas-secondary hover:border-separator"
              }`}
            >
              <input
                type="radio"
                name={name}
                value={info.label}
                checked={checked}
                onChange={() => onChange(info.label)}
                aria-label={describeAiDifficulty(info)}
                className="sr-only"
              />
              <span className="flex items-center justify-between gap-(--s-2)">
                <span className={`inline-flex items-center gap-(--s-2) ${checked ? "text-accent" : "text-label"}`}>
                  <DifficultyBars rank={info.rank} />
                  <span className="text-(length:--text-callout) font-semibold uppercase tracking-wide">{info.label}</span>
                </span>
                {/* The chosen card has a check, not only another color */}
                <span
                  aria-hidden="true"
                  className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                    checked ? "border-accent bg-accent text-accent-contrast" : "border-label-tertiary/50"
                  }`}
                >
                  {checked && <Check size={12} strokeWidth={3} />}
                </span>
              </span>
              <DifficultyDetails info={info} />
            </label>
          );
        })}
      </div>
      <p id={noteId} className="text-(length:--text-caption) text-label-secondary">
        {AI_DIFFICULTY_NOTE}
      </p>
    </fieldset>
  );
};

/**
 * "Độ khó: Trung bình" next to the topic of a session; a click (or hovering with a mouse) opens the level's
 * content. Nothing is shown when the value is not a known level (1v1 sessions, old sessions).
 */
export const AiDifficultyBadge: React.FC<{ difficulty: unknown; className?: string }> = ({ difficulty, className = "" }) => {
  const info = getAiDifficultyInfo(difficulty);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setPinned(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      setPinned(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!info) return null;

  return (
    <div
      ref={rootRef}
      className={`relative inline-flex ${className}`}
      onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && !pinned && setOpen(false)}
    >
      <button
        ref={buttonRef}
        type="button"
        data-testid="session-difficulty-badge"
        aria-expanded={open}
        aria-controls={popoverId}
        aria-label={`Độ khó: ${info.label}. Xem chi tiết mức độ`}
        onClick={() => {
          const next = !pinned;
          setPinned(next);
          setOpen(next);
        }}
        className="inline-flex min-h-6 cursor-pointer items-center gap-1.5 rounded-ap-pill bg-canvas-secondary px-(--s-2) py-0.5 text-(length:--text-caption) font-medium text-label-secondary transition-colors duration-(--t-fast) hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
      >
        <DifficultyBars rank={info.rank} className="text-accent" />
        <span>Độ khó: {info.label}</span>
      </button>
      {open && (
        <div
          id={popoverId}
          data-testid="session-difficulty-popover"
          className="absolute left-0 top-full z-40 mt-(--s-2) w-72 max-w-[calc(100vw-2rem)] space-y-(--s-2) rounded-ap-lg border border-separator bg-elevated p-(--s-4) text-left font-normal normal-case shadow-ap-lg"
        >
          <span className="flex items-center gap-(--s-2) text-accent">
            <DifficultyBars rank={info.rank} />
            <span className="text-(length:--text-callout) font-semibold uppercase tracking-wide text-label">{info.label}</span>
          </span>
          <DifficultyDetails info={info} />
        </div>
      )}
    </div>
  );
};

/**
 * A compact, read-only "Độ khó: Khó" for a list row (the bars plus the word, so it never relies on color).
 * Nothing when the value is not a known level.
 */
export const AiDifficultyTag: React.FC<{ difficulty: unknown; className?: string; "data-testid"?: string }> = ({
  difficulty,
  className = "",
  "data-testid": testId = "ai-difficulty-tag",
}) => {
  const info = getAiDifficultyInfo(difficulty);
  if (!info) return null;
  return (
    <span data-testid={testId} className={`inline-flex items-center gap-1.5 whitespace-nowrap ${className}`}>
      <DifficultyBars rank={info.rank} className="text-accent" />
      <span>Độ khó: {info.label}</span>
    </span>
  );
};
