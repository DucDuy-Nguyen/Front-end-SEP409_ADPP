import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Clock, Shield, Flame, Trophy, AlertCircle, RotateCcw, ExternalLink } from "lucide-react";
import Modal from "../../common/Modal";
import Button from "../../common/Button";
import type { DebateHistoryItemDto, DebateHistoryParticipantDto } from "../../../types";
import { isCompletedDebate } from "../../../utils/debateStats";
import { resolveHistoryStatusMeta } from "../../../utils/p2pHistoryFilter";

interface MatchDetailHistoryModalProps {
  item: DebateHistoryItemDto | null;
  mode: "1v1" | "2v2";
  onClose: () => void;
  onRematch1v1?: (item: DebateHistoryItemDto) => void;
  onRecreate2v2?: (item: DebateHistoryItemDto) => void;
}

export const ParticipantAvatarRow: React.FC<{
  participant: DebateHistoryParticipantDto;
  size?: "sm" | "md";
}> = ({ participant, size = "sm" }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const name = participant.displayName || `Người dùng #${participant.userId}`;
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "?";

  const avatarDim = size === "sm" ? "h-6 w-6 text-[10px]" : "h-8 w-8 text-xs";
  const isPro = String(participant.teamSide).toUpperCase() === "PRO";

  return (
    <div className="flex items-center gap-2 min-w-0">
      {participant.avatarUrl && !imgFailed ? (
        <img
          src={participant.avatarUrl}
          alt={name}
          onError={() => setImgFailed(true)}
          className={`${avatarDim} shrink-0 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700`}
        />
      ) : (
        <span
          aria-hidden="true"
          className={`${avatarDim} shrink-0 rounded-full flex items-center justify-center font-bold ${
            isPro
              ? "bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"
              : "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
          }`}
        >
          {initials}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate font-medium text-label" title={name}>
        {name}
      </span>
      {participant.isCurrentUser && (
        <span className="shrink-0 whitespace-nowrap rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent">
          Bạn
        </span>
      )}
    </div>
  );
};

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const MatchDetailHistoryModal: React.FC<MatchDetailHistoryModalProps> = ({
  item,
  mode,
  onClose,
  onRematch1v1,
  onRecreate2v2,
}) => {
  const navigate = useNavigate();
  if (!item) return null;

  const statusMeta = resolveHistoryStatusMeta(item);
  const isCompleted = isCompletedDebate(item);
  const isCancelled =
    statusMeta.key === "cancelled" || statusMeta.key === "forfeited" || statusMeta.key === "expired";

  const mySideNorm =
    item.userSide === 2 || String(item.userSide).toUpperCase() === "CON" ? "CON" : "PRO";
  const maxPerTeam = mode === "2v2" ? 2 : 1;

  const proMembers = item.proTeam ?? [];
  const conMembers = item.conTeam ?? [];

  const renderTeamBox = (
    teamLabel: string,
    side: "PRO" | "CON",
    members: DebateHistoryParticipantDto[]
  ) => {
    const isMyTeam = mySideNorm === side;
    const missingSlots = Math.max(0, maxPerTeam - members.length);
    return (
      <div
        data-testid={`detail-team-${side.toLowerCase()}`}
        className={`flex h-full min-w-0 flex-col rounded-2xl border p-4 space-y-3 ${
          side === "PRO"
            ? "border-blue-200/80 bg-blue-50/40 dark:border-blue-900/50 dark:bg-blue-950/20"
            : "border-rose-200/80 bg-rose-50/40 dark:border-rose-900/50 dark:bg-rose-950/20"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-bold text-label">
            {side === "PRO" ? (
              <Shield size={14} className="shrink-0 text-blue-600 dark:text-blue-400" />
            ) : (
              <Flame size={14} className="shrink-0 text-rose-600 dark:text-rose-400" />
            )}
            <span>{teamLabel}</span>
          </span>
          {isMyTeam && (
            <span className="shrink-0 whitespace-nowrap rounded-full bg-accent-soft px-2.5 py-0.5 text-[10px] font-bold text-accent">
              Phe của bạn
            </span>
          )}
        </div>

        <div className="flex-1 space-y-2.5 min-w-0">
          {members.map((m) => (
            <ParticipantAvatarRow key={m.userId} participant={m} size="md" />
          ))}
          {Array.from({ length: missingSlots }).map((_, idx) => (
            <p
              key={`empty-${side}-${idx}`}
              className="text-xs italic text-label-tertiary pl-1"
            >
              {members.length === 0
                ? side === mySideNorm
                  ? "Chưa có thành viên"
                  : "Chưa có đối thủ"
                : "Vị trí còn thiếu"}
            </p>
          ))}
        </div>
      </div>
    );
  };

  const winnerText =
    item.winnerSide?.toUpperCase() === "PRO"
      ? "Đội Ủng hộ (PRO) thắng"
      : item.winnerSide?.toUpperCase() === "CON"
        ? "Đội Phản đối (CON) thắng"
        : item.winnerSide?.toUpperCase() === "DRAW"
          ? "Hòa"
          : null;

  return (
    <Modal
      isOpen={Boolean(item)}
      onClose={onClose}
      maxWidth="max-w-3xl"
      title={`Chi tiết trận đấu #${item.sessionId} (${mode === "2v2" ? "Đồng đội 2v2" : "Đối kháng 1v1"})`}
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose} className="shrink-0 whitespace-nowrap">
            Đóng
          </Button>
          {isCompleted && (
            <Button
              variant="primary"
              size="sm"
              className="shrink-0 whitespace-nowrap"
              onClick={() => {
                onClose();
                navigate(`/debater/debate/${item.sessionId}/result`);
              }}
            >
              <ExternalLink size={13} />
              Xem báo cáo kết quả
            </Button>
          )}
          {isCancelled && mode === "2v2" && onRecreate2v2 && (
            <Button
              variant="primary"
              size="sm"
              className="shrink-0 whitespace-nowrap"
              onClick={() => {
                onClose();
                onRecreate2v2(item);
              }}
            >
              <RotateCcw size={13} />
              Tạo lại phòng
            </Button>
          )}
          {isCancelled && mode === "1v1" && onRematch1v1 && (
            <Button
              variant="primary"
              size="sm"
              className="shrink-0 whitespace-nowrap"
              onClick={() => {
                onClose();
                onRematch1v1(item);
              }}
            >
              <RotateCcw size={13} />
              Thách đấu lại
            </Button>
          )}
        </>
      }
    >
      <div data-testid="match-detail-history-modal" className="min-w-0 space-y-4">
        {/* Topic & Status */}
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-label-secondary">
              Mã trận: #{item.sessionId}
              {item.roomCode ? ` · Mã phòng: ${item.roomCode}` : ""}
            </span>
            <span className="shrink-0 whitespace-nowrap rounded-full bg-canvas-secondary px-2.5 py-0.5 text-[11px] font-semibold text-label">
              {statusMeta.label}
            </span>
          </div>
          <h3 className="min-w-0 break-words text-base font-bold text-label leading-snug">
            {item.title || item.topic}
          </h3>
        </div>

        {/* PRO vs CON Teams */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-stretch">
          {renderTeamBox("Ủng hộ (PRO)", "PRO", proMembers)}
          {renderTeamBox("Phản đối (CON)", "CON", conMembers)}
        </div>

        {/* Timing */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-2xl bg-canvas-secondary/70 p-3.5 text-xs text-label-secondary">
          <div className="flex min-w-0 items-center gap-2">
            <Clock size={14} className="shrink-0 text-label-tertiary" />
            <span className="min-w-0 break-words">
              Bắt đầu: <strong className="text-label whitespace-nowrap">{formatDateTime(item.startedAt ?? item.createdAt)}</strong>
            </span>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <Clock size={14} className="shrink-0 text-label-tertiary" />
            <span className="min-w-0 break-words">
              Kết thúc: <strong className="text-label whitespace-nowrap">{formatDateTime(item.endedAt)}</strong>
            </span>
          </div>
        </div>

        {/* AI Evaluation Score & Summary (if evaluated) */}
        {(item.proScore != null || item.conScore != null || winnerText || item.aiSummary) && (
          <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                <Trophy size={14} />
                Kết quả &amp; Điểm đánh giá AI
              </span>
              {winnerText && (
                <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                  {winnerText}
                </span>
              )}
            </div>
            {(item.proScore != null || item.conScore != null) && (
              <div className="flex items-center gap-4 text-xs">
                <span>
                  Điểm PRO: <strong className="text-label">{item.proScore ?? "—"}</strong>
                </span>
                <span>
                  Điểm CON: <strong className="text-label">{item.conScore ?? "—"}</strong>
                </span>
              </div>
            )}
            {item.aiSummary && (
              <p className="min-w-0 break-words text-xs leading-relaxed text-label-secondary">{item.aiSummary}</p>
            )}
          </div>
        )}

        {/* Cancel Reason (if cancelled) */}
        {isCancelled && item.cancelReason && (
          <div className="flex min-w-0 items-start gap-2 rounded-2xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 p-3 text-xs text-amber-900 dark:text-amber-200">
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1 break-words">
              <span className="font-bold">Lý do hủy: </span>
              <span>{item.cancelReason}</span>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default MatchDetailHistoryModal;
