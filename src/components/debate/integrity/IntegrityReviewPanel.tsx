import React, { useState } from "react";
import { ShieldAlert, CheckCircle2, XCircle, Loader2, Clock, User } from "lucide-react";
import debateApi from "../../../api/debateApi";
import type { DebateIntegrityEventDto } from "../../../types/debate.types";

interface IntegrityReviewPanelProps {
  sessionId: number;
  events: DebateIntegrityEventDto[];
  canReview: boolean;
  onEventUpdated?: (updated: DebateIntegrityEventDto) => void;
  title?: string;
}

const EVENT_TYPE_LABELS: Record<string, string> = {
  MULTIPLE_FACES: "Nhiều khuôn mặt",
  NO_FACE: "Không phát hiện khuôn mặt",
  CAMERA_DISCONNECTED: "Camera mất kết nối",
  CAMERA_DISABLED: "Chưa bật camera",
  DETECTION_UNAVAILABLE: "Lỗi kiểm tra khung hình",
};

const REVIEW_STATUS_META: Record<string, { label: string; className: string }> = {
  PENDING: {
    label: "Chờ rà soát",
    className: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  },
  CONFIRMED: {
    label: "Đã xác nhận bất thường",
    className: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  },
  DISMISSED: {
    label: "Đã bỏ qua",
    className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
};

function formatTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export const IntegrityReviewPanel: React.FC<IntegrityReviewPanelProps> = ({
  sessionId,
  events,
  canReview,
  onEventUpdated,
  title = "Rà soát giám sát tính hợp lệ (Giám khảo / BTC)",
}) => {
  const [notesByEvent, setNotesByEvent] = useState<Record<number, string>>({});
  const [submittingId, setSubmittingId] = useState<number | null>(null);
  const [errorByEvent, setErrorByEvent] = useState<Record<number, string>>({});

  if (!canReview) return null;

  const handleReview = async (
    eventId: number,
    reviewStatus: "CONFIRMED" | "DISMISSED"
  ) => {
    setSubmittingId(eventId);
    setErrorByEvent((prev) => ({ ...prev, [eventId]: "" }));
    try {
      const note = (notesByEvent[eventId] ?? "").trim();
      const res = await debateApi.reviewIntegrityEvent(sessionId, eventId, {
        reviewStatus,
        reviewNote: note || null,
      });
      if (res?.success && res.data) {
        onEventUpdated?.(res.data);
      } else {
        setErrorByEvent((prev) => ({
          ...prev,
          [eventId]: res?.message || "Không thể cập nhật trạng thái rà soát.",
        }));
      }
    } catch {
      setErrorByEvent((prev) => ({
        ...prev,
        [eventId]: "Có lỗi kết nối khi lưu quyết định rà soát. Vui lòng thử lại.",
      }));
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <section
      data-testid="integrity-review-panel"
      className="rounded-3xl bg-white dark:bg-[#0D1A15] border border-amber-300/70 dark:border-amber-800/60 p-5 sm:p-6 shadow-sm space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 flex items-center justify-center shrink-0">
            <ShieldAlert size={18} />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              {title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Xem sự kiện bất thường theo từng thí sinh và ghi chú quyết định rà soát. Hệ thống không tự động xử thua.
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          {events.length} sự kiện
        </span>
      </div>

      {events.length === 0 ? (
        <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
          Chưa ghi nhận sự kiện bất thường nào trong trận đấu này.
        </div>
      ) : (
        <div className="space-y-3">
          {events.map((ev) => {
            const statusMeta = REVIEW_STATUS_META[ev.reviewStatus] ?? REVIEW_STATUS_META.PENDING;
            const isBusy = submittingId === ev.eventId;
            const noteVal =
              notesByEvent[ev.eventId] !== undefined
                ? notesByEvent[ev.eventId]
                : (ev.reviewNote ?? "");

            return (
              <div
                key={ev.eventId}
                data-testid={`integrity-review-item-${ev.eventId}`}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-bold text-slate-900 dark:text-white">
                      <User size={13} />
                      {ev.participantName || `Thí sinh #${ev.userId}`}
                      {ev.participantSide ? ` (${ev.participantSide})` : ""}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                      Vòng {ev.roundId ?? 1}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 font-semibold">
                      {EVENT_TYPE_LABELS[ev.eventType] ?? ev.eventType}
                      {ev.detectedFaceCount > 1 ? ` (${ev.detectedFaceCount} mặt)` : ""}
                    </span>
                  </div>

                  <span
                    data-testid={`integrity-review-status-${ev.eventId}`}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusMeta.className}`}
                  >
                    {statusMeta.label}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Clock size={12} />
                    Bắt đầu: {formatTime(ev.startedAt)}
                  </span>
                  <span>Kết thúc: {formatTime(ev.endedAt)}</span>
                  <span>Thời lượng: {ev.durationSeconds} giây</span>
                  {ev.reviewedByName && (
                    <span>
                      Rà soát bởi: <strong>{ev.reviewedByName}</strong>
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    data-testid={`integrity-review-note-${ev.eventId}`}
                    value={noteVal}
                    onChange={(e) =>
                      setNotesByEvent((prev) => ({
                        ...prev,
                        [ev.eventId]: e.target.value,
                      }))
                    }
                    placeholder="Ghi chú rà soát của giám khảo (không bắt buộc)..."
                    maxLength={500}
                    disabled={isBusy}
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-testid={`integrity-confirm-btn-${ev.eventId}`}
                      disabled={isBusy}
                      onClick={() => void handleReview(ev.eventId, "CONFIRMED")}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      {isBusy ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                      <span>Xác nhận</span>
                    </button>
                    <button
                      type="button"
                      data-testid={`integrity-dismiss-btn-${ev.eventId}`}
                      disabled={isBusy}
                      onClick={() => void handleReview(ev.eventId, "DISMISSED")}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-800 dark:text-slate-100 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <XCircle size={13} />
                      <span>Bỏ qua</span>
                    </button>
                  </div>
                </div>

                {errorByEvent[ev.eventId] && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {errorByEvent[ev.eventId]}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default IntegrityReviewPanel;
