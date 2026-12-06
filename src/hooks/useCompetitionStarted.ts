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
  type CompetitionListChangedEvent,
  type CompetitionUpdatedEvent,
  type CompetitionMatchTimingChangedEvent,
  type MatchTopicRevealedEvent,
} from "../services/creditHub";

/** Runs the handler on every "CompetitionStarted" from the hub; removed on unmount. */
export const useCompetitionStarted = (handler: (event: CompetitionStartedEvent) => void) => {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => creditHub.onCompetitionStarted((e) => latest.current(e)), []);
};

/** Runs on every "CompetitionListChanged" broadcast from the hub; removed on unmount. */
export const useCompetitionListChanged = (handler: (event: CompetitionListChangedEvent) => void) => {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => creditHub.onCompetitionListChanged((e) => latest.current(e)), []);
};

/** Runs on every "CompetitionUpdated" broadcast from the hub; removed on unmount. */
export const useCompetitionUpdated = (handler: (event: CompetitionUpdatedEvent) => void) => {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => creditHub.onCompetitionUpdated((e) => latest.current(e)), []);
};

export default useCompetitionStarted;

/** Runs on the competition-match events of the hub (ready, scheduled, check-in, topic revealed, timing, ...). */
export const useMyMatchEvents = (handlers: {
  onReady?: (event: CompetitionMatchReadyEvent) => void;
  onScheduled?: (event: CompetitionMatchScheduledEvent) => void;
  onCheckIn?: (event: CompetitionMatchCheckInEvent) => void;
  onForfeited?: (event: CompetitionMatchForfeitedEvent) => void;
  onPresence?: (event: CompetitionMatchPresenceEvent) => void;
  onBothReady?: (event: CompetitionMatchBothReadyEvent) => void;
  onStatusChanged?: (event: CompetitionMatchStatusChangedEvent) => void;
  onTopicRevealed?: (event: MatchTopicRevealedEvent) => void;
  onTimingChanged?: (event: CompetitionMatchTimingChangedEvent) => void;
}) => {
  const latest = useRef(handlers);
  latest.current = handlers;
  useEffect(() => {
    const offRevealed = creditHub.onMatchTopicRevealed((e) => latest.current.onTopicRevealed?.(e));
    const offTiming = creditHub.onMatchTimingChanged((e) => latest.current.onTimingChanged?.(e));
    const offReady = creditHub.onMatchReady((e) => latest.current.onReady?.(e));
    const offScheduled = creditHub.onMatchScheduled((e) => latest.current.onScheduled?.(e));
    const offCheckIn = creditHub.onMatchCheckIn((e) => latest.current.onCheckIn?.(e));
    const offForfeited = creditHub.onMatchForfeited((e) => latest.current.onForfeited?.(e));
    const offPresence = creditHub.onMatchPresence((e) => latest.current.onPresence?.(e));
    const offBothReady = creditHub.onMatchBothReady((e) => latest.current.onBothReady?.(e));
    const offStatus = creditHub.onMatchStatusChanged((e) => latest.current.onStatusChanged?.(e));
    return () => {
      offRevealed();
      offTiming();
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
