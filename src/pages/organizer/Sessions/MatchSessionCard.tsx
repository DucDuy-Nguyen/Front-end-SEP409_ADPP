import React from "react";
import { UserCodeTag } from "../../../components/common/UserCode";
import { Link } from "react-router-dom";
import { Clock, Eye, Gavel } from "lucide-react";
import type { MatchSession } from "../../../types";
import { formatMatchTime } from "../../../utils/competitionTime";
import { badge, secondaryBtn } from "../shared/organizerUi";
import { MATCH_TONE_CLASS } from "../../../components/competition/matchStatus";
import MatchPresence, { SessionStatusBanner } from "./MatchPresence";
import { countdown, isWaitingRoom, sessionBanner, sessionStatusInfo } from "./sessionLogic";
import { reviewPath, useFromHere, watchPath } from "../shared/organizerNav";
import ReadyWaitStep, { sessionReadyProgress } from "../shared/ReadyWaitStep";
import { isAssignedTo, NO_JUDGE_LABEL, NO_JUDGE_STATUSES_HIDDEN } from "../shared/matchAccess";

interface Props {
  competitionId: number;
  match: MatchSession;
  now: number;
  /** Just became "both ready": lit for a moment. */
  highlighted?: boolean;
  onPrepare: (m: MatchSession) => void;
  /** "Công bố đề": the retry when every player is ready but the session is still Waiting. */
  onStart: (m: MatchSession) => void;
  onForfeit: (m: MatchSession) => void;
  /** For "Chưa diễn ra" (both sides known, competition not started). */
  competitionStatus?: string | null;
  /** Signed-in user: "Chấm điểm" is only for the judge assigned to this match. */
  myUserId?: number | string | null;
  /** The competition owner: sees the "no judge yet" label. */
  isOwner?: boolean;
}

const linkAction =
  "inline-flex min-h-11 cursor-pointer items-center gap-(--s-2) rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium text-accent transition-colors duration-(--t-fast) hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30";

/** One match of the sessions board: time, countdowns, PRO | CON presence, status banner and the allowed actions. */
const MatchSessionCard: React.FC<Props> = ({ competitionId, match: m, now, highlighted, onPrepare, onStart, onForfeit, competitionStatus, myUserId = null, isOwner = false }) => {
  const fromHere = useFromHere();
  const banner = sessionBanner(m, now);
  const info = sessionStatusInfo(m, competitionStatus);
  const waiting = isWaitingRoom(m);
  const toStart = countdown(m.scheduledAt, now);
  const toDeadline = waiting ? countdown(m.checkInDeadline, now) : null;
  const title = `Trận ${m.bracketPosition}`;
  const mine = isAssignedTo(m.assignedJudgeUserId, myUserId);
  const noJudge = isOwner && !NO_JUDGE_STATUSES_HIDDEN.includes(String(m.status)) && (m.assignedJudgeUserId == null || isAssignedTo(m.assignedJudgeUserId, myUserId));

  return (
    <article
      data-testid={`session-card-${m.matchId}`}
      data-highlighted={highlighted ? "true" : undefined}
      aria-labelledby={`session-title-${m.matchId}`}
      className={`space-y-(--s-4) rounded-ap-xl bg-elevated p-(--s-5) shadow-ap-sm transition-[box-shadow] duration-(--t-slow) ease-ap ${
        highlighted ? "ring-4 ring-ap-success/50 shadow-ap-md" : ""
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-(--s-3)">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-(--s-2)">
            <h3 id={`session-title-${m.matchId}`} className="text-(length:--text-headline) font-semibold">
              {title}
            </h3>
            <span data-testid="match-status-badge" data-tone={info.tone} className={`${badge} ${MATCH_TONE_CLASS[info.tone]} transition-colors duration-(--t-base) ease-ap`}>
              {info.live && <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-ap-danger motion-reduce:animate-none" />}
              {info.label}
            </span>
          </div>
          <p className="flex flex-wrap items-center gap-x-(--s-3) gap-y-1 text-(length:--text-callout) text-label-secondary">
            <span className="inline-flex items-center gap-1">
              <Clock size={14} aria-hidden="true" />
              {m.scheduledAt ? formatMatchTime(m.scheduledAt) : "Chưa xếp lịch"}
            </span>
            {toStart && <span className="tabular-nums">Bắt đầu sau {toStart}</span>}
            {toDeadline && <span className="tabular-nums text-label">Hạn có mặt còn {toDeadline}</span>}
          </p>
        </div>
        {m.assignedJudgeName && (
          <span className="inline-flex items-center gap-1 text-(length:--text-caption) text-label-secondary">
            <Gavel size={13} aria-hidden="true" /> {m.assignedJudgeName}
            {m.assignedJudgeUserCode && (
              <>
                <span aria-hidden="true">·</span>
                <UserCodeTag code={m.assignedJudgeUserCode} copyable />
              </>
            )}
          </span>
        )}
      </div>

      {noJudge && (
        <p data-testid={`no-judge-${m.matchId}`} className={`${badge} bg-ap-warning/15 text-label whitespace-normal`}>
          {NO_JUDGE_LABEL}
        </p>
      )}

      <MatchPresence match={m} />

      {banner && <SessionStatusBanner banner={banner} />}

      {waiting && <ReadyWaitStep progress={sessionReadyProgress(m)} canReveal={m.canStart} onReveal={() => onStart(m)} />}

      <div className="flex flex-wrap items-center gap-(--s-2)">
        {m.canPrepare && (
          <button type="button" onClick={() => onPrepare(m)} className={secondaryBtn}>
            Chuẩn bị phiên
          </button>
        )}
        {m.canWatch && m.debateSessionId && (
          <Link to={watchPath(m.debateSessionId)} state={fromHere} className={linkAction}>
            <Eye size={15} aria-hidden="true" /> Quan sát
          </Link>
        )}
        {m.status === "Evaluating" && mine && (
          <Link to={reviewPath(competitionId, m.matchId)} state={fromHere} className={linkAction}>
            Chấm điểm
          </Link>
        )}
        {m.canForfeit && (
          <button
            type="button"
            onClick={() => onForfeit(m)}
            className="ml-auto inline-flex min-h-11 cursor-pointer items-center rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium text-ap-danger transition-colors duration-(--t-fast) hover:bg-ap-danger/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ap-danger/30"
          >
            Xử thua…
          </button>
        )}
      </div>
    </article>
  );
};

export default MatchSessionCard;
