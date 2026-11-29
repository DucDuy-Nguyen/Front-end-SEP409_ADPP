import { useEffect, useRef } from "react";
import {
  creditHub,
  type CompetitionMatchBothReadyEvent,
  type CompetitionMatchCheckInEvent,
  type CompetitionMatchPresenceEvent,
  type CompetitionMatchForfeitedEvent,
  type CompetitionMatchReadyEvent,
  type CompetitionMatchScheduledEvent,
  type CompetitionMatchStatusChangedEvent,
  type CompetitionStartedEvent,
} from "../services/creditHub";

/** Runs the handler on every "CompetitionStarted" from the hub; removed on unmount. */
export const useCompetitionStarted = (handler: (event: CompetitionStartedEvent) => void) => {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => creditHub.onCompetitionStarted((e) => latest.current(e)), []);
};

export default useCompetitionStarted;

/** Runs on "CompetitionMatchReady" or "CompetitionMatchScheduled" (a match of mine changed). */
export const useMyMatchEvents = (handlers: {
  onReady?: (event: CompetitionMatchReadyEvent) => void;
  onScheduled?: (event: CompetitionMatchScheduledEvent) => void;
  onCheckIn?: (event: CompetitionMatchCheckInEvent) => void;
  onForfeited?: (event: CompetitionMatchForfeitedEvent) => void;
  onPresence?: (event: CompetitionMatchPresenceEvent) => void;
  onBothReady?: (event: CompetitionMatchBothReadyEvent) => void;
  onStatusChanged?: (event: CompetitionMatchStatusChangedEvent) => void;
}) => {
  const latest = useRef(handlers);
  latest.current = handlers;
  useEffect(() => {
    const offReady = creditHub.onMatchReady((e) => latest.current.onReady?.(e));
    const offScheduled = creditHub.onMatchScheduled((e) => latest.current.onScheduled?.(e));
    const offCheckIn = creditHub.onMatchCheckIn((e) => latest.current.onCheckIn?.(e));
    const offForfeited = creditHub.onMatchForfeited((e) => latest.current.onForfeited?.(e));
    const offPresence = creditHub.onMatchPresence((e) => latest.current.onPresence?.(e));
    const offBothReady = creditHub.onMatchBothReady((e) => latest.current.onBothReady?.(e));
    const offStatus = creditHub.onMatchStatusChanged((e) => latest.current.onStatusChanged?.(e));
    return () => {
      offStatus();
      offPresence();
      offBothReady();
      offReady();
      offScheduled();
      offCheckIn();
      offForfeited();
    };
  }, []);
};
