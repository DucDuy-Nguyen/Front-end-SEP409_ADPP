import React, { useState } from "react";
import { ArrowRight, Loader2, Sparkles, Swords } from "lucide-react";
import AiVoicePicker from "../AiVoicePicker";
import type { PracticeSide } from "../../../utils/debateTopicHistory";
import { useCredit } from "../../../hooks/useCredit";
import { AiDifficultyCards } from "../AiDifficulty";
import { DebatePassesStatus } from "../OutOfPassesDialog";
import { DEFAULT_AI_DIFFICULTY, type AIDifficultyLevel } from "../../../constants/aiDifficulty";
import { ScoringPresetCards } from "../ScoringPreset";
import { DEFAULT_SCORING_PRESET, type ScoringPresetValue } from "../../../constants/scoringPreset";

export type { AIDifficultyLevel };

interface PracticeStartPanelProps {
  idPrefix: string;
  defaultSide?: PracticeSide | null;
  submitting: boolean;
  error: string | null;
  onStart: (
    side: PracticeSide,
    difficulty: AIDifficultyLevel,
    enableRag: boolean,
    scoringPreset: ScoringPresetValue
  ) => void;
  initialEnableRag?: boolean;
}

const PracticeStartPanel: React.FC<PracticeStartPanelProps> = ({
  idPrefix,
  defaultSide,
  submitting,
  error,
  onStart,
  initialEnableRag = true,
}) => {
  const { debatePasses } = useCredit();
  const [side, setSide] = useState<PracticeSide>(defaultSide ?? "PRO");
  const [difficulty, setDifficulty] = useState<AIDifficultyLevel>(DEFAULT_AI_DIFFICULTY);
  const [enableRag, setEnableRag] = useState<boolean>(initialEnableRag);
  const [scoringPreset, setScoringPreset] = useState<ScoringPresetValue>(DEFAULT_SCORING_PRESET);

  const remainingPasses = debatePasses?.totalRemainingPasses ?? null;
  const outOfPasses = remainingPasses !== null && remainingPasses <= 0;

  const option = (checked: boolean, tone: "accent" | "danger" = "accent") =>
    `flex min-h-11 cursor-pointer items-center gap-(--s-3) rounded-ap-md border px-(--s-3) text-(length:--text-callout) font-medium transition-[background-color,border-color] duration-(--t-fast) has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-accent/30 ${
      checked
        ? tone === "danger"
          ? "border-ap-danger bg-ap-danger/10 text-label"
          : "border-accent bg-accent-soft text-accent"
        : "border-transparent bg-canvas-secondary text-label-secondary hover:text-label"
    }`;

  return (
    <div data-testid="start-panel" className="space-y-(--s-4) border-t border-separator pt-(--s-4)">
      <fieldset>
        <legend className="mb-(--s-2) text-(length:--text-caption) font-medium text-label-secondary">
          Phe của bạn
        </legend>
        <div className="grid grid-cols-1 gap-(--s-2) sm:grid-cols-2">
          {(["PRO", "CON"] as const).map((value) => (
            <label key={value} className={option(side === value, value === "CON" ? "danger" : "accent")}>
              <input
                type="radio"
                name={`side-${idPrefix}`}
                checked={side === value}
                onChange={() => setSide(value)}
                className={value === "PRO" ? "h-4 w-4 accent-accent" : "h-4 w-4 accent-ap-danger"}
              />
              <span>{value === "PRO" ? "Ủng hộ (Pro)" : "Phản đối (Con)"}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <AiDifficultyCards name={`difficulty-${idPrefix}`} value={difficulty} onChange={setDifficulty} />

      <ScoringPresetCards name={`scoring-preset-${idPrefix}`} value={scoringPreset} onChange={setScoringPreset} />

      {/* RAG Knowledge Retrieval Toggle */}
      <div className="space-y-(--s-2) rounded-ap-md bg-canvas-secondary p-(--s-3)">
        <div className="flex items-center justify-between gap-(--s-3)">
          <div className="space-y-0.5">
            <label
              htmlFor={`rag-toggle-${idPrefix}`}
              className="flex cursor-pointer items-center gap-(--s-2) text-(length:--text-callout) font-medium text-label"
            >
              <Sparkles size={14} className="text-accent" aria-hidden="true" />
              <span>Kiểm chứng dẫn chứng xác thực</span>
            </label>
            <p className="text-(length:--text-caption) text-label-secondary">
              {enableRag
                ? "Bật đối chiếu dẫn chứng và tài liệu tham khảo chuyên sâu"
                : "Tắt tìm kiếm tài liệu — tranh biện phản hồi nhanh từ AI"}
            </p>
          </div>
          <button
            id={`rag-toggle-${idPrefix}`}
            type="button"
            role="switch"
            aria-checked={enableRag}
            onClick={() => setEnableRag(!enableRag)}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
              enableRag ? "bg-accent" : "bg-label-tertiary/40"
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-6 w-6 rounded-full bg-white shadow-ap-sm transition-transform duration-(--t-base) ease-ap motion-reduce:transition-none ${
                enableRag ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-(--s-2) border-t border-separator pt-(--s-2) text-(length:--text-caption)">
          <span className="inline-flex items-center gap-1.5 text-label-secondary">
            <Swords size={13} aria-hidden="true" />
            Chi phí phiên luyện tập:
          </span>
          <span className="font-semibold tabular-nums text-accent">
            1 lượt AI Debate
          </span>
        </div>
      </div>

      <AiVoicePicker variant="compact" />

      {error && (
        <p role="alert" className="rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout) text-label">
          {error}
        </p>
      )}

      <DebatePassesStatus remaining={remainingPasses} />

      <button
        type="button"
        data-testid="start-practice-btn"
        disabled={submitting || outOfPasses}
        onClick={() => onStart(side, difficulty, enableRag, scoringPreset)}
        className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-5) text-(length:--text-body) font-medium text-accent-contrast transition-[background-color,transform] duration-(--t-fast) ease-ap hover:bg-accent-hover active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? (
          <Loader2 size={18} className="animate-spin" aria-hidden="true" />
        ) : (
          <ArrowRight size={18} aria-hidden="true" />
        )}
        <span>{submitting ? "Đang tạo phiên..." : "Bắt đầu AI Debate – Sử dụng 1 lượt"}</span>
      </button>
    </div>
  );
};

export default PracticeStartPanel;
