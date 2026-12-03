import React, { useCallback, useEffect, useRef, useState } from "react";
import { Timer } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import { useMyMatchEvents } from "../../../hooks/useCompetitionStarted";
import type { MatchTimingResponse } from "../../../types";
import { DEFAULT_TURN_PREP_SECONDS, timingSummaryText } from "../../../utils/matchTiming";

interface Times {
  prep: number;
  turn: number;
  turnPrep: number;
}

/** The times that apply to a match (its own, else the competition's). */
export const effectiveTimes = (t: MatchTimingResponse): Times => ({
  prep: t.prepSeconds ?? t.effectivePrepSeconds,
  turn: t.turnSeconds ?? t.effectiveTurnSeconds,
  turnPrep: t.turnPrepSeconds ?? t.effectiveTurnPrepSeconds ?? DEFAULT_TURN_PREP_SECONDS,
});

interface Props {
  competitionId: number;
  matchId: number;
  className?: string;
}

/**
 * "Chuẩn bị 5:00 · Mỗi lượt 3:00 · Chuẩn bị mỗi lượt 1:00" for the match screen / waiting room.
 * Read from the match detail; read again when the organizer changes the times (CompetitionMatchTimingChanged).
 * Nothing is shown while unknown or when the read fails.
 */
const MatchTimingSummary: React.FC<Props> = ({ competitionId, matchId, className = "" }) => {
  const [times, setTimes] = useState<Times | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const n = ++latest.current;
    try {
      const res = await competitionApi.getMatchDetail(competitionId, matchId);
      if (n !== latest.current) return;
      if (res?.success && res.data?.timing) setTimes(effectiveTimes(res.data.timing));
    } catch {
      // stays as it was: the summary is only a help
    }
  }, [competitionId, matchId]);

  useEffect(() => {
    setTimes(null);
    void load();
  }, [load]);

  useMyMatchEvents({
    onTimingChanged: (e) => {
      if (Number(e.matchId) === Number(matchId)) void load();
    },
    onTopicRevealed: (e) => {
      if (Number(e.matchId) !== Number(matchId)) return;
      setTimes((t) => ({
        prep: e.prepSeconds ?? t?.prep ?? 0,
        turn: e.turnSeconds ?? t?.turn ?? 0,
        turnPrep: e.turnPrepSeconds ?? t?.turnPrep ?? DEFAULT_TURN_PREP_SECONDS,
      }));
      void load(); // the event may leave a value out: the match detail settles it
    },
  });

  if (!times) return null;
  return (
    <p
      data-testid="match-timing-summary"
      aria-live="polite"
      className={`inline-flex flex-wrap items-center gap-1.5 text-(length:--text-callout) tabular-nums text-label-secondary ${className}`}
    >
      <Timer size={14} className="shrink-0" aria-hidden="true" />
      {timingSummaryText(times)}
    </p>
  );
};

export default MatchTimingSummary;
