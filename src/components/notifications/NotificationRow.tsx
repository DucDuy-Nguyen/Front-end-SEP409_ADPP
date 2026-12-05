import React, { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Loader2, X } from "lucide-react";
import debateApi from "../../api/debateApi";
import { NotificationContext } from "../../context/NotificationContext";
import type { NotificationDto } from "../../types/notification.types";
import { formatRelativeTime } from "../../utils/relativeTime";
import NotificationIcon from "./NotificationIcon";

interface NotificationRowProps {
  notification: NotificationDto;
  onOpen: (n: NotificationDto) => void;
  /** Extra control at the right (the page's delete button) */
  trailing?: React.ReactNode;
}

interface ParsedNotificationPayload {
  challengeId?: number;
  invitationId?: number;
  debateMode?: string;
  roomCode?: string;
  senderDisplayName?: string;
  senderAvatarUrl?: string | null;
}

function extractPayload(data?: Record<string, unknown> | null): ParsedNotificationPayload {
  if (!data || typeof data !== "object") return {};
  return {
    challengeId: typeof data.challengeId === "number" ? data.challengeId : undefined,
    invitationId: typeof data.invitationId === "number" ? data.invitationId : undefined,
    debateMode: typeof data.debateMode === "string" ? data.debateMode : undefined,
    roomCode: typeof data.roomCode === "string" && data.roomCode.trim() ? data.roomCode.trim() : undefined,
    senderDisplayName: typeof data.senderDisplayName === "string" ? data.senderDisplayName : undefined,
    senderAvatarUrl: typeof data.senderAvatarUrl === "string" ? data.senderAvatarUrl : null,
  };
}

/** One notification: avatar or icon, title + mode badge, message, relative time, and optional inline Accept/Reject for pending challenges. */
const NotificationRow: React.FC<NotificationRowProps> = ({ notification: n, onOpen, trailing }) => {
  const navigate = useNavigate();
  const notifCtx = useContext(NotificationContext);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [actionBusy, setActionBusy] = useState<"accept" | "reject" | null>(null);
  const [actionDone, setActionDone] = useState<"accepted" | "rejected" | "error" | null>(null);

  const payload = extractPayload(n.data);
  const challengeId = payload.challengeId ?? payload.invitationId;
  const showChallengeActions =
    n.type === "CHALLENGE_RECEIVED" &&
    typeof challengeId === "number" &&
    challengeId > 0 &&
    !n.isRead &&
    actionDone === null;

  const debateMode =
    payload.debateMode === "1v1" || payload.debateMode === "2v2" ? payload.debateMode : null;
  const showAvatar = Boolean(payload.senderAvatarUrl && !avatarFailed);

  const handleChallengeDecision = async (e: React.MouseEvent, decision: "accept" | "reject") => {
    e.stopPropagation();
    if (!challengeId || actionBusy || actionDone) return;
    setActionBusy(decision);
    try {
      const res =
        decision === "accept"
          ? await debateApi.acceptChallenge(challengeId)
          : await debateApi.rejectChallenge(challengeId);
      if (notifCtx) void notifCtx.markRead(n);
      if (res?.success) {
        setActionDone(decision === "accept" ? "accepted" : "rejected");
        if (decision === "accept" && res.data?.debateSessionId) {
          navigate(`/debater/debate/${res.data.debateSessionId}?mode=1v1`);
        }
      } else {
        setActionDone("error");
      }
    } catch {
      setActionDone("error");
    } finally {
      setActionBusy(null);
    }
  };

  return (
    <li
      data-testid="notification-row"
      data-unread={n.isRead ? "false" : "true"}
      className={`relative flex items-stretch ${n.isRead ? "" : "bg-accent-soft"}`}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <button
          type="button"
          onClick={() => onOpen(n)}
          className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-canvas-secondary focus-visible:bg-canvas-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/40"
        >
          {showAvatar ? (
            <img
              src={payload.senderAvatarUrl!}
              alt={payload.senderDisplayName || n.title}
              onError={() => setAvatarFailed(true)}
              className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-separator"
            />
          ) : (
            <NotificationIcon type={n.type} />
          )}
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className={`truncate text-(length:--text-callout) text-label ${n.isRead ? "font-medium" : "font-semibold"}`}>
                {n.title}
              </span>
              {debateMode && (
                <span className="shrink-0 rounded-full bg-canvas-secondary px-1.5 py-0.5 text-[10px] font-bold uppercase text-label-secondary">
                  {debateMode}
                </span>
              )}
              {payload.roomCode && (
                <span className="shrink-0 rounded-full bg-canvas-secondary px-1.5 py-0.5 text-[10px] font-medium text-label-tertiary">
                  {payload.roomCode}
                </span>
              )}
              {!n.isRead && (
                <>
                  <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-accent" />
                  <span className="sr-only">Chưa đọc</span>
                </>
              )}
            </span>
            <span className="mt-0.5 line-clamp-2 block text-(length:--text-caption) text-label-secondary">{n.message}</span>
            <span className="mt-1 block text-(length:--text-caption) text-label-tertiary">{formatRelativeTime(n.createdAt)}</span>
          </span>
        </button>

        {showChallengeActions && (
          <div className="flex items-center gap-2 px-4 pb-3 pl-16">
            <button
              type="button"
              data-testid={`notif-accept-challenge-${challengeId}`}
              disabled={actionBusy !== null}
              onClick={(e) => void handleChallengeDecision(e, "accept")}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-accent px-3 text-[11px] font-semibold text-accent-contrast hover:bg-accent-hover disabled:opacity-50"
            >
              {actionBusy === "accept" ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
              <span>Chấp nhận</span>
            </button>
            <button
              type="button"
              data-testid={`notif-reject-challenge-${challengeId}`}
              disabled={actionBusy !== null}
              onClick={(e) => void handleChallengeDecision(e, "reject")}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-separator bg-elevated px-3 text-[11px] font-semibold text-label-secondary hover:bg-canvas-secondary disabled:opacity-50"
            >
              {actionBusy === "reject" ? <Loader2 size={11} className="animate-spin" /> : <X size={11} />}
              <span>Từ chối</span>
            </button>
          </div>
        )}

        {actionDone && (
          <p className="px-4 pb-2.5 pl-16 text-[11px] font-medium text-label-secondary">
            {actionDone === "accepted"
              ? "Đã chấp nhận lời mời."
              : actionDone === "rejected"
                ? "Đã từ chối lời mời."
                : "Lời mời đã được xử lý hoặc không còn hiệu lực."}
          </p>
        )}
      </div>
      {trailing}
    </li>
  );
};

export default NotificationRow;
