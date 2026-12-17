import React, { useId } from "react";
import { Check } from "lucide-react";
import {
  SCORING_PRESET_NOTE,
  SCORING_PRESET_OPTIONS,
  type ScoringPresetValue,
  getScoringPresetInfo,
} from "../../constants/scoringPreset";

interface ScoringPresetCardsProps {
  /** Distinguishes the radio group when the panel is on the page twice. */
  name: string;
  value: ScoringPresetValue;
  onChange: (value: ScoringPresetValue) => void;
  legendClassName?: string;
}

/** "Ưu tiên chấm điểm": 4 choice cards, a native radio group (arrow keys move the choice). */
export const ScoringPresetCards: React.FC<ScoringPresetCardsProps> = ({ name, value, onChange, legendClassName }) => {
  const noteId = useId();
  return (
    <fieldset className="@container space-y-(--s-2)" aria-describedby={noteId} data-testid="scoring-preset">
      <legend className={legendClassName ?? "mb-(--s-2) text-(length:--text-caption) font-medium text-label-secondary"}>
        Ưu tiên chấm điểm
      </legend>
      <div className="grid grid-cols-1 gap-(--s-2) @xs:grid-cols-2 @3xl:grid-cols-4">
        {SCORING_PRESET_OPTIONS.map((option) => {
          const checked = value === option.value;
          return (
            <label
              key={option.value}
              data-testid={`scoring-preset-${option.value}`}
              // relative: the sr-only radio is placed inside the card, so focusing it on click does not scroll the page
              className={`relative flex min-h-11 cursor-pointer items-start justify-between gap-(--s-2) rounded-ap-lg border-2 p-(--s-3) transition-[background-color,border-color,box-shadow] duration-(--t-fast) ease-ap has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-accent/30 ${
                checked
                  ? "border-accent bg-accent-soft shadow-ap-sm"
                  : "border-transparent bg-canvas-secondary hover:border-separator"
              }`}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                onChange={() => onChange(option.value)}
                aria-label={`${option.label}: ${option.weights}`}
                className="sr-only"
              />
              <span className="min-w-0 space-y-0.5">
                <span className={`block text-(length:--text-callout) font-semibold ${checked ? "text-accent" : "text-label"}`}>
                  {option.label}
                </span>
                <span className="block text-(length:--text-caption) leading-snug text-label-secondary tabular-nums">
                  {option.weights}
                </span>
              </span>
              {/* The chosen card has a check, not only another color */}
              <span
                aria-hidden="true"
                className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                  checked ? "border-accent bg-accent text-accent-contrast" : "border-label-tertiary/50"
                }`}
              >
                {checked && <Check size={12} strokeWidth={3} />}
              </span>
            </label>
          );
        })}
      </div>
      <p id={noteId} className="text-(length:--text-caption) text-label-secondary">
        {SCORING_PRESET_NOTE}
      </p>
    </fieldset>
  );
};

/** "Tính theo: Ưu tiên Logic" next to the total score; a missing value reads as "Cân bằng". */
export const ScoringPresetLabel: React.FC<{ preset: unknown; className?: string }> = ({ preset, className = "" }) => {
  const info = getScoringPresetInfo(preset);
  return (
    <span
      data-testid="scoring-preset-label"
      title={info.weights}
      className={`inline-flex min-h-6 items-center rounded-ap-pill bg-canvas-secondary px-(--s-2) py-0.5 text-(length:--text-caption) font-medium text-label-secondary ${className}`}
    >
      Tính theo: {info.label}
    </span>
  );
};
