import * as signalR from "@microsoft/signalr";
import { getToken } from "../utils/token";
import { resolveHubUrl } from "../utils/apiOrigin";
import type { DebateIntegrityEventDto, RoundStartedEvent } from "../types/debate.types";

export interface UserJoinedEvent {
  sessionId: number;
  userId: number;
  fullName: string;
  connectionId?: string;
  joinedAt?: string;
  side?: string;
}

export interface UserLeftEvent {
  sessionId: number;
  userId: number;
  fullName: string;
  timestamp?: string;
}

export interface ParticipantKickedEvent {
  sessionId: number;
  targetUserId: number;
  targetFullName: string;
  hostUserId: number;
  hostFullName: string;
  reason: string;
  timestamp?: string;
}

export interface SpeakingStatusEvent {
  sessionId: number;
  userId: number;
  fullName: string;
  isSpeaking: boolean;
}

export interface TypingStatusEvent {
  sessionId: number;
  userId: number;
  fullName: string;
  isTyping: boolean;
}

export interface PublicRoomsChangedEvent {
  sessionId: number;
  action: string;
  timestamp?: string;
}

export interface LiveTranscriptEvent {
  sessionId: number;
  userId: number | null;
  fullName: string;
  text: string;
  isFinal: boolean;
  speechFinal: boolean;
  sequence: number;
  timestamp?: string;
}

export interface ArgumentSubmittedEvent {
  sessionId: number;
  argument: {
    argumentId: number;
    roundNumber: number;
    side: string;
    userId: number | null;
    speakerName: string;
    isAI: boolean;
    content: string;
    wordCount?: number;
    durationSeconds?: number;
    submittedAt: string;
  };
  turn?: {
    turnId: number;
    turnIndex?: number;
    turnOrder: number;
    side: string | number;
    stage: string | number;
    timeLimitSeconds: number;
    status: number;
    startedAt?: string;
  };
  timestamp?: string;
}

export interface SessionStatusEvent {
  sessionId: number;
  status: string;
  reason?: string;
  timestamp?: string;
}

export type TeamCallSignalType = "offer" | "answer" | "ice" | "hangup";

/** A signal of the teammate voice call (only the teammate receives it). */
export interface TeamCallSignalEvent {
  sessionId: number;
  fromUserId: number;
  fromName?: string;
  type: TeamCallSignalType;
  payload: string;
  timestamp?: string;
}

/** The server closed the call: the preparation minute is over. */
export interface TeamCallEndedEvent {
  sessionId: number;
  roundNumber?: number;
  endedAt?: string;
}

/** Answer of the TeamCallSignal hub method. `code`: NO_TEAMMATE, TEAM_CALL_CLOSED, NOT_PARTICIPANT, ... */
export interface TeamCallSignalResult {
  ok: boolean;
  code: string | null;
}

export interface PreparationReadyEvent {
  sessionId: number;
  roundNumber: number;
  readyUserIds: number[];
  readyCount: number;
  totalCount: number;
}

export interface PreparationReadyResult {
  ok: boolean;
  readyCount?: number;
  totalCount?: number;
  allReady?: boolean;
  code?: string | null;
}

export type { RoundStartedEvent } from "../types/debate.types";

export type RoomVideoSignalType = "request" | "offer" | "answer" | "ice" | "hangup";

/** A room video signal (one-way camera from a debater to one viewer). */
export interface RoomVideoSignalEvent {
  sessionId: number;
  fromUserId: number;
  fromName?: string;
  fromIsDebater?: boolean;
  type: RoomVideoSignalType;
  payload: string;
}

/** Answer of the RoomVideoSignal hub method. `code`: NOT_PARTICIPANT (not in the room yet), SEND_FAILED, ... */
export interface RoomVideoSignalResult {
  ok: boolean;
  code: string | null;
}

export interface MicStatusEvent {
  sessionId: number;
  userId: number | null;
  fullName: string;
  isMicOn: boolean;
}

export interface TeamMicHandedOffEvent {
  sessionId: number;
  roundNumber: number;
  side: string;
  fromUserId: number;
  fromName: string;
  toUserId: number;
  toName: string;
}

export interface PassMicResult {
  ok: boolean;
  message?: string;
  roundNumber?: number;
  toUserId?: number;
  toName?: string;
}

export interface TeamRound3VoteUpdatedEvent {
  sessionId: number;
  side: string;
  votes: Record<string, number>;
  selectedSpeakerUserId?: number | null;
  selectedSpeakerName?: string | null;
  wasRandom?: boolean;
}

export interface VoteRound3SpeakerResult {
  ok: boolean;
  message?: string;
  votes?: Record<string, number>;
  selectedSpeakerUserId?: number | null;
  selectedSpeakerName?: string | null;
  wasRandom?: boolean;
}

export interface PlayerConnectionEvent {
  debateSessionId: number;
  userId?: number | null;
  playerName?: string;
  avatarUrl?: string | null;
  teamSide?: "PRO" | "CON" | string;
  connectionStatus?: "Connected" | "Disconnected" | "LeftMatch" | "Reconnecting" | string;
  disconnectReason?: "None" | "VoluntaryLeave" | "UnexpectedDisconnect" | string;
  serverTimeUtc?: string;
  deadlineUtc?: string | null;
  matchStatus?: string;
  abandonmentType?: "None" | "OnePlayerAbsent" | "WholeTeamAbsent" | "BothSidesAbsent" | string;
  abandonmentTargetSide?: "PRO" | "CON" | string | null;
  isPaused?: boolean;
  pausedAtUtc?: string | null;
  message?: string;
}

export interface RoomHostChangedEvent {
  debateSessionId: number;
  previousHostUserId: number;
  newHostUserId: number;
  newHostName: string;
  serverTimeUtc?: string;
}

export interface MatchOutcomeRealtimeEvent {
  debateSessionId: number;
  matchStatus: string;
  completionReason: string;
  abandonmentType?: string;
  forfeitingSide?: "PRO" | "CON" | string;
  winnerSide?: "PRO" | "CON" | string | null;
  serverTimeUtc?: string;
  reason?: string;
}

export interface DebateHubCallbacks {
  onUserJoined?: (data: UserJoinedEvent) => void;
  onUserLeft?: (data: UserLeftEvent) => void;
  onParticipantKicked?: (data: ParticipantKickedEvent) => void;
  onPlayerDisconnected?: (data: PlayerConnectionEvent) => void;
  onPlayerReconnected?: (data: PlayerConnectionEvent) => void;
  onPlayerLeft?: (data: PlayerConnectionEvent) => void;
  onRoomHostChanged?: (data: RoomHostChangedEvent) => void;
  onAbandonmentCountdownUpdated?: (data: PlayerConnectionEvent) => void;
  onMatchPaused?: (data: PlayerConnectionEvent) => void;
  onMatchResumed?: (data: PlayerConnectionEvent) => void;
  onMatchForfeited?: (data: MatchOutcomeRealtimeEvent) => void;
  onMatchCancelled?: (data: MatchOutcomeRealtimeEvent) => void;
  onSpeakingStatusChanged?: (data: SpeakingStatusEvent) => void;
  onMicStatusChanged?: (data: MicStatusEvent) => void;
  onTeamMicHandedOff?: (data: TeamMicHandedOffEvent) => void;
  onTeamRound3VoteUpdated?: (data: TeamRound3VoteUpdatedEvent) => void;
  onTypingStatusChanged?: (data: TypingStatusEvent) => void;
  onLiveTranscriptUpdated?: (data: LiveTranscriptEvent) => void;
  onArgumentSubmitted?: (data: ArgumentSubmittedEvent) => void;
  onSessionStarted?: (data: unknown) => void;
  onRoundStarted?: (data: RoundStartedEvent) => void;
  onSessionStatusChanged?: (data: SessionStatusEvent) => void;
  /** JoinRoom was refused (e.g. HubException "Trận đấu đã kết thúc..." for a finished competition match). */
  onJoinFailed?: (error: unknown) => void;
  onTeamCallSignal?: (data: TeamCallSignalEvent) => void;
  onTeamCallEnded?: (data: TeamCallEndedEvent) => void;
  onRoomVideoSignal?: (data: RoomVideoSignalEvent) => void;
  onPreparationReadyUpdated?: (data: PreparationReadyEvent) => void;
  onIntegrityEventRecorded?: (data: DebateIntegrityEventDto) => void;
  onReconnecting?: () => void;
  onReconnected?: () => void;
  onDisconnected?: () => void;
}

/** The text of a hub error, for the console (never the raw object). */
const hubErrorText = (error: unknown): string =>
  error instanceof Error ? error.message : typeof error === "string" ? error : "unknown error";

export class DebateHubService {
  private connection: signalR.HubConnection | null = null;
  private currentSessionId: number | null = null;
  private callbacks: DebateHubCallbacks = {};
  private startPromise: Promise<void> | null = null;
  private disconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private opQueue: Promise<void> = Promise.resolve();
  private connectGeneration = 0;
  private publicLobbyConn: signalR.HubConnection | null = null;
  private publicLobbyGen = 0;

  public connect(sessionId: number, callbacks: DebateHubCallbacks): Promise<void> {
    if (this.disconnectTimer !== null) {
      clearTimeout(this.disconnectTimer);
      this.disconnectTimer = null;
    }

    this.callbacks = callbacks;

    // Fast path for React StrictMode remount on the same session: reuse the active/negotiating connection
    if (
      this.connection &&
      this.currentSessionId === sessionId &&
      this.connection.state !== signalR.HubConnectionState.Disconnected
    ) {
      return this.opQueue;
    }

    const gen = ++this.connectGeneration;
    this.opQueue = this.opQueue
      .catch(() => {})
      .then(() => this.connectInternal(sessionId, callbacks, gen));
    return this.opQueue;
  }

  private async connectInternal(
    sessionId: number,
    callbacks: DebateHubCallbacks,
    gen: number
  ): Promise<void> {
    if (gen !== this.connectGeneration) return;

    this.callbacks = callbacks;

    if (
      this.connection &&
      this.currentSessionId === sessionId &&
      this.connection.state !== signalR.HubConnectionState.Disconnected
    ) {
      return;
    }

    if (this.connection) {
      await this.stopInternal();
      if (gen !== this.connectGeneration) return;
    }

    this.currentSessionId = sessionId;
    const hubUrl = resolveHubUrl("/hubs/debate");

    const conn = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl, {
        accessTokenFactory: () => getToken() || "",
        transport: signalR.HttpTransportType.WebSockets | signalR.HttpTransportType.LongPolling,
      })
      .withAutomaticReconnect([0, 1000, 3000, 5000, 10000])
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    this.connection = conn;
    this.registerEvents(conn);

    conn.onreconnecting(() => {
      if (this.connection === conn) {
        this.callbacks.onReconnecting?.();
      }
    });

    conn.onreconnected(async () => {
      if (this.connection === conn && this.currentSessionId) {
        try {
          await conn.invoke("JoinRoom", this.currentSessionId);
        } catch (e) {
          // Refused (e.g. "Bạn không có quyền xem trận đấu này."): the room decides what to show; only the text is logged
          console.warn("Failed to rejoin debate room on reconnect:", hubErrorText(e));
          this.callbacks.onJoinFailed?.(e);
        }
        this.callbacks.onReconnected?.();
      }
    });

    conn.onclose(() => {
      if (this.connection === conn) {
        this.callbacks.onDisconnected?.();
      }
    });

    const startOp = conn.start();
    this.startPromise = startOp;
    try {
      await startOp;
      if (this.connection === conn && conn.state === signalR.HubConnectionState.Connected) {
        try {
          await conn.invoke("JoinRoom", sessionId);
        } catch (joinErr: unknown) {
          // A refusal is not a connection failure: the room shows it, nothing falls back to polling
          console.warn("JoinRoom refused:", hubErrorText(joinErr));
          this.callbacks.onJoinFailed?.(joinErr);
          return;
        }
      }
    } catch (err: unknown) {
      console.warn("SignalR connection failed, falling back to REST/polling:", err);
    } finally {
      if (this.startPromise === startOp) {
        this.startPromise = null;
      }
    }
  }

  public async sendSpeakingStatus(isSpeaking: boolean): Promise<void> {
    if (this.connection && this.connection.state === signalR.HubConnectionState.Connected && this.currentSessionId) {
      try {
        await this.connection.invoke("SendSpeakingStatus", this.currentSessionId, isSpeaking);
      } catch (err) {
        console.warn("Failed to send speaking status via SignalR", err);
      }
    }
  }

  public async sendMicStatus(isMicOn: boolean): Promise<void> {
    if (this.connection && this.connection.state === signalR.HubConnectionState.Connected && this.currentSessionId) {
      try {
        await this.connection.invoke("SendMicStatus", this.currentSessionId, isMicOn);
      } catch (err) {
        console.warn("Failed to send mic status via SignalR", err);
      }
    }
  }

  public async passMicToTeammate(): Promise<PassMicResult> {
    if (this.connection && this.connection.state === signalR.HubConnectionState.Connected && this.currentSessionId) {
      try {
        return await this.connection.invoke<PassMicResult>("PassMicToTeammate", this.currentSessionId);
      } catch (err) {
        return { ok: false, message: hubErrorText(err) };
      }
    }
    return { ok: false, message: "Chưa kết nối tới phòng tranh biện." };
  }

  public async voteRound3Speaker(candidateUserId: number): Promise<VoteRound3SpeakerResult> {
    if (this.connection && this.connection.state === signalR.HubConnectionState.Connected && this.currentSessionId) {
      try {
        return await this.connection.invoke<VoteRound3SpeakerResult>(
          "VoteRound3Speaker",
          this.currentSessionId,
          candidateUserId
        );
      } catch (err) {
        return { ok: false, message: hubErrorText(err) };
      }
    }
    return { ok: false, message: "Chưa kết nối tới phòng tranh biện." };
  }

  public async sendTypingStatus(isTyping: boolean): Promise<void> {
    if (this.connection && this.connection.state === signalR.HubConnectionState.Connected && this.currentSessionId) {
      try {
        await this.connection.invoke("SendTypingStatus", this.currentSessionId, isTyping);
      } catch (err) {
        console.warn("Failed to send typing status via SignalR", err);
      }
    }
  }

  /** Sends a signal of the teammate call; never throws (a lost connection answers `SEND_FAILED`). */
  public async sendTeamCallSignal(type: TeamCallSignalType, payload: string): Promise<TeamCallSignalResult> {
    if (!this.connection || this.connection.state !== signalR.HubConnectionState.Connected || !this.currentSessionId) {
      return { ok: false, code: "SEND_FAILED" };
    }
    try {
      const result = await this.connection.invoke<TeamCallSignalResult | undefined>(
        "TeamCallSignal",
        this.currentSessionId,
        type,
        payload
      );
      return result ?? { ok: true, code: null };
    } catch (err) {
      console.warn("Failed to send a team call signal via SignalR", err);
      return { ok: false, code: "SEND_FAILED" };
    }
  }

  /** Sends a room video signal to one user; never throws (a lost connection answers `SEND_FAILED`). */
  public async sendRoomVideoSignal(
    toUserId: number,
    type: RoomVideoSignalType,
    payload: string
  ): Promise<RoomVideoSignalResult> {
    if (!this.connection || this.connection.state !== signalR.HubConnectionState.Connected || !this.currentSessionId) {
      return { ok: false, code: "SEND_FAILED" };
    }
    try {
      const result = await this.connection.invoke<RoomVideoSignalResult | undefined>(
        "RoomVideoSignal",
        this.currentSessionId,
        toUserId,
        type,
        payload
      );
      return result ?? { ok: true, code: null };
    } catch (err) {
      console.warn("Failed to send a room video signal via SignalR", err);
      return { ok: false, code: "SEND_FAILED" };
    }
  }

  /** Marks this debater as ready during P2P preparation; when all human debaters are ready, the round starts immediately. */
  public async markPreparationReady(): Promise<PreparationReadyResult> {
    if (!this.connection || this.connection.state !== signalR.HubConnectionState.Connected || !this.currentSessionId) {
      return { ok: false, code: "SEND_FAILED" };
    }
    try {
      const result = await this.connection.invoke<PreparationReadyResult | undefined>(
        "MarkPreparationReady",
        this.currentSessionId
      );
      return result ?? { ok: true };
    } catch (err) {
      console.warn("Failed to mark preparation ready via SignalR", err);
      return { ok: false, code: "SEND_FAILED" };
    }
  }

  public async sendLiveTranscript(
    text: string,
    isFinal: boolean,
    speechFinal = false,
    sequence = 0
  ): Promise<void> {
    if (this.connection && this.connection.state === signalR.HubConnectionState.Connected && this.currentSessionId) {
      try {
        await this.connection.invoke(
          "SendLiveTranscript",
          this.currentSessionId,
          text,
          isFinal,
          speechFinal,
          sequence
        );
      } catch (err) {
        console.warn("Failed to send live transcript via SignalR", err);
      }
    }
  }

  public disconnect(options?: { leaveRoom?: boolean }): Promise<void> {
    if (this.disconnectTimer !== null) {
      clearTimeout(this.disconnectTimer);
    }

    const shouldInvokeLeaveRoom = options?.leaveRoom === true;
    return new Promise<void>((resolve) => {
      this.disconnectTimer = setTimeout(() => {
        this.disconnectTimer = null;
        this.connectGeneration++;
        this.opQueue = this.opQueue
          .catch(() => {})
          .then(() => this.stopInternal(shouldInvokeLeaveRoom))
          .finally(resolve);
      }, 150);
    });
  }

  private async stopInternal(shouldInvokeLeaveRoom = false): Promise<void> {
    if (this.startPromise) {
      try {
        await this.startPromise;
      } catch {
        // Wait for negotiation to settle before stopping so SignalR never aborts mid-negotiation
      }
    }

    const conn = this.connection;
    const sessionId = this.currentSessionId;
    this.connection = null;
    this.currentSessionId = null;

    if (conn) {
      try {
        if (shouldInvokeLeaveRoom && sessionId && conn.state === signalR.HubConnectionState.Connected) {
          await conn.invoke("LeaveRoom", sessionId);
        }
        if (conn.state !== signalR.HubConnectionState.Disconnected) {
          await conn.stop();
        }
      } catch (e) {
        console.warn("Error while disconnecting SignalR:", e);
      }
    }
  }

  private registerEvents(conn: signalR.HubConnection): void {
    conn.on("UserJoinedRoom", (data: UserJoinedEvent) => {
      this.callbacks.onUserJoined?.(data);
    });

    conn.on("ParticipantJoined", (data: UserJoinedEvent) => {
      this.callbacks.onUserJoined?.(data);
    });

    conn.on("UserLeftRoom", (data: UserLeftEvent) => {
      this.callbacks.onUserLeft?.(data);
    });

    conn.on("ParticipantLeft", (data: UserLeftEvent) => {
      this.callbacks.onUserLeft?.(data);
    });

    conn.on("ParticipantKicked", (data: ParticipantKickedEvent) => {
      this.callbacks.onParticipantKicked?.(data);
    });

    conn.on("UserSpeakingStatusChanged", (data: SpeakingStatusEvent) => {
      this.callbacks.onSpeakingStatusChanged?.(data);
    });

    conn.on("UserMicStatusChanged", (data: MicStatusEvent) => {
      this.callbacks.onMicStatusChanged?.(data);
    });

    conn.on("TeamMicHandedOff", (data: TeamMicHandedOffEvent) => {
      this.callbacks.onTeamMicHandedOff?.(data);
    });

    conn.on("TeamRound3VoteUpdated", (data: TeamRound3VoteUpdatedEvent) => {
      this.callbacks.onTeamRound3VoteUpdated?.(data);
    });

    conn.on("UserTypingStatusChanged", (data: TypingStatusEvent) => {
      this.callbacks.onTypingStatusChanged?.(data);
    });

    conn.on("LiveTranscriptUpdated", (data: LiveTranscriptEvent) => {
      this.callbacks.onLiveTranscriptUpdated?.(data);
    });

    conn.on("ArgumentSubmitted", (data: ArgumentSubmittedEvent) => {
      this.callbacks.onArgumentSubmitted?.(data);
    });

    conn.on("SessionStarted", (data: unknown) => {
      this.callbacks.onSessionStarted?.(data);
    });

    conn.on("RoundStarted", (data: RoundStartedEvent) => {
      this.callbacks.onRoundStarted?.(data);
    });

    conn.on("SessionStatusChanged", (data: SessionStatusEvent) => {
      this.callbacks.onSessionStatusChanged?.(data);
    });

    conn.on("PlayerDisconnected", (data: PlayerConnectionEvent) => {
      this.callbacks.onPlayerDisconnected?.(data);
    });

    conn.on("PlayerReconnected", (data: PlayerConnectionEvent) => {
      this.callbacks.onPlayerReconnected?.(data);
    });

    conn.on("PlayerLeft", (data: PlayerConnectionEvent) => {
      this.callbacks.onPlayerLeft?.(data);
    });

    conn.on("RoomHostChanged", (data: RoomHostChangedEvent) => {
      this.callbacks.onRoomHostChanged?.(data);
    });

    conn.on("AbandonmentCountdownUpdated", (data: PlayerConnectionEvent) => {
      this.callbacks.onAbandonmentCountdownUpdated?.(data);
    });

    conn.on("MatchPaused", (data: PlayerConnectionEvent) => {
      this.callbacks.onMatchPaused?.(data);
    });

    conn.on("MatchResumed", (data: PlayerConnectionEvent) => {
      this.callbacks.onMatchResumed?.(data);
    });

    conn.on("MatchForfeited", (data: MatchOutcomeRealtimeEvent) => {
      this.callbacks.onMatchForfeited?.(data);
    });

    conn.on("MatchCancelled", (data: MatchOutcomeRealtimeEvent) => {
      this.callbacks.onMatchCancelled?.(data);
    });

    conn.on("TeamCallSignal", (data: TeamCallSignalEvent) => {
      this.callbacks.onTeamCallSignal?.(data);
    });

    conn.on("TeamCallEnded", (data: TeamCallEndedEvent) => {
      this.callbacks.onTeamCallEnded?.(data);
    });

    conn.on("RoomVideoSignal", (data: RoomVideoSignalEvent) => {
      this.callbacks.onRoomVideoSignal?.(data);
    });

    conn.on("PreparationReadyUpdated", (data: PreparationReadyEvent) => {
      this.callbacks.onPreparationReadyUpdated?.(data);
    });

    conn.on("IntegrityEventRecorded", (data: DebateIntegrityEventDto) => {
      this.callbacks.onIntegrityEventRecorded?.(data);
    });
    conn.on("ChallengeUpdated", () => {});

    const onBalanceUpdate = (data: unknown) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("wallet_updated", { detail: data }));
      }
    };
    conn.on("CreditBalanceUpdated", onBalanceUpdate);

    const onTxCreated = (data: unknown) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("wallet_tx_created", { detail: data }));
      }
    };
    conn.on("CreditTransactionCreated", onTxCreated);

    const onEntitlementUpdated = (data: unknown) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("entitlements_updated", { detail: data }));
      }
    };
    conn.on("EntitlementUpdated", onEntitlementUpdated);
  }

  public async connectPublicRoomsLobby(
    onChanged: (data: PublicRoomsChangedEvent) => void,
    onConnectedChange?: (connected: boolean) => void
  ): Promise<void> {
    const gen = ++this.publicLobbyGen;
    await this.disconnectPublicRoomsLobbyInternal();
    if (gen !== this.publicLobbyGen) return;

    const hubUrl = resolveHubUrl("/hubs/debate");
    const conn = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl, {
        accessTokenFactory: () => getToken() || "",
      })
      .withAutomaticReconnect([0, 2000, 5000, 10000])
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    conn.on("PublicRoomsChanged", (data: PublicRoomsChangedEvent) => {
      onChanged(data);
    });

    // User-scoped entitlement/wallet events are also broadcast to every /hubs/debate connection of this user
    conn.on("EntitlementUpdated", (data: unknown) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("entitlements_updated", { detail: data }));
      }
    });
    conn.on("CreditBalanceUpdated", (data: unknown) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("wallet_updated", { detail: data }));
      }
    });
    conn.on("CreditTransactionCreated", (data: unknown) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("wallet_tx_created", { detail: data }));
      }
    });
    conn.on("IntegrityEventRecorded", () => {});
    conn.on("ChallengeUpdated", () => {});

    conn.onreconnecting(() => {
      if (this.publicLobbyConn === conn) onConnectedChange?.(false);
    });

    conn.onreconnected(async () => {
      if (this.publicLobbyConn === conn) {
        try {
          await conn.invoke("JoinPublicRoomsLobby");
          onConnectedChange?.(true);
        } catch (err) {
          console.warn("Failed to rejoin PublicRoomsLobby after reconnect:", err);
        }
      }
    });

    conn.onclose(() => {
      if (this.publicLobbyConn === conn) onConnectedChange?.(false);
    });

    this.publicLobbyConn = conn;
    try {
      await conn.start();
      if (gen !== this.publicLobbyGen || this.publicLobbyConn !== conn) {
        await conn.stop().catch(() => {});
        return;
      }
      await conn.invoke("JoinPublicRoomsLobby");
      onConnectedChange?.(true);
    } catch (err) {
      console.warn("PublicRoomsLobby SignalR connection failed, falling back to polling:", err);
      onConnectedChange?.(false);
    }
  }

  public disconnectPublicRoomsLobby(): void {
    this.publicLobbyGen++;
    void this.disconnectPublicRoomsLobbyInternal();
  }

  private async disconnectPublicRoomsLobbyInternal(): Promise<void> {
    const conn = this.publicLobbyConn;
    this.publicLobbyConn = null;
    if (!conn) return;
    try {
      if (conn.state === signalR.HubConnectionState.Connected) {
        await conn.invoke("LeavePublicRoomsLobby").catch(() => {});
      }
      if (conn.state !== signalR.HubConnectionState.Disconnected) {
        await conn.stop();
      }
    } catch {
      // ignore disconnect errors
    }
  }
}

export const debateHubService = new DebateHubService();

