import { useCallback, useEffect, useState } from "react";
import organizerApi from "../../../api/organizerApi";
import type { MatchSession } from "../../../types";
import { creditHub } from "../../../services/creditHub";
import { useMyMatchEvents } from "../../../hooks/useCompetitionStarted";
import { applyCheckIn, applyPresence, SESSIONS_POLL_MS } from "./sessionLogic";

/**
 * One match of the sessions board, kept live (presence, check-in, both ready) with a 30 s poll.
 * `enabled` false (no competition match, or not waiting any more) does nothing.
 */
export const useMatchSession = (competitionId: number | null | undefined, matchId: number | null | undefined, enabled = true) => {
  const [match, setMatch] = useState<MatchSession | null>(null);
  const active = enabled && competitionId != null && matchId != null;

  const reload = useCallback(async () => {
    if (competitionId == null || matchId == null) return;
    try {
      const res = await organizerApi.getSessions(competitionId);
      const found = res?.success ? res.data?.matches?.find((m) => m.matchId === matchId) : undefined;
      if (found) setMatch(found);
    } catch {
      // keep what is on screen
    }
  }, [competitionId, matchId]);

  useEffect(() => {
    if (!active) return;
    void reload();
    const poll = setInterval(() => void reload(), SESSIONS_POLL_MS);
    const offReconnect = creditHub.onReconnect(() => void reload());
    return () => {
      clearInterval(poll);
      offReconnect();
    };
  }, [active, reload]);

  useMyMatchEvents({
    onPresence: (e) => active && e.matchId === matchId && setMatch((m) => (m ? applyPresence(m, e.onlineUserIds ?? []) : m)),
    onCheckIn: (e) => active && e.matchId === matchId && setMatch((m) => (m ? applyCheckIn(m, e) : m)),
    onBothReady: (e) => {
      if (!active || e.matchId !== matchId) return;
      setMatch((m) => (m ? { ...m, bothReady: true } : m));
      void reload();
    },
    onTopicRevealed: (e) => {
      if (active && e.matchId === matchId) void reload();
    },
  });

  return { match, reload };
};

export default useMatchSession;
