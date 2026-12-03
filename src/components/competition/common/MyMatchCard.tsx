import React, { useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CalendarClock, Check, DoorOpen, Loader2 } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import type { MyMatch } from "../../../types";
import { countdownText, formatClock, formatMatchTime, isBefore } from "../../../utils/competitionTime";
import { useNow } from "../../../hooks/useNow";
import { errorMessage } from "../../../pages/organizer/shared/organizerUi";
import { MatchStatusBadge } from "../bracket/BracketMatchCard";
import { hasOfficialResult } from "../matchStatus";
import CheckInStatus from "./CheckInStatus";
import { matchResultPath } from "./CompetitionMatchEnded";

interface Props {
  match: MyMatch;
  title?: string;
  /** Needed to check in. */
  competitionId?: number;
  /** After a check-in, to reload. */
  onChanged?: () => void;
  /** The competition is blocked: nobody can check in */
  checkInDisabled?: boolean;
}

/** "Thắng do đối thủ vắng mặt" / "Thua do vắng mặt" for a forfeit result. */
export const forfeitText = (m: Pick<MyMatch, "decisionType" | "outcome">) =>
  m.decisionType === "FORFEIT" ? (m.outcome === "Won" ? "Thắng do đối thủ vắng mặt" : m.outcome === "Lost" ? "Thua do vắng mặt" : null) : null;

const primaryLink =
  "inline-flex min-h-11 items-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-5) text-(length:--text-callout) font-medium text-accent-contrast transition-[background-color,transform] duration-(--t-fast) ease-ap hover:bg-accent-hover active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-50";

const secondaryLink =
  "inline-flex min-h-11 items-center gap-(--s-2) rounded-ap-pill bg-elevated px-(--s-5) text-(length:--text-callout) font-medium text-label shadow-ap-sm transition-colors duration-(--t-fast) hover:text-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30";

/** The learner's current match: when, who is here, check-in, and the way into the room. */
const MyMatchCard: React.FC<Props> = ({ match, title, competitionId, onChanged, checkInDisabled }) => {
  const now = useNow();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [checkedNow, setCheckedNow] = useState(false);

  const status = String(match.status);
  const ci = match.checkIn;
  const forfeit = forfeitText(match);
  const countdown = countdownText(match.scheduledAt, now);
  const isReady = status === "Ready";
  const debateOver = status === "Evaluating" || status === "Completed";
  const published = match.hasResult ?? status === "Completed";

  // Check-in (Ready matches)
  const meReady = Boolean(ci?.myCheckedIn) || checkedNow || (ci ? (match.side === "PRO" ? ci.proReady : ci.conReady) : false);
  const opponentReady = ci ? (match.side === "PRO" ? ci.conReady : ci.proReady) : false;
  const notOpenYet = Boolean(ci?.opensAt) && isBefore(ci?.opensAt, now);
  const deadlineLeft = countdownText(ci?.deadline, now);

  const checkIn = async () => {
    if (competitionId == null) return;
    setChecking(true);
    setError("");
    try {
      await competitionApi.checkInMatch(competitionId, match.matchId);
      setCheckedNow(true);
      onChanged?.();
    } catch (err) {
      setError(errorMessage(err, "Không check-in được."));
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-(--s-3) rounded-ap-lg bg-canvas-secondary p-(--s-4)" data-testid="my-match-card">
      {title && <p className="text-(length:--text-caption) font-medium uppercase tracking-wider text-label-secondary">{title}</p>}
      <p className="text-(length:--text-callout)">
        Vòng {match.roundName} – <span className={match.side === "PRO" ? "text-accent" : "text-ap-danger"}>{match.side}</span> vs{" "}
        {match.opponentName ?? "Chờ đối thủ"}
        {/* The result (forfeit text) only once Completed; otherwise the shared status badge */}
        {forfeit && hasOfficialResult(status) && <span className="text-label-secondary"> · {forfeit}</span>}{" "}
        <MatchStatusBadge
          status={status}
          evaluationStatus={match.evaluationStatus}
          decisionType={match.decisionType}
          context={{ bothSides: Boolean(match.opponentName) }}
        />
      </p>
      <p className="flex flex-wrap items-center gap-x-(--s-3) gap-y-1 text-(length:--text-callout)">
        <span className="inline-flex items-center gap-1.5">
          <CalendarClock size={15} className="text-label-secondary" aria-hidden="true" />
          {match.scheduledAt ? formatMatchTime(match.scheduledAt) : <span className="text-label-secondary">Chưa xếp lịch</span>}
        </span>
        {/* With check-in, the countdown runs to its deadline below instead */}
        {countdown && !(isReady && ci) && (
          <span className="rounded-full bg-accent-soft px-(--s-3) py-0.5 text-(length:--text-caption) font-medium tabular-nums text-accent" aria-live="polite">
            {countdown}
          </span>
        )}
      </p>

      {isReady && ci && (
        <div className="space-y-(--s-3) rounded-ap-md bg-elevated p-(--s-3)" data-testid="check-in">
          <CheckInStatus checkIn={ci} proLabel={match.side === "PRO" ? "Bạn" : match.opponentName ?? "Đối thủ"} conLabel={match.side === "CON" ? "Bạn" : match.opponentName ?? "Đối thủ"} />
          {ci.deadline && (
            <p className="text-(length:--text-callout) text-label-secondary">
              Có mặt trước {formatClock(ci.deadline)}
              {deadlineLeft && <span className="ml-(--s-2) font-medium tabular-nums text-accent">{deadlineLeft}</span>}
            </p>
          )}

          {meReady ? (
            <p className="flex items-center gap-1.5 text-(length:--text-callout) font-medium">
              <Check size={16} strokeWidth={2.5} className="text-ap-success" aria-hidden="true" />
              Đã có mặt ✓ · {opponentReady ? "Đề sẽ được công bố trong phòng đấu" : "Chờ đối thủ"}
            </p>
          ) : notOpenYet ? (
            <div className="space-y-1">
              <button type="button" disabled className={primaryLink}>
                Tôi có mặt
              </button>
              <p className="text-(length:--text-callout) text-label-secondary">Mở check-in lúc {formatMatchTime(ci.opensAt)}</p>
            </div>
          ) : ci.canCheckIn && !checkInDisabled ? (
            <button type="button" onClick={() => void checkIn()} disabled={checking || competitionId == null} className={primaryLink}>
              {checking && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              Tôi có mặt
            </button>
          ) : null}

          {error && (
            <p role="alert" className="flex items-center gap-(--s-2) text-(length:--text-callout) text-ap-danger">
              <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}
        </div>
      )}

      {/* The debate is over: no way back into the room, only the result (once published) */}
      {debateOver ? (
        <div className="flex flex-wrap items-center gap-(--s-3)">
          {published ? (
            competitionId != null && (
              <Link to={matchResultPath(competitionId, match.matchId)} className={primaryLink}>
                Xem kết quả
              </Link>
            )
          ) : (
            <span className="rounded-full bg-canvas-secondary px-(--s-3) py-1 text-(length:--text-callout) text-label-secondary" data-testid="result-waiting">
              Đang chờ công bố
            </span>
          )}
        </div>
      ) : match.debateSessionId && (
        <div className="flex flex-wrap items-center gap-(--s-3)">
          {/* While "Tôi có mặt" is the main action, the room link steps back */}
          <Link to={`/debater/debate/${match.debateSessionId}`} className={isReady && ci && !meReady ? secondaryLink : primaryLink}>
            <DoorOpen size={16} aria-hidden="true" /> Vào phòng đấu
          </Link>
          {isReady && !ci && <span className="text-(length:--text-callout) text-label-secondary">Bấm “Sẵn sàng” trong phòng để công bố đề</span>}
        </div>
      )}
    </div>
  );
};

export default MyMatchCard;
