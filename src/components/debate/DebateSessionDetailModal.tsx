import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { X, Loader2, AlertCircle, RotateCcw, Clock, MessageSquare, Sparkles } from "lucide-react";
import { debateApi } from "../../api";
import type { ArgumentDetailDto, DebateHistoryItemDto, DebateSessionResponse } from "../../types";
import { resolveSessionLifecycleStatus } from "../../utils/debateTopicHistory";
import { ScoringPresetLabel } from "./ScoringPreset";

interface DebateSessionDetailModalProps {
  session: DebateHistoryItemDto | null;
  onClose: () => void;
  retryTo?: string | null;
  retryState?: Record<string, unknown>;
}

const STAGE_LABEL = (stage: number | string) => {
  if (stage === 1 || String(stage).toLowerCase() === "opening") return "Vòng 1 · Mở đầu";
  if (stage === 2 || String(stage).toLowerCase() === "rebuttal") return "Vòng 2 · Phản biện";
  return "Vòng 3 · Kết luận";
};

const DIFFICULTY_LABEL = (difficulty?: string | null) => {
  const v = (difficulty ?? "").trim().toLowerCase();
  if (v === "easy" || v === "beginner" || v === "dễ") return "Dễ";
  if (v === "hard" || v === "advanced" || v === "khó") return "Khó";
  if (v === "medium" || v === "intermediate" || v === "trung bình") return "Trung bình";
  return difficulty || "Trung bình";
};

const formatDateTime = (iso?: string | null) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

const DebateSessionDetailModal: React.FC<DebateSessionDetailModalProps> = ({
  session,
  onClose,
  retryTo,
  retryState,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<DebateSessionResponse | null>(null);
  const [argumentsList, setArgumentsList] = useState<ArgumentDetailDto[]>([]);

  useEffect(() => {
    if (!session) return;
    let active = true;
    setLoading(true);
    setError(null);
    setDetails(null);
    setArgumentsList([]);

    Promise.all([
      debateApi.getSessionDetails(session.sessionId).catch(() => null),
      debateApi.getTranscript(session.sessionId).catch(() => null),
    ])
      .then(([detailRes, transcriptRes]) => {
        if (!active) return;
        if (detailRes?.success && detailRes.data) {
          setDetails(detailRes.data);
        }
        if (transcriptRes?.success && Array.isArray(transcriptRes.data?.arguments)) {
          setArgumentsList(transcriptRes.data.arguments);
        }
        if (!detailRes?.success && !transcriptRes?.success) {
          setError("Không thể tải chi tiết phiên tranh biện.");
        }
      })
      .catch(() => {
        if (active) setError("Không thể tải chi tiết phiên tranh biện.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [session]);

  if (!session) return null;

  const lifecycle = resolveSessionLifecycleStatus(session);
  const isPro = session.userSide === 1 || String(session.userSide).toUpperCase() === "PRO";
  const displayTopic = details?.topic || details?.title || session.topic || session.title;
  const displayDifficulty = DIFFICULTY_LABEL(details?.difficulty ?? session.difficulty);
  const startedAt = details?.startedAt || session.startedAt || session.createdAt;
  const endedAt = details?.endedAt || session.endedAt;
  // An AI practice: how its total is computed ("balanced" when the session does not say)
  const isAiSession = details?.participants?.some((p) => p.isAI) ?? false;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-detail-modal-title"
      data-testid="session-detail-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1726] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                #{session.sessionId}
              </span>
              <span className="inline-flex items-center rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                {lifecycle.label}
              </span>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                  isPro
                    ? "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300"
                    : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                }`}
              >
                {isPro ? "Ủng hộ (PRO)" : "Phản đối (CON)"}
              </span>
              <span className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Độ khó: {displayDifficulty}
              </span>
            </div>
            <h2
              id="session-detail-modal-title"
              className="text-base font-bold text-slate-900 dark:text-white leading-snug"
            >
              {displayTopic}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Timestamps & Evaluation Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-medium">
                <Clock size={13} />
                <span>Thời gian phiên</span>
              </div>
              <p className="text-slate-800 dark:text-slate-200 font-mono text-[11px]">
                Bắt đầu: {formatDateTime(startedAt)}
              </p>
              <p className="text-slate-800 dark:text-slate-200 font-mono text-[11px]">
                Kết thúc / Hủy: {formatDateTime(endedAt)}
              </p>
            </div>

            <div
              data-testid="session-detail-no-evaluation"
              className="rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-1"
            >
              <div className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-semibold">
                <Sparkles size={13} />
                <span>Kết quả đánh giá AI</span>
              </div>
              <p className="text-amber-700 dark:text-amber-200/90 text-xs font-medium">
                {session.hasEvaluation ? "Đã có kết quả đánh giá." : "Chưa có kết quả đánh giá"}
              </p>
              {isAiSession && <ScoringPresetLabel preset={details?.scoringPreset} className="mt-1" />}
              {!session.hasEvaluation && (
                <p className="text-[11px] text-amber-700/80 dark:text-amber-300/75">
                  Phiên kết thúc trước khi hoàn tất chấm điểm nên hệ thống không hiển thị điểm số.
                </p>
              )}
            </div>
          </div>

          {/* Saved Arguments & AI Responses */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wide">
              <MessageSquare size={14} className="text-[#0B5ED7]" />
              <span>Nội dung lập luận &amp; phản hồi AI đã lưu ({argumentsList.length})</span>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
                <Loader2 size={16} className="animate-spin text-[#0B5ED7]" />
                <span>Đang tải nội dung phiên tranh biện...</span>
              </div>
            ) : error ? (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            ) : argumentsList.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Chưa có lập luận hoặc phản hồi AI nào được ghi nhận trong phiên này.
              </div>
            ) : (
              <div className="space-y-2.5" data-testid="session-detail-transcript">
                {argumentsList.map((arg) => {
                  const isAi = Boolean(arg.isAI);
                  return (
                    <div
                      key={arg.argumentId}
                      className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                        isAi
                          ? "border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20"
                          : "border-blue-200/80 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {isAi ? "Đối thủ AI" : arg.speakerName || "Bạn"}
                          <span className="ml-1.5 font-semibold text-slate-500">
                            ({arg.side === 1 || String(arg.side).toUpperCase() === "PRO" ? "PRO" : "CON"})
                          </span>
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 font-medium">
                          {STAGE_LABEL(arg.stage)}
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                        {arg.content}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800 px-5 py-3.5 bg-slate-50/70 dark:bg-slate-900/50">
          {retryTo && (
            <Link
              to={retryTo}
              state={retryState}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B5ED7] hover:bg-[#0a4fb4] px-4 py-2 text-xs font-bold text-white transition-colors"
            >
              <RotateCcw size={14} />
              <span>Học lại</span>
            </Link>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};

export default DebateSessionDetailModal;
