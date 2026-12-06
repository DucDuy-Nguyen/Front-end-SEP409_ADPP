import * as signalR from "@microsoft/signalr";
import { getToken } from "../utils/token";
import { resolveHubUrl } from "../utils/apiOrigin";
import type { NotificationDto } from "../types/notification.types";
import type { ChallengeUpdatedEvent } from "../types/debate.types";

export interface CreditBalanceUpdatedEvent {
  userId: number;
  balance: number;
  previousBalance?: number;
  amountChanged?: number;
  transactionId?: string;
  referenceId?: string;
  reason?: string;
  occurredAt?: string;
}

export interface CreditTransactionCreatedEvent {
  transactionId: number | string;
  walletId: number;
  amount: number;
  type: string;
  sourceType: string;
  balanceAfter: number;
  description: string;
  createdAt: string;
}

/** A competition went from RegistrationClosed to Ongoing. */
export interface CompetitionStartedEvent {
  competitionId: number;
  title: string;
  plannedStartDate?: string | null;
  startedAt: string;
  startedEarly: boolean;
}

/** Broadcast when a competition is published, changes lifecycle status, or moderation visibility changes. */
export interface CompetitionListChangedEvent {
  competitionId: number;
  reason: string;
  status?: string | null;
  occurredAt?: string;
}

/** Broadcast when a competition's bracket, slots, judges, or status changes. */
export interface CompetitionUpdatedEvent {
  competitionId: number;
  kind: "bracket" | "slots" | "judges" | "cancelled" | "status" | string;
  payload?: Record<string, unknown> | null;
  occurredAt?: string;
}

/** A match room is ready (session prepared). */
export interface CompetitionMatchReadyEvent {
  competitionId: number;
  matchId: number;
  debateSessionId: number;
  /** No longer sent: the topic stays hidden until every player is ready. */
  topicTitle?: string;
  scheduledAt?: string | null;
}

/** Every player pressed "ready": the BE revealed the topic and the preparation clock started. */
export interface MatchTopicRevealedEvent {
  competitionId: number;
  matchId: number;
  debateSessionId: number;
  topicId?: number | null;
  topicTitle: string;
  motion?: string | null;
  revealedAt: string;
  /** When turn 1 starts: compare with serverTime, never with the device clock. */
  preparationEndsAt: string;
  prepSeconds: number;
  turnSeconds: number;
  /** Preparation before each turn (0 = speak at once). */
  turnPrepSeconds?: number;
  serverTime: string;
}

/** The organizer changed a match's own preparation / turn time (null = competition default). */
export interface CompetitionMatchTimingChangedEvent {
  competitionId: number;
  matchId: number;
  prepSeconds: number | null;
  turnSeconds: number | null;
  turnPrepSeconds?: number | null;
}

/** A match of mine got a time (or lost it). */
export interface CompetitionMatchScheduledEvent {
  competitionId: number;
  competitionTitle: string;
  matchId: number;
  roundName: string;
  scheduledAt?: string | null;
}

/** A side checked in for a match. */
export interface CompetitionMatchCheckInEvent {
  /** Not always sent: listeners match on matchId. */
  competitionId?: number;
  matchId: number;
  /** Who pressed "ready". */
  userId?: number;
  proReady: boolean;
  conReady: boolean;
  side?: "PRO" | "CON";
  /** Everyone who pressed "ready" so far (2v2: per player). */
  readyUserIds?: number[];
  /** 1v1 = 2, 2v2 = 4. */
  totalPlayers?: number;
}

/** A side was declared absent. */
export interface CompetitionMatchForfeitedEvent {
  competitionId: number;
  matchId: number;
  forfeitSide: "PRO" | "CON";
  competitionTitle?: string;
  roundName?: string;
  reason?: string;
}

/** Who is in the room of a match now. */
export interface CompetitionMatchPresenceEvent {
  competitionId?: number;
  matchId: number;
  onlineUserIds: number[];
}

/** Both sides pressed "ready". */
export interface CompetitionMatchBothReadyEvent {
  competitionId?: number;
  matchId: number;
  debateSessionId?: number;
}

/** A match changed state (Ongoing, Evaluating, Completed, ...). */
export interface CompetitionMatchStatusChangedEvent {
  competitionId: number;
  matchId: number;
  debateSessionId?: number | null;
  status: string;
  evaluationStatus?: string | null;
  winnerUserId?: number | null;
  winnerTeamId?: number | null;
}

export interface EntitlementUpdatedEvent {
  userId?: number;
  entitlementType?: string;
  totalRemainingPasses?: number;
  totalRemainingRights?: number;
  occurredAt?: string;
}

type BalanceListener = (event: CreditBalanceUpdatedEvent) => void;
type CompetitionStartedListener = (event: CompetitionStartedEvent) => void;
type TransactionListener = (event: CreditTransactionCreatedEvent) => void;
type EntitlementListener = (event: EntitlementUpdatedEvent) => void;
type ReconnectListener = () => void;

class CreditHubService {
  private connection: signalR.HubConnection | null = null;
  private balanceListeners = new Set<BalanceListener>();
  private transactionListeners = new Set<TransactionListener>();
  private entitlementListeners = new Set<EntitlementListener>();
  private reconnectListeners = new Set<ReconnectListener>();
  private competitionStartedListeners = new Set<CompetitionStartedListener>();
  private competitionListChangedListeners = new Set<(event: CompetitionListChangedEvent) => void>();
  private competitionUpdatedListeners = new Set<(event: CompetitionUpdatedEvent) => void>();
  private matchReadyListeners = new Set<(event: CompetitionMatchReadyEvent) => void>();
  private matchScheduledListeners = new Set<(event: CompetitionMatchScheduledEvent) => void>();
  private matchCheckInListeners = new Set<(event: CompetitionMatchCheckInEvent) => void>();
  private matchForfeitedListeners = new Set<(event: CompetitionMatchForfeitedEvent) => void>();
  private matchPresenceListeners = new Set<(event: CompetitionMatchPresenceEvent) => void>();
  private matchBothReadyListeners = new Set<(event: CompetitionMatchBothReadyEvent) => void>();
  private matchStatusListeners = new Set<(event: CompetitionMatchStatusChangedEvent) => void>();
  private topicRevealedListeners = new Set<(event: MatchTopicRevealedEvent) => void>();
  private timingChangedListeners = new Set<(event: CompetitionMatchTimingChangedEvent) => void>();
  private notificationListeners = new Set<(event: NotificationDto) => void>();
  private challengeUpdatedListeners = new Set<(event: ChallengeUpdatedEvent) => void>();
  private startPromise: Promise<void> | null = null;
  private opQueue: Promise<void> = Promise.resolve();
  private manualDisconnect = false;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private hadFailedOrClosed = false;

  private clearRetryTimer() {
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private scheduleRetry() {
    if (this.manualDisconnect || !getToken() || typeof window === "undefined") return;
    if (this.retryTimer !== null) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!this.manualDisconnect && getToken()) {
        void this.connect();
      }
    }, 5000);
  }

  public connect(): Promise<void> {
    this.manualDisconnect = false;
    this.clearRetryTimer();
    this.opQueue = this.opQueue
      .catch(() => {})
      .then(() => this.connectInternal());
    return this.opQueue;
  }

  private async connectInternal(): Promise<void> {
    const token = getToken();
    if (!token) {
      return;
    }

    if (
      this.connection &&
      this.connection.state !== signalR.HubConnectionState.Disconnected
    ) {
      return;
    }

    const hubUrl = resolveHubUrl("/hubs/debate");

    const conn = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl, {
        accessTokenFactory: () => getToken() || "",
        transport: signalR.HttpTransportType.WebSockets | signalR.HttpTransportType.LongPolling,
      })
      .withAutomaticReconnect({
        nextRetryDelayInMilliseconds: (ctx) => {
          if (this.manualDisconnect || !getToken()) return null;
          const delays = [0, 1000, 2000, 3000, 5000];
          return delays[Math.min(ctx.previousRetryCount, delays.length - 1)];
        },
      })
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    this.connection = conn;

    conn.on("CreditBalanceUpdated", (data: CreditBalanceUpdatedEvent) => {
      this.balanceListeners.forEach((listener) => {
        try {
          listener(data);
        } catch (e) {
          console.error("Error in CreditBalanceUpdated listener:", e);
        }
      });
    });

    conn.on("CreditTransactionCreated", (data: CreditTransactionCreatedEvent) => {
      this.transactionListeners.forEach((listener) => {
        try {
          listener(data);
        } catch (e) {
          console.error("Error in CreditTransactionCreated listener:", e);
        }
      });
    });

    conn.on("EntitlementUpdated", (data: EntitlementUpdatedEvent) => {
      this.entitlementListeners.forEach((listener) => {
        try {
          listener(data);
        } catch (e) {
          console.error("Error in EntitlementUpdated listener:", e);
        }
      });
    });

    // Room-scoped events broadcast to user_{id} group; handled by debateHubService
    conn.on("RoomVideoSignal", () => {});
    conn.on("PreparationReadyUpdated", () => {});
    conn.on("IntegrityEventRecorded", () => {});

    conn.on("CompetitionStarted", (data: CompetitionStartedEvent) => this.emitCompetitionStarted(data));
    conn.on("CompetitionListChanged", (data: CompetitionListChangedEvent) => this.emitCompetitionListChanged(data));
    conn.on("CompetitionUpdated", (data: CompetitionUpdatedEvent) => this.emitCompetitionUpdated(data));
    conn.on("CompetitionMatchReady", (data: CompetitionMatchReadyEvent) => this.emitMatchReady(data));
    conn.on("CompetitionMatchScheduled", (data: CompetitionMatchScheduledEvent) => this.emitMatchScheduled(data));
    conn.on("CompetitionMatchCheckIn", (data: CompetitionMatchCheckInEvent) => this.emitMatchCheckIn(data));
    conn.on("CompetitionMatchForfeited", (data: CompetitionMatchForfeitedEvent) => this.emitMatchForfeited(data));
    conn.on("CompetitionMatchPresence", (data: CompetitionMatchPresenceEvent) => this.emitMatchPresence(data));
    conn.on("CompetitionMatchBothReady", (data: CompetitionMatchBothReadyEvent) => this.emitMatchBothReady(data));
    conn.on("CompetitionMatchStatusChanged", (data: CompetitionMatchStatusChangedEvent) => this.emitMatchStatusChanged(data));
    conn.on("MatchTopicRevealed", (data: MatchTopicRevealedEvent) => this.emitMatchTopicRevealed(data));
    conn.on("CompetitionMatchTimingChanged", (data: CompetitionMatchTimingChangedEvent) => this.emitMatchTimingChanged(data));

    conn.on("NotificationCreated", (data: NotificationDto) => this.emitNotificationCreated(data));
    conn.on("ChallengeUpdated", (data: ChallengeUpdatedEvent) => this.emitChallengeUpdated(data));

    conn.onreconnected(() => {
      this.hadFailedOrClosed = false;
      this.reconnectListeners.forEach((listener) => {
        try {
          listener();
        } catch (e) {
          console.error("Error in reconnect listener:", e);
        }
      });
    });

    conn.onclose(() => {
      if (this.connection === conn) {
        this.connection = null;
      }
      if (!this.manualDisconnect && getToken()) {
        this.hadFailedOrClosed = true;
        this.scheduleRetry();
      }
    });

    const startOp = conn.start();
    this.startPromise = startOp;
    try {
      await startOp;
      if (this.hadFailedOrClosed) {
        this.hadFailedOrClosed = false;
        this.reconnectListeners.forEach((listener) => {
          try {
            listener();
          } catch (e) {
            console.error("Error in reconnect listener:", e);
          }
        });
      }
    } catch (err: unknown) {
      console.warn("CreditHub SignalR connection failed, retrying in 5s:", err);
      if (this.connection === conn) {
        this.connection = null;
      }
      this.hadFailedOrClosed = true;
      this.scheduleRetry();
    } finally {
      if (this.startPromise === startOp) {
        this.startPromise = null;
      }
    }
  }

  public disconnect(): Promise<void> {
    this.manualDisconnect = true;
    this.clearRetryTimer();
    this.opQueue = this.opQueue
      .catch(() => {})
      .then(() => this.disconnectInternal());
    return this.opQueue;
  }

  private async disconnectInternal(): Promise<void> {
    if (this.startPromise) {
      try {
        await this.startPromise;
      } catch {
        // wait for negotiation to settle before stopping
      }
    }
    if (this.connection) {
      try {
        await this.connection.stop();
      } catch {
        // ignore disconnect errors
      }
      this.connection = null;
    }
  }

  public onBalanceUpdated(listener: BalanceListener): () => void {
    this.balanceListeners.add(listener);
    return () => {
      this.balanceListeners.delete(listener);
    };
  }

  public onTransactionCreated(listener: TransactionListener): () => void {
    this.transactionListeners.add(listener);
    return () => {
      this.transactionListeners.delete(listener);
    };
  }

  /** Also called by tests; every listener gets the event even if one throws. */
  public emitCompetitionStarted(event: CompetitionStartedEvent) {
    this.competitionStartedListeners.forEach((listener) => {
      try {
        listener(event);
      } catch (e) {
        console.error("Error in CompetitionStarted listener:", e);
      }
    });
  }

  public emitCompetitionListChanged(event: CompetitionListChangedEvent) {
    this.emit(this.competitionListChangedListeners, event, "CompetitionListChanged");
  }

  public onCompetitionListChanged(listener: (event: CompetitionListChangedEvent) => void): () => void {
    this.competitionListChangedListeners.add(listener);
    return () => {
      this.competitionListChangedListeners.delete(listener);
    };
  }

  public emitCompetitionUpdated(event: CompetitionUpdatedEvent) {
    this.emit(this.competitionUpdatedListeners, event, "CompetitionUpdated");
  }

  public onCompetitionUpdated(listener: (event: CompetitionUpdatedEvent) => void): () => void {
    this.competitionUpdatedListeners.add(listener);
    return () => {
      this.competitionUpdatedListeners.delete(listener);
    };
  }

  private emit<T>(listeners: Set<(event: T) => void>, event: T, name: string) {
    listeners.forEach((listener) => {
      try {
        listener(event);
      } catch (e) {
        console.error(`Error in ${name} listener:`, e);
      }
    });
  }

  /** A notification was stored for me. Also called by tests. */
  public emitNotificationCreated(event: NotificationDto) {
    this.emit(this.notificationListeners, event, "NotificationCreated");
  }

  public onNotificationCreated(listener: (event: NotificationDto) => void): () => void {
    this.notificationListeners.add(listener);
    return () => {
      this.notificationListeners.delete(listener);
    };
  }

  public emitMatchReady(event: CompetitionMatchReadyEvent) {
    this.emit(this.matchReadyListeners, event, "CompetitionMatchReady");
  }

  public emitMatchScheduled(event: CompetitionMatchScheduledEvent) {
    this.emit(this.matchScheduledListeners, event, "CompetitionMatchScheduled");
  }

  public emitMatchCheckIn(event: CompetitionMatchCheckInEvent) {
    this.emit(this.matchCheckInListeners, event, "CompetitionMatchCheckIn");
  }

  public emitMatchForfeited(event: CompetitionMatchForfeitedEvent) {
    this.emit(this.matchForfeitedListeners, event, "CompetitionMatchForfeited");
  }

  public emitMatchPresence(event: CompetitionMatchPresenceEvent) {
    this.emit(this.matchPresenceListeners, event, "CompetitionMatchPresence");
  }

  public emitMatchBothReady(event: CompetitionMatchBothReadyEvent) {
    this.emit(this.matchBothReadyListeners, event, "CompetitionMatchBothReady");
  }

  public emitMatchStatusChanged(event: CompetitionMatchStatusChangedEvent) {
    this.emit(this.matchStatusListeners, event, "CompetitionMatchStatusChanged");
  }

  public emitMatchTopicRevealed(event: MatchTopicRevealedEvent) {
    this.emit(this.topicRevealedListeners, event, "MatchTopicRevealed");
  }

  public onMatchTopicRevealed(listener: (event: MatchTopicRevealedEvent) => void): () => void {
    this.topicRevealedListeners.add(listener);
    return () => {
      this.topicRevealedListeners.delete(listener);
    };
  }

  public emitMatchTimingChanged(event: CompetitionMatchTimingChangedEvent) {
    this.emit(this.timingChangedListeners, event, "CompetitionMatchTimingChanged");
  }

  public onMatchTimingChanged(listener: (event: CompetitionMatchTimingChangedEvent) => void): () => void {
    this.timingChangedListeners.add(listener);
    return () => {
      this.timingChangedListeners.delete(listener);
    };
  }

  public onMatchStatusChanged(listener: (event: CompetitionMatchStatusChangedEvent) => void): () => void {
    this.matchStatusListeners.add(listener);
    return () => {
      this.matchStatusListeners.delete(listener);
    };
  }

  public onMatchPresence(listener: (event: CompetitionMatchPresenceEvent) => void): () => void {
    this.matchPresenceListeners.add(listener);
    return () => {
      this.matchPresenceListeners.delete(listener);
    };
  }

  public onMatchBothReady(listener: (event: CompetitionMatchBothReadyEvent) => void): () => void {
    this.matchBothReadyListeners.add(listener);
    return () => {
      this.matchBothReadyListeners.delete(listener);
    };
  }

  public onMatchCheckIn(listener: (event: CompetitionMatchCheckInEvent) => void): () => void {
    this.matchCheckInListeners.add(listener);
    return () => {
      this.matchCheckInListeners.delete(listener);
    };
  }

  public onMatchForfeited(listener: (event: CompetitionMatchForfeitedEvent) => void): () => void {
    this.matchForfeitedListeners.add(listener);
    return () => {
      this.matchForfeitedListeners.delete(listener);
    };
  }

  public onMatchReady(listener: (event: CompetitionMatchReadyEvent) => void): () => void {
    this.matchReadyListeners.add(listener);
    return () => {
      this.matchReadyListeners.delete(listener);
    };
  }

  public onMatchScheduled(listener: (event: CompetitionMatchScheduledEvent) => void): () => void {
    this.matchScheduledListeners.add(listener);
    return () => {
      this.matchScheduledListeners.delete(listener);
    };
  }

  public onCompetitionStarted(listener: CompetitionStartedListener): () => void {
    this.competitionStartedListeners.add(listener);
    return () => {
      this.competitionStartedListeners.delete(listener);
    };
  }

  public onEntitlementUpdated(listener: EntitlementListener): () => void {
    this.entitlementListeners.add(listener);
    return () => {
      this.entitlementListeners.delete(listener);
    };
  }

  public emitChallengeUpdated(event: ChallengeUpdatedEvent) {
    this.emit(this.challengeUpdatedListeners, event, "ChallengeUpdated");
  }

  public onChallengeUpdated(listener: (event: ChallengeUpdatedEvent) => void): () => void {
    this.challengeUpdatedListeners.add(listener);
    return () => {
      this.challengeUpdatedListeners.delete(listener);
    };
  }

  public onReconnect(listener: ReconnectListener): () => void {
    this.reconnectListeners.add(listener);
    return () => {
      this.reconnectListeners.delete(listener);
    };
  }
}

export const creditHub = new CreditHubService();
