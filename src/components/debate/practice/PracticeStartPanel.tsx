import React, { useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, Loader2, Sparkles, Swords } from "lucide-react";
import AiVoicePicker from "../AiVoicePicker";
import type { PracticeSide } from "../../../utils/debateTopicHistory";
import { useCredit } from "../../../hooks/useCredit";

export type AIDifficultyLevel = "Dễ" | "Trung bình" | "Khó";

const DIFFICULTIES: AIDifficultyLevel[] = ["Dễ", "Trung bình", "Khó"];

interface PracticeStartPanelProps {
  idPrefix: string;
  defaultSide?: PracticeSide | null;
  submitting: boolean;
  error: string | null;
  onStart: (side: PracticeSide, difficulty: AIDifficultyLevel, enableRag: boolean) => void;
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
  const [difficulty, setDifficulty] = useState<AIDifficultyLevel>("Trung bình");
  const [enableRag, setEnableRag] = useState<boolean>(initialEnableRag);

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
      <div className="grid grid-cols-1 gap-(--s-5) sm:grid-cols-2">
        <fieldset className="space-y-(--s-2)">
          <legend className="mb-(--s-2) text-(length:--text-caption) font-medium text-label-secondary">
            Phe của bạn
          </legend>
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
        </fieldset>

        <fieldset className="space-y-(--s-2)">
          <legend className="mb-(--s-2) text-(length:--text-caption) font-medium text-label-secondary">
            Độ khó của AI
          </legend>
          {DIFFICULTIES.map((level) => (
            <label key={level} className={option(difficulty === level)}>
              <input
                type="radio"
                name={`difficulty-${idPrefix}`}
                checked={difficulty === level}
                onChange={() => setDifficulty(level)}
                className="h-4 w-4 accent-accent"
              />
              <span>{level}</span>
            </label>
          ))}
        </fieldset>
      </div>

      {/* RAG Knowledge Retrieval Toggle */}
      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#091713] border border-slate-200/80 dark:border-slate-800 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <label
              htmlFor={`rag-toggle-${idPrefix}`}
              className="text-xs font-bold text-slate-800 dark:text-[#F8FAFC] flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles size={14} className="text-[#008A64]" />
              <span>Kiểm chứng dữ liệu RAG</span>
            </label>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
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
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
              enableRag ? "bg-[#008A64]" : "bg-slate-300 dark:bg-slate-700"
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                enableRag ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-2 border-t border-slate-200/60 dark:border-slate-800 font-semibold">
          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
            <Swords size={13} className="text-indigo-600 dark:text-cyan-400" />
            Chi phí phiên luyện tập:
          </span>
          <span className="text-indigo-700 dark:text-cyan-300 font-bold">
            1 lượt AI Debate{remainingPasses !== null ? ` • Còn ${remainingPasses} lượt` : ""}
          </span>
        </div>
      </div>

      {outOfPasses && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <span className="inline-flex items-center gap-1.5 font-medium">
            <AlertTriangle size={14} className="shrink-0 text-amber-600" />
            Bạn đã hết lượt AI Debate. Vui lòng mua thêm gói hoặc lượt.
          </span>
          <Link
            to="/debater/payments?tab=debater"
            className="rounded-full bg-[#172554] px-3 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
          >
            Mua gói / lượt
          </Link>
        </div>
      )}

      <AiVoicePicker variant="compact" />

      {error && (
        <p role="alert" className="rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout) text-label">
          {error}
        </p>
      )}

      <button
        type="button"
        data-testid="start-practice-btn"
        disabled={submitting || outOfPasses}
        onClick={() => onStart(side, difficulty, enableRag)}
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
