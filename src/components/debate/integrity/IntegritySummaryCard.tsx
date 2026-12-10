import React from "react";
import { ShieldCheck, ShieldAlert, ShieldOff, Clock, Users, UserX, VideoOff, Info } from "lucide-react";
import type { DebateIntegritySummaryDto, DebateIntegrityEventDto } from "../../../types/debate.types";
import { CAMERA_INTEGRITY_MESSAGES } from "../../../utils/cameraIntegrityMonitor";

interface IntegritySummaryCardProps {
  summary: DebateIntegritySummaryDto | null;
  loading?: boolean;
  /** Optional fallback when no DB summary exists (e.g. legacy local session) */
  fallbackInsufficient?: boolean;
  /** Hide PENDING/CONFIRMED/DISMISSED review status badges (used in solo AI practice) */
  hideReviewStatus?: boolean;
}

const EVENT_TYPE_LABELS: Record<string, string> = {
  MULTIPLE_FACES: "Nhiều khuôn mặt",
  NO_FACE: "Không phát hiện khuôn mặt",
  CAMERA_DISCONNECTED: "Camera mất kết nối",
  CAMERA_DISABLED: "Chưa bật camera",
  DETECTION_UNAVAILABLE: "Lỗi kiểm tra khung hình",
};

const REVIEW_STATUS_BADGES: Record<string, { label: string; className: string }> = {
  PENDING: {
    label: "Chờ rà soát",
    className: "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300",
  },
  CONFIRMED: {
    label: "Đã xác nhận",
    className: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  },
  DISMISSED: {
    label: "Đã bỏ qua",
    className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
};

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe < 60) return `${safe} giây`;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return secs > 0 ? `${mins} phút ${secs} giây` : `${mins} phút`;
}

function formatTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export const IntegritySummaryCard: React.FC<IntegritySummaryCardProps> = ({
  summary,
  loading = false,
  hideReviewStatus = false,
}) => {
  const hasMonitoredData =
    summary !== null &&
    (summary.singleFaceRatio !== null ||
      summary.totalMonitoredSeconds > 0 ||
      summary.events.length > 0);

  const hasAnomalies =
    summary !== null &&
    (summary.multipleFaceEventCount > 0 ||
      summary.noFaceEventCount > 0 ||
      summary.totalAnomalySeconds > 0);

  const roundSummaries = React.useMemo(() => {
    if (!summary?.events?.length) return [];
    const byRound = new Map<
      number,
      { roundId: number; eventCount: number; multipleFacesCount: number; noFaceCount: number; totalAnomalySeconds: number }
    >();
    for (const ev of summary.events) {
      const r = ev.roundId || 1;
      const cur = byRound.get(r) ?? {
        roundId: r,
        eventCount: 0,
        multipleFacesCount: 0,
        noFaceCount: 0,
        totalAnomalySeconds: 0,
      };
      cur.eventCount += 1;
      if (ev.eventType === "MULTIPLE_FACES") cur.multipleFacesCount += 1;
      if (ev.eventType === "NO_FACE") cur.noFaceCount += 1;
      cur.totalAnomalySeconds += Math.max(0, ev.durationSeconds || 0);
      byRound.set(r, cur);
    }
    return Array.from(byRound.values()).sort((a, b) => a.roundId - b.roundId);
  }, [summary?.events]);

  return (
    <section
      data-testid="integrity-summary-card"
      className="rounded-3xl bg-white dark:bg-[#0D1A15] border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              !hasMonitoredData
                ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                : hasAnomalies
                  ? "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                  : "bg-emerald-100 text-[#008A64] dark:bg-emerald-950/50 dark:text-[#34D399]"
            }`}
          >
            {!hasMonitoredData ? (
              <ShieldOff size={20} />
            ) : hasAnomalies ? (
              <ShieldAlert size={20} />
            ) : (
              <ShieldCheck size={20} />
            )}
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              Giám sát tính hợp lệ
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Báo cáo giám sát camera một người tham gia trong phiên tranh biện
            </p>
          </div>
        </div>

        {loading ? (
          <span className="text-xs text-slate-600">Đang tải dữ liệu giám sát...</span>
        ) : !hasMonitoredData ? (
          <span
            data-testid="integrity-insufficient-badge"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            {CAMERA_INTEGRITY_MESSAGES.insufficientData}
          </span>
        ) : hasAnomalies ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            Có ghi nhận bất thường cần lưu ý
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-[#008A64] dark:bg-emerald-950/60 dark:text-emerald-300">
            Khung hình hợp lệ
          </span>
        )}
      </div>

      {/* Metrics Grid */}
      {!loading && !hasMonitoredData ? (
        <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-4 text-center space-y-1">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            {CAMERA_INTEGRITY_MESSAGES.insufficientData}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Phiên này chưa bật camera hoặc chưa ghi nhận đủ khung hình để thống kê tỷ lệ hợp lệ.
          </p>
        </div>
      ) : summary ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                <Clock size={13} />
                <span>Thời gian giám sát</span>
              </div>
              <p className="text-base font-extrabold text-slate-900 dark:text-white">
                {formatDuration(summary.totalMonitoredSeconds)}
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                <ShieldCheck size={13} />
                <span>Tỷ lệ một khuôn mặt</span>
              </div>
              <p
                data-testid="integrity-single-face-ratio"
                className="text-base font-extrabold text-[#008A64] dark:text-[#34D399]"
              >
                {summary.singleFaceRatio !== null
                  ? `${summary.singleFaceRatio.toFixed(1)}%`
                  : CAMERA_INTEGRITY_MESSAGES.insufficientData}
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                <Users size={13} />
                <span>Nhiều khuôn mặt</span>
              </div>
              <p
                data-testid="integrity-multi-face-count"
                className={`text-base font-extrabold ${
                  summary.multipleFaceEventCount > 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-slate-900 dark:text-white"
                }`}
              >
                {summary.multipleFaceEventCount} lần
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                <UserX size={13} />
                <span>Không thấy khuôn mặt</span>
              </div>
              <p className="text-base font-extrabold text-slate-900 dark:text-white">
                {summary.noFaceEventCount} lần
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                <VideoOff size={13} />
                <span>Tổng thời lượng bất thường</span>
              </div>
              <p className="text-base font-extrabold text-slate-900 dark:text-white">
                {formatDuration(summary.totalAnomalySeconds)}
              </p>
            </div>
          </div>

          {/* Round-by-round breakdown */}
          {roundSummaries.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Ghi nhận theo từng vòng
              </h3>
              <div className="flex flex-wrap gap-2">
                {roundSummaries.map((r, idx) => (
                  <div
                    key={`${r.roundId ?? idx}`}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-xs"
                  >
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      Vòng {r.roundId ?? idx + 1}
                    </span>
                    <span className="text-slate-600 dark:text-slate-400">
                      {r.multipleFacesCount > 0 ? `${r.multipleFacesCount} nhiều khuôn mặt` : ""}
                      {r.multipleFacesCount > 0 && r.noFaceCount > 0 ? " · " : ""}
                      {r.noFaceCount > 0 ? `${r.noFaceCount} không thấy mặt` : ""}
                      {r.multipleFacesCount === 0 && r.noFaceCount === 0 ? `${r.eventCount} sự kiện` : ""}
                      {r.totalAnomalySeconds > 0 ? ` (${formatDuration(r.totalAnomalySeconds)})` : ""}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Event Timeline */}
          {summary.events.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Danh sách sự kiện bất thường ({summary.events.length})
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 rounded-2xl border border-slate-200/70 dark:border-slate-800 overflow-hidden">
                {summary.events.map((ev: DebateIntegrityEventDto) => {
                  const badge = REVIEW_STATUS_BADGES[ev.reviewStatus] ?? REVIEW_STATUS_BADGES.PENDING;
                  return (
                    <div
                      key={ev.eventId}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-white dark:bg-[#0D1A15] text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          Vòng {ev.roundId ?? 1}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100/80 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 font-semibold">
                          {EVENT_TYPE_LABELS[ev.eventType] ?? ev.eventType}
                        </span>
                        {ev.detectedFaceCount > 1 && (
                          <span className="text-slate-600 dark:text-slate-400">
                            ({ev.detectedFaceCount} khuôn mặt)
                          </span>
                        )}
                        <span className="text-slate-600 dark:text-slate-400">
                          {formatTime(ev.startedAt)}
                          {ev.endedAt ? ` – ${formatTime(ev.endedAt)}` : ""} · {formatDuration(ev.durationSeconds)}
                        </span>
                      </div>
                      {!hideReviewStatus && (
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${badge.className}`}>
                          {badge.label}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      ) : null}

      {/* Non-punitive & Privacy Disclaimer */}
      <div className="flex items-start gap-2 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200/60 dark:border-slate-800/80 px-3.5 py-2.5 text-[11px] text-slate-600 dark:text-slate-400">
        <Info size={14} className="shrink-0 mt-0.5 text-slate-600" />
        <span>
          Dữ liệu giám sát tính hợp lệ được tách biệt hoàn toàn và <strong>không ảnh hưởng</strong> đến điểm đánh giá tranh biện của AI Evaluator. Hệ thống không lưu ảnh khuôn mặt hay dữ liệu sinh trắc học.
        </span>
      </div>
    </section>
  );
};

export default IntegritySummaryCard;
