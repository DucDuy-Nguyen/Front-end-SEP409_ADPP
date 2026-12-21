import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { UserCodeTag } from "../../../components/common/UserCode";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { matchesTabPath } from "../../../constants/matchesRoutes";
import {
  AlertCircle,
  Shield,
  Flame,
  Swords,
  RefreshCw,
  Copy,
  Check,
  X,
  Loader2,
  ArrowRight,
  Volume2,
  VolumeX,
  ShieldAlert,
  UserX,
  Globe,
  Lock,
  LogOut,
} from "lucide-react";
import paymentApi from "../../../api/paymentApi";
import {
  extractSuggestedEvidence,
  formatAiHintContent,
  type SuggestedEvidenceItem,
} from "../../../utils/aiHintFormatter";
import { extractPriorityFocus, type PriorityFocus } from "../../../utils/priorityCoaching";
import { useCredit } from "../../../hooks/useCredit";
import OutOfPassesDialog from "../../../components/debate/OutOfPassesDialog";
import { getInsufficientPasses, type InsufficientPassesInfo } from "../../../utils/debatePasses";
import {
  joinTranscriptSegments,
  mergeMultimodalSegments,
  resolveAnalyzeTurnTimeoutMs,
  type RecordedTurnSegment,
} from "../../../utils/voiceRecordingSegments";
import {
  CameraIntegrityTracker,
  saveCameraIntegritySummary,
  type CameraIntegritySnapshot,
} from "../../../utils/cameraIntegrityMonitor";
import { IntegrityEventSynchronizer } from "../../../utils/integrityEventSync";
import IntegrityReviewPanel from "../../../components/debate/integrity/IntegrityReviewPanel";
import type { DebateIntegrityEventDto } from "../../../types/debate.types";
import DebateHeader from "../../../components/debate/DebateHeader";
import DebateChat from "../../../components/debate/DebateChat";
import DebateComposer from "../../../components/debate/DebateComposer";
import TeamTurnBoard from "../../../components/debate/room/TeamTurnBoard";
import AiCameraPanel, { type VoiceRecordingState } from "../../../components/debate/room/AiCameraPanel";
import P2pCameraPanel, { type P2pPeerInfo } from "../../../components/debate/room/P2pCameraPanel";
import type { P2pVideoCallState } from "../../../services/p2pVideoCall";
import DebateSidebar from "../../../components/debate/DebateSidebar";
import { clearEvidenceSuggestionsCache } from "../../../components/evidence/EvidenceSuggestionsPanel";
import { CoachingAdvice, type FreeHintState } from "../../../components/debate/AICoachingPanel";
import { AI_HINT_IN_PROGRESS_MAX_RETRIES, AI_HINT_RETRY_MS, getAiHintErrorCode } from "../../../utils/aiHintErrors";
import LeaveDebateConfirmModal from "../../../components/debate/LeaveDebateConfirmModal";
import { aiApi, debateApi } from "../../../api";
import { AI_MULTIMODAL_BASE_URL, isAiTurnStreamEnabled } from "../../../api/aiApi";
import {
  AudioSentenceSpeaker,
  fetchServerVoices,
  getSpeechSynthesis,
  isMobileBrowser,
  isMobileSpeechAudioUnlocked,
  loadVietnameseVoice,
  makeServerAudioFetcher,
  pickServerVoice,
  clampReadRate,
  READ_RATE_CHOICES,
  readStoredReadAloud,
  readStoredReadRate,
  readStoredVoice,
  SentenceQueue,
  SentenceSpeaker,
  storeReadAloud,
  storeReadRate,
  type ServerVoiceOption,
  unlockMobileSpeechAudio,
  voiceOptionLabel,
} from "../../../services/speechOut";
import { debateHubService, type TeamCallEndedEvent, type TeamCallSignalEvent } from "../../../services/debateHub";
import type { RoundStartedEvent } from "../../../types/debate.types";
import PreparationPanel from "../../../components/debate/room/PreparationPanel";
import Round3VotePopup from "../../../components/debate/room/Round3VotePopup";
import AbandonmentStatusBanner from "../../../components/debate/room/AbandonmentStatusBanner";
import RoomLoadingPanel from "../../../components/debate/room/RoomLoadingPanel";
import { useSharedDeviceStream } from "./useSharedDeviceStream";
import { isTeamDebateSession, roomSeatCount } from "../../../utils/debateRoomMode";
import RoundStatusBar from "../../../components/debate/room/RoundStatusBar";
import CompetitionReadyPanel from "../../../components/competition/room/CompetitionReadyPanel";
import {
  HiddenTopicNotice,
  PREP_FINAL_SECONDS,
  PrepStartingBanner,
  TopicRevealCard,
} from "../../../components/competition/room/TopicReveal";
import RoomVideoGrid, { type RoomVideoTile } from "../../../components/debate/room/RoomVideoGrid";
import { useRoomVideo } from "../../../hooks/useRoomVideo";
import type { CompetitionMatchContext } from "../../../types";
import TeamCallPanel from "../../../components/debate/room/TeamCallPanel";
import DebateNotesPanel from "../../../components/debate/room/DebateNotesPanel";
import TaskGuidePanel from "../../../components/debate/room/TaskGuidePanel";
import MatchBriefing from "../../../components/debate/room/MatchBriefing";
import { hasSeenMatchBriefing, markMatchBriefingSeen } from "../../../utils/matchBriefing";
import { useDebateNotes } from "../../../hooks/useDebateNotes";
import { useTeamCall } from "./useTeamCall";
import {
  DEFAULT_TOTAL_ROUNDS,
  hasShownRoundBanner,
  markRoundBannerShown,
  roundLabelOf,
  secondsUntilServerTime,
  serverClockOffsetMs,
  serverTimeToLocalMs,
} from "../../../utils/debatePreparation";
import {
  createPcm16WorkletNode,
  downsampleFloat32ToInt16Pcm,
  pickSupportedAudioMimeType,
  RealtimeSttClient,
  RealtimeSttStatus,
  resolveTurnSpeechInput,
} from "../../../services/realtimeStt";
import { useAuth } from "../../../hooks/useAuth";
import { isSameUserId } from "../../../utils/debateSpeaker";
import {
  useDebateNavigationGuard,
  saveActiveDebateSession,
  clearActiveDebateSession,
} from "../../../hooks/useDebateNavigationGuard";
import {
  AI_HINT_STORAGE_PREFIX,
  COMPLETED_STORAGE_PREFIX,
  CURRENT_ROUND_PREFIX,
  DEADLINE_STORAGE_PREFIX,
  DIFFICULTY_STORAGE_PREFIX,
  DRAFT_ARGUMENT_PREFIX,
  EXPIRED_STORAGE_PREFIX,
  MESSAGES_STORAGE_PREFIX,
  TIMED_OUT_ROUNDS_PREFIX,
  clearDebateRoomStorage,
  isDebateLeaveEnabled,
  leaveDebateRoom,
} from "../../../utils/debateLeave";
import {
  CaseFileResponse,
  ArgumentEvaluationResult,
  BackendDebateSide,
  BackendDifficulty,
  DebateRoundType,
  DebateSessionResponse,
  SideSwapRequestResponse,
  DebateRoomMode,
  DebateRoleInRoom,
  DebateTeamGroup,
  DeliveryAnalytics,
  EmotionSample,
  FrameAnalysisResult,
  MultimodalTurnResult,
} from "../../../types";
import type { CreateTurnRequest, TurnResponse } from "../../../types";
import { getErrorMessage } from "../../../utils/debateScoring";
import { parseApiDate } from "../../../utils/formatDate";
import { OPPONENT_PREPARING_TEXT } from "../../../components/debate/room/RoundStatusBar";
import { recordAiArgument } from "../../../utils/recordAiArgument";
import {
  getCompetitionMatchEnded,
  getDebateErrorMessage,
  getBackendErrorMessage,
  getNotParticipantHubMessage,
  getNotParticipantMessage,
  isCompetitionMatchEndedHubError,
  isPreparationInProgressError,
  PREPARATION_IN_PROGRESS_MESSAGE,
  type CompetitionMatchEndedInfo,
} from "../../../utils/debateErrors";
import CompetitionMatchEnded, { MY_COMPETITIONS_PATH } from "../../../components/competition/common/CompetitionMatchEnded";
import AccessDeniedScreen from "../../../components/debate/AccessDeniedScreen";
import { useMyMatchEvents } from "../../../hooks/useCompetitionStarted";
import AppToast from "../../../components/common/AppToast";
import {
  TurnRecorder,
  findMyLatestArgumentId,
  uploadTurnRecording,
  type FinishedRecording,
} from "../../../services/turnRecording";
import {
  getAiTurnsAfterLearnerTurn,
  getAiTurnsFromBackendState,
  getLearnerTurnsBeforeAiTurn,
  getTurnEntry,
  getTurnIndex,
  readBackendTurnState,
  toOpponentTurnIndex,
} from "../../../utils/turnOrder";
import {
  buildBackendOpponentSessionId,
  getLocalOpponentSessionId,
  getOpponentErrorMessage,
  isLearnerSpeechMismatch,
  opponentTurnErrorMessage,
  isPlanningConflict,
  isSessionDataConflict,
  normalizeMotion,
  retryWhilePlanning,
  waitUntilOpponentReady,
  parseDifficulty,
} from "../../../utils/opponentReadiness";

/** The AI turn a reader speaks: `turn` is the marker object of that request, `stage` 1-3 (opening, rebuttal, closing). */
interface ReaderMeta {
  turn: object;
  turnIndex: number | null;
  stage: number;
}

const READ_PROGRESS_DONE = -1;
/** What requestOpponentTurn returns: the turn, and the marker of the live text it left on screen (see clearLive). */
type OpponentTurnResult = TurnResponse & { liveTurn?: object | null };

const STAGE_NAMES = ["", "Mở đầu", "Phản biện", "Kết luận"];

/** One AI turn of a chain that follows a learner turn (see getAiTurnsAfterLearnerTurn). */
interface AiTurnContext {
  /** Round of the learner turn that triggered the chain; the debate advances from it when the chain ends. */
  learnerRound: number;
  /** Backend turnIndex (0-based) the AI speaks now. */
  aiTurnIndex: number;
  /** Fallback only (no Backend session): AI turns that follow back-to-back. Otherwise the Backend decides. */
  remainingAiTurns: number[];
  /**
   * The learner speech just submitted, set on the FIRST AI turn of the chain only (`turn_index` is the opponent
   * service's, 1-based). Its message may not be in the chat state yet; the other unheard turns are read from the chat.
   */
  learnerSpeech?: LearnerSpeech;
}

type LearnerSpeech = { turn_index: number; round_type: DebateRoundType; text: string; skipped?: boolean };

/** The notices that stand in for a learner turn nobody spoke: the AI is told the turn was skipped. */
const SKIPPED_TURN_TEXTS = new Set(["(Thí sinh chủ động bỏ lượt)", "(Thí sinh không đưa ra phát biểu - Hết thời gian)"]);

/**
 * `new_learner_speeches` of an AI turn: EVERY learner turn after the AI's previous turn, by turn_index. When the AI is
 * PRO, the learner's rebuttal (4) and closing (5) both precede the AI's closing (6); the rebuttal is read from the chat
 * (so it also works after a reload), the speech just submitted from `ctx`, with the text sent to the Backend.
 */
function buildNewLearnerSpeeches(
  ctx: AiTurnContext,
  aiSide: BackendDebateSide,
  chat: DebateRoomMessage[]
): LearnerSpeech[] {
  const speeches: LearnerSpeech[] = [];
  for (const turnIndex of getLearnerTurnsBeforeAiTurn(ctx.aiTurnIndex, aiSide)) {
    const opponentIndex = toOpponentTurnIndex(turnIndex);
    if (ctx.learnerSpeech?.turn_index === opponentIndex) {
      speeches.push(ctx.learnerSpeech);
      continue;
    }
    const { round, stage } = getTurnEntry(turnIndex);
    const message = [...chat].reverse().find((m) => m.speaker === "Debater" && m.roundNumber === round);
    if (!message?.content) continue;
    speeches.push({
      turn_index: opponentIndex,
      round_type: stage,
      text: message.content,
      ...(SKIPPED_TURN_TEXTS.has(message.content.trim()) ? { skipped: true } : {}),
    });
  }
  // The speech just submitted is always sent, even if the table does not list it
  if (ctx.learnerSpeech && !speeches.includes(ctx.learnerSpeech)) speeches.push(ctx.learnerSpeech);
  return speeches.sort((a, b) => a.turn_index - b.turn_index);
}

/** Everything needed to (re)run the evaluation of one submitted turn. */
/**
 * handleSendArgument options. A recording that just stopped sends its speech, analysis and length directly: the
 * matching state (argumentText, multimodalResult, recordedDurationSeconds) is set in the same tick and not read yet.
 */
interface SendArgumentOptions {
  auto?: boolean;
  fallbackText?: string;
  text?: string;
  multimodal?: MultimodalTurnResult | null;
  deliveryAnalyticsFallback?: DeliveryAnalytics | null;
  durationSeconds?: number;
}

interface TurnEvaluationContext {
  /** The learner message being evaluated (shows the small "grading this turn" indicator). */
  messageId?: string;
  stage: DebateRoundType;
  argumentText: string;
  opponentText: string | null;
  durationSeconds?: number;
  deliveryAnalytics?: DeliveryAnalytics | null;
  multimodalResult?: MultimodalTurnResult | null;
}

const TURN_EVALUATION_ERROR = "Chưa chấm được lượt phát biểu này. Vui lòng thử lại.";

const FINISH_EVALUATION_ERROR = "Chưa chấm được kết quả tranh biện. Vui lòng thử lại.";
const OPPONENT_SPEECH_MISMATCH_ERROR =
  "Đối thủ AI đã tạo lượt này từ một bài nói khác nên phiên này không thể tiếp tục. Thử lại sẽ không khắc phục được, vui lòng quay lại và tạo phiên tranh biện mới.";
const OPPONENT_SESSION_ID_ERROR =
  "Không thể khởi tạo Đối thủ AI vì máy chủ không trả về thời điểm tạo phiên tranh biện. Vui lòng liên hệ quản trị viên.";

export interface DebateRoomMessage {
  id: string;
  argumentId?: number;
  speaker: "Debater" | "AI";
  speakerName: string;
  side: "Ủng hộ" | "Phản đối" | "PRO" | "CON";
  stage: "Mở đầu" | "Phản biện" | "Kết luận";
  roundNumber: number;
  timestamp: string;
  content: string;
  isCurrentUser?: boolean;
  isAI?: boolean;
  /** The transcript's userId, or the account id on a speech this client just submitted. */
  speakerUserId?: string | number;
  wordCount?: number | null;
  durationSeconds?: number | null;
  deliveryAnalytics?: DeliveryAnalytics | null;
  /** The AI turn this message is (its Backend turn index): a retry or a second run of the same turn finds it again. */
  aiTurnIndex?: number;
  /** The AI wrote it and it is on screen, but the Backend has not recorded it yet. */
  pending?: boolean;
  /** Why it is not recorded yet (computed for the chat, never stored). */
  pendingLabel?: string;
}

const normalizeDeliveryAnalytics = (raw?: DeliveryAnalytics | null): DeliveryAnalytics | undefined => {
  if (!raw) return undefined;
  return {
    dominantEmotion: raw.dominantEmotion ?? raw.dominant_emotion ?? "neutral",
    eyeContactRate: raw.eyeContactRate ?? raw.eye_contact_rate ?? 0,
    composureScore: raw.composureScore ?? raw.composure_score ?? 0,
    confidenceScore: raw.confidenceScore ?? raw.confidence_score ?? 0,
    wpm: raw.wpm ?? 0,
    paceEvaluation: raw.paceEvaluation ?? raw.pace_evaluation ?? "",
    paceScore: raw.paceScore ?? raw.pace_score ?? 0,
    fillerCount: raw.fillerCount ?? raw.filler_count ?? 0,
    fluencyScore: raw.fluencyScore ?? raw.fluency_score ?? 100,
    overallDemeanorScore: raw.overallDemeanorScore ?? raw.overall_demeanor_score ?? 0,
    emotionBreakdown: raw.emotionBreakdown ?? raw.emotion_breakdown ?? {},
    dominant_emotion: raw.dominant_emotion ?? raw.dominantEmotion ?? "neutral",
    eye_contact_rate: raw.eye_contact_rate ?? raw.eyeContactRate ?? 0,
    composure_score: raw.composure_score ?? raw.composureScore ?? 0,
    confidence_score: raw.confidence_score ?? raw.confidenceScore ?? 0,
    pace_evaluation: raw.pace_evaluation ?? raw.paceEvaluation ?? "",
    pace_score: raw.pace_score ?? raw.paceScore ?? 0,
    filler_count: raw.filler_count ?? raw.fillerCount ?? 0,
    fluency_score: raw.fluency_score ?? raw.fluencyScore ?? 100,
    overall_demeanor_score: raw.overall_demeanor_score ?? raw.overallDemeanorScore ?? 0,
    emotion_breakdown: raw.emotion_breakdown ?? raw.emotionBreakdown ?? {},
  };
};

/**
 * Local fallback when /multimodal/analyze-turn times out or fails on a turn:
 * computes voice pace + facial composure/eye-contact from the captured emotion timeline
 * so the round is never dropped from the 3-round delivery summary.
 */
const buildFallbackDeliveryAnalytics = (
  speechText: string,
  durationSec: number,
  timeline: EmotionSample[],
  totalFrames: number
): DeliveryAnalytics => {
  const safeDuration = Math.max(1, durationSec);
  const words = speechText.trim() ? speechText.trim().split(/\s+/).length : 0;
  const wpm = Math.round((words / safeDuration) * 60);
  const paceEvaluation =
    wpm < 95 ? "Hơi chậm" : wpm > 175 ? "Hơi nhanh" : "Ổn định";
  const paceScore =
    wpm >= 110 && wpm <= 165 ? 88 : wpm >= 90 && wpm <= 185 ? 78 : 68;

  const detected = timeline.filter((f) => f.face_detected);
  const frameDenom = Math.max(totalFrames, timeline.length);
  const eyeContactRate =
    frameDenom > 0 ? Math.round((detected.length / frameDenom) * 100) : 0;

  const counts: Record<string, number> = {};
  for (const f of detected) {
    const key = (f.dominant || "neutral").toLowerCase();
    counts[key] = (counts[key] ?? 0) + 1;
  }
  let dominantEmotion = "neutral";
  let maxCount = 0;
  const emotionBreakdown: Record<string, number> = {};
  if (detected.length > 0) {
    for (const [k, c] of Object.entries(counts)) {
      emotionBreakdown[k] = Math.round((c / detected.length) * 100);
      if (c > maxCount) {
        maxCount = c;
        dominantEmotion = k;
      }
    }
  }
  const calmCount = (counts.neutral ?? 0) + (counts.happy ?? 0);
  const composureScore =
    detected.length > 0
      ? Math.min(100, Math.max(55, Math.round((calmCount / detected.length) * 100)))
      : 75;
  const fluencyScore = words >= 10 ? 80 : 70;
  const confidenceScore = Math.round((composureScore + paceScore) / 2);
  const overallDemeanorScore =
    frameDenom > 0
      ? Math.round(composureScore * 0.35 + eyeContactRate * 0.25 + paceScore * 0.2 + fluencyScore * 0.2)
      : Math.round(paceScore * 0.5 + fluencyScore * 0.5);

  return normalizeDeliveryAnalytics({
    dominantEmotion,
    eyeContactRate,
    composureScore,
    confidenceScore,
    wpm,
    paceEvaluation,
    paceScore,
    fillerCount: 0,
    fluencyScore,
    overallDemeanorScore,
    emotionBreakdown,
  })!;
};

const ROUND_1_DEFAULT_SECONDS = 135; // 02:15
const SUBSEQUENT_ROUND_SECONDS = 120; // 02:00

const readStoredNumber = (key: string): number | null => {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const writeStoredValue = (key: string, value: string) => {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage quota errors
  }
};

const removeStoredValue = (key: string) => {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
};

const sideLabelOf = (side: unknown): "PRO" | "CON" | null =>
  side === 1 || String(side) === "PRO" ? "PRO" : side === 2 || String(side) === "CON" ? "CON" : null;

export const COMPETITION_LEAVE_WARNING = "Rời trận lúc này bạn sẽ bị xử thua và không được đấu lại.";
export const COMPETITION_LEFT_MESSAGE = "Bạn đã rời trận đấu khi đang thi đấu nên bị xử thua.";
const COMPETITION_DISCONNECT_WARNING = "Trận đấu đang diễn ra. Mất kết nối quá 15 giây bạn sẽ bị xử thua.";
export const OPPONENT_LEFT_NOTICE = "Đối thủ đã rời trận, bạn thắng";
const TEAMMATE_LEFT_NOTICE = "Đội bạn đã rời trận và bị xử thua";

const DebateRoom: React.FC = () => {
  const { sessionId = "demo-session" } = useParams<{ sessionId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const roleParam = searchParams.get("role") || "PRO";
  const normalizedRole = roleParam.trim().toUpperCase();
  const motionParam = searchParams.get("motion") || "Mạng xã hội có gây hại nhiều hơn lợi ích?";
  const [motionText, setMotionText] = useState(motionParam);

  // URL values are only a fallback (local sessions, or before the Backend session has loaded):
  // re-entering a room without the query string (e.g. from the result page) must not change them.
  const urlSide: BackendDebateSide =
    normalizedRole === "CON" || normalizedRole === "PHẢN ĐỐI" || normalizedRole === "2"
      ? "con"
      : "pro";
  const urlDifficulty = parseDifficulty(searchParams.get("difficulty"));

  // Restore round & timeout state across page refreshes for the same sessionId
  const [currentRound, setCurrentRound] = useState<number>(() => {
    const saved = readStoredNumber(CURRENT_ROUND_PREFIX + sessionId);
    return saved && saved >= 1 && saved <= 3 ? saved : 1;
  });
  const [timedOutRounds, setTimedOutRounds] = useState<number[]>(() => {
    try {
      const raw = sessionStorage.getItem(TIMED_OUT_ROUNDS_PREFIX + sessionId);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [isDebateCompleted, setIsDebateCompleted] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(COMPLETED_STORAGE_PREFIX + sessionId) === "1";
    } catch {
      return false;
    }
  });

  const [messages, setMessages] = useState<DebateRoomMessage[]>(() => {
    try {
      const raw = sessionStorage.getItem(MESSAGES_STORAGE_PREFIX + sessionId);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [argumentText, setArgumentText] = useState<string>(() => {
    try {
      return sessionStorage.getItem(DRAFT_ARGUMENT_PREFIX + sessionId) || "";
    } catch {
      return "";
    }
  });

  useEffect(() => {
    try {
      if (argumentText) {
        sessionStorage.setItem(DRAFT_ARGUMENT_PREFIX + sessionId, argumentText);
      } else {
        sessionStorage.removeItem(DRAFT_ARGUMENT_PREFIX + sessionId);
      }
    } catch {
      // Ignore storage errors
    }
  }, [argumentText, sessionId]);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(ROUND_1_DEFAULT_SECONDS);
  const [isTurnExpired, setIsTurnExpired] = useState<boolean>(false);
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);

  // Preparation before Round 1: its clock is the server's (offset = server time - local time, from each response)
  const [prepSecondsLeft, setPrepSecondsLeft] = useState(0);
  const [prepClockExpired, setPrepClockExpired] = useState(false);
  const [isSkippingPreparation, setIsSkippingPreparation] = useState(false);
  const isSkippingPreparationRef = useRef(false);
  const serverOffsetRef = useRef(0);
  // The start of Round 1 on the server clock, kept after the preparation is over (the Round 1 deadline counts from it)
  const roundOneStartIsoRef = useRef<string | null>(null);
  const [roundBanner, setRoundBanner] = useState<{ round: number; label: string } | null>(null);
  const [lastRoundEvent, setLastRoundEvent] = useState<{ round: number; label: string; totalRounds: number } | null>(null);

  // Synchronous locks to prevent duplicate sends, concurrent AI turns & premature timeout triggers
  const isSubmittingRef = useRef(false);
  const isAiGeneratingRef = useRef(false);

  // AI turn streaming + reading aloud: Azure voice through the multimodal service, else the browser Vietnamese voice;
  // neither -> no read-aloud toggle
  const [liveAiSpeech, setLiveAiSpeech] = useState<string | null>(null);
  const [viVoice, setViVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [serverVoices, setServerVoices] = useState<ServerVoiceOption[]>([]);
  const hasServerVoice = serverVoices.length > 0;
  // Picked before the room on the topic page (AiVoicePicker); shown here, not changed
  const [aiVoice, setAiVoice] = useState<string | null>(null);
  const aiVoiceRef = useRef<string | null>(null);
  const currentVoice = serverVoices.find((v) => v.id === aiVoice);
  const currentVoiceLabel = currentVoice ? voiceOptionLabel(currentVoice) : aiVoice || "mặc định";
  const [readAloud, setReadAloud] = useState<boolean>(() => readStoredReadAloud());
  const readAloudRef = useRef(readAloud);
  // Reading speed 0.5x - 1.5x: kept in a ref too, so a reader made later starts at the speed picked
  const [readRate, setReadRate] = useState<number>(() => readStoredReadRate());
  const readRateRef = useRef(readRate);
  const [isRateMenuOpen, setIsRateMenuOpen] = useState(false);
  // Characters read aloud so far, by round (stage) of the AI turn being read: absent = not being read
  const [readProgress, setReadProgress] = useState<Record<number, number>>({});
  const readProgressRef = useRef<Record<number, number>>({});
  const stageReaderRef = useRef<Record<number, SentenceQueue>>({});
  // The teammate voice call (hook below): the hub callbacks are set once, so they reach it through this ref
  const teamCallHandlersRef = useRef<{
    handleSignal: (e: TeamCallSignalEvent) => void;
    handleEnded: (e: TeamCallEndedEvent) => void;
  }>({ handleSignal: () => { }, handleEnded: () => { } });
  // While the call carries voice, the live transcript and the speaking status are not sent to the room
  const teamCallBusyRef = useRef(false);
  const readProgressFrameRef = useRef<number | null>(null);
  // The stage of the AI turn whose text is streaming now
  const [liveTurnStage, setLiveTurnStage] = useState<number | null>(null);
  const viVoiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const hasServerVoiceRef = useRef(false);
  // Settles once both voices are known (browser voice list, multimodal /tts/config): a turn that starts earlier
  // creates its reader then, and catches up with the text already streamed
  const voicesReadyRef = useRef<Promise<void>>(Promise.resolve());
  const currentAiTurnRef = useRef<object | null>(null);
  const speakerRef = useRef<SentenceQueue | null>(null);
  // Every reader still speaking (an AI turn read out while the next AI turn already streams), to stop them all at once
  // (a Map: insertion order is reading order; each reader knows which AI turn it reads)
  const activeReadersRef = useRef<Map<SentenceQueue, ReaderMeta>>(new Map());
  // The turn the reader being heard belongs to (its stage names the "skip" button)
  const [readingStage, setReadingStage] = useState<number | null>(null);
  const [kickTarget, setKickTarget] = useState<{ userId: number; speakerName: string } | null>(null);
  const [kickReason, setKickReason] = useState<string>("");
  const [isKicking, setIsKicking] = useState<boolean>(false);
  const [kickedNotice, setKickedNotice] = useState<{ hostFullName: string; reason: string } | null>(null);
  const [cancelledNotice, setCancelledNotice] = useState<{ message: string; secondsLeft: number } | null>(null);
  const [roomAccessDenied, setRoomAccessDenied] = useState<string | null>(null);
  const [roomUnavailableMessage, setRoomUnavailableMessage] = useState<string | null>(null);
  const [roomUnavailableKind, setRoomUnavailableKind] = useState<"not_found" | "cancelled" | null>(null);
  const [sessionLoadError, setSessionLoadError] = useState<string | null>(null);
  const [connectionBanner, setConnectionBanner] = useState<
    "reconnecting" | "restoring" | "reconnected" | "disconnected" | null
  >(null);
  const reconnectedBannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Which AI turn owns the live text (and so the reader a late-started or re-enabled voice creates)
  const liveTurnMetaRef = useRef<ReaderMeta | null>(null);
  // The AI is reading a turn aloud: the learner's clock waits, and starts afresh once the reading is over
  const [isAiReadingAloud, setIsAiReadingAloud] = useState(false);
  // Why the AI reading last stopped: only a reading that ends by itself, or that the learner skips, restarts the
  // preparation clock (a learner who starts recording, or turns read-aloud off, did not wait for the AI)
  const stopReasonRef = useRef<"recording" | "skip" | "toggle" | null>(null);
  // The AI just ended a round: the preparation minute restarts once its speech has been read (or skipped)
  const [restartCandidate, setRestartCandidate] = useState<{ key: string } | null>(null);
  const restartedKeysRef = useRef<Set<string>>(new Set());
  // The restart-preparation request is in flight: the clock shows again once it answers
  const [isRestartingPreparation, setIsRestartingPreparation] = useState(false);
  // The AI's record was refused while the preparation runs (older Backend): it is sent again after the minute
  const [isWaitingToRecordAi, setIsWaitingToRecordAi] = useState(false);
  const recordWaitedKeysRef = useRef<Set<string>>(new Set());
  const recordRetryTimerRef = useRef<number | null>(null);
  const preparationEndsAtRef = useRef<string | null>(null);
  const isAiPresentingRef = useRef(false);
  // Text of the AI turn streaming right now (null: none), so read-aloud turned on mid-turn can catch up
  const liveAiSpeechRef = useRef<string | null>(null);
  // The turn that owns the live text on screen: an older turn that ends late must not touch the newer turn's text
  const liveTurnRef = useRef<object | null>(null);
  // A new attempt of the AI turn: the old text stays (dimmed) until the first words of the new one arrive
  const [isAiRewriting, setIsAiRewriting] = useState(false);

  useEffect(() => {
    let alive = true;
    const browserVoice = loadVietnameseVoice().then((v) => {
      if (alive) {
        viVoiceRef.current = v;
        setViVoice(v);
      }
    });
    const serverVoice = fetchServerVoices(AI_MULTIMODAL_BASE_URL).then((offered) => {
      if (!alive || !offered) return;
      const voice = pickServerVoice(readStoredVoice(), offered);
      hasServerVoiceRef.current = true;
      aiVoiceRef.current = voice;
      setAiVoice(voice);
      setServerVoices(offered.voices);
    });
    voicesReadyRef.current = Promise.all([browserVoice, serverVoice]).then(() => undefined);
    return () => {
      alive = false;
      stopAllReading(); // only touches refs
      if (readProgressFrameRef.current !== null) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(readProgressFrameRef.current);
        clearTimeout(readProgressFrameRef.current);
        readProgressFrameRef.current = null;
      }
      getSpeechSynthesis()?.cancel();
    };
  }, []);

  /** Stops every AI reading: the current turn and any earlier turn still being read out. */
  function stopAllReading() {
    for (const reader of activeReadersRef.current.keys()) reader.abort();
    activeReadersRef.current.clear();
    speakerRef.current = null;
    setIsAiReadingAloud(false);
    setReadingStage(null);
  }

  /**
   * The voice moved on in the text of the turn of `stage`: kept in a ref and shown at most once a frame (the voice can
   * report many times a frame). A finished or aborted reader takes its entry away: the whole text is read.
   */
  function reportReadProgress(stage: number, spokenChars: number, isDone: boolean) {
    // -1 = this turn was read out (or skipped): all in the main colour, also the text that streams in afterwards
    readProgressRef.current[stage] = isDone ? READ_PROGRESS_DONE : spokenChars;
    if (unmountedRef.current) return;
    if (isDone) {
      // Not deferred to a frame: a hidden tab does not run them, and the text must not stay grey
      setReadProgress({ ...readProgressRef.current });
      return;
    }
    if (readProgressFrameRef.current !== null) return;
    const flush = () => {
      readProgressFrameRef.current = null;
      if (!unmountedRef.current) setReadProgress({ ...readProgressRef.current });
    };
    readProgressFrameRef.current =
      typeof requestAnimationFrame === "function"
        ? requestAnimationFrame(flush)
        : (setTimeout(flush, 16) as unknown as number);
  }

  const changeReadRate = useCallback((rate: number) => {
    const next = clampReadRate(rate);
    readRateRef.current = next;
    setReadRate(next);
    storeReadRate(next);
    // Every reader still working changes speed now (the one being heard too), later readers start at it
    for (const reader of activeReadersRef.current.keys()) reader.setRate(next);
  }, []);

  /** Mirrors the reader list into state: is the AI being heard, and which part. */
  function syncReadingState() {
    if (unmountedRef.current) return;
    const first = activeReadersRef.current.values().next().value as ReaderMeta | undefined;
    setIsAiReadingAloud(Boolean(first));
    setReadingStage(first ? first.stage : null);
  }

  /**
   * The learner has read the part the AI is reading: skip only that part. The next one (the closing after the
   * rebuttal) is held by its own reader and starts at once, because aborting a reader settles its whenDone().
   */
  const skipAiReading = useCallback(() => {
    const first = activeReadersRef.current.entries().next().value as [SentenceQueue, ReaderMeta] | undefined;
    if (!first) {
      // No voice yet (still loading): drop the turn marker so it does not start to read afterwards
      stopReasonRef.current = "skip";
      currentAiTurnRef.current = null;
      stopAllReading();
      return;
    }
    const [reader, meta] = first;
    reader.abort();
    activeReadersRef.current.delete(reader);
    if (speakerRef.current === reader) speakerRef.current = null;
    // The marker of a turn that is still being written (the closing) must stay: its voice is still to come
    if (currentAiTurnRef.current === meta.turn) currentAiTurnRef.current = null;
    // Only when nothing is left to read or write is this "the learner skipped it all"
    if (activeReadersRef.current.size === 0 && !isAiGeneratingRef.current) stopReasonRef.current = "skip";
    syncReadingState();
  }, []);

  /**
   * "Bỏ qua phần AI đọc": stops every reading (also the closing queued after the rebuttal) and opens the learner's
   * turn; the clock then gets its full time from now, as when a reading ends by itself.
   */
  const skipAllAiReading = useCallback(() => {
    stopReasonRef.current = "skip";
    currentAiTurnRef.current = null;
    stopAllReading();
  }, []);

  /** Remembers a reader until it is done, so stopAllReading can reach it, and so the clock waits for it. */
  function trackReader(reader: SentenceQueue, meta: ReaderMeta) {
    activeReadersRef.current.set(reader, meta);
    stopReasonRef.current = null;
    reader.setRate(readRateRef.current);
    stageReaderRef.current[meta.stage] = reader;
    reportReadProgress(meta.stage, 0, false);
    reader.setProgressListener((spoken, isDone) => {
      // A reader that was replaced (a retry of the same turn) must not touch the newer reader's progress
      if (stageReaderRef.current[meta.stage] === reader) reportReadProgress(meta.stage, spoken, isDone);
    });
    syncReadingState();
    void reader.whenDone().then(() => {
      if (!activeReadersRef.current.delete(reader)) return;
      syncReadingState();
    });
  }

  /** A new reader for one AI turn: server voice with the browser voice as fallback, or the browser voice alone. */
  const makeSpeaker = useCallback((): SentenceQueue | null => {
    const synth = getSpeechSynthesis();
    const browser = synth && viVoiceRef.current ? new SentenceSpeaker(synth, viVoiceRef.current) : null;
    const speaker = hasServerVoiceRef.current
      ? new AudioSentenceSpeaker(makeServerAudioFetcher(AI_MULTIMODAL_BASE_URL, fetch, () => aiVoiceRef.current), browser)
      : browser;
    speaker?.setRate(readRateRef.current);
    return speaker;
  }, []);

  /** Reads a speech that is already complete (the opening written ahead) after the voices are known. */
  const readPreparedSpeech = useCallback(
    async (text: string, meta: ReaderMeta) => {
      if (!readAloudRef.current) return;
      await voicesReadyRef.current;
      if (!readAloudRef.current || unmountedRef.current) return;
      const speaker = makeSpeaker();
      if (!speaker) return;
      speaker.push(text);
      speaker.finish(text);
      speakerRef.current = speaker;
      trackReader(speaker, meta);
    },
    [makeSpeaker]
  );

  const toggleReadAloud = useCallback(() => {
    const next = !readAloudRef.current;
    readAloudRef.current = next;
    setReadAloud(next);
    storeReadAloud(next);
    if (!next) {
      stopReasonRef.current = "toggle";
      stopAllReading();
      return;
    }
    unlockMobileSpeechAudio();
    // Turned on while the AI is speaking: read this turn too, from what is already written, after any reading left
    const speaker = liveAiSpeechRef.current !== null ? makeSpeaker() : null;
    if (speaker && liveAiSpeechRef.current !== null) {
      const stillReading = [...activeReadersRef.current.keys()];
      if (stillReading.length > 0) {
        speaker.startAfter(Promise.all(stillReading.map((r) => r.whenDone())).then(() => undefined));
      }
      speaker.push(liveAiSpeechRef.current);
      speakerRef.current = speaker;
      trackReader(speaker, liveTurnMetaRef.current ?? { turn: {}, turnIndex: null, stage: 1 });
    }
  }, [makeSpeaker]);

  /**
   * Takes the streamed text off the screen. Only the turn that owns it may (`turn`). The caller does it in the same state update that adds the message, so no frame is left without the speech.
   */
  const clearLive = useCallback((turn: object | null | undefined) => {
    // No owner (the stream was off: there was no live text), or a newer turn owns it now: leave it alone
    if (!turn || liveTurnRef.current !== turn) return;
    liveAiSpeechRef.current = null;
    setLiveAiSpeech(null);
    setLiveTurnStage(null);
    setIsAiRewriting(false);
    liveTurnRef.current = null;
  }, []);

  /**
   * Asks the AI opponent for a turn. Streaming (default): the speech shows up as it is written and, with a
   * Vietnamese voice and read-aloud on, is spoken sentence by sentence. A new attempt replaces the text so far.
   */
  const requestOpponentTurn = useCallback(
    async (
      opponentId: string,
      request: CreateTurnRequest,
      opts?: { silent?: boolean }
    ): Promise<OpponentTurnResult> => {
      if (!isAiTurnStreamEnabled()) {
        return aiApi.generateOpponentTurn(opponentId, request);
      }
      // Written ahead of its time (the opening, while the room loads): nothing is shown or read until it is recorded
      if (opts?.silent) return aiApi.streamOpponentTurn(opponentId, request, {});
      // Read through a function: the reader changes while the turn streams (voices known, toggle)
      const reader = (): SentenceQueue | null => speakerRef.current;
      // The previous AI turn (rebuttal right before the closing) keeps reading; this turn's voice starts after it
      const previousDone = speakerRef.current?.whenDone() ?? Promise.resolve();
      speakerRef.current = null;
      const turn = {};
      // The opponent turn index is 1-based: turns 1-2 are the opening, 3-4 the rebuttal, 5-6 the closing
      const meta: ReaderMeta = {
        turn,
        turnIndex: request.turn_index,
        stage: Math.min(3, Math.max(1, Math.ceil(request.turn_index / 2))),
      };
      liveTurnMetaRef.current = meta;
      currentAiTurnRef.current = turn;
      // speakerRef (not a local): created once the voices are known, and the read-aloud toggle may drop or create it
      void voicesReadyRef.current.then(() => {
        if (currentAiTurnRef.current !== turn || liveAiSpeechRef.current === null) return;
        if (!readAloudRef.current || speakerRef.current) return;
        const speaker = makeSpeaker();
        if (!speaker) return;
        speaker.startAfter(previousDone);
        if (liveAiSpeechRef.current) speaker.push(liveAiSpeechRef.current);
        speakerRef.current = speaker;
        trackReader(speaker, meta);
      });
      // Only the turn that owns the live text may change it (a slow older turn ends after the newer one began)
      liveTurnRef.current = turn;
      const isCurrent = () => liveTurnRef.current === turn;
      const showLive = (text: string | null) => {
        if (!isCurrent()) return;
        liveAiSpeechRef.current = text;
        setLiveAiSpeech(text);
      };
      showLive("");
      if (isCurrent()) setLiveTurnStage(meta.stage);
      setIsAiRewriting(false);
      try {
        const res = await aiApi.streamOpponentTurn(opponentId, request, {
          onAttempt: () => {
            if (!isCurrent()) return;
            // The text of the new attempt starts empty, but what is on screen stays until its first words arrive
            const hadText = Boolean(liveAiSpeechRef.current);
            liveAiSpeechRef.current = "";
            if (hadText) setIsAiRewriting(true);
            reader()?.cancel();
          },
          onDelta: (text) => {
            if (!isCurrent()) return;
            setIsAiRewriting(false);
            showLive((liveAiSpeechRef.current ?? "") + text);
            reader()?.push(text);
          },
        });
        reader()?.finish(res?.speech_text ?? "");
        if (isCurrent()) setIsAiRewriting(false);
        // The text STAYS on screen: the caller turns it into the AI message in one update (clearLive(liveTurn)),
        // after which the speech is never missing, also while the Backend records it
        return { ...res, liveTurn: turn };
      } catch (err) {
        // A failed turn is never "read out": stop its reader for good so a retry or the next turn does not wait for it
        reader()?.abort();
        // ... and a broken speech is not kept on screen
        clearLive(turn);
        throw err;
      }
    },
    [makeSpeaker, clearLive]
  );
  const handledTimeoutKeyRef = useRef<string | null>(null);
  const submittedRoundsRef = useRef<Set<number>>(new Set());
  const inFlightTurnIndexRef = useRef<number | null>(null);
  // Backend "start" must be requested at most once per session (StrictMode double effects + 3s polling)
  const startRequestedSessionRef = useRef<number | null>(null);
  const isFinishingRef = useRef(false);
  const messagesRef = useRef<DebateRoomMessage[]>([]);
  // Latest input text and submit function, read by the timeout handler (which runs from a timer)
  const argumentTextRef = useRef("");
  const sendArgumentRef = useRef<(opts?: SendArgumentOptions) => Promise<void>>(async () => { });
  const stopRecordingAndSubmitRef = useRef<(opts?: { autoSubmit?: boolean; fallbackText?: string }) => Promise<void>>(async () => { });
  const opponentReadyRef = useRef<{ sessionId: string; promise: Promise<void> } | null>(null);
  const casePlanRequestedRef = useRef<string | null>(null);
  // The AI's opening is asked for once per opponent session; reset when it fails so the retry button can ask again
  const openingRequestedRef = useRef<string | null>(null);
  const unmountedRef = useRef(false);
  const clearedOnLeaveRef = useRef(false);
  // A player's competition match is over (409 COMPETITION_MATCH_ENDED, or the other side forfeited):
  // the room is replaced by the "Trận đấu đã kết thúc" screen (no transcript, no video)
  const [matchEnded, setMatchEnded] = useState<CompetitionMatchEndedInfo | null>(null);
  const [matchEndedNotice, setMatchEndedNotice] = useState<string | null>(null);
  // 403 NOT_PARTICIPANT (or JoinRoom refused with the same text): the room is replaced by "Không có quyền truy cập"
  // (MSG11, the Backend's message); nothing of the session is loaded or retried any more
  const [accessDenied, setAccessDenied] = useState<string | null>(null);
  const accessDeniedRef = useRef(false);
  const denyAccess = useCallback((message: string) => {
    accessDeniedRef.current = true;
    setAccessDenied(message);
  }, []);
  // The first read of the session answered without NOT_PARTICIPANT: only then may the room join the SignalR hub
  const [sessionAccessChecked, setSessionAccessChecked] = useState(false);
  // Competition turns: my own camera/voice recording of each turn, uploaded for the organizer's review
  const turnRecorderRef = useRef<TurnRecorder | null>(null);
  const recordedTurnKeyRef = useRef<string | null>(null);
  const [recordingToast, setRecordingToast] = useState<string | null>(null);
  // Rounds whose argument the Backend already accepted: a retry must never submit them again
  const argumentsSubmittedRoundsRef = useRef<Set<number>>(new Set());

  const [pendingAiTurn, setPendingAiTurn] = useState<AiTurnContext | null>(null);

  // Microservice & Assistant Panel states
  const [aiOpponentStatus, setAiOpponentStatus] = useState<string>("init");
  const [opponentError, setOpponentError] = useState<string | null>(null);
  const [evaluatorError, setEvaluatorError] = useState<string | null>(null);
  const [casePlan, setCasePlan] = useState<CaseFileResponse | null>(null);
  const [evaluationResult, setEvaluationResult] = useState<ArgumentEvaluationResult | null>(null);

  // AI Hint states (free, auto-triggered once in Rebuttal round only; the BE keeps it to 1 per player per session)
  /** The free hint is not on screen yet: being written, retried (409 in progress) or failed (502). */
  const [freeHintStatus, setFreeHintStatus] = useState<"idle" | "loading" | "retrying" | "failed">("idle");
  const autoHintRequestedRef = useRef<Set<string>>(new Set());
  const hintRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintInProgressRetriesRef = useRef(0);
  const [aiHintText, setAiHintText] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(AI_HINT_STORAGE_PREFIX + sessionId);
    } catch {
      return null;
    }
  });
  const [aiHintEvidence, setAiHintEvidence] = useState<SuggestedEvidenceItem[]>(() => {
    try {
      const raw = sessionStorage.getItem(AI_HINT_STORAGE_PREFIX + "evidence_" + sessionId);
      return raw ? (JSON.parse(raw) as SuggestedEvidenceItem[]) : [];
    } catch {
      return [];
    }
  });

  // The hint's priority criterion (scoring preset logic / evidence / persuasion), kept like the text for a reload
  const [aiHintPriority, setAiHintPriority] = useState<PriorityFocus | null>(() => {
    try {
      return extractPriorityFocus(JSON.parse(sessionStorage.getItem(AI_HINT_STORAGE_PREFIX + "priority_" + sessionId) ?? "null"));
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      if (aiHintText) {
        sessionStorage.setItem(AI_HINT_STORAGE_PREFIX + sessionId, aiHintText);
      } else {
        sessionStorage.removeItem(AI_HINT_STORAGE_PREFIX + sessionId);
      }
      if (aiHintEvidence.length > 0) {
        sessionStorage.setItem(AI_HINT_STORAGE_PREFIX + "evidence_" + sessionId, JSON.stringify(aiHintEvidence));
      } else {
        sessionStorage.removeItem(AI_HINT_STORAGE_PREFIX + "evidence_" + sessionId);
      }
    } catch {
      // Ignore storage errors
    }
  }, [aiHintText, aiHintEvidence, sessionId]);
  const { balance: liveWalletBalance, refreshEntitlements } = useCredit();
  // Starting the AI session answered INSUFFICIENT_DEBATE_PASSES: the dialog; the room cannot start, so it is left
  const [startOutOfPasses, setStartOutOfPasses] = useState<InsufficientPassesInfo | null>(null);
  useEffect(() => {
    if (startOutOfPasses) void refreshEntitlements();
  }, [startOutOfPasses, refreshEntitlements]);
  const [roomWalletBalance, setRoomWalletBalance] = useState<number | null>(liveWalletBalance);

  useEffect(() => {
    if (typeof liveWalletBalance === "number") {
      setRoomWalletBalance(liveWalletBalance);
    }
  }, [liveWalletBalance]);

  const fetchRoomWallet = useCallback(async () => {
    try {
      const res = await paymentApi.getMyWallet();
      if (res?.success && res.data) {
        setRoomWalletBalance(res.data.balance);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (roomWalletBalance === null) {
      void fetchRoomWallet();
    }
    const handleWalletUpdated = () => void fetchRoomWallet();
    window.addEventListener("wallet_updated", handleWalletUpdated);
    return () => window.removeEventListener("wallet_updated", handleWalletUpdated);
  }, [fetchRoomWallet]);
  const [multimodalResult, setMultimodalResult] = useState<MultimodalTurnResult | null>(null);
  const [recordedDurationSeconds, setRecordedDurationSeconds] = useState<number | null>(null);
  const [isAnalyzingMultimodal, setIsAnalyzingMultimodal] = useState<boolean>(false);
  const [isTranscribingWhisper, setIsTranscribingWhisper] = useState<boolean>(false);
  const [canRetryWhisper, setCanRetryWhisper] = useState<boolean>(false);
  const [recordingState, setRecordingState] = useState<VoiceRecordingState>("IDLE");
  const [recordingElapsedSeconds, setRecordingElapsedSeconds] = useState<number>(0);
  const [recordingWarning, setRecordingWarning] = useState<string | null>(null);
  const failedWhisperSegmentRef = useRef<{
    audioBlob: Blob;
    segmentRecord: RecordedTurnSegment;
    segmentPrefixAtStart: string;
    segmentTimeline: EmotionSample[];
    segmentFrames: number;
    segmentDurationSec: number;
  } | null>(null);
  const recordingGenerationRef = useRef<number>(0);
  const isStoppingRecordingRef = useRef<boolean>(false);
  const originalTranscriptRef = useRef<string>("");
  const userEditedTranscriptRef = useRef<boolean>(false);
  const committedTranscriptRef = useRef<string>("");
  const currentSegmentFinalRef = useRef<string>("");
  const recordedSegmentsRef = useRef<RecordedTurnSegment[]>([]);
  const cumulativeSpokenSecondsRef = useRef<number>(0);
  const audioChunksSentRef = useRef<number>(0);
  const noAudioWatchdogRef = useRef<number | null>(null);
  const pendingMultimodalPromiseRef = useRef<Promise<MultimodalTurnResult | null> | null>(null);
  const mutedAudioTrackRef = useRef<MediaStreamTrack | null>(null);
  // The analysis already attached to a sent turn: it stays shown in the sidebar but never rides along a later turn
  const consumedMultimodalRef = useRef<MultimodalTurnResult | null>(null);
  const [liveFrameAnalysis, setLiveFrameAnalysis] = useState<FrameAnalysisResult | null>(null);
  const cameraIntegrityTrackerRef = useRef<CameraIntegrityTracker>(new CameraIntegrityTracker());
  const [cameraIntegrity, setCameraIntegrity] = useState<CameraIntegritySnapshot>(() =>
    cameraIntegrityTrackerRef.current.getSnapshot()
  );
  const integritySyncRef = useRef<IntegrityEventSynchronizer | null>(null);
  const [judgeIntegrityEvents, setJudgeIntegrityEvents] = useState<DebateIntegrityEventDto[]>([]);
  const [canReviewIntegrity, setCanReviewIntegrity] = useState<boolean>(false);
  const frameAnalysisInFlightRef = useRef<boolean>(false);
  const currentRoundRef = useRef<number>(1);
  currentRoundRef.current = currentRound;
  const [hasActiveCamera, setHasActiveCamera] = useState<boolean>(false);
  const [liveInterimTranscript, setLiveInterimTranscript] = useState<string>("");
  const [liveSttStatus, setLiveSttStatus] = useState<RealtimeSttStatus>("idle");
  const [micLevel, setMicLevel] = useState<number>(0);
  const [micLabel, setMicLabel] = useState<string>("");
  const [remoteLiveTranscript, setRemoteLiveTranscript] = useState<{
    userId: number | null;
    fullName: string;
    confirmedText: string;
    interimText: string;
  } | null>(null);

  // Multimodal Webcam + Microphone Refs
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const frameIntervalRef = useRef<number | null>(null);
  const emotionTimelineRef = useRef<EmotionSample[]>([]);
  const totalFramesCapturedRef = useRef<number>(0);
  const recordingStartTimeRef = useRef<number>(0);
  const realtimeSttRef = useRef<RealtimeSttClient | null>(null);
  const clonedAudioTrackRef = useRef<MediaStreamTrack | null>(null);
  const liveSeqRef = useRef<number>(0);
  // Final text of the live STT for the current recording (what was spoken, without typed text)
  const liveSpokenTextRef = useRef<string>("");
  // The live STT failed during this recording: its text may be partial, so Whisper transcribes the audio instead
  const liveSttFailedRef = useRef<boolean>(false);
  // Audio chunks are read and sent one after another: keeps WebM order, and stop waits for the last chunk
  const sttSendChainRef = useRef<Promise<void>>(Promise.resolve());
  const lastInterimBroadcastRef = useRef<number>(0);
  const micPipelineRef = useRef<{
    trackId: string;
    audioCtx: AudioContext;
    analyser: AnalyserNode;
    workletNode: AudioWorkletNode | null;
    scriptNode: ScriptProcessorNode | null;
  } | null>(null);
  const isSttStreamingRef = useRef<boolean>(false);
  const micMeterIntervalRef = useRef<number | null>(null);

  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [sidebarTab, setSidebarTab] = useState<string>("coach");
  const [hasNewEvaluation, setHasNewEvaluation] = useState<boolean>(false);
  // AI Opponent service failed to initialise / produce its opening turn: the debate is blocked until retried
  const [opponentInitFailed, setOpponentInitFailed] = useState<boolean>(false);
  // The current AI turn was generated from another speech: retrying cannot help, the debate cannot continue
  const [isOpponentSpeechMismatch, setIsOpponentSpeechMismatch] = useState<boolean>(false);
  // The opponent session exists with other data: creating it again cannot help, the debate cannot start
  const [isOpponentDataConflict, setIsOpponentDataConflict] = useState<boolean>(false);
  const [opponentInitNonce, setOpponentInitNonce] = useState<number>(0);
  // The input stays locked until the opponent session is READY (created AND case plan finished)
  const [opponentReady, setOpponentReady] = useState<boolean>(false);
  // The AI turn was generated but could not be recorded in the Backend: only that step is retried
  const [pendingAiRecord, setPendingAiRecord] = useState<{
    ctx: AiTurnContext;
    speechText: string;
  } | null>(null);
  // Evaluation of a submitted turn failed: the debate is blocked until the retry succeeds
  const [pendingTurnEvaluation, setPendingTurnEvaluation] = useState<TurnEvaluationContext | null>(null);
  const [finishEvaluationFailed, setFinishEvaluationFailed] = useState<boolean>(false);
  // Learner message whose turn evaluation is in flight (small non-blocking indicator in the chat)
  const [evaluatingMessageId, setEvaluatingMessageId] = useState<string | null>(null);

  // Auth & Backend Session Details State
  const { user } = useAuth();
  // Not parsed to a number: compare it with isSameUserId. null = the account has not loaded yet.
  const currentUserId = user?.userId ?? user?.id ?? null;

  const [sessionDetails, setSessionDetails] = useState<DebateSessionResponse | null>(null);
  const [pendingSwapRequests, setPendingSwapRequests] = useState<SideSwapRequestResponse[]>([]);
  const [isStarting, setIsStarting] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [roomFeedback, setRoomFeedback] = useState<{
    text: string;
    type: "success" | "error" | "warning" | "info";
  } | null>(null);
  const [remoteSpeakingUser, setRemoteSpeakingUser] = useState<{
    userId: number;
    fullName: string;
  } | null>(null);
  const [remoteMicOpenUser, setRemoteMicOpenUser] = useState<{
    userId: number;
    fullName: string;
  } | null>(null);
  const [localHandedOffTurn, setLocalHandedOffTurn] = useState<{
    roundNumber: number;
    side: string;
    toUserId: number;
    toName: string;
  } | null>(null);
  const [round3VotesBySide, setRound3VotesBySide] = useState<{
    votes: Record<string, number>;
    selectedSpeakerUserId: number | null;
    selectedSpeakerName: string | null;
    wasRandom: boolean;
  }>({ votes: {}, selectedSpeakerUserId: null, selectedSpeakerName: null, wasRandom: false });
  const [round3SelectedBySide, setRound3SelectedBySide] = useState<{
    PRO?: { userId: number; name?: string | null };
    CON?: { userId: number; name?: string | null };
  }>({});
  const [isVotingRound3, setIsVotingRound3] = useState(false);
  const randomR3NotifiedRef = useRef(false);

  // Reset per-round 2v2 speaker vote state whenever moving to a new round (e.g. Round 1 -> Round 2 -> Round 3)
  useEffect(() => {
    setRound3VotesBySide({ votes: {}, selectedSpeakerUserId: null, selectedSpeakerName: null, wasRandom: false });
    setRound3SelectedBySide({});
    randomR3NotifiedRef.current = false;
  }, [currentRound]);
  const [remoteTypingUser, setRemoteTypingUser] = useState<{
    userId: number;
    fullName: string;
  } | null>(null);
  const remoteTypingExpiryRef = useRef<number | null>(null);
  const localTypingStopTimerRef = useRef<number | null>(null);
  const localTypingSentRef = useRef<boolean>(false);
  const lastLocalTypingPingMsRef = useRef<number>(0);

  const numSessionId = parseInt(sessionId, 10);
  const isBackendSession = !isNaN(numSessionId) && numSessionId > 0;
  // One opponent session per debate. null: a Backend session that has not loaded yet (or has no createdAt).
  const backendCreatedAt = sessionDetails?.createdAt;
  const opponentSessionId = useMemo(
    () =>
      isBackendSession
        ? buildBackendOpponentSessionId(numSessionId, backendCreatedAt)
        : getLocalOpponentSessionId(sessionId),
    [isBackendSession, numSessionId, backendCreatedAt, sessionId]
  );
  // Determine whether this is an AI Practice session or a P2P (1v1 / 2v2) session.
  // Note: Backend SystemService's MapToSessionResponse currently returns `debateType = 1` (AiPractice)
  // even for P2P and 2v2 sessions. However, AI Practice sessions always create an AI participant (`isAI: true`)
  // and navigate with `?motion=...` in the URL, whereas P2P/2v2 sessions have only human participants (`isAI: false`).
  const hasExplicitAiQuery = Boolean(searchParams.get("motion") || searchParams.get("difficulty"));
  const hasAiParticipant = Boolean(sessionDetails?.participants?.some((p) => p.isAI));
  const isLoadingBackendSession = isBackendSession && !sessionDetails && !hasExplicitAiQuery;

  const isAiSession = sessionDetails
    ? hasAiParticipant
    : !isBackendSession || hasExplicitAiQuery;

  // AI practice not started yet: the room first opens the microphone and camera, then starts the session
  const isAiDeviceSetup =
    isBackendSession &&
    Boolean(sessionDetails) &&
    isAiSession &&
    (sessionDetails?.status === 1 || String(sessionDetails?.status) === "Waiting");

  const isP2pOr2v2 = sessionDetails
    ? !hasAiParticipant
    : isBackendSession && !hasExplicitAiQuery;

  const is2v2 = Boolean(
    sessionDetails &&
    !hasAiParticipant &&
    isTeamDebateSession({
      isTeamDebate: sessionDetails.isTeamDebate,
      maxParticipants: sessionDetails.maxParticipants,
      title: sessionDetails.title,
      participantCount: sessionDetails.participants.length,
    })
  );
  const seatCount = sessionDetails
    ? roomSeatCount({
      isTeamDebate: is2v2 ? true : sessionDetails.isTeamDebate,
      maxParticipants: sessionDetails.maxParticipants,
    })
    : 2;
  const seatsPerSide = Math.max(1, Math.floor(seatCount / 2));
  // The server says whether Round 1 has begun: the room stays locked until a response says so, not by its own clock
  // preparationSeconds = 0 (a competition with no per-turn preparation): the next speaker talks at once, no prep screen
  const preparationSeconds = sessionDetails?.preparationSeconds ?? null;
  const isPreparing = Boolean(sessionDetails?.isPreparing) && preparationSeconds !== 0;
  // Competition match before every player is ready: the BE sends no topic (title "Trận đấu giải", motion "")
  const isTopicHidden = Boolean(sessionDetails?.isTopicHidden);
  // The init effect only needs to know the session has loaded, not to run again on every poll of it
  const hasSessionDetails = Boolean(sessionDetails);
  const preparationEndsAt = sessionDetails?.preparationEndsAt ?? null;
  preparationEndsAtRef.current = preparationEndsAt;
  // AI practice, between rounds: while the AI is still writing or reading (also a second AI turn that follows at once)
  // the minute has not started, so the room shows "AI đang trình bày…", has no clock and does not read the session
  // (the old end of the minute passing must not start the next round). It shows again when restart-preparation answers.
  const isAiPresenting =
    isAiSession &&
    isPreparing &&
    (isAiGenerating ||
      isAiReadingAloud ||
      liveAiSpeech !== null ||
      restartCandidate !== null ||
      isRestartingPreparation ||
      isWaitingToRecordAi);
  isAiPresentingRef.current = isAiPresenting;
  // The round shown in the header: this side's round, or the one the server announced if that is further on
  const totalRounds = sessionDetails?.totalRounds ?? lastRoundEvent?.totalRounds ?? DEFAULT_TOTAL_ROUNDS;
  const displayRound = Math.min(Math.max(currentRound, lastRoundEvent?.round ?? 0), totalRounds);
  const displayRoundLabel =
    lastRoundEvent && lastRoundEvent.round === displayRound
      ? lastRoundEvent.label
      : sessionDetails?.currentTurn?.roundLabel && sessionDetails.currentTurn.turnOrder === displayRound
        ? sessionDetails.currentTurn.roundLabel
        : roundLabelOf(displayRound);
  const myParticipant = sessionDetails?.participants.find((p) => isSameUserId(p.userId, currentUserId));
  const isParticipant = Boolean(myParticipant);
  const queryRole = searchParams.get("role")?.toLowerCase();
  const userRoleInRoom: DebateRoleInRoom = !isBackendSession
    ? "Debater"
    : isParticipant
      ? "Debater"
      : queryRole === "judge"
        ? "Judge"
        : "Spectator";

  const isCompetition =
    searchParams.get("mode") === "competition" ||
    sessionDetails?.competitionId != null ||
    Boolean(
      sessionDetails &&
      (sessionDetails.debateType === 4 ||
        (sessionDetails.title && sessionDetails.title.includes("[Giải đấu]")))
    );
  // A player in a competition match being played: leaving now forfeits it
  const isCompetitionLive =
    isBackendSession &&
    isCompetition &&
    isParticipant &&
    (sessionDetails?.status === 2 || String(sessionDetails?.status) === "InProgress");
  // "Dẫn chứng" tab: players of a Backend practice session, never in a competition (the Backend refuses it too)
  const evidenceSessionId = isBackendSession && !isCompetition && userRoleInRoom === "Debater" ? numSessionId : null;
  // Suggestions are kept while in the room, then forgotten
  useEffect(() => {
    if (evidenceSessionId === null) return;
    return () => clearEvidenceSuggestionsCache(evidenceSessionId);
  }, [evidenceSessionId]);
  const roomMode: DebateRoomMode = isCompetition
    ? "competition"
    : is2v2
      ? "2v2"
      : isP2pOr2v2
        ? "1v1"
        : "ai";

  const isHost = Boolean(sessionDetails && isSameUserId(sessionDetails.createdByUserId, currentUserId));
  const proParticipants =
    sessionDetails?.participants.filter((p) => p.side === 1 || String(p.side) === "PRO") || [];
  const conParticipants =
    sessionDetails?.participants.filter((p) => p.side === 2 || String(p.side) === "CON") || [];
  const canHostStart = Boolean(
    sessionDetails &&
    proParticipants.length >= seatsPerSide && conParticipants.length >= seatsPerSide
  );

  const mySide = myParticipant?.side;
  // The task of my side comes from the session itself: a side swap brings a new session, and with it the new task.
  // (Both people of a 2v2 team are on the same side, so they read the same text.)
  const taskSide: "pro" | "con" | null =
    userRoleInRoom === "Debater" && myParticipant && !myParticipant.isAI
      ? mySide === 1 || String(mySide) === "PRO"
        ? "pro"
        : mySide === 2 || String(mySide) === "CON"
          ? "con"
          : null
      : null;
  const hasTaskGuides = Boolean(sessionDetails?.proGuide?.trim() || sessionDetails?.conGuide?.trim());
  // Both AI and P2P rooms show "Nhiệm vụ của bạn" as a floating popup above the debate area
  const aiTaskGuide = null;

  // ONE source for the session data sent to the AI services: the Backend session first, then the URL.
  const backendLearnerSide: BackendDebateSide | null =
    mySide === 1 || String(mySide) === "PRO" ? "pro" : mySide === 2 || String(mySide) === "CON" ? "con" : null;
  const debaterSide: BackendDebateSide = backendLearnerSide ?? urlSide;
  const aiSide: BackendDebateSide = debaterSide === "pro" ? "con" : "pro";
  // Every human turn has its own minute of preparation (an AI turn has none): who prepares now, and is it me?
  const prepSide: "PRO" | "CON" | null = !isPreparing
    ? null
    : isAiSession
      ? (debaterSide === "pro" ? "PRO" : "CON")
      : sideLabelOf(sessionDetails?.currentTurn?.side ?? sessionDetails?.currentTurnSide);
  const myTurnSide: "PRO" | "CON" | null = isAiSession ? (debaterSide === "pro" ? "PRO" : "CON") : sideLabelOf(mySide);
  const prepIsMine: boolean | null =
    !isPreparing || userRoleInRoom !== "Debater" || !prepSide || !myTurnSide ? null : prepSide === myTurnSide;
  // Links from the history and result pages have no query string, so the URL's value is kept for them: another
  // difficulty for the same debate would be refused by the opponent service (409). createdAt ties it to this
  // debate, because a numeric id can come back after a Backend DB reset.
  const difficultyStamp = `${sessionDetails?.createdAt ?? ""}|`;
  const storedDifficulty = useMemo(() => {
    try {
      const stored = sessionStorage.getItem(DIFFICULTY_STORAGE_PREFIX + sessionId);
      return stored?.startsWith(difficultyStamp) ? parseDifficulty(stored.slice(difficultyStamp.length)) : null;
    } catch {
      return null;
    }
  }, [sessionId, difficultyStamp]);
  const difficulty: BackendDifficulty =
    parseDifficulty(sessionDetails?.sessionDifficulty) ??
    urlDifficulty ??
    storedDifficulty ??
    parseDifficulty(sessionDetails?.difficulty) ??
    "medium";
  const resolvedMotion = normalizeMotion(
    sessionDetails?.motion || sessionDetails?.topic || sessionDetails?.title || motionParam
  );
  const isMyP2pTurn =
    !isP2pOr2v2 || !sessionDetails
      ? true
      : sessionDetails.currentTurnSide === mySide ||
      (String(sessionDetails.currentTurnSide) === "PRO" &&
        (mySide === 1 || String(mySide) === "PRO")) ||
      (String(sessionDetails.currentTurnSide) === "CON" &&
        (mySide === 2 || String(mySide) === "CON"));

  // Two-sided round tracking: a round is only complete when both PRO and CON have spoken (or explicit timeout before submission)
  const hasDebaterSpokenInRound = useCallback(
    (round: number) =>
      messages.some(
        (m) =>
          m.roundNumber === round &&
          Boolean(m.content?.trim()) &&
          (m.isCurrentUser ||
            (debaterSide === "pro"
              ? m.side === "Ủng hộ" || m.side === "PRO"
              : m.side === "Phản đối" || m.side === "CON") ||
            (m.speaker === "Debater" && !m.isAI))
      ),
    [messages, debaterSide]
  );

  const hasOpponentSpokenInRound = useCallback(
    (round: number) =>
      messages.some(
        (m) =>
          m.roundNumber === round &&
          !m.pending && // an AI speech the Backend has not recorded yet does not end the turn
          Boolean(m.content?.trim()) &&
          (!m.isCurrentUser ||
            m.speaker === "AI" ||
            m.isAI ||
            (debaterSide === "pro"
              ? m.side === "Phản đối" || m.side === "CON"
              : m.side === "Ủng hộ" || m.side === "PRO"))
      ),
    [messages, debaterSide]
  );

  const hasBothSidesSpokenInRound = useCallback(
    (round: number) => {
      const roundMsgs = messages.filter((m) => m.roundNumber === round && !m.pending && Boolean(m.content?.trim()));
      if (roundMsgs.length >= 2) return true;
      const proSpoke = roundMsgs.some((m) => m.side === "Ủng hộ" || m.side === "PRO");
      const conSpoke = roundMsgs.some((m) => m.side === "Phản đối" || m.side === "CON");
      return Boolean(proSpoke && conSpoke);
    },
    [messages]
  );

  const hasDebaterSpokenInCurrentRound = hasDebaterSpokenInRound(currentRound);
  const hasOpponentSpokenInCurrentRound = hasOpponentSpokenInRound(currentRound);
  const isCurrentRoundTimedOut =
    timedOutRounds.includes(currentRound) && !hasDebaterSpokenInCurrentRound;

  const isWaitingForAiFirstTurn =
    !isP2pOr2v2 &&
    aiSide === "pro" &&
    currentRound === 1 &&
    !hasOpponentSpokenInRound(1) &&
    !isCurrentRoundTimedOut &&
    // Not while the learner prepares: the AI opens only once Round 1 has begun
    !isPreparing;

  // Keep session in waiting-for-opponent state after Debater speaks until AI Opponent response is recorded
  const isWaitingForOpponentInAiMode =
    !isP2pOr2v2 &&
    (isWaitingForAiFirstTurn ||
      isAiGenerating ||
      (hasDebaterSpokenInCurrentRound && !hasOpponentSpokenInCurrentRound) ||
      Boolean(pendingAiTurn) ||
      Boolean(pendingAiRecord));

  const isBackendCompleted = Boolean(
    sessionDetails &&
    (sessionDetails.status === 3 ||
      String(sessionDetails.status) === "Completed" ||
      Boolean(sessionDetails.endedAt))
  );

  // Round 3 is genuinely complete when both PRO and CON have spoken in Round 3, or Round 3 timed out before Debater spoke
  const isRound3GenuinelyComplete =
    isBackendCompleted ||
    hasBothSidesSpokenInRound(3) ||
    (hasDebaterSpokenInRound(3) && hasOpponentSpokenInRound(3)) ||
    (timedOutRounds.includes(3) &&
      !hasDebaterSpokenInRound(3) &&
      !isSubmitting);

  const EffectiveDebateCompleted =
    isBackendCompleted ||
    isDebateCompleted ||
    (isP2pOr2v2 ? isDebateCompleted : isRound3GenuinelyComplete);

  // Persist currentRound, timedOutRounds, and EffectiveDebateCompleted to sessionStorage
  useEffect(() => {
    writeStoredValue(CURRENT_ROUND_PREFIX + sessionId, String(currentRound));
  }, [sessionId, currentRound]);

  useEffect(() => {
    writeStoredValue(TIMED_OUT_ROUNDS_PREFIX + sessionId, JSON.stringify(timedOutRounds));
  }, [sessionId, timedOutRounds]);

  useEffect(() => {
    if (urlDifficulty) writeStoredValue(DIFFICULTY_STORAGE_PREFIX + sessionId, difficultyStamp + urlDifficulty);
  }, [sessionId, urlDifficulty, difficultyStamp]);

  useEffect(() => {
    writeStoredValue(MESSAGES_STORAGE_PREFIX + sessionId, JSON.stringify(messages));
  }, [sessionId, messages]);

  useEffect(() => {
    if (EffectiveDebateCompleted) {
      writeStoredValue(COMPLETED_STORAGE_PREFIX + sessionId, "1");
    }
  }, [sessionId, EffectiveDebateCompleted]);

  // Never treat turn as expired while waiting for AI Opponent or submitting an argument
  const EffectiveExpired =
    !isWaitingForOpponentInAiMode &&
    !isSubmitting &&
    (isTurnExpired || isCurrentRoundTimedOut || secondsRemaining <= 0);

  const isDebaterTurnInAiMode =
    !EffectiveDebateCompleted &&
    !EffectiveExpired &&
    !isAiGenerating &&
    !isSubmitting &&
    !isWaitingForOpponentInAiMode &&
    !opponentInitFailed &&
    (isP2pOr2v2 || opponentReady) &&
    !pendingTurnEvaluation &&
    !hasDebaterSpokenInCurrentRound &&
    // AI room: the learner's turn opens once the AI has finished reading aloud (or the learner skipped the reading)
    (isP2pOr2v2 || !isAiReadingAloud);

  const mySideLabel = sideLabelOf(myParticipant?.side);
  const currentTurnSideLabel = sideLabelOf(sessionDetails?.currentTurnSide);
  const effectiveExpectedSpeakerUserId: number | null =
    is2v2 &&
    localHandedOffTurn &&
    localHandedOffTurn.roundNumber === currentRound &&
    sideLabelOf(localHandedOffTurn.side) === currentTurnSideLabel
      ? localHandedOffTurn.toUserId
      : sessionDetails?.currentTurn?.expectedSpeakerUserId ?? null;
  const effectiveExpectedSpeakerName: string | null =
    is2v2 &&
    localHandedOffTurn &&
    localHandedOffTurn.roundNumber === currentRound &&
    sideLabelOf(localHandedOffTurn.side) === currentTurnSideLabel
      ? localHandedOffTurn.toName
      : sessionDetails?.currentTurn?.expectedSpeakerName ?? null;
  const effectiveIsMicHandedOff = Boolean(
    (is2v2 &&
      localHandedOffTurn &&
      localHandedOffTurn.roundNumber === currentRound &&
      sideLabelOf(localHandedOffTurn.side) === currentTurnSideLabel) ||
      sessionDetails?.currentTurn?.isMicHandedOff
  );
  const isMandatory2v2Speaker = Boolean(
    is2v2 &&
      isMyP2pTurn &&
      effectiveExpectedSpeakerUserId != null &&
      isSameUserId(effectiveExpectedSpeakerUserId, currentUserId)
  );
  const isLockedToTeammateByTurn = Boolean(
    is2v2 &&
      isMyP2pTurn &&
      effectiveExpectedSpeakerUserId != null &&
      !isSameUserId(effectiveExpectedSpeakerUserId, currentUserId)
  );
  const isTeammateMicActive = Boolean(
    is2v2 &&
      isMyP2pTurn &&
      !isMandatory2v2Speaker &&
      ((remoteSpeakingUser !== null &&
        !isSameUserId(remoteSpeakingUser.userId, currentUserId) &&
        sideLabelOf(sessionDetails?.participants?.find((p) => isSameUserId(p.userId, remoteSpeakingUser.userId))?.side) === mySideLabel) ||
        (remoteMicOpenUser !== null &&
          !isSameUserId(remoteMicOpenUser.userId, currentUserId) &&
          sideLabelOf(sessionDetails?.participants?.find((p) => isSameUserId(p.userId, remoteMicOpenUser.userId))?.side) === mySideLabel))
  );
  const isTeammateSpeaking = isLockedToTeammateByTurn || isTeammateMicActive;
  const micLockReason: "opponent" | "teammate" | null = !isP2pOr2v2
    ? null
    : !isMyP2pTurn
      ? "opponent"
      : isTeammateSpeaking
        ? "teammate"
        : null;

  const myTeamMembers = useMemo(
    () =>
      (sessionDetails?.participants ?? []).filter(
        (p) => !p.isAI && p.userId != null && sideLabelOf(p.side) === mySideLabel
      ),
    [sessionDetails?.participants, mySideLabel]
  );

  // Sync Round 3 votes from sessionDetails whenever loaded/refreshed
  useEffect(() => {
    if (!is2v2 || (currentRound !== 1 && currentRound !== 3)) return;
    const turn = sessionDetails?.currentTurn;
    if (!turn) return;
    if (turn.round3ProSpeakerUserId != null || turn.round3ConSpeakerUserId != null) {
      setRound3SelectedBySide((prev) => ({
        PRO:
          turn.round3ProSpeakerUserId != null
            ? { userId: turn.round3ProSpeakerUserId, name: turn.round3ProSpeakerName }
            : prev.PRO,
        CON:
          turn.round3ConSpeakerUserId != null
            ? { userId: turn.round3ConSpeakerUserId, name: turn.round3ConSpeakerName }
            : prev.CON,
      }));
    }
    if (turn.round3Votes) {
      setRound3VotesBySide((prev) => ({
        ...prev,
        votes: turn.round3Votes ?? prev.votes,
        selectedSpeakerUserId:
          sideLabelOf(turn.side) === mySideLabel && turn.expectedSpeakerUserId != null
            ? turn.expectedSpeakerUserId
            : prev.selectedSpeakerUserId,
        selectedSpeakerName:
          sideLabelOf(turn.side) === mySideLabel && turn.expectedSpeakerName
            ? turn.expectedSpeakerName
            : prev.selectedSpeakerName,
        wasRandom: Boolean(turn.round3SpeakerWasRandom),
      }));
    }
    if (
      !isPreparing &&
      turn.round3SpeakerWasRandom &&
      turn.expectedSpeakerName &&
      !randomR3NotifiedRef.current
    ) {
      randomR3NotifiedRef.current = true;
      setRoomFeedback({
        text: `Hết 1 phút chuẩn bị — Hệ thống đã chọn ngẫu nhiên ${turn.expectedSpeakerName} phát biểu Vòng 3 (Kết luận).`,
        type: "info",
      });
    }
  }, [is2v2, currentRound, isPreparing, mySideLabel, sessionDetails?.currentTurn]);

  const isMatchPaused = Boolean(sessionDetails?.isPaused);
  const [isRejoiningMatch, setIsRejoiningMatch] = useState(false);
  const [connectionToast, setConnectionToast] = useState<{
    message: string;
    tone: "info" | "success" | "warning" | "danger";
  } | null>(null);
  const lastConnectionToastRef = useRef<{ key: string; at: number }>({ key: "", at: 0 });

  const pushConnectionToast = useCallback(
    (key: string, message: string, tone: "info" | "success" | "warning" | "danger") => {
      const now = Date.now();
      if (lastConnectionToastRef.current.key === key && now - lastConnectionToastRef.current.at < 2500) {
        return;
      }
      lastConnectionToastRef.current = { key, at: now };
      setConnectionToast({ message, tone });
    },
    []
  );

  const handleRejoinMatch = useCallback(async () => {
    if (!isBackendSession || isRejoiningMatch) return;
    setIsRejoiningMatch(true);
    try {
      const res = await debateApi.rejoinSession(numSessionId);
      if (res.success && res.data) {
        setSessionDetails(res.data);
        pushConnectionToast(`rejoin-${numSessionId}`, "Đã quay lại trận đấu thành công.", "success");
      } else {
        pushConnectionToast(`rejoin-err-${numSessionId}`, res.message || "Không thể quay lại trận đấu.", "danger");
      }
    } catch {
      pushConnectionToast(`rejoin-err-${numSessionId}`, "Không thể kết nối lại trận đấu. Vui lòng thử lại.", "danger");
    } finally {
      if (!unmountedRef.current) setIsRejoiningMatch(false);
    }
  }, [isBackendSession, isRejoiningMatch, numSessionId, pushConnectionToast]);

  const canSpeak =
    userRoleInRoom === "Debater" &&
    !isAiDeviceSetup &&
    !isMatchPaused &&
    !isPreparing &&
    (isP2pOr2v2
      ? isMyP2pTurn && !isTeammateSpeaking && !isSubmitting && !EffectiveDebateCompleted && !EffectiveExpired
      : isDebaterTurnInAiMode);

  const cannotSpeakReason = userRoleInRoom === "Judge"
    ? "Bạn đang ở chế độ Giám khảo theo dõi trận đấu (Chỉ xem)."
    : userRoleInRoom === "Spectator"
      ? "Bạn đang ở chế độ Giám sát/Khán giả theo dõi trận đấu (Chỉ xem)."
      : EffectiveDebateCompleted
        ? "Đã hoàn thành 3 vòng tranh biện. Nhấn 'Nộp bài' ở góc trên để xem kết quả."
        : isAiDeviceSetup
          ? "Đang chuẩn bị phòng..."
          : isPreparing
          ? prepIsMine === false
            ? `${OPPONENT_PREPARING_TEXT}. Bạn chưa thể nói lúc này.`
            : "Đang trong thời gian chuẩn bị. Bạn được nói khi hết giờ chuẩn bị."
          : opponentInitFailed
            ? "Chưa kết nối được Đối thủ AI. Vui lòng nhấn 'Thử lại' ở thanh thông báo phía trên."
            : opponentError === OPPONENT_SESSION_ID_ERROR
              ? OPPONENT_SESSION_ID_ERROR
              : isOpponentDataConflict
                ? "Phiên này không thể tiếp tục. Vui lòng quay lại và tạo phiên tranh biện mới."
                : !isP2pOr2v2 && !opponentReady
                  ? "AI đang chuẩn bị lập luận..."
                  : pendingTurnEvaluation
                    ? "Chưa chấm được lượt phát biểu trước. Vui lòng nhấn 'Thử lại' ở thanh thông báo phía trên."
                    : isAiGenerating || isWaitingForAiFirstTurn
                      ? "Đối thủ AI đang phản hồi..."
                      : !isP2pOr2v2 && isAiReadingAloud
                        ? "Đối thủ AI đang trình bày, chờ AI nói xong rồi tới lượt bạn"
                      : isSubmitting
                        ? "Đang gửi lập luận..."
                        : isOpponentSpeechMismatch
                          ? "Phiên này không thể tiếp tục. Vui lòng quay lại và tạo phiên tranh biện mới."
                          : isWaitingForOpponentInAiMode
                            ? opponentError
                              ? "Chưa nhận được phản hồi từ Đối thủ AI. Vui lòng nhấn 'Thử lại' ở thanh thông báo phía trên."
                              : "Đang chờ Đối thủ AI hoàn tất lượt phát biểu trong vòng này..."
                            : EffectiveExpired
                              ? isP2pOr2v2
                                ? "Đã hết thời gian phát biểu (00:00). Đang chờ máy chủ cập nhật lượt tiếp theo..."
                                : currentRound < 3
                                  ? `Đã hết thời gian phát biểu (00:00). Nhấn "Sang Vòng ${currentRound + 1}" ở trên để tiếp tục.`
                                  : "Đã hết thời gian phát biểu (00:00). Phiên tranh biện đã hoàn tất."
                              : isLockedToTeammateByTurn
                                ? effectiveIsMicHandedOff
                                  ? `Bạn đã nhường mic lượt này cho đồng đội ${effectiveExpectedSpeakerName || ""}.`
                                  : `Lượt này thuộc về đồng đội ${effectiveExpectedSpeakerName || "của bạn"} (người nói Vòng 1 sẽ nói Vòng 3, đồng đội nói Vòng 2).`
                                : isTeammateSpeaking
                                  ? "Tắt mic (đồng đội đang bật mic) — Chỉ khi đồng đội tắt mic bạn mới có quyền bật mic."
                                : !isMyP2pTurn
                                  ? "Tắt mic (lượt đối thủ) — Đang chờ lượt phát biểu của đối thủ..."
                                  : undefined;

  /** Takes the server clock offset and the start of Round 1 from a session response. */
  const syncServerClock = useCallback((data: DebateSessionResponse) => {
    const offset = serverClockOffsetMs(data.serverTime);
    if (offset !== null) serverOffsetRef.current = offset;
    if (data.preparationEndsAt) {
      // Preparation over while its planned end is still ahead of the server time: it was skipped, so Round 1 began
      // when this response was built, not at the planned end
      const skipped =
        !data.isPreparing &&
        Boolean(data.serverTime) &&
        (parseApiDate(data.preparationEndsAt)?.getTime() ?? 0) > (parseApiDate(data.serverTime)?.getTime() ?? Number.POSITIVE_INFINITY);
      roundOneStartIsoRef.current = skipped ? (data.serverTime as string) : data.preparationEndsAt;
    }
  }, []);

  // The AI session cannot start (no pass): cancel it so no "continue" banner points back to it
  // Never throws: the learner is taken out of the room whether or not the cancel succeeded
  const leaveUnstartableRoom = useCallback(async () => {
    try {
      clearedOnLeaveRef.current = await leaveDebateRoom(sessionId, isBackendSession ? numSessionId : null);
    } catch (err) {
      console.warn("Could not cancel the session that cannot start:", err);
    }
  }, [sessionId, isBackendSession, numSessionId]);

  // Pre-match briefing: read once per (session, user); kept for the tab so a reload does not show it again
  const [briefingSeen, setBriefingSeen] = useState(() => hasSeenMatchBriefing(sessionId, currentUserId));
  useEffect(() => {
    setBriefingSeen(hasSeenMatchBriefing(sessionId, currentUserId));
  }, [sessionId, currentUserId]);
  // Only a debater of a server session reads it; for anyone else it never gates anything
  const briefingApplies = isBackendSession && userRoleInRoom === "Debater" && isParticipant;
  // Someone already spoke (the room reopened in a new tab mid-debate): too late for the briefing, it gates nothing
  const hasAnySpeech = messages.some((m) => Boolean(m.content?.trim()));
  const briefingPending = briefingApplies && !briefingSeen && !hasAnySpeech && !isTopicHidden;
  const acknowledgeBriefing = useCallback(() => {
    markMatchBriefingSeen(sessionId, currentUserId);
    setBriefingSeen(true);
  }, [sessionId, currentUserId]);
  // Opened again from the header's "Hướng dẫn" button: only shows it, never gates the session
  const [briefingReopened, setBriefingReopened] = useState(false);

  // One microphone/camera stream for the whole room: opened on entry, reused by every round, stopped on leaving
  // Only debaters open a camera/microphone; spectators and judges never do
  const isRoomViewer = Boolean(sessionDetails) && userRoleInRoom !== "Debater";
  const devices = useSharedDeviceStream(isBackendSession && !isRoomViewer && !matchEnded && !accessDenied);
  // Opened while the session was still loading, then it turned out I only watch: give the devices back
  const releaseViewerDevices = devices.release;
  useEffect(() => {
    if (isRoomViewer) releaseViewerDevices();
  }, [isRoomViewer, releaseViewerDevices]);
  // Read by loadBackendSession (a ref, so the callback and the effects built on it do not change with the devices)
  // The AI speaks first (it is PRO): its opening is written while the room loads, and recorded when the minute ends
  const [openingPrep, setOpeningPrep] = useState<"idle" | "writing" | "ready" | "error">("idle");
  const preGeneratedOpeningRef = useRef<{ sessionId: string; text: string } | null>(null);
  const preOpeningRequestedRef = useRef<string | null>(null);
  const aiNeedsPreparedOpening = isAiSession && aiSide === "pro";
  // The room is ready when the microphone is (or was skipped), the AI opponent has its plan and, if it speaks first,
  // its opening is written: only then does the session (and its preparation minute) start
  // ...and the learner has read the pre-match briefing, so its reading time is not taken from the preparation minute
  const roomReady =
    devices.devicesReady &&
    opponentReady &&
    (!aiNeedsPreparedOpening || openingPrep === "ready") &&
    (!isAiSession || !briefingPending);
  const roomReadyRef = useRef(false);
  roomReadyRef.current = roomReady;

  // Raised when the preparation clock is restarted: a session read started before then must not overwrite it
  const sessionClockEpochRef = useRef(0);

  const loadBackendSession = useCallback(async (numId: number): Promise<DebateSessionResponse | null> => {
    if (accessDeniedRef.current) return null;
    try {
      const epochAtRequest = sessionClockEpochRef.current;
      const res = await debateApi.getSessionDetails(numId);
      const denied = getNotParticipantMessage(res);
      if (denied) {
        denyAccess(denied);
        return null;
      }
      setSessionAccessChecked(true);
      // The preparation clock was restarted while this request was in flight: its answer is older, drop it
      if (epochAtRequest !== sessionClockEpochRef.current) return null;
      if (res?.success && res.data) {
        setRoomAccessDenied(null);
        setRoomUnavailableMessage(null);
        setRoomUnavailableKind(null);
        setSessionLoadError(null);
        setIsReconnecting(false);
        syncServerClock(res.data);
        setSessionDetails(res.data);
        if (!res.data.isTopicHidden && (res.data.motion || res.data.topic || res.data.title)) {
          setMotionText(res.data.motion || res.data.topic || res.data.title);
        }
        // Sync server-owned status and round for both AI and P2P/2v2 sessions.
        // Note: Backend MapToSessionResponse currently returns debateType=1 for all sessions,
        // so check `participants.some(p => p.isAI)` as the authoritative indicator of AI vs P2P/2v2.
        const serverHasAi = Boolean(res.data.participants?.some((p) => p.isAI));
        const serverIsP2p = !serverHasAi;

        if (
          serverHasAi &&
          (res.data.status === 1 || String(res.data.status) === "Waiting") &&
          // The server's preparation clock runs from the start: begin only once the room is ready
          roomReadyRef.current &&
          startRequestedSessionRef.current !== numId
        ) {
          startRequestedSessionRef.current = numId;
          // No pass left (used up in another tab, or an older session): the dialog, which takes the learner back
          // to the start screen. Any other failure is shown with the Backend's message.
          const onStartFailed = (startErr: unknown) => {
            const passes = getInsufficientPasses(startErr);
            if (passes) {
              setStartOutOfPasses(passes);
              return;
            }
            setRoomFeedback({
              text: getBackendErrorMessage(startErr, "Không thể bắt đầu phiên tranh biện."),
              type: "error",
            });
          };
          debateApi
            .startDebateSession(numId)
            .then((startRes) => {
              if (startRes && startRes.success === false) onStartFailed(startRes);
            })
            .catch(onStartFailed);
        }

        if (serverIsP2p) {
          const stageNum =
            res.data.currentStage === 1 || String(res.data.currentStage) === "Opening"
              ? 1
              : res.data.currentStage === 2 || String(res.data.currentStage) === "Rebuttal"
                ? 2
                : 3;
          setCurrentRound(stageNum);
        }

        if (res.data.status === 3 || String(res.data.status) === "Completed") {
          setIsDebateCompleted(true);
          setSecondsRemaining(0);
        } else if (res.data.status === 4 || String(res.data.status) === "Cancelled") {
          setSecondsRemaining(0);
          setIsRecording(false);
        }
        return res.data;
      }
      if (res && !res.success && ((res.errors as { code?: string } | undefined)?.code === "NOT_PARTICIPANT" || res.message?.includes("không có quyền") || res.message?.includes("đã đầy"))) {
        setRoomAccessDenied(res.message || "Phòng tranh biện đã đầy. Bạn không có quyền truy cập vào phòng này.");
        void debateHubService.disconnect();
      } else if (res && !res.success && (res.message?.toLowerCase().includes("not found") || res.message?.includes("không tồn tại"))) {
        setRoomUnavailableKind("not_found");
        setRoomUnavailableMessage("Không tìm thấy phiên tranh biện này.");
        void debateHubService.disconnect();
      } else if (res && !res.success) {
        setSessionLoadError(res.message || "Không thể tải thông tin phiên tranh biện. Vui lòng thử lại.");
      }
      return null;
    } catch (e) {
      const denied = getNotParticipantMessage(e);
      if (denied) {
        denyAccess(denied);
        return null;
      }
      setSessionAccessChecked(true);
      const ended = getCompetitionMatchEnded(e);
      if (ended) {
        setIsReconnecting(false);
        setMatchEnded(ended);
        return null;
      }
      const errObj = e as {
        message?: string;
        errors?: { code?: string };
        response?: { status?: number; data?: { message?: string; errors?: { code?: string } } };
      };
      const errCode = errObj?.errors?.code || errObj?.response?.data?.errors?.code;
      const errMsg = errObj?.response?.data?.message || errObj?.message || "";
      if (
        errCode === "NOT_PARTICIPANT" ||
        errObj?.response?.status === 403 ||
        errMsg.includes("không có quyền") ||
        errMsg.includes("đã đầy")
      ) {
        setRoomAccessDenied(errMsg || "Phòng tranh biện đã đầy. Bạn không có quyền truy cập vào phòng này.");
        void debateHubService.disconnect();
        return null;
      }
      if (
        errObj?.response?.status === 404 ||
        errMsg.toLowerCase().includes("not found") ||
        errMsg.includes("không tồn tại")
      ) {
        setRoomUnavailableKind("not_found");
        setRoomUnavailableMessage("Không tìm thấy phiên tranh biện này.");
        void debateHubService.disconnect();
        return null;
      }
      const status = errObj?.response?.status;
      if (status && status >= 500) {
        setSessionLoadError("Lỗi hệ thống khi tải phiên tranh biện. Vui lòng thử lại sau giây lát.");
      } else if (isP2pOr2v2) {
        setIsReconnecting(true);
        setConnectionBanner("reconnecting");
      } else {
        setSessionLoadError(getDebateErrorMessage(e, "Không tải được thông tin phiên tranh biện. Vui lòng thử lại."));
        setRoomFeedback({
          text: getDebateErrorMessage(e, "Không tải được thông tin phiên tranh biện."),
          type: "error",
        });
      }
      console.error("Error fetching session details:", e);
      return null;
    }
  }, [isP2pOr2v2, syncServerClock, denyAccess]);

  // The devices became ready (or the learner chose to go on without a microphone): the session may start now
  // (a load that finds the session already started by an earlier one does nothing, so this never starts it twice)
  const isAiAwaitingStart =
    isBackendSession &&
    Boolean(sessionDetails?.participants?.some((p) => p.isAI)) &&
    (sessionDetails?.status === 1 || String(sessionDetails?.status) === "Waiting");
  useEffect(() => {
    if (roomReady && isAiAwaitingStart) void loadBackendSession(numSessionId);
  }, [roomReady, isAiAwaitingStart, numSessionId, loadBackendSession]);
  const isAiAwaitingStartRef = useRef(false);
  isAiAwaitingStartRef.current = isAiAwaitingStart;

  // Resolves to the loaded speeches, or null when the transcript could not be read.
  const loadBackendTranscript = useCallback(
    async (numId: number): Promise<DebateRoomMessage[] | null> => {
      if (accessDeniedRef.current) return null;
      try {
        const res = await debateApi.getTranscript(numId);
        const denied = getNotParticipantMessage(res);
        if (denied) {
          denyAccess(denied);
          return null;
        }
        if (!res?.success || !res.data?.arguments) return null;
        if (res.data.arguments.length > 0) {
          const loadedMsgs: DebateRoomMessage[] = res.data.arguments.map((arg) => {
            const stageNum =
              arg.stage === 1 || String(arg.stage) === "Opening"
                ? 1
                : arg.stage === 2 || String(arg.stage) === "Rebuttal"
                  ? 2
                  : 3;
            return {
              id: `arg-${arg.argumentId}`,
              argumentId: arg.argumentId,
              speaker: arg.isAI ? "AI" : "Debater",
              speakerName: arg.speakerName || (arg.isAI ? "Đối thủ AI" : "Bạn"),
              side: arg.side === 1 || String(arg.side) === "PRO" ? "Ủng hộ" : "Phản đối",
              stage: stageNum === 1 ? "Mở đầu" : stageNum === 2 ? "Phản biện" : "Kết luận",
              roundNumber: stageNum,
              timestamp: arg.submittedAt
                ? new Date(arg.submittedAt).toLocaleTimeString("vi-VN", {
                  hour: "2-digit",
                  minute: "2-digit",
                })
                : "",
              content: arg.content,
              isCurrentUser:
                arg.userId !== undefined && arg.userId !== null
                  ? isSameUserId(arg.userId, currentUserId)
                  : !arg.isAI && (!user?.fullName || arg.speakerName === user.fullName || !isP2pOr2v2),
              speakerUserId: arg.userId ?? undefined,
              wordCount: arg.wordCount ?? (arg.content ? arg.content.trim().split(/\s+/).length : null),
              durationSeconds: arg.durationSeconds ?? null,
              deliveryAnalytics: normalizeDeliveryAnalytics(arg.deliveryAnalytics) ?? null,
            };
          });
          // An AI speech still waiting to be recorded is not in the transcript yet: it stays on screen
          setMessages((prev) => {
            const waiting = prev.filter(
              (m) =>
                m.pending &&
                !loadedMsgs.some((l) => l.speaker === "AI" && l.roundNumber === m.roundNumber)
            );
            return waiting.length > 0 ? [...loadedMsgs, ...waiting] : loadedMsgs;
          });
          if (!isP2pOr2v2) {
            let recoveredRound = 1;
            for (let r = 1; r <= 2; r++) {
              const hasDebater = loadedMsgs.some((m) => m.roundNumber === r && m.speaker === "Debater");
              const hasAi = loadedMsgs.some((m) => m.roundNumber === r && m.speaker === "AI");
              if (hasDebater && hasAi) {
                recoveredRound = r + 1;
              } else {
                break;
              }
            }
            setCurrentRound((prev) => (prev < recoveredRound ? recoveredRound : prev));
          }
          return loadedMsgs;
        }
        return [];
      } catch (e) {
        const denied = getNotParticipantMessage(e);
        if (denied) {
          denyAccess(denied);
          return null;
        }
        console.warn("Error fetching transcript:", e);
        return null;
      }
    },
    [user?.fullName, isP2pOr2v2, currentUserId, denyAccess]
  );

  // Unique turn key for wall-clock deadline & single-execution timeout handling
  const activeTurnKey = isP2pOr2v2
    ? `${sessionId}_p2p_s${sessionDetails?.currentStage ?? currentRound}_t${sessionDetails?.currentTurnSide ?? 1}_m${messages.length}`
    : `${sessionId}_ai_r${currentRound}_${debaterSide}`;

  // Reset local expired flag when switching to a brand-new turn that hasn't expired
  useEffect(() => {
    const alreadyExpiredInStorage =
      sessionStorage.getItem(EXPIRED_STORAGE_PREFIX + activeTurnKey) === "1";
    const roundAlreadyTimedOut =
      !isP2pOr2v2 && timedOutRounds.includes(currentRound) && !hasDebaterSpokenInCurrentRound;
    setIsTurnExpired(
      !hasDebaterSpokenInCurrentRound && (alreadyExpiredInStorage || roundAlreadyTimedOut)
    );
  }, [activeTurnKey, isP2pOr2v2, timedOutRounds, currentRound, hasDebaterSpokenInCurrentRound]);

  // Single-execution timeout handler when countdown reaches 00:00
  const handleTurnTimeout = useCallback(
    (turnKey: string) => {
      if (handledTimeoutKeyRef.current === turnKey) return;
      // Never mark a round or the debate complete via timer while AI is responding or after Debater already spoke in this round
      if (
        isSubmittingRef.current ||
        isAiGeneratingRef.current ||
        isSubmitting ||
        isAiGenerating ||
        EffectiveDebateCompleted ||
        (!isP2pOr2v2 &&
          (submittedRoundsRef.current.has(currentRound) ||
            hasDebaterSpokenInCurrentRound ||
            isWaitingForOpponentInAiMode))
      ) {
        return;
      }

      handledTimeoutKeyRef.current = turnKey;

      // Time is up: auto-submit either what the speaker wrote, or a default timeout notice if empty (for AI, P2P, 2v2, Challenge, Competition)
      const isMyTurnToSpeak =
        (!isP2pOr2v2 || isMyP2pTurn) && userRoleInRoom === "Debater";
      if (isMyTurnToSpeak) {
        const hasWritten = Boolean(argumentTextRef.current.trim());
        const fallbackText = hasWritten ? undefined : "(Thí sinh không đưa ra phát biểu - Hết thời gian)";
        // If the speaker was actively recording with mic/camera when 00:00 hit, finalize & analyze before submitting
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
          setRoomFeedback({
            text: "Hết giờ! Đang hoàn tất phân tích lượt nói và tự động nộp...",
            type: "info",
          });
          void stopRecordingAndSubmitRef.current({ autoSubmit: true, fallbackText });
          return;
        }
        setIsRecording(false);
        void sendArgumentRef.current({ auto: true, fallbackText });
        setRoomFeedback({
          text: hasWritten
            ? "Hết giờ, đã tự động nộp phần bạn đã viết."
            : "Hết thời gian phát biểu! Hệ thống tự động chuyển lượt.",
          type: hasWritten ? "success" : "warning",
        });
        return;
      }

      const roundLabel =
        currentRound === 1 ? "Mở đầu" : currentRound === 2 ? "Phản biện" : "Kết luận";

      if (isP2pOr2v2) {
        // Backend owns turn transitions in P2P/2v2 mode: do not mark the whole round as timed out
        // when only one side's turn expired; notify clearly which side ran out of time and sync.
        writeStoredValue(EXPIRED_STORAGE_PREFIX + turnKey, "1");
        setSecondsRemaining(0);
        setIsTurnExpired(true);
        setIsRecording(false);

        const expiredSideLabel =
          sessionDetails?.currentTurnSide === 1 || String(sessionDetails?.currentTurnSide) === "PRO"
            ? "phe Ủng hộ"
            : "phe Phản đối";

        setRoomFeedback({
          text: `Đã hết thời gian lượt của ${expiredSideLabel} (Vòng ${currentRound} - ${roundLabel}). Đang chuyển sang lượt tiếp theo...`,
          type: "warning",
        });
        if (isBackendSession) {
          loadBackendSession(numSessionId);
          loadBackendTranscript(numSessionId);
        }
        return;
      }

      writeStoredValue(EXPIRED_STORAGE_PREFIX + turnKey, "1");

      setSecondsRemaining(0);
      setIsTurnExpired(true);
      setIsRecording(false);
      setTimedOutRounds((prev) => (prev.includes(currentRound) ? prev : [...prev, currentRound]));
    },
    [
      EffectiveDebateCompleted,
      currentRound,
      currentUserId,
      hasDebaterSpokenInCurrentRound,
      is2v2,
      isAiGenerating,
      isBackendSession,
      isMyP2pTurn,
      isP2pOr2v2,
      isSubmitting,
      isWaitingForOpponentInAiMode,
      loadBackendSession,
      loadBackendTranscript,
      messages,
      numSessionId,
      sessionDetails?.currentTurnSide,
      userRoleInRoom,
    ]
  );

  // Explicit round advancement after a timeout in Round 1 or Round 2 (AI Practice Mode)
  const handleAdvanceTimedOutRound = useCallback(() => {
    if (isP2pOr2v2 || EffectiveDebateCompleted || currentRound >= 3) return;

    const nextRound = currentRound + 1;
    const nextRoundLabel = nextRound === 2 ? "Phản biện" : "Kết luận";
    const nextTurnKey = `${sessionId}_ai_r${nextRound}_${debaterSide}`;

    // Initialize a fresh wall-clock deadline for the new round
    const nextDeadlineMs = Date.now() + SUBSEQUENT_ROUND_SECONDS * 1000;
    writeStoredValue(DEADLINE_STORAGE_PREFIX + nextTurnKey, String(nextDeadlineMs));
    removeStoredValue(EXPIRED_STORAGE_PREFIX + nextTurnKey);

    handledTimeoutKeyRef.current = null;
    setIsTurnExpired(false);
    setSecondsRemaining(SUBSEQUENT_ROUND_SECONDS);
    setCurrentRound(nextRound);
    setRoomFeedback({
      text: `Đã chuyển sang Vòng ${nextRound} (${nextRoundLabel}). Đến lượt bạn phát biểu.`,
      type: "success",
    });
  }, [EffectiveDebateCompleted, currentRound, debaterSide, isP2pOr2v2, sessionId]);

  // Wall-clock countdown timer — resilient to re-renders, Strict Mode, tab switching, and page refreshes
  const isWaitingInLobby =
    isBackendSession &&
    isP2pOr2v2 &&
    (isLoadingBackendSession ||
      sessionDetails?.status === 1 ||
      String(sessionDetails?.status) === "Waiting");

  const isTerminalBackendStatus =
    sessionDetails?.status === 3 ||
    sessionDetails?.status === 4 ||
    String(sessionDetails?.status) === "Completed" ||
    String(sessionDetails?.status) === "Cancelled";

  // Competition staff (owner/judge, not a player) opened the player room: switch to the watch page.
  // The leave guard is off first (it would ask to leave and cancel the room), then the effect navigates.
  const [watchRedirect, setWatchRedirect] = useState(false);
  useEffect(() => {
    if (watchRedirect) navigate(`/organizer/sessions/${numSessionId}/watch`, { replace: true });
  }, [watchRedirect, navigate, numSessionId]);

  // Active-debate navigation protection for AI 1v1, P2P 1v1, and P2P 2v2:
  // - Never blocks while waiting for players in the P2P/2v2 lobby
  // - Automatically disabled once the debate is completed, canceled, or terminal
  const isDebateActivelyInProgress =
    !matchEnded &&
    !isLoadingBackendSession &&
    !EffectiveDebateCompleted &&
    !isTerminalBackendStatus &&
    !isWaitingInLobby &&
    (isP2pOr2v2
      ? sessionDetails?.status === 2 || String(sessionDetails?.status) === "InProgress"
      : true);

  const {
    isConfirmOpen: isLeaveConfirmOpen,
    isLeaving,
    requestExit,
    confirmLeave,
    cancelLeave,
  } = useDebateNavigationGuard({
    // Leaving a waiting room cancels it too, once the Backend can: then it needs the same confirmation.
    // Not while the session is loading: it may be a running AI debate, which the user did not choose to cancel.
    // Staff of a competition match are not players: they go to the watch page without the leave flow.
    when:
      !watchRedirect &&
      !matchEnded &&
      !kickedNotice &&
      !cancelledNotice &&
      !roomAccessDenied &&
      !roomUnavailableMessage &&
      !accessDenied &&
      // The session could not start for lack of passes: the dialog leaves the room itself (backdrop and Escape too)
      !startOutOfPasses &&
      (isDebateActivelyInProgress || isCompetitionLive || (isDebateLeaveEnabled() && isWaitingInLobby && !isLoadingBackendSession)),
    defaultExitPath: "/debater/dashboard",
    beforeUnloadMessage: isCompetitionLive ? COMPETITION_DISCONNECT_WARNING : "",
    onBeforeLeave: async () => {
      // A player leaving a competition match that is being played forfeits: the server says so, then "Cuộc thi của tôi"
      if (isCompetitionLive) {
        let notice: string;
        try {
          const res = await debateApi.leaveSession(numSessionId);
          notice = res?.message || COMPETITION_LEFT_MESSAGE;
        } catch (err) {
          // Not left (e.g. the debate just ended): stay in the room and say why
          setRoomFeedback({ text: getDebateErrorMessage(err, "Không rời trận được. Vui lòng thử lại."), type: "error" });
          void loadBackendSession(numSessionId);
          return false;
        }
        clearDebateRoomStorage(sessionId);
        clearedOnLeaveRef.current = true;
        return { to: MY_COMPETITIONS_PATH, state: { notice } };
      }
      clearedOnLeaveRef.current = await leaveDebateRoom(sessionId, isBackendSession ? numSessionId : null);
    },
  });

  // Voice call with the teammate (2v2 and team competition rooms) while the preparation minute runs
  const myCallParticipant = sessionDetails?.participants?.find((p) => isSameUserId(p.userId, currentUserId));
  const callTeammate =
    myCallParticipant && !myCallParticipant.isAI
      ? sessionDetails?.participants?.find(
        (p) =>
          !p.isAI &&
          p.userId !== null &&
          p.userId !== undefined &&
          !isSameUserId(p.userId, currentUserId) &&
          p.side !== null &&
          p.side !== undefined &&
          p.side === myCallParticipant.side
      )
      : undefined;
  const isBothTeamsOpeningPrep =
    is2v2 &&
    (currentRound === 1 || currentRound === 3) &&
    messages.filter((m) => m.roundNumber === currentRound && !m.pending && Boolean(m.content?.trim())).length === 0;

  const teamCall = useTeamCall({
    eligible: isBackendSession && userRoleInRoom === "Debater" && Boolean(callTeammate),
    // Both PRO and CON can discuss privately with their teammate during Round 1 & Round 3 opening preparation;
    // on single-side mid-round prep, only the preparing side opens its team call.
    isPreparing: isPreparing && (prepIsMine === true || isBothTeamsOpeningPrep),
    sessionEnded: EffectiveDebateCompleted || isTerminalBackendStatus,
    sessionId: numSessionId,
    myUserId: currentUserId === null || currentUserId === undefined ? null : Number(currentUserId),
    teammate: callTeammate ? { userId: Number(callTeammate.userId), name: callTeammate.speakerName || "" } : null,
    preparationEndsAt,
    serverOffsetRef,
    acquireStream: async () => (await devices.acquire()).stream,
    fetchIceServers: (id) => debateApi.getIceServers(id),
    sendSignal: (type, payload) => debateHubService.sendTeamCallSignal(type, payload),
  });
  teamCallHandlersRef.current = { handleSignal: teamCall.handleSignal, handleEnded: teamCall.handleEnded };

  // Live WebRTC video + audio between human participants in P2P (1v1 & 2v2) rooms
  const p2pPeers = useMemo<P2pPeerInfo[]>(() => {
    if (!isP2pOr2v2 || !sessionDetails?.participants) return [];
    const myNumId = typeof currentUserId === "number" ? currentUserId : Number(currentUserId);
    return sessionDetails.participants
      .filter((p) => !p.isAI && p.userId != null && Number(p.userId) !== myNumId)
      .map((p) => {
        const isProSide = p.side === 1 || String(p.side) === "PRO";
        const isOpponent = mySide != null ? p.side !== mySide : true;
        return {
          userId: Number(p.userId),
          name: p.speakerName || "Đối thủ",
          sideLabel: isProSide ? "Ủng hộ" : "Phản đối",
          isOpponent,
          avatarUrl: p.avatarUrl ?? null,
          connectionStatus: p.connectionStatus ?? "Connected",
        };
      });
  }, [isP2pOr2v2, sessionDetails?.participants, currentUserId, mySide]);

  const myNumericUserId = currentUserId != null && Number.isFinite(Number(currentUserId)) ? Number(currentUserId) : null;
  // Auto-mute outbound WebRTC mic whenever it is NOT my turn or teammate holds mic/turn (never lock mandatory speaker)
  const isP2pMicMutedByTurn =
    isP2pOr2v2 &&
    (!isMyP2pTurn ||
      isTeammateSpeaking ||
      (!isMandatory2v2Speaker && remoteSpeakingUser !== null && !isSameUserId(remoteSpeakingUser.userId, currentUserId)));
  // P2P mutual preparation ready state (when all human debaters click ready, Backend starts the round immediately)
  const [prepReadyUserIds, setPrepReadyUserIds] = useState<number[]>([]);
  const [isMarkingPrepReady, setIsMarkingPrepReady] = useState(false);

  useEffect(() => {
    if (!isPreparing) {
      setPrepReadyUserIds([]);
      setIsMarkingPrepReady(false);
    }
  }, [isPreparing, currentRound]);

  const handleMarkPreparationReady = useCallback(async () => {
    if (!isBackendSession || !isP2pOr2v2 || !isPreparing || isMarkingPrepReady) return;
    setIsMarkingPrepReady(true);
    try {
      const res = await debateHubService.markPreparationReady();
      if (res?.ok && myNumericUserId !== null) {
        setPrepReadyUserIds((prev) => (prev.includes(myNumericUserId) ? prev : [...prev, myNumericUserId]));
      }
      if (res?.allReady) {
        await loadBackendSession(numSessionId);
      }
    } finally {
      setIsMarkingPrepReady(false);
    }
  }, [isBackendSession, isP2pOr2v2, isPreparing, isMarkingPrepReady, myNumericUserId, loadBackendSession, numSessionId]);

  teamCallBusyRef.current = teamCall.isBusy;
  // When the call ends, tell the room the real speaking state again (it was not sent while the call was on)
  useEffect(() => {
    if (isBackendSession && !teamCall.isBusy) debateHubService.sendSpeakingStatus(isRecording);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teamCall.isBusy]);

  // Notes card: only for a debater, in every kind of room. After the debate ends, leaving the room deletes the notes.
  const isNotesDebater = userRoleInRoom === "Debater";
  const notes = useDebateNotes({
    sessionId,
    userId: currentUserId,
    enabled: isNotesDebater,
    ended: EffectiveDebateCompleted || isTerminalBackendStatus,
    roundLabel: displayRoundLabel,
  });

  const isSessionCancelled = sessionDetails?.status === 4 || String(sessionDetails?.status) === "Cancelled";

  // Persist active session metadata for recovery after refresh/reconnect; clear when terminal
  useEffect(() => {
    if (isDebateActivelyInProgress) {
      const searchStr = searchParams.toString();
      const fullUrl = `/debater/debate/${sessionId}${searchStr ? `?${searchStr}` : ""}`;
      saveActiveDebateSession({
        sessionId,
        url: fullUrl,
        mode: roomMode,
        topicTitle: motionText,
        updatedAt: Date.now(),
      });
    } else if (EffectiveDebateCompleted || isTerminalBackendStatus) {
      clearActiveDebateSession(sessionId);
    }
  }, [
    EffectiveDebateCompleted,
    isDebateActivelyInProgress,
    isTerminalBackendStatus,
    motionText,
    roomMode,
    searchParams,
    sessionId,
  ]);

  // Monitor browser online/offline status for reconnection indicator without resetting timers
  useEffect(() => {
    const handleOffline = () => {
      if (isDebateActivelyInProgress) {
        setIsReconnecting(true);
      }
    };
    const handleOnline = () => {
      setIsReconnecting(false);
      if (isBackendSession) {
        loadBackendSession(numSessionId);
        if (isP2pOr2v2 && !isLoadingBackendSession) {
          loadBackendTranscript(numSessionId);
        }
      }
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [
    isBackendSession,
    isDebateActivelyInProgress,
    isP2pOr2v2,
    isLoadingBackendSession,
    loadBackendSession,
    loadBackendTranscript,
    numSessionId,
  ]);

  const isCountdownActive =
    !isWaitingInLobby &&
    !isMatchPaused &&
    // The preparation has its own clock: the speaking clock starts with Round 1
    !isPreparing &&
    !EffectiveDebateCompleted &&
    !isSubmitting &&
    !isAiGenerating &&
    !isAiReadingAloud &&
    // The learner has stopped speaking: the time the analysis takes is not theirs (a timeout here would send an
    // empty turn and lose the recording)
    !isAnalyzingMultimodal &&
    !isWaitingForOpponentInAiMode &&
    (isP2pOr2v2 || (opponentReady && !hasDebaterSpokenInCurrentRound));

  // A preparation minute just ended: the turn that follows starts now (P2P: at currentTurn.startedAt). A deadline
  // written before the minute (e.g. when the AI's reading ended) must not count, so it is dropped here, before the
  // countdown below reads it
  const wasPreparingForTurnRef = useRef(isPreparing);
  useEffect(() => {
    const was = wasPreparingForTurnRef.current;
    wasPreparingForTurnRef.current = isPreparing;
    if (!was || isPreparing || EffectiveDebateCompleted || unmountedRef.current) return;
    removeStoredValue(DEADLINE_STORAGE_PREFIX + activeTurnKey);
    removeStoredValue(EXPIRED_STORAGE_PREFIX + activeTurnKey);
    handledTimeoutKeyRef.current = null;
    setIsTurnExpired(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPreparing]);

  // While the AI reads aloud, the learner's turn has not really begun: when the reading ends (or is stopped), the turn
  // gets its full time from that moment instead of the deadline written when the AI turn arrived
  const wasAiReadingRef = useRef(false);
  useEffect(() => {
    const wasReading = wasAiReadingRef.current;
    wasAiReadingRef.current = isAiReadingAloud;
    if (!wasReading || isAiReadingAloud || isP2pOr2v2 || EffectiveDebateCompleted) return;
    if (hasDebaterSpokenInCurrentRound || unmountedRef.current) return;
    // Only when it really is the learner's turn now (not while sending, nor while the AI writes its next turn)
    if (isSubmittingRef.current || isAiGenerating || isWaitingForOpponentInAiMode || !opponentReady) return;
    if (sessionStorage.getItem(EXPIRED_STORAGE_PREFIX + activeTurnKey) === "1") return;
    const fullSeconds =
      sessionDetails?.currentTurn?.timeLimitSeconds ||
      (currentRound === 1 ? ROUND_1_DEFAULT_SECONDS : SUBSEQUENT_ROUND_SECONDS);
    writeStoredValue(DEADLINE_STORAGE_PREFIX + activeTurnKey, String(Date.now() + fullSeconds * 1000));
    setSecondsRemaining(fullSeconds);
  }, [
    isAiReadingAloud,
    isP2pOr2v2,
    EffectiveDebateCompleted,
    hasDebaterSpokenInCurrentRound,
    activeTurnKey,
    currentRound,
    isAiGenerating,
    isWaitingForOpponentInAiMode,
    opponentReady,
    sessionDetails?.currentTurn?.timeLimitSeconds,
  ]);

  useEffect(() => {
    if (EffectiveDebateCompleted) {
      setSecondsRemaining(0);
      return;
    }

    if (!isCountdownActive) {
      return;
    }

    // Check if this turn has already expired previously (e.g. before page refresh or re-render)
    const alreadyExpired =
      sessionStorage.getItem(EXPIRED_STORAGE_PREFIX + activeTurnKey) === "1" ||
      (!isP2pOr2v2 && timedOutRounds.includes(currentRound) && !hasDebaterSpokenInCurrentRound);

    if (alreadyExpired) {
      setSecondsRemaining(0);
      setIsTurnExpired(true);
      handleTurnTimeout(activeTurnKey);
      return;
    }

    const defaultDurationSec =
      sessionDetails?.currentTurn?.timeLimitSeconds
        ? sessionDetails.currentTurn.timeLimitSeconds
        : currentRound === 1
          ? ROUND_1_DEFAULT_SECONDS
          : SUBSEQUENT_ROUND_SECONDS;

    const serverTurnStartMs =
      sessionDetails?.currentTurn?.startedAt
        ? serverTimeToLocalMs(sessionDetails.currentTurn.startedAt, serverOffsetRef.current)
        : null;

    let deadlineMs =
      isP2pOr2v2 && serverTurnStartMs
        ? serverTurnStartMs + defaultDurationSec * 1000
        : readStoredNumber(DEADLINE_STORAGE_PREFIX + activeTurnKey);
    if (!deadlineMs || deadlineMs <= 0) {
      // Fallback to Round 1 server start or local now when per-turn server start isn't present.
      const roundOneStartMs =
        currentRound === 1 && roundOneStartIsoRef.current && (isP2pOr2v2 || aiSide !== "pro")
          ? serverTimeToLocalMs(roundOneStartIsoRef.current, serverOffsetRef.current)
          : null;
      const authoritativeStartMs = roundOneStartMs ?? Date.now();
      deadlineMs = authoritativeStartMs + defaultDurationSec * 1000;
    }
    writeStoredValue(DEADLINE_STORAGE_PREFIX + activeTurnKey, String(deadlineMs));

    const syncClock = () => {
      const remaining = Math.max(0, Math.ceil((deadlineMs! - Date.now()) / 1000));
      setSecondsRemaining(remaining);
      if (remaining <= 0) {
        handleTurnTimeout(activeTurnKey);
      }
    };

    syncClock();
    const intervalId = setInterval(syncClock, 250);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        syncClock();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
    };
  }, [
    EffectiveDebateCompleted,
    activeTurnKey,
    currentRound,
    handleTurnTimeout,
    hasDebaterSpokenInCurrentRound,
    isCountdownActive,
    isP2pOr2v2,
    sessionDetails?.currentTurn?.startedAt,
    sessionDetails?.currentTurn?.timeLimitSeconds,
    timedOutRounds,
  ]);

  // Polling & initial recovery for backend sessions
  useEffect(() => {
    if (!isBackendSession || accessDenied) return;

    loadBackendSession(numSessionId);
    // Recover submitted speeches on mount/refresh for both P2P and AI sessions
    // (`loadBackendTranscript` preserves any pending local AI speeches not yet recorded).
    if (!isLoadingBackendSession) {
      loadBackendTranscript(numSessionId);
    }

    // A finished or cancelled session cannot change any more: one load above is enough
    if (isTerminalBackendStatus || EffectiveDebateCompleted) return;

    const interval = setInterval(() => {
      if (isAiPresentingRef.current) return;
      loadBackendSession(numSessionId);
      if (!isP2pOr2v2) return;

      if (sessionDetails?.status === 1) {
        debateApi
          .getPendingSwapRequests(numSessionId)
          .then((res) => {
            if (res?.success && Array.isArray(res.data)) {
              setPendingSwapRequests(res.data);
            }
          })
          .catch(() => { });
      } else if (sessionDetails?.status === 2) {
        loadBackendTranscript(numSessionId);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [
    isBackendSession,
    accessDenied,
    isP2pOr2v2,
    isLoadingBackendSession,
    numSessionId,
    sessionDetails?.status,
    loadBackendSession,
    loadBackendTranscript,
    isTerminalBackendStatus,
    EffectiveDebateCompleted,
  ]);

  // Auto-dismiss transient roomFeedback after 6 seconds
  useEffect(() => {
    if (!roomFeedback) return;
    const timer = setTimeout(() => {
      setRoomFeedback(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [roomFeedback]);

  // ── Round announcements: one banner per (session, round), also after a reload ──
  // announceRound only marks the round as new; the banner itself waits until the AI has finished writing and reading
  const [pendingRoundBanner, setPendingRoundBanner] = useState<{ round: number; label: string } | null>(null);
  const announceRound = useCallback(
    (round: number, label?: string) => {
      if (hasShownRoundBanner(sessionId, round)) return;
      setPendingRoundBanner((prev) =>
        prev && prev.round === round
          ? { round, label: label || prev.label }
          : { round, label: label || roundLabelOf(round) }
      );
    },
    [sessionId]
  );

  const isAiBusy = isAiReadingAloud || isAiGenerating || liveAiSpeech !== null;
  useEffect(() => {
    if (!pendingRoundBanner || isAiBusy) return;
    setPendingRoundBanner(null);
    // Marked only now that it really shows: a repeat (second event, reload) never shows it again
    if (hasShownRoundBanner(sessionId, pendingRoundBanner.round)) return;
    markRoundBannerShown(sessionId, pendingRoundBanner.round);
    setRoundBanner(pendingRoundBanner);
  }, [pendingRoundBanner, isAiBusy, sessionId]);

  useEffect(() => {
    if (!roundBanner) return;
    const timer = setTimeout(() => setRoundBanner(null), 3000);
    return () => clearTimeout(timer);
  }, [roundBanner]);

  // Round 1 begins when the preparation ends (the countdown, "Bắt đầu ngay", or the server saying so)
  const wasPreparingRef = useRef(false);
  useEffect(() => {
    if (wasPreparingRef.current && !isPreparing) announceRound(displayRound, roundLabelOf(displayRound));
    wasPreparingRef.current = isPreparing;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPreparing, announceRound]);

  // The round changed on this side (AI practice moves on by itself; P2P follows the server)
  const previousRoundRef = useRef(currentRound);
  useEffect(() => {
    const previous = previousRoundRef.current;
    previousRoundRef.current = currentRound;
    if (currentRound > previous && !isPreparing) announceRound(currentRound);
  }, [currentRound, isPreparing, announceRound]);

  // The reading is over (by itself, or skipped), or there is none: ask the server to count the minute from now.
  // A reading stopped by the learner recording, or by turning read-aloud off, does not restart it.
  useEffect(() => {
    if (!restartCandidate || isAiReadingAloud || isAiGenerating) return;
    const { key } = restartCandidate;
    setRestartCandidate(null);
    const reason = stopReasonRef.current;
    stopReasonRef.current = null;
    if (reason === "recording" || reason === "toggle") return;
    if (restartedKeysRef.current.has(key) || !isBackendSession || unmountedRef.current) return;
    if (typeof debateApi.restartPreparation !== "function") return;
    restartedKeysRef.current.add(key);
    setIsRestartingPreparation(true);
    void (async () => {
      try {
        // A request that never answers must not hide the clock for ever
        const res = await Promise.race([
          debateApi.restartPreparation(numSessionId),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error("restart-preparation timed out")), 10_000)),
        ]);
        if (unmountedRef.current || !res?.success || !res.data) return;
        sessionClockEpochRef.current += 1;
        syncServerClock(res.data);
        setSessionDetails(res.data);
      } catch (restartErr) {
        // The clock simply stays as the server last reported it
        console.warn("Could not restart the preparation clock:", restartErr);
      } finally {
        if (!unmountedRef.current) setIsRestartingPreparation(false);
      }
    })();
  }, [restartCandidate, isAiReadingAloud, isAiGenerating, isBackendSession, numSessionId, syncServerClock]);

  // ── Preparation before Round 1, counted on the server clock ──
  useEffect(() => {
    if (!isPreparing || !preparationEndsAt || isAiPresenting || isMatchPaused) {
      if (!isMatchPaused) setPrepClockExpired(false);
      return;
    }
    const tick = () => {
      const left = secondsUntilServerTime(preparationEndsAt, serverOffsetRef.current);
      setPrepSecondsLeft(left);
      setPrepClockExpired(left <= 0);
    };
    tick();
    const intervalId = setInterval(tick, 250);
    return () => clearInterval(intervalId);
  }, [isPreparing, preparationEndsAt, isAiPresenting, isMatchPaused]);

  // The countdown is over: read the session again (it now has the Active turn) and keep asking until the server
  // says Round 1 has begun, even when this machine's clock runs ahead of the server's
  useEffect(() => {
    if (!isPreparing || !prepClockExpired || !isBackendSession) return;
    let inFlight = false;
    const refresh = () => {
      if (inFlight) return; // a slow answer must not pile up requests
      inFlight = true;
      void loadBackendSession(numSessionId).finally(() => {
        inFlight = false;
      });
    };
    refresh();
    const intervalId = setInterval(refresh, 1000);
    return () => clearInterval(intervalId);
  }, [isPreparing, prepClockExpired, isBackendSession, numSessionId, loadBackendSession]);

  // Another session in the same room component: nothing of the previous one's rounds carries over
  useEffect(() => {
    setLastRoundEvent(null);
    setRoundBanner(null);
    setPendingRoundBanner(null);
  }, [sessionId]);

  const handleSkipPreparation = useCallback(async () => {
    if (!isBackendSession || isSkippingPreparationRef.current) return;
    isSkippingPreparationRef.current = true;
    setIsSkippingPreparation(true);
    try {
      const res = await debateApi.skipPreparation(numSessionId);
      if (res?.success && res.data) {
        syncServerClock(res.data);
        setSessionDetails(res.data);
      } else {
        setRoomFeedback({ text: getDebateErrorMessage(res, "Không thể bỏ qua thời gian chuẩn bị."), type: "error" });
      }
    } catch (skipErr) {
      setRoomFeedback({ text: getDebateErrorMessage(skipErr, "Không thể bỏ qua thời gian chuẩn bị."), type: "error" });
      void loadBackendSession(numSessionId);
    } finally {
      isSkippingPreparationRef.current = false;
      setIsSkippingPreparation(false);
    }
  }, [isBackendSession, numSessionId, syncServerClock, loadBackendSession]);

  // Keep SignalR callbacks in a ref so the connection effect only depends on [isBackendSession, numSessionId]
  // Room video (1v1, 2v2, competition): debaters' cameras over WebRTC, signals relayed by the room hub
  const [videoJoinedKey, setVideoJoinedKey] = useState(0);
  const videoDebaterIds = useMemo(
    () =>
      (sessionDetails?.participants ?? [])
        .filter((p) => !p.isAI && p.userId != null)
        .map((p) => Number(p.userId)),
    [sessionDetails?.participants]
  );
  const roomVideo = useRoomVideo({
    sessionId: numSessionId,
    myUserId: currentUserId == null ? null : Number(currentUserId),
    isDebater: userRoleInRoom === "Debater",
    debaterIds: videoDebaterIds,
    localStream: userRoleInRoom === "Debater" ? devices.stream : null,
    enabled: isBackendSession && isP2pOr2v2 && Boolean(sessionDetails) && !isTerminalBackendStatus,
    joinedKey: videoJoinedKey,
    // The others do not hear me while it is not my turn, during preparation (1v1 stays silent; 2v2 uses private teamCall),
    // or during my team's private call; while actively recording a speech in 1v1/2v2, force the room mic ON so everyone hears live.
    muteMic: isP2pMicMutedByTurn || teamCall.isActive || isPreparing,
    forceMicOn: isP2pOr2v2 && isRecording && !isPreparing,
  });

  // In 2v2: broadcast live mic on/off state when it is my team's turn so my teammate is auto-muted while my mic is open
  useEffect(() => {
    if (!is2v2 || !isBackendSession || userRoleInRoom !== "Debater" || isPreparing || !isMyP2pTurn) return;
    const isMyLiveMicOpen = roomVideo.micOn && !isP2pMicMutedByTurn && !isLockedToTeammateByTurn;
    void debateHubService.sendMicStatus?.(isMyLiveMicOpen);
  }, [is2v2, isBackendSession, userRoleInRoom, isPreparing, isMyP2pTurn, roomVideo.micOn, isP2pMicMutedByTurn, isLockedToTeammateByTurn]);
  // The P2P camera panel speaks in the call states ("ended" for a closed connection)
  const p2pPeerStates = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(roomVideo.states).map(([id, st]) => [Number(id), st === "closed" ? "ended" : st])
      ) as Record<number, P2pVideoCallState>,
    [roomVideo.states]
  );

  const mySideLabelForTiles = sideLabelOf(myParticipant?.side);
  const videoTiles: RoomVideoTile[] = (sessionDetails?.participants ?? [])
    .filter((p) => !p.isAI && p.userId != null)
    .filter((p) => userRoleInRoom === "Debater" || !isSameUserId(p.userId, currentUserId))
    .map((p) => {
      const isMe = isSameUserId(p.userId, currentUserId);
      const side = sideLabelOf(p.side);
      return {
        userId: Number(p.userId),
        name: p.speakerName,
        side,
        stream: isMe ? devices.stream : roomVideo.streams[Number(p.userId)] ?? null,
        isMe,
        isTeammate: !isMe && userRoleInRoom === "Debater" && side !== null && side === mySideLabelForTiles,
        speaking: isMe ? isRecording : remoteSpeakingUser != null && isSameUserId(remoteSpeakingUser.userId, p.userId),
      };
    });

  // Competition match of this room (null otherwise): no AI score is shown to its debaters
  // undefined = not known yet: the AI score stays hidden until the room is known not to be a competition match
  const [competitionMatch, setCompetitionMatch] = useState<CompetitionMatchContext | null | undefined>(undefined);

  // ── Topic reveal (competition): every player ready → the BE reveals the topic and starts the preparation ──
  // Set when the reveal happened while this room was open: the card then plays its reveal
  const [topicRevealedLive, setTopicRevealedLive] = useState(false);
  const wasTopicHiddenRef = useRef(isTopicHidden);
  useEffect(() => {
    if (wasTopicHiddenRef.current && !isTopicHidden && sessionDetails) {
      setTopicRevealedLive(true);
      // The reveal card shows the motion: the briefing would only cover it
      if (briefingApplies) acknowledgeBriefing();
    }
    wasTopicHiddenRef.current = isTopicHidden;
  }, [isTopicHidden, sessionDetails, briefingApplies, acknowledgeBriefing]);
  useEffect(() => setTopicRevealedLive(false), [sessionId]);
  const onTopicRevealed = useCallback(() => {
    void loadBackendSession(numSessionId);
  }, [loadBackendSession, numSessionId]);
  const topicRevealRef = useRef({ hidden: isTopicHidden, onRevealed: onTopicRevealed });
  topicRevealRef.current = { hidden: isTopicHidden, onRevealed: onTopicRevealed };
  // First preparation of a competition match: the reveal card and, in the last seconds, "Chuẩn bị bắt đầu"
  const isRevealPrep =
    isCompetition && isP2pOr2v2 && isPreparing && !isTopicHidden && !hasAnySpeech && !isTerminalBackendStatus;
  const showPrepStarting = isRevealPrep && prepSecondsLeft > 0 && prepSecondsLeft <= PREP_FINAL_SECONDS;
  const readyPlayers = useMemo(
    () =>
      (sessionDetails?.participants ?? [])
        .filter((p) => !p.isAI && p.userId != null)
        .map((p) => ({ userId: Number(p.userId), name: p.speakerName, side: sideLabelOf(p.side) })),
    [sessionDetails?.participants]
  );

  /** Uploads a finished turn recording; the argument id comes from the submit answer, else from the transcript. */
  async function saveTurnRecording(pending: Promise<FinishedRecording | null>, argumentIdFromSubmit?: number) {
    const fail = () => {
      if (!unmountedRef.current) setRecordingToast("Không lưu được bản ghi lượt này");
    };
    try {
      const recording = await pending;
      if (!recording) return;
      const argumentId = argumentIdFromSubmit ?? (await findMyLatestArgumentId(numSessionId, currentUserId));
      if (!argumentId) return fail();
      if (!(await uploadTurnRecording({ sessionId: numSessionId, argumentId, recording }))) fail();
    } catch (err) {
      console.warn("Could not save the turn recording:", err);
      fail();
    }
  }

  /** The other side forfeited (or my team did): stop the debate here and show "Trận đấu đã kết thúc". */
  const endCompetitionMatch = (notice: string, ids?: { competitionId: number; matchId: number }) => {
    setMatchEndedNotice(notice);
    setIsRecording(false);
    setSecondsRemaining(0);
    setRemoteSpeakingUser(null);
    const competitionId = ids?.competitionId ?? competitionMatch?.competitionId ?? 0;
    const matchId = ids?.matchId ?? competitionMatch?.matchId ?? 0;
    // A forfeit decides the match at once; the server's 409 then gives the exact state
    setMatchEnded((prev) => prev ?? { competitionId, matchId, matchStatus: "Completed", hasResult: true });
    void loadBackendSession(numSessionId);
  };
  useMyMatchEvents({
    onTopicRevealed: (e) => {
      if (Number(e.debateSessionId) !== numSessionId) return;
      onTopicRevealed();
    },
    onForfeited: (e) => {
      if (!competitionMatch || Number(e.matchId) !== Number(competitionMatch.matchId)) return;
      if (userRoleInRoom !== "Debater" || isLeaving || clearedOnLeaveRef.current) return;
      const mine = competitionMatch.mySide != null && e.forfeitSide === competitionMatch.mySide;
      const wasPlaying = sessionDetails?.status === 2 || String(sessionDetails?.status) === "InProgress";
      endCompetitionMatch(
        mine ? TEAMMATE_LEFT_NOTICE : wasPlaying ? OPPONENT_LEFT_NOTICE : "Đối thủ vắng mặt, bạn thắng",
        { competitionId: e.competitionId, matchId: e.matchId }
      );
    },
  });

  const hubCallbacksRef = useRef<Parameters<typeof debateHubService.connect>[1]>({});
  hubCallbacksRef.current = {
    onRoomVideoSignal: (data) => roomVideo.handleSignal(data),
    onUserJoined: (data) => {
      roomVideo.handleUserJoined(Number(data.userId));
      if (!isSameUserId(data.userId, currentUserId)) {
        setRoomFeedback({
          text: `${data.fullName} vừa tham gia phòng tranh biện.`,
          type: "info",
        });
      }
      loadBackendSession(numSessionId);
    },
    onUserLeft: (data) => {
      roomVideo.handleUserLeft(Number(data.userId));
      if (!isSameUserId(data.userId, currentUserId)) {
        const isHostLeaving = Boolean(
          sessionDetails && isSameUserId(data.userId, sessionDetails.createdByUserId)
        );
        if (isHostLeaving) {
          setRoomFeedback({
            text: `Chủ phòng (${data.fullName}) đã rời phòng. Phòng đang bị hủy...`,
            type: "warning",
          });
        } else {
          const leaverParticipant = sessionDetails?.participants?.find((p) => isSameUserId(p.userId, data.userId));
          const myParticipant = sessionDetails?.participants?.find((p) => isSameUserId(p.userId, currentUserId));
          const is2v2Room = Boolean(
            sessionDetails && sessionDetails.participants.length > 2
          );
          const rolePrefix =
            is2v2Room && leaverParticipant?.side && myParticipant?.side
              ? leaverParticipant.side === myParticipant.side
                ? "Đồng đội "
                : "Đối thủ "
              : "";
          setRoomFeedback({
            text: isWaitingInLobby
              ? `${rolePrefix}${data.fullName} đã rời phòng chờ. Phòng đang chờ người chơi khác tham gia.`
              : `${rolePrefix}${data.fullName} đã rời phòng tranh biện.`,
            type: "warning",
          });
        }
      }
      loadBackendSession(numSessionId);
    },
    onParticipantKicked: (data) => {
      if (isSameUserId(data.targetUserId, currentUserId)) {
        clearActiveDebateSession(sessionId);
        setIsRecording(false);
        setKickedNotice({
          hostFullName: data.hostFullName || "Chủ phòng",
          reason: data.reason || "Không có lý do cụ thể.",
        });
        void debateHubService.disconnect();
        return;
      }
      setRoomFeedback({
        text: `${data.targetFullName} đã bị ${data.hostFullName || "chủ phòng"} mời ra khỏi phòng (Lý do: ${data.reason}).`,
        type: "warning",
      });
      loadBackendSession(numSessionId);
    },
    onSpeakingStatusChanged: (data) => {
      if (!isSameUserId(data.userId, currentUserId)) {
        if (data.isSpeaking) {
          setRemoteSpeakingUser({ userId: data.userId, fullName: data.fullName });
        } else {
          setRemoteSpeakingUser((prev) => (prev?.userId === data.userId ? null : prev));
          setRemoteLiveTranscript((prev) => (prev?.userId === data.userId ? null : prev));
        }
      }
    },
    onMicStatusChanged: (data) => {
      if (!isSameUserId(data.userId, currentUserId) && data.userId != null) {
        if (data.isMicOn) {
          setRemoteMicOpenUser({ userId: data.userId, fullName: data.fullName });
        } else {
          setRemoteMicOpenUser((prev) => (prev?.userId === data.userId ? null : prev));
        }
      }
    },
    onTeamMicHandedOff: (data) => {
      setLocalHandedOffTurn({
        roundNumber: data.roundNumber,
        side: data.side,
        toUserId: data.toUserId,
        toName: data.toName,
      });
      setRemoteMicOpenUser(null);
      if (isSameUserId(data.toUserId, currentUserId)) {
        setRoomFeedback({
          text: `Đồng đội ${data.fromName} đã nhường mic cho bạn. Bạn bắt buộc phát biểu trong lượt này!`,
          type: "info",
        });
      } else if (isSameUserId(data.fromUserId, currentUserId)) {
        setRoomFeedback({
          text: `Bạn đã nhường mic lượt này cho đồng đội ${data.toName}.`,
          type: "info",
        });
      } else {
        setRoomFeedback({
          text: `${data.fromName} đã nhường mic lượt này cho ${data.toName}.`,
          type: "info",
        });
      }
      if (numSessionId) void loadBackendSession(numSessionId);
    },
    onTeamRound3VoteUpdated: (data) => {
      const normalizedSide = sideLabelOf(data.side);
      const votedRound = (data as { roundNumber?: number }).roundNumber ?? currentRound;
      const roundTitle = votedRound === 1 ? "Vòng 1 (Mở đầu)" : "Vòng 3 (Kết luận)";
      if (normalizedSide === "PRO" || normalizedSide === "CON") {
        setRound3SelectedBySide((prev) => ({
          ...prev,
          [normalizedSide]:
            data.selectedSpeakerUserId != null
              ? { userId: data.selectedSpeakerUserId, name: data.selectedSpeakerName }
              : undefined,
        }));
      }
      if (normalizedSide === mySideLabel) {
        setRound3VotesBySide({
          votes: data.votes ?? {},
          selectedSpeakerUserId: data.selectedSpeakerUserId ?? null,
          selectedSpeakerName: data.selectedSpeakerName ?? null,
          wasRandom: Boolean(data.wasRandom),
        });
        if (data.selectedSpeakerName) {
          setRoomFeedback({
            text: data.wasRandom
              ? `Hệ thống đã chọn ngẫu nhiên ${data.selectedSpeakerName} phát biểu ${roundTitle} cho đội bạn.`
              : `Đội bạn đã thống nhất chọn ${data.selectedSpeakerName} phát biểu ${roundTitle}!`,
            type: data.wasRandom ? "info" : "success",
          });
        }
      }
    },
    onPlayerDisconnected: (data) => {
      const name = data.playerName || "Một người chơi";
      pushConnectionToast(
        `disc-${data.userId}-${data.deadlineUtc ?? ""}`,
        data.message || `${name} đã mất kết nối. Đang chờ người chơi kết nối lại.`,
        "warning"
      );
      void loadBackendSession(numSessionId);
    },
    onPlayerLeft: (data) => {
      const name = data.playerName || "Một người chơi";
      pushConnectionToast(
        `left-${data.userId}-${data.deadlineUtc ?? ""}`,
        data.message || `${name} đã rời trận đấu. Đang chờ người chơi quay lại.`,
        "warning"
      );
      void loadBackendSession(numSessionId);
    },
    onPlayerReconnected: (data) => {
      const name = data.playerName || "Một người chơi";
      pushConnectionToast(
        `reconn-${data.userId}-${data.serverTimeUtc ?? ""}`,
        data.message || `${name} đã kết nối lại.`,
        "success"
      );
      void loadBackendSession(numSessionId);
    },
    onRoomHostChanged: (data) => {
      pushConnectionToast(
        `host-${data.newHostUserId}`,
        `Quyền chủ phòng đã được chuyển cho ${data.newHostName || "thành viên mới"}.`,
        "info"
      );
      void loadBackendSession(numSessionId);
    },
    onAbandonmentCountdownUpdated: (data) => {
      if (data.serverTimeUtc) {
        const offset = serverClockOffsetMs(data.serverTimeUtc);
        if (offset !== null) serverOffsetRef.current = offset;
      }
      setSessionDetails((prev) =>
        prev
          ? {
              ...prev,
              isPaused: data.isPaused ?? prev.isPaused,
              pausedAtUtc: data.pausedAtUtc ?? prev.pausedAtUtc,
              abandonmentType: data.abandonmentType ?? prev.abandonmentType,
              abandonmentDeadlineUtc: data.deadlineUtc ?? null,
              abandonmentTargetSide: data.abandonmentTargetSide ?? null,
            }
          : prev
      );
    },
    onMatchPaused: () => {
      void loadBackendSession(numSessionId);
    },
    onMatchResumed: (data) => {
      pushConnectionToast(
        `resumed-${data.serverTimeUtc ?? ""}`,
        data.message || "Tất cả người chơi đã kết nối lại. Trận đấu sẽ tiếp tục ngay bây giờ.",
        "success"
      );
      void loadBackendSession(numSessionId);
    },
    onMatchForfeited: (data) => {
      pushConnectionToast(
        `forfeit-${data.debateSessionId}`,
        data.reason || "Trận đấu đã kết thúc do có người chơi bỏ trận.",
        "danger"
      );
      void loadBackendSession(numSessionId);
    },
    onMatchCancelled: (data) => {
      pushConnectionToast(
        `cancel-${data.debateSessionId}`,
        data.reason || "Trận đấu đã bị hủy do có người chơi rời trận hoặc mất kết nối quá thời gian chờ.",
        "danger"
      );
      void loadBackendSession(numSessionId);
    },
    onTypingStatusChanged: (data) => {
      if (!isSameUserId(data.userId, currentUserId)) {
        if (remoteTypingExpiryRef.current !== null) {
          window.clearTimeout(remoteTypingExpiryRef.current);
          remoteTypingExpiryRef.current = null;
        }
        if (data.isTyping) {
          setRemoteTypingUser({ userId: data.userId, fullName: data.fullName });
          // Auto-clear after 4.5s in case the remote peer disconnects mid-type
          remoteTypingExpiryRef.current = window.setTimeout(() => {
            setRemoteTypingUser((prev) => (prev?.userId === data.userId ? null : prev));
            remoteTypingExpiryRef.current = null;
          }, 4500);
        } else {
          setRemoteTypingUser((prev) => (prev?.userId === data.userId ? null : prev));
        }
      }
    },
    onLiveTranscriptUpdated: (data) => {
      if (!isSameUserId(data.userId, currentUserId)) {
        setRemoteLiveTranscript((prev) => {
          const sameUser = prev && prev.userId === data.userId;
          const baseConfirmed = sameUser ? prev.confirmedText : "";
          if (data.isFinal) {
            const nextConfirmed = data.text.trim()
              ? `${baseConfirmed} ${data.text.trim()}`.trim()
              : baseConfirmed;
            return {
              userId: data.userId,
              fullName: data.fullName,
              confirmedText: nextConfirmed,
              interimText: "",
            };
          }
          return {
            userId: data.userId,
            fullName: data.fullName,
            confirmedText: baseConfirmed,
            interimText: data.text,
          };
        });
      }
    },
    onArgumentSubmitted: (data) => {
      setRemoteSpeakingUser(null);
      setRemoteMicOpenUser(null);
      setLocalHandedOffTurn(null);
      setRemoteTypingUser(null);
      setRemoteLiveTranscript(null);
      const isTeammateSubmit =
        is2v2 &&
        !isSameUserId(data.argument.userId, currentUserId) &&
        sideLabelOf(data.argument.side) === mySideLabel;
      if (isTeammateSubmit) {
        committedTranscriptRef.current = "";
        currentSegmentFinalRef.current = "";
        liveSpokenTextRef.current = "";
        setArgumentText("");
        setLiveInterimTranscript("");
        setIsRecording(false);
      }
      loadBackendTranscript(numSessionId);
      loadBackendSession(numSessionId);
      if (!isSameUserId(data.argument.userId, currentUserId)) {
        setRoomFeedback({
          text: isTeammateSubmit
            ? `Đồng đội ${data.argument.speakerName || ""} đã gửi lượt phát biểu của đội.`
            : `${data.argument.speakerName || "Đối thủ"} vừa gửi bài tranh biện.`,
          type: "info",
        });
      }
    },
    onTeamCallSignal: (data) => teamCallHandlersRef.current.handleSignal(data),
    onTeamCallEnded: (data) => teamCallHandlersRef.current.handleEnded(data),
    onPreparationReadyUpdated: (data) => {
      if (data.sessionId !== numSessionId) return;
      setPrepReadyUserIds(Array.isArray(data.readyUserIds) ? data.readyUserIds : []);
    },
    onIntegrityEventRecorded: (ev) => {
      if (ev.debateSessionId !== numSessionId) return;
      setCanReviewIntegrity(true);
      setJudgeIntegrityEvents((prev) => {
        const idx = prev.findIndex((item) => item.eventId === ev.eventId);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = ev;
          return next;
        }
        return [ev, ...prev];
      });
      setRoomFeedback({
        text: `Cảnh báo giám sát (${ev.participantName} · Vòng ${ev.roundId ?? 1}): ${
          ev.eventType === "MULTIPLE_FACES"
            ? `Phát hiện ${ev.detectedFaceCount} khuôn mặt`
            : "Camera mất kết nối"
        }.`,
        type: "warning",
      });
    },
    onSessionStarted: () => {
      // A competition match: SessionStarted is the topic reveal (the room shows its own card)
      if (topicRevealRef.current.hidden) {
        topicRevealRef.current.onRevealed();
        return;
      }
      loadBackendSession(numSessionId);
      setRoomFeedback({
        text: "Trận tranh biện đã chính thức bắt đầu!",
        type: "success",
      });
    },
    onRoundStarted: (data: RoundStartedEvent) => {
      setLastRoundEvent({ round: data.roundNumber, label: data.roundLabel, totalRounds: data.totalRounds });
      // A new minute of preparation (every human turn, also within a round): show it now, the read below confirms it.
      // An older event (e.g. before a restart-preparation) never shortens a later minute.
      if (data.isPreparing !== false && data.preparationEndsAt) {
        const endsAt = data.preparationEndsAt;
        setSessionDetails((prev) => {
          if (!prev || prev.preparationSeconds === 0) return prev; // no preparation in this room: the read below says who speaks
          const current = prev.isPreparing ? parseApiDate(prev.preparationEndsAt)?.getTime() ?? 0 : 0;
          if ((parseApiDate(endsAt)?.getTime() ?? 0) < current) return prev;
          return {
            ...prev,
            isPreparing: true,
            preparationEndsAt: endsAt,
            currentTurnSide: data.currentTurnSide as unknown as DebateSessionResponse["currentTurnSide"],
            currentTurn: prev.currentTurn
              ? ({ ...prev.currentTurn, side: data.currentTurnSide, status: "Pending" } as unknown as DebateSessionResponse["currentTurn"])
              : prev.currentTurn,
          };
        });
      }
      announceRound(data.roundNumber, data.roundLabel);
      loadBackendSession(numSessionId);
    },
    onJoinFailed: (err) => {
      // JoinRoom refused with the 403's text: the same "Không có quyền truy cập" screen
      const denied = getNotParticipantHubMessage(err);
      if (denied) {
        denyAccess(denied);
        return;
      }
      // The match is over: JoinRoom refuses; GET /debate/{id} answers 409 with where the result is
      if (isCompetitionMatchEndedHubError(err)) void loadBackendSession(numSessionId);
    },
    onSessionStatusChanged: (data) => {
      // A competition match ended by a player leaving: the others see who won, then "Trận đấu đã kết thúc"
      if (data.status === "Cancelled" && isCompetition && userRoleInRoom === "Debater" && !isLeaving && !clearedOnLeaveRef.current) {
        const leaver = sessionDetails?.participants.find((p) => p.speakerName && data.reason?.startsWith(p.speakerName));
        const ownTeam = leaver && myParticipant && !isSameUserId(leaver.userId, currentUserId) && String(leaver.side) === String(myParticipant.side);
        endCompetitionMatch(ownTeam ? TEAMMATE_LEFT_NOTICE : OPPONENT_LEFT_NOTICE);
        return;
      }
      loadBackendSession(numSessionId);
      if (data.status === "Completed") {
        setIsDebateCompleted(true);
      } else if (data.status === "Waiting") {
        // Non-host left an in-progress match: return host (and remaining players) cleanly to the in-room waiting lobby
        clearDebateRoomStorage(sessionId);
        setMessages([]);
        setCurrentRound(1);
        setSecondsRemaining(0);
        setIsTurnExpired(false);
        setIsDebateCompleted(false);
        setIsRecording(false);
        setRemoteSpeakingUser(null);
        setRemoteTypingUser(null);
        setRemoteLiveTranscript(null);
        setSessionDetails((prev) => (prev ? { ...prev, status: 1, startedAt: undefined } : prev));
        setRoomFeedback({
          text: data.reason || "Đối thủ đã rời trận đấu. Phòng đã quay lại trạng thái phòng chờ đối thủ mới.",
          type: "warning",
        });
      } else if (data.status === "Cancelled") {
        setSecondsRemaining(0);
        setIsRecording(false);
        setRemoteSpeakingUser(null);
        setRemoteTypingUser(null);
        setSessionDetails((prev) => (prev ? { ...prev, status: 4 } : prev));
        clearDebateRoomStorage(sessionId);
        void debateHubService.disconnect();
        setCancelledNotice((prev) =>
          prev ?? {
            message:
              "Chủ phòng đã rời phòng nên phòng tranh biện đã bị hủy. Hệ thống sẽ tự động chuyển bạn ra Danh sách các trận đấu.",
            secondsLeft: 5,
          }
        );
      }
    },
    onReconnecting: () => {
      if (reconnectedBannerTimerRef.current) {
        clearTimeout(reconnectedBannerTimerRef.current);
        reconnectedBannerTimerRef.current = null;
      }
      setIsReconnecting(true);
      setConnectionBanner("reconnecting");
    },
    onReconnected: () => {
      setIsReconnecting(false);
      setConnectionBanner("restoring");
      void Promise.all([
        loadBackendSession(numSessionId),
        loadBackendTranscript(numSessionId),
      ]).finally(() => {
        if (unmountedRef.current) return;
        setConnectionBanner("reconnected");
        if (reconnectedBannerTimerRef.current) clearTimeout(reconnectedBannerTimerRef.current);
        reconnectedBannerTimerRef.current = setTimeout(() => {
          if (!unmountedRef.current) setConnectionBanner(null);
        }, 3500);
      });
    },
    onDisconnected: () => {
      if (reconnectedBannerTimerRef.current) {
        clearTimeout(reconnectedBannerTimerRef.current);
        reconnectedBannerTimerRef.current = null;
      }
      setIsReconnecting(true);
      setConnectionBanner("disconnected");
    },
  };

  // Real-time synchronization via SignalR for debate rooms
  useEffect(() => {
    // Not before GET /debate/{id} answered without NOT_PARTICIPANT, and never once access was denied
    if (!isBackendSession || !sessionAccessChecked || accessDenied) return;

    let disposed = false;
    // Joined: the room video asks the debaters for their cameras
    void Promise.resolve()
      .then(() =>
      debateHubService.connect(numSessionId, {
      onRoomVideoSignal: (d) => hubCallbacksRef.current.onRoomVideoSignal?.(d),
      onUserJoined: (d) => hubCallbacksRef.current.onUserJoined?.(d),
      onUserLeft: (d) => hubCallbacksRef.current.onUserLeft?.(d),
      onParticipantKicked: (d) => hubCallbacksRef.current.onParticipantKicked?.(d),
      onSpeakingStatusChanged: (d) => hubCallbacksRef.current.onSpeakingStatusChanged?.(d),
      onTypingStatusChanged: (d) => hubCallbacksRef.current.onTypingStatusChanged?.(d),
      onLiveTranscriptUpdated: (d) => hubCallbacksRef.current.onLiveTranscriptUpdated?.(d),
      onArgumentSubmitted: (d) => hubCallbacksRef.current.onArgumentSubmitted?.(d),
      onTeamCallSignal: (d) => hubCallbacksRef.current.onTeamCallSignal?.(d),
      onTeamCallEnded: (d) => hubCallbacksRef.current.onTeamCallEnded?.(d),
      onPreparationReadyUpdated: (d) => hubCallbacksRef.current.onPreparationReadyUpdated?.(d),
      onIntegrityEventRecorded: (d) => hubCallbacksRef.current.onIntegrityEventRecorded?.(d),
      onSessionStarted: (d) => hubCallbacksRef.current.onSessionStarted?.(d),
      onRoundStarted: (d) => hubCallbacksRef.current.onRoundStarted?.(d),
      onSessionStatusChanged: (d) => hubCallbacksRef.current.onSessionStatusChanged?.(d),
      onJoinFailed: (e) => hubCallbacksRef.current.onJoinFailed?.(e),
      onReconnecting: () => hubCallbacksRef.current.onReconnecting?.(),
      onReconnected: () => {
        if (!disposed) setVideoJoinedKey((k) => k + 1);
        hubCallbacksRef.current.onReconnected?.();
      },
      onDisconnected: () => hubCallbacksRef.current.onDisconnected?.(),
    })
    )
      .then(() => {
        if (!disposed) setVideoJoinedKey((k) => k + 1);
      })
      .catch(() => {});

    return () => {
      disposed = true;
      debateHubService.disconnect();
    };
  }, [isBackendSession, numSessionId, sessionAccessChecked, accessDenied]);

  // Broadcast current user's live speaking status to other debaters in real-time
  useEffect(() => {
    if (isBackendSession && !teamCallBusyRef.current) {
      debateHubService.sendSpeakingStatus(isRecording);
    }
  }, [isRecording, isBackendSession]);

  // Clear stale opponent live banner/transcript whenever it becomes our turn to speak
  useEffect(() => {
    if (canSpeak) {
      setRemoteSpeakingUser(null);
      setRemoteLiveTranscript(null);
    }
  }, [canSpeak]);

  // Attach MediaStream to <video> after DebateComposer mounts the recording banner
  useEffect(() => {
    if (isRecording && hasActiveCamera && videoPreviewRef.current && mediaStreamRef.current) {
      const videoEl = videoPreviewRef.current;
      if (videoEl.srcObject !== mediaStreamRef.current) {
        videoEl.srcObject = mediaStreamRef.current;
      }
      void videoEl.play().catch(() => {
        // Ignore autoplay restriction if muted attribute already handles it
      });
    }
  }, [isRecording, hasActiveCamera]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      if (recordRetryTimerRef.current !== null) window.clearTimeout(recordRetryTimerRef.current);
      // The room's effects can still save state between the clear on leaving and this unmount
      if (clearedOnLeaveRef.current) {
        clearDebateRoomStorage(sessionId);
      }
    };
  }, [sessionId]);

  // Initialize session with AI Opponent Service (only for AI mode when debate is active).
  // Any failure blocks the debate (no simulated opponent) until the user retries.
  useEffect(() => {
    if (!isAiSession) return;
    if (isP2pOr2v2) return;
    if (isWaitingInLobby || isLoadingBackendSession) return;
    // The session data must come from the Backend session: wait for it instead of using URL defaults
    if (isBackendSession && !hasSessionDetails) return;
    // A finished debate never (re)creates an opponent session
    if (EffectiveDebateCompleted || isTerminalBackendStatus) return;
    // Each poll of the session runs this effect again: a conflict must not call the service every time
    if (isOpponentDataConflict) return;

    let isMounted = true;
    // The AI's opening failed in this run: its error is shown even if a newer run of the effect has begun since
    let openingFailed = false;
    const initOpponent = async () => {
      try {
        setOpponentError(null);
        setOpponentInitFailed(false);

        // No retry: the same session data would give the same answer
        if (!opponentSessionId) {
          setOpponentError(OPPONENT_SESSION_ID_ERROR);
          return;
        }

        // Create the opponent session and wait until its case plan is READY. The in-flight work is
        // shared by StrictMode's double effect run and by retries; it is dropped on failure so a
        // retry starts over.
        let readiness = opponentReadyRef.current;
        if (!readiness || readiness.sessionId !== opponentSessionId) {
          setAiOpponentStatus("planning");
          const promise = (async () => {
            let status: string;
            try {
              const created = await aiApi.createOpponentSession({
                external_session_id: opponentSessionId,
                motion: resolvedMotion,
                learner_side: debaterSide,
                ai_side: aiSide,
                difficulty,
                language: "vi",
              });
              status = created.status;
            } catch (createErr) {
              if (isPlanningConflict(createErr)) {
                // 409 "still preparing" = planning already running for this session: just wait for it
                status = "planning";
              } else {
                throw createErr;
              }
            }
            if (status === "failed") {
              throw new Error("Đối thủ AI không lập được kế hoạch tranh biện.");
            }
            if (status !== "ready") {
              await waitUntilOpponentReady(
                async () => (await aiApi.getOpponentSession(opponentSessionId)).status,
                { isCancelled: () => unmountedRef.current }
              );
            }
          })()
            .catch((readyErr) => {
              opponentReadyRef.current = null;
              throw readyErr;
            });
          readiness = { sessionId: opponentSessionId, promise };
          opponentReadyRef.current = readiness;
        }
        await readiness.promise;
        setOpponentReady(true);
        if (isMounted) {
          setAiOpponentStatus("ready");
        }

        // Fetch the Case Plan once per session (the case file exists only after planning is READY)
        if (casePlanRequestedRef.current !== opponentSessionId) {
          casePlanRequestedRef.current = opponentSessionId;
          try {
            const plan = await aiApi.getOpponentCasePlan(opponentSessionId);
            if (isMounted && plan) {
              setCasePlan(plan);
            }
          } catch {
            // Case plan is only informational
          }
        }

        // After a reload the AI may already have spoken its opening: never ask for it again
        // (a message that is only pending is not "opened" yet: it still has to be recorded)
        const aiAlreadyOpened = messagesRef.current.some(
          (m) => m.speaker === "AI" && m.roundNumber === 1 && !m.pending
        );
        // The AI speaks first: while the session has not started, or the learner prepares, the opening is only
        // written (kept in preGeneratedOpeningRef); it is recorded and shown once the minute is over
        if (
          aiSide === "pro" &&
          isMounted &&
          !aiAlreadyOpened &&
          (isPreparing || isAiAwaitingStartRef.current) &&
          preOpeningRequestedRef.current !== opponentSessionId &&
          preGeneratedOpeningRef.current?.sessionId !== opponentSessionId
        ) {
          preOpeningRequestedRef.current = opponentSessionId;
          setOpeningPrep("writing");
          try {
            const writtenRes = await retryWhilePlanning(
              () =>
                requestOpponentTurn(
                  opponentSessionId,
                  { turn_index: toOpponentTurnIndex(0), new_learner_speeches: [] },
                  { silent: true }
                ),
              { isCancelled: () => unmountedRef.current }
            );
            const written = writtenRes?.speech_text?.trim();
            if (!written) throw new Error("Đối thủ AI không trả về nội dung phản hồi hợp lệ.");
            preGeneratedOpeningRef.current = { sessionId: opponentSessionId, text: written };
            if (!unmountedRef.current) setOpeningPrep("ready");
            // The minute may have ended while it was being written (a reload in the middle of the preparation):
            // run the effect again so the opening is recorded now
            if (!unmountedRef.current && !isAiAwaitingStartRef.current) setOpponentInitNonce((n) => n + 1);
          } catch (writeErr) {
            if (preOpeningRequestedRef.current === opponentSessionId) preOpeningRequestedRef.current = null;
            if (!unmountedRef.current) setOpeningPrep("error");
            openingFailed = true;
            throw writeErr;
          }
          return;
        }
        // ...and not while the learner prepares (the Backend refuses a speech before Round 1 with 409)
        // ...and not twice: this effect runs again whenever the session is read, while the first request still streams
        if (
          aiSide === "pro" &&
          isMounted &&
          !aiAlreadyOpened &&
          !isPreparing &&
          !isAiAwaitingStartRef.current &&
          openingRequestedRef.current !== opponentSessionId &&
          !isAiGeneratingRef.current
        ) {
          openingRequestedRef.current = opponentSessionId;
          isAiGeneratingRef.current = true;
          setIsAiGenerating(true);
          // A newer run of the effect may have started while this one streams: it left this run the work, so the
          // result is shown unless the room is gone or another opponent session took over
          const stillThisOpening = () => !unmountedRef.current && openingRequestedRef.current === opponentSessionId;
          try {
            // Written ahead while the room loaded: use it, /turns is not called again
            const written =
              preGeneratedOpeningRef.current?.sessionId === opponentSessionId
                ? preGeneratedOpeningRef.current.text
                : null;
            const firstTurnRes: { speech_text?: string; liveTurn?: object | null } = written
              ? { speech_text: written }
              : await retryWhilePlanning(
                () =>
                  requestOpponentTurn(opponentSessionId, {
                    turn_index: toOpponentTurnIndex(0),
                    new_learner_speeches: [],
                  }),
                { isCancelled: () => unmountedRef.current }
              );
            const speechText = firstTurnRes?.speech_text?.trim();
            if (!speechText) {
              clearLive(firstTurnRes?.liveTurn);
              throw new Error("Đối thủ AI không trả về nội dung phản hồi hợp lệ.");
            }
            // On screen at once (pending until recorded): the streaming text turns into the message in one update
            if (stillThisOpening()) appendOpponentMessage(0, speechText, true);
            clearLive(firstTurnRes?.liveTurn);

            // A failure here fails the init (retry regenerates turn 1, which the service treats as idempotent)
            const recordedOpening = await recordAiArgument({
              backendSessionId: isBackendSession ? numSessionId : null,
              turnIndex: 0,
              text: speechText,
            });

            if (stillThisOpening()) {
              appendOpponentMessage(0, speechText, false);
              // The server now runs the learner's minute: it is counted again once the opening has been read
              if (recordedOpening?.session) setSessionDetails(recordedOpening.session);
              if (isBackendSession) setRestartCandidate({ key: `${numSessionId}:0` });
              if (written) void readPreparedSpeech(speechText, { turn: {}, turnIndex: 1, stage: 1 });
            }
          } catch (openingErr) {
            if (openingRequestedRef.current === opponentSessionId) openingRequestedRef.current = null;
            openingFailed = true;
            throw openingErr;
          } finally {
            isAiGeneratingRef.current = false;
            if (!unmountedRef.current) setIsAiGenerating(false);
          }
        }
      } catch (initErr) {
        console.error("Error initialising AI Opponent:", initErr);
        if (isMounted || (openingFailed && !unmountedRef.current)) {
          setAiOpponentStatus("error");
          if (isSessionDataConflict(initErr)) {
            setIsOpponentDataConflict(true);
          } else {
            setOpponentInitFailed(true);
          }
          setOpponentError(
            openingFailed
              ? opponentTurnErrorMessage(initErr, getOpponentErrorMessage(initErr))
              : getOpponentErrorMessage(initErr)
          );
        }
      }
    };

    initOpponent();
    return () => {
      isMounted = false;
    };
  }, [
    opponentSessionId,
    resolvedMotion,
    debaterSide,
    aiSide,
    difficulty,
    isAiSession,
    isP2pOr2v2,
    isWaitingInLobby,
    isLoadingBackendSession,
    isOpponentDataConflict,
    opponentInitNonce,
    isBackendSession,
    numSessionId,
    hasSessionDetails,
    isPreparing,
    EffectiveDebateCompleted,
    isTerminalBackendStatus,
  ]);

  const handleStartDebateSession = async () => {
    if (!isBackendSession) return;
    setIsStarting(true);
    setRoomFeedback(null);
    try {
      const res = await debateApi.startDebateSession(numSessionId);
      if (res?.success && res.data) {
        setSessionDetails(res.data);
        setRoomFeedback({ text: "Trận đấu đã chính thức bắt đầu!", type: "success" });
      } else {
        const passes = getInsufficientPasses(res);
        const msg = res?.message || "Chưa thể bắt đầu (yêu cầu đủ người tham gia).";
        if (passes && !msg.startsWith("Người chơi ")) {
          setStartOutOfPasses(passes);
        } else {
          setRoomFeedback({ text: msg, type: "error" });
        }
      }
    } catch (err: unknown) {
      const passes = getInsufficientPasses(err);
      const msg = getBackendErrorMessage(err, "Lỗi khi bắt đầu trận đấu.");
      if (passes && !msg.startsWith("Người chơi ")) {
        setStartOutOfPasses(passes);
      } else {
        setRoomFeedback({ text: msg, type: "error" });
      }
    } finally {
      setIsStarting(false);
    }
  };

  const handleSwitchSide = async () => {
    if (!isBackendSession) return;
    try {
      const res = await debateApi.switchSide(numSessionId);
      if (res?.success && res.data) {
        setSessionDetails(res.data);
        setRoomFeedback({ text: "Đã đổi phe thành công!", type: "success" });
      } else {
        setRoomFeedback({ text: res?.message || "Không thể đổi phe (phe đối diện đã đủ người).", type: "error" });
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      setRoomFeedback({ text: e.message || "Lỗi khi đổi phe.", type: "error" });
    }
  };

  const handleSendSwapRequest = async (targetUserId: number) => {
    if (!isBackendSession || !targetUserId) return;
    try {
      const res = await debateApi.sendSwapRequest(numSessionId, { targetUserId });
      if (res?.success) {
        setRoomFeedback({ text: "Đã gửi lời mời tráo phe! Đang chờ phản hồi (60s)...", type: "success" });
      } else {
        setRoomFeedback({ text: res?.message || "Không thể gửi yêu cầu tráo phe.", type: "error" });
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      setRoomFeedback({ text: e.message || "Lỗi khi gửi yêu cầu tráo phe.", type: "error" });
    }
  };

  const handleRespondSwapRequest = async (requesterUserId: number, accept: boolean) => {
    if (!isBackendSession) return;
    try {
      const res = await debateApi.respondSwapRequest(numSessionId, { requesterUserId, accept });
      if (res?.success && res.data) {
        setSessionDetails(res.data);
        setPendingSwapRequests((prev) => prev.filter((r) => r.requesterUserId !== requesterUserId));
        setRoomFeedback({
          text: accept ? "Đã đổi phe thành công!" : "Đã từ chối lời mời đổi phe.",
          type: accept ? "success" : "error",
        });
      } else {
        setRoomFeedback({ text: res?.message || "Không thể xử lý yêu cầu đổi phe.", type: "error" });
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      setRoomFeedback({ text: e.message || "Lỗi phản hồi yêu cầu đổi phe.", type: "error" });
    }
  };

  // Single collapsible side panel toggle for AI Hints, Case Plan, and Evaluation
  const aiPanelOpenedRef = useRef(false);
  const aiRoomReady = isAiSession && !isLoadingBackendSession && (!isBackendSession || Boolean(sessionDetails));
  useEffect(() => {
    if (!aiRoomReady || aiPanelOpenedRef.current) return;
    aiPanelOpenedRef.current = true;
    const wide = typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(min-width: 1024px)").matches;
    if (!wide) return;
    setSidebarTab(aiTaskGuide ? "task" : "coach");
    setIsSidebarOpen(true);
  }, [aiRoomReady, aiTaskGuide]);

  const handleToggleAssistantTab = (tab: "coach" | "caseplan" | "evaluator" | "task") => {
    if (isSidebarOpen && sidebarTab === tab) {
      setIsSidebarOpen(false);
    } else {
      setSidebarTab(tab);
      setIsSidebarOpen(true);
      if (tab === "evaluator") {
        setHasNewEvaluation(false);
      }
    }
  };

  const advanceToNextRoundOrComplete = useCallback(
    (roundBeingCompleted: number) => {
      if (roundBeingCompleted >= 3) {
        setIsTurnExpired(false);
        setIsDebateCompleted(true);
        setSecondsRemaining(0);
      } else {
        const nextRound = roundBeingCompleted + 1;
        const nextTurnKey = `${sessionId}_ai_r${nextRound}_${debaterSide}`;
        const nextDeadlineMs = Date.now() + SUBSEQUENT_ROUND_SECONDS * 1000;
        // An AI reply can land after the room is gone: it must not save state back for a room that was left
        if (!unmountedRef.current) {
          writeStoredValue(DEADLINE_STORAGE_PREFIX + nextTurnKey, String(nextDeadlineMs));
          removeStoredValue(EXPIRED_STORAGE_PREFIX + nextTurnKey);
        }

        handledTimeoutKeyRef.current = null;
        setIsTurnExpired(false);
        setSecondsRemaining(SUBSEQUENT_ROUND_SECONDS);
        setCurrentRound(nextRound);
      }
    },
    [debaterSide, sessionId]
  );

  /**
   * Adds the AI's message of a turn, or updates it: the same turn index finds its message again (`pending` while the
   * Backend has not recorded it, the same message once it has). A speech the transcript brought for that round, with no
   * turn index, is the same turn recorded: nothing is added.
   */
  const appendOpponentMessage = useCallback(
    (aiTurnIndex: number, speechText: string, pending = false) => {
      const { round } = getTurnEntry(aiTurnIndex);
      const aiResponseMsg: DebateRoomMessage = {
        id: `msg-ai-t${aiTurnIndex}`,
        aiTurnIndex,
        pending,
        speaker: "AI",
        speakerName: "Đối thủ AI",
        side: aiSide === "pro" ? "Ủng hộ" : "Phản đối",
        stage: round === 1 ? "Mở đầu" : round === 2 ? "Phản biện" : "Kết luận",
        roundNumber: round,
        timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
        content: speechText,
        isCurrentUser: false,
      };

      setMessages((prev) => {
        const index = prev.findIndex((m) => m.speaker === "AI" && m.aiTurnIndex === aiTurnIndex);
        if (index >= 0) {
          const current = prev[index];
          if (Boolean(current.pending) === pending && current.content === speechText) return prev;
          const next = [...prev];
          next[index] = { ...current, content: speechText, pending };
          return next;
        }
        const recordedBefore = prev.some(
          (m) =>
            m.speaker === "AI" &&
            m.aiTurnIndex === undefined &&
            m.roundNumber === round &&
            Boolean(m.content?.trim())
        );
        return recordedBefore ? prev : [...prev, aiResponseMsg];
      });
    },
    [aiSide]
  );

  // One AI turn = three steps, each retried on its own: (1) POST /turns, (2) record in the Backend,
  // (3) show it. Back-to-back AI turns (e.g. turns 4 and 5 when the learner is PRO) run as a chain;
  // the debate advances only when the chain ends. `generatedSpeech` resumes after step 1.
  const executeAiOpponentTurn = useCallback(
    async function runAiTurn(ctx: AiTurnContext, generatedSpeech?: string): Promise<void> {
      // Prevent duplicate concurrent AI turn requests
      if (inFlightTurnIndexRef.current === ctx.aiTurnIndex) {
        return;
      }

      inFlightTurnIndexRef.current = ctx.aiTurnIndex;
      isAiGeneratingRef.current = true;
      stopReasonRef.current = null;
      setIsAiGenerating(true);
      setOpponentError(null);

      let nextTurn: AiTurnContext | null = null;
      try {
        let speechText = generatedSpeech;

        if (speechText === undefined) {
          try {
            if (!opponentSessionId) {
              throw new Error("Chưa có phiên Đối thủ AI.");
            }
            // A 409 "still planning" is temporary: wait and call again instead of failing
            const turnRes = await retryWhilePlanning(
              () =>
                requestOpponentTurn(opponentSessionId, {
                  turn_index: toOpponentTurnIndex(ctx.aiTurnIndex),
                  new_learner_speeches: buildNewLearnerSpeeches(ctx, aiSide, messagesRef.current),
                }),
              { isCancelled: () => unmountedRef.current }
            );
            speechText = turnRes?.speech_text?.trim();
            if (!speechText) {
              clearLive(turnRes?.liveTurn);
              throw new Error("Đối thủ AI không trả về nội dung phản hồi hợp lệ.");
            }
            // The speech is here: the streaming text becomes the AI message in this same update (pending until the
            // Backend has recorded it), so the speech is on screen in every frame
            appendOpponentMessage(ctx.aiTurnIndex, speechText, true);
            clearLive(turnRes?.liveTurn);
          } catch (turnErr) {
            console.error("Error generating AI Opponent turn:", turnErr);
            setPendingAiRecord(null);
            if (isLearnerSpeechMismatch(turnErr)) {
              // No pending turn: the retry button stays hidden, calling again cannot change the answer.
              setPendingAiTurn(null);
              setIsOpponentSpeechMismatch(true);
              setOpponentError(OPPONENT_SPEECH_MISMATCH_ERROR);
              return;
            }
            // Keep session in waiting-for-opponent state on error/timeout — do NOT mark round or debate complete
            // and never substitute a simulated opponent speech.
            setPendingAiTurn(ctx);
            setOpponentError(opponentTurnErrorMessage(turnErr));
            return;
          }
        }

        // A record retried (the speech was generated before): its message is still on screen, this only makes sure
        if (generatedSpeech !== undefined) appendOpponentMessage(ctx.aiTurnIndex, speechText, true);

        let recorded: Awaited<ReturnType<typeof recordAiArgument>>;
        try {
          recorded = await recordAiArgument({
            backendSessionId: isBackendSession ? numSessionId : null,
            turnIndex: ctx.aiTurnIndex,
            text: speechText,
          });
        } catch (recordErr) {
          // Older Backend: the AI's turn is refused while the preparation runs. Not an error: wait for the end of the
          // minute (server clock + 1 s) and record again, once
          const waitKey = `${numSessionId}:${ctx.aiTurnIndex}`;
          if (isPreparationInProgressError(recordErr) && !recordWaitedKeysRef.current.has(waitKey)) {
            recordWaitedKeysRef.current.add(waitKey);
            const endsAt = preparationEndsAtRef.current;
            const waitMs =
              (endsAt ? Math.max(0, secondsUntilServerTime(endsAt, serverOffsetRef.current)) * 1000 : 0) + 1000;
            setPendingAiTurn(null);
            setPendingAiRecord({ ctx, speechText });
            setIsWaitingToRecordAi(true);
            if (recordRetryTimerRef.current !== null) window.clearTimeout(recordRetryTimerRef.current);
            recordRetryTimerRef.current = window.setTimeout(() => {
              recordRetryTimerRef.current = null;
              if (unmountedRef.current) return;
              setIsWaitingToRecordAi(false);
              void runAiTurn(ctx, speechText);
            }, waitMs);
            return;
          }
          console.error("Error recording AI turn:", recordErr);
          // The speech is already generated: retry ONLY this step, never /turns again
          setPendingAiTurn(null);
          setPendingAiRecord({ ctx, speechText });
          setOpponentError(
            `Không ghi được lượt của Đối thủ AI lên máy chủ: ${getDebateErrorMessage(recordErr, "vui lòng thử lại")}`
          );
          return;
        }

        setPendingAiTurn(null);
        setPendingAiRecord(null);
        appendOpponentMessage(ctx.aiTurnIndex, speechText, false);
        // The Backend session after this turn (as for the learner's own turn): its status says when the debate ended
        if (recorded?.session) {
          setSessionDetails(recorded.session);
        }

        // Whose turn is next comes from the Backend (currentTurn.turnIndex); the table is only a fallback
        const backendState = readBackendTurnState(recorded?.session);
        const followingAiTurns = backendState
          ? getAiTurnsFromBackendState(backendState, aiSide)
          : ctx.remainingAiTurns;

        if (followingAiTurns.length > 0) {
          nextTurn = {
            learnerRound: ctx.learnerRound,
            aiTurnIndex: followingAiTurns[0],
            remainingAiTurns: followingAiTurns.slice(1),
          };
        } else {
          advanceToNextRoundOrComplete(ctx.learnerRound);
          // The learner speaks next: their minute of preparation starts after the reading (the server says whether
          // one runs; an older answer without the session falls back to "not after the last round")
          const learnerPreparesNext = recorded?.session ? Boolean(recorded.session.isPreparing) : ctx.learnerRound < 3;
          if (isBackendSession && learnerPreparesNext) {
            setRestartCandidate({ key: `${numSessionId}:${ctx.aiTurnIndex}` });
          }
        }
      } finally {
        inFlightTurnIndexRef.current = null;
        isAiGeneratingRef.current = false;
        setIsAiGenerating(false);
        setIsSubmitting(false);
        isSubmittingRef.current = false;
      }

      if (nextTurn) {
        await runAiTurn(nextTurn);
      }
    },
    [
      advanceToNextRoundOrComplete,
      aiSide,
      appendOpponentMessage,
      clearLive,
      isBackendSession,
      numSessionId,
      opponentSessionId,
      requestOpponentTurn,
    ]
  );

  const closeMicPipeline = useCallback(() => {
    isSttStreamingRef.current = false;
    const pipeline = micPipelineRef.current;
    if (!pipeline) return;
    micPipelineRef.current = null;
    if (pipeline.workletNode) {
      pipeline.workletNode.port.onmessage = null;
      try {
        pipeline.workletNode.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
    if (pipeline.scriptNode) {
      pipeline.scriptNode.onaudioprocess = null;
      try {
        pipeline.scriptNode.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
    void pipeline.audioCtx.close().catch(() => {});
  }, []);

  // Elapsed recording timer (UI indicator only; does NOT affect official server debate countdown)
  useEffect(() => {
    if (!isRecording) return;
    setRecordingElapsedSeconds(0);
    const id = window.setInterval(() => {
      setRecordingElapsedSeconds(Math.max(0, Math.floor((Date.now() - recordingStartTimeRef.current) / 1000)));
    }, 500);
    return () => window.clearInterval(id);
  }, [isRecording]);

  // Reset SUBMITTING state once submission finishes (returns to IDLE on success, REVIEWING if draft still exists on retry)
  useEffect(() => {
    if (!isSubmitting && recordingState === "SUBMITTING") {
      setRecordingState(argumentTextRef.current.trim() ? "REVIEWING" : "IDLE");
    }
  }, [isSubmitting, recordingState]);

  // Stop media streams & frame intervals cleanly (stops STT streaming immediately while keeping persistent mic pipeline & shared stream alive across turns)
  const stopMediaCaptureResources = useCallback(() => {
    isSttStreamingRef.current = false;
    if (micPipelineRef.current) {
      closeMicPipeline();
    }
    if (frameIntervalRef.current) {
      window.clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
    if (micMeterIntervalRef.current) {
      window.clearInterval(micMeterIntervalRef.current);
      micMeterIntervalRef.current = null;
    }
    if (noAudioWatchdogRef.current) {
      window.clearTimeout(noAudioWatchdogRef.current);
      noAudioWatchdogRef.current = null;
    }
    if (clonedAudioTrackRef.current) {
      clonedAudioTrackRef.current.stop();
      clonedAudioTrackRef.current = null;
    }
    if (mutedAudioTrackRef.current) {
      try {
        mutedAudioTrackRef.current.enabled = false;
      } catch {
        // Ignore track mute errors
      }
      mutedAudioTrackRef.current = null;
    }
    // Keep camera preview & continuous integrity monitoring alive while shared video stream is active;
    // only detach when the camera stream is gone or the session has completed.
    const keepCameraLive = Boolean(devices.hasVideo && devices.stream && !EffectiveDebateCompleted);
    if (!keepCameraLive && videoPreviewRef.current) {
      try {
        videoPreviewRef.current.srcObject = null;
      } catch {
        // Ignore detach errors
      }
    }
    // The tracks belong to the shared device stream (useSharedDeviceStream): only this recording lets go of them
    mediaStreamRef.current = null;
    if (realtimeSttRef.current) {
      realtimeSttRef.current.disconnectImmediate();
      realtimeSttRef.current = null;
    }
    if (!keepCameraLive) {
      setHasActiveCamera(false);
    }
    setLiveFrameAnalysis(null);
    setLiveInterimTranscript("");
    setLiveSttStatus("idle");
    setMicLevel(0);
    setMicLabel("");
  }, [EffectiveDebateCompleted, closeMicPipeline, devices.hasVideo, devices.stream]);

  const stopMediaCaptureResourcesRef = useRef(stopMediaCaptureResources);
  stopMediaCaptureResourcesRef.current = stopMediaCaptureResources;

  useEffect(() => {
    return () => {
      stopMediaCaptureResourcesRef.current();
      closeMicPipeline();
    };
  }, [closeMicPipeline]);

  // Competition match: record each of my turns (camera + microphone, or the microphone only) from its start.
  // A turn that passes without my speech, the end of the match, or leaving the page drops it.
  const currentTurnKey = `${sessionDetails?.currentTurn?.turnId ?? ""}-${sessionDetails?.currentTurn?.turnOrder ?? currentRound}-${String(
    sessionDetails?.currentTurnSide ?? ""
  )}`;
  const hasRoomStream = Boolean(devices.stream);
  const shouldRecordTurn =
    isCompetitionLive &&
    userRoleInRoom === "Debater" &&
    isMyP2pTurn &&
    !isPreparing &&
    !EffectiveDebateCompleted &&
    !matchEnded &&
    hasRoomStream;
  const roomStreamRef = useRef<MediaStream | null>(null);
  roomStreamRef.current = devices.stream;
  useEffect(() => {
    const recorder = turnRecorderRef.current;
    if (!shouldRecordTurn) {
      // Never discard an active recording while the player is actively submitting their turn
      // (prevents SignalR SessionCompleted from wiping the final Round 3 recording before upload).
      if (recorder?.isRecording && !isSubmittingRef.current) {
        recorder.dispose();
        recordedTurnKeyRef.current = null;
      }
      return;
    }
    if (recorder?.isRecording && recordedTurnKeyRef.current === currentTurnKey) return;
    const next = recorder ?? new TurnRecorder();
    turnRecorderRef.current = next;
    recordedTurnKeyRef.current = next.start(roomStreamRef.current) ? currentTurnKey : null;
  }, [shouldRecordTurn, currentTurnKey]);
  useEffect(() => () => turnRecorderRef.current?.dispose(), []);

  // The competition match is over for me: leave the room's channel, give the microphone and camera back
  useEffect(() => {
    if (!matchEnded) return;
    closeMicPipeline();
    devices.release();
    debateHubService.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchEnded]);

  // No access to this debate: give the microphone and camera back (the hub effect has left the room's channel)
  useEffect(() => {
    if (!accessDenied) return;
    closeMicPipeline();
    devices.release();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessDenied]);

  // The debate is over: give the microphone and camera back
  const releaseDevices = devices.release;
  useEffect(() => {
    if (EffectiveDebateCompleted) {
      closeMicPipeline();
      releaseDevices();
    }
  }, [EffectiveDebateCompleted, closeMicPipeline, releaseDevices]);

  const applyIntegritySnapshot = useCallback(
    (snap: CameraIntegritySnapshot) => {
      setCameraIntegrity(snap);
      saveCameraIntegritySummary(sessionId, snap);
      if (isBackendSession && numSessionId && Number.isFinite(numSessionId)) {
        if (!integritySyncRef.current) {
          integritySyncRef.current = new IntegrityEventSynchronizer(numSessionId);
        }
        void integritySyncRef.current.syncSnapshot(snap);
      }
    },
    [isBackendSession, numSessionId, sessionId]
  );

  // A device vanished mid-debate (unplugged, permission revoked): the next recording opens it again
  useEffect(() => {
    if (devices.deviceLost) {
      const snap = cameraIntegrityTrackerRef.current.observeCameraUnavailable(
        "CAMERA_DISCONNECTED",
        currentRoundRef.current,
        isCompetition
      );
      applyIntegritySnapshot(snap);
      setRoomFeedback({
        text: "Micro hoặc camera vừa bị ngắt. Lần ghi âm tiếp theo sẽ mở lại thiết bị.",
        type: "warning",
      });
    }
  }, [applyIntegritySnapshot, devices.deviceLost, isCompetition]);

  const captureAndAnalyzeWebcamFrame = useCallback(
    async (lightweightOnly = false) => {
      if (frameAnalysisInFlightRef.current) return;
      const video = videoPreviewRef.current;
      if (!video || video.readyState < 2) return;

      const canvas = document.createElement("canvas");
      canvas.width = 320;
      canvas.height = 240;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imageBase64 = canvas.toDataURL("image/jpeg", 0.65);
      const elapsedSec = recordingStartTimeRef.current
        ? (Date.now() - recordingStartTimeRef.current) / 1000
        : 0;

      if (!lightweightOnly) {
        totalFramesCapturedRef.current += 1;
      }
      frameAnalysisInFlightRef.current = true;

      try {
        const res = lightweightOnly
          ? await aiApi.countFaces({ image_base64: imageBase64, timestamp: elapsedSec })
          : await aiApi.analyzeFrame({ image_base64: imageBase64, timestamp: elapsedSec });

        if (!lightweightOnly) {
          setLiveFrameAnalysis(res);
        }

        // Update independent camera integrity monitor (debounce + hysteresis, never conflates detector error with NO_FACE)
        const detectedCount =
          typeof res.face_count === "number" ? res.face_count : res.face_detected ? 1 : 0;
        const nextIntegrity = res.detection_error
          ? cameraIntegrityTrackerRef.current.observeDetectionUnavailable()
          : cameraIntegrityTrackerRef.current.observeFaces(detectedCount, currentRoundRef.current);
        applyIntegritySnapshot(nextIntegrity);

        // Keep face & emotion analysis running silently in the background without drawing a visible bounding box
        if (!lightweightOnly) {
          const overlay = overlayCanvasRef.current;
          if (overlay) {
            const oCtx = overlay.getContext("2d");
            if (oCtx) {
              oCtx.clearRect(0, 0, overlay.width, overlay.height);
            }
          }

          if (res.face_detected) {
            emotionTimelineRef.current.push({
              time: elapsedSec,
              dominant: res.dominant_emotion,
              scores: res.emotion_scores,
              face_detected: true,
              eye_contact: typeof res.eye_contact === "boolean" ? res.eye_contact : undefined,
            });
          }
        }
      } catch {
        const nextIntegrity = cameraIntegrityTrackerRef.current.observeDetectionUnavailable();
        applyIntegritySnapshot(nextIntegrity);
      } finally {
        frameAnalysisInFlightRef.current = false;
      }
    },
    [applyIntegritySnapshot]
  );

  // Fetch persisted integrity events for Judges / Organizers watching the match
  useEffect(() => {
    if (!isBackendSession || !numSessionId || userRoleInRoom === "Debater") return;
    if (typeof debateApi.getIntegritySummary !== "function") return;
    let cancelled = false;
    debateApi
      .getIntegritySummary(numSessionId)
      .then((res) => {
        if (!cancelled && res?.success && res.data) {
          setCanReviewIntegrity(Boolean(res.data.canReview));
          setJudgeIntegrityEvents(res.data.events ?? []);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isBackendSession, numSessionId, userRoleInRoom]);

  // Independent continuous camera monitoring whenever debater already has an active camera stream
  // (continues when mic is stopped, while editing transcript, or while AI is speaking — never auto-enables camera)
  useEffect(() => {
    const activeVideo =
      userRoleInRoom === "Debater" &&
      !EffectiveDebateCompleted &&
      Boolean(devices.hasVideo && devices.stream);
    setHasActiveCamera(activeVideo);

    if (!activeVideo || !devices.stream) return;

    // Keep the preview element attached to the existing shared stream (no second MediaStream)
    const videoEl = videoPreviewRef.current;
    if (videoEl && videoEl.srcObject !== devices.stream) {
      videoEl.srcObject = devices.stream;
      const playRes = videoEl.play?.();
      if (playRes && typeof playRes.catch === "function") {
        void playRes.catch(() => {});
      }
    }

    // While actively recording, frameIntervalRef runs full analyzeFrame; when not recording, run lightweight countFaces at 1 FPS
    if (isRecording) return;

    const intervalId = window.setInterval(() => {
      void captureAndAnalyzeWebcamFrame(true);
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [
    EffectiveDebateCompleted,
    captureAndAnalyzeWebcamFrame,
    devices.hasVideo,
    devices.stream,
    isRecording,
    userRoleInRoom,
  ]);

  const stopRecordingAndSubmit = useCallback(
    async (opts: { autoSubmit?: boolean; fallbackText?: string } = {}) => {
      if (isStoppingRecordingRef.current) return;
      isStoppingRecordingRef.current = true;

      const isAutoSubmit = opts.autoSubmit === true;
      const stopGen = recordingGenerationRef.current;

      // 1. Immediately gate new audio input BEFORE stopping MediaRecorder so post-stop speech never enters STT
      isSttStreamingRef.current = false;
      setIsRecording(false);
      setRecordingState("STOPPING");

      if (frameIntervalRef.current) {
        window.clearInterval(frameIntervalRef.current);
        frameIntervalRef.current = null;
      }
      if (micMeterIntervalRef.current) {
        window.clearInterval(micMeterIntervalRef.current);
        micMeterIntervalRef.current = null;
      }

      // Flush final buffered PCM frames from AudioWorklet before muting track
      try {
        micPipelineRef.current?.workletNode?.port.postMessage({ type: "active", active: false });
      } catch {
        // Ignore flush errors
      }

      // Physically mute microphone track immediately (non-P2P/non-team-call) so no post-stop audio is captured
      if (!isP2pOr2v2 && mutedAudioTrackRef.current) {
        try {
          mutedAudioTrackRef.current.enabled = false;
        } catch {
          // Ignore mute errors
        }
      }

      const segmentDurationSec = Math.max(1, Math.round((Date.now() - recordingStartTimeRef.current) / 1000));
      const priorSpokenSec = cumulativeSpokenSecondsRef.current;
      const totalTurnDurationSec = priorSpokenSec + segmentDurationSec;
      cumulativeSpokenSecondsRef.current = totalTurnDurationSec;
      setRecordedDurationSeconds(totalTurnDurationSec);

      const recorder = mediaRecorderRef.current;
      mediaRecorderRef.current = null;

      try {
        if (recorder && recorder.state !== "inactive") {
          const audioBlobPromise = new Promise<Blob>((resolve) => {
            recorder.onstop = () => {
              const mimeType = recorder.mimeType || "audio/webm";
              resolve(new Blob(audioChunksRef.current, { type: mimeType }));
            };
          });
          recorder.stop();
          const audioBlob = await audioBlobPromise;

          // 2. Finalize STT for audio captured BEFORE clicking Stop, then close STT WebSocket
          setRecordingState("FINALIZING_TRANSCRIPT");
          await new Promise((r) => window.setTimeout(r, 80));
          await sttSendChainRef.current;
          await realtimeSttRef.current?.stopAndFinalize();

          const segmentSpokenText = currentSegmentFinalRef.current.trim();
          const segmentTimeline = emotionTimelineRef.current.map((sample) => ({
            ...sample,
            time: Math.round((sample.time + priorSpokenSec) * 10) / 10,
          }));
          const segmentFrames = totalFramesCapturedRef.current;
          const segmentPrefixAtStart = committedTranscriptRef.current;
          const segmentRecord: RecordedTurnSegment = {
            segmentIndex: recordedSegmentsRef.current.length + 1,
            durationSeconds: segmentDurationSec,
            spokenText: segmentSpokenText,
            emotionTimeline: segmentTimeline,
            totalFramesCaptured: segmentFrames,
            analysis: null,
          };
          recordedSegmentsRef.current = [...recordedSegmentsRef.current, segmentRecord];

          // Invalidate this recording generation so no late STT callback can overwrite user edits
          recordingGenerationRef.current += 1;
          stopMediaCaptureResources();

          const runMultimodalAnalysis = async (): Promise<MultimodalTurnResult | null> => {
            setIsAnalyzingMultimodal(true);
            let analysis: MultimodalTurnResult | null = null;
            let needsWhisper = false;
            try {
              const { audioBase64, spokenText } = await resolveTurnSpeechInput(
                liveSttFailedRef.current ? "" : segmentSpokenText,
                () =>
                  new Promise<string>((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onloadend = () => resolve(String(reader.result || ""));
                    reader.onerror = reject;
                    reader.readAsDataURL(audioBlob);
                  })
              );
              needsWhisper = Boolean(audioBase64);
              if (needsWhisper) {
                setIsTranscribingWhisper(true);
                setCanRetryWhisper(false);
              }

              const basePayload = {
                audio_base64: audioBase64,
                emotion_timeline: segmentTimeline,
                total_frames_captured: segmentFrames,
                duration_seconds: segmentDurationSec,
                transcript_override: spokenText ?? (segmentSpokenText || null),
              };

              const primaryTimeoutMs = resolveAnalyzeTurnTimeoutMs(needsWhisper, isAutoSubmit, false);
              const retryTimeoutMs = resolveAnalyzeTurnTimeoutMs(needsWhisper, isAutoSubmit, true);

              try {
                const turnRes = await aiApi.analyzeTurn(
                  { ...basePayload, include_report_chart: !isAutoSubmit && !needsWhisper },
                  primaryTimeoutMs
                );
                analysis = turnRes;
              } catch (firstErr) {
                if (!isAutoSubmit) {
                  console.warn("Retrying /multimodal/analyze-turn without chart:", firstErr);
                  const retryRes = await aiApi.analyzeTurn(
                    { ...basePayload, include_report_chart: false },
                    retryTimeoutMs
                  );
                  analysis = retryRes;
                } else {
                  throw firstErr;
                }
              }

              if (analysis) {
                failedWhisperSegmentRef.current = null;
                setCanRetryWhisper(false);
                if (needsWhisper) {
                  setRecordingWarning((prev) =>
                    prev?.includes("nhận diện") || prev?.includes("chuyển giọng nói") ? null : prev
                  );
                }
                segmentRecord.analysis = analysis;
                if (!segmentRecord.spokenText && analysis.voice?.transcript_text?.trim()) {
                  segmentRecord.spokenText = analysis.voice.transcript_text.trim();
                }
                const merged = mergeMultimodalSegments(
                  recordedSegmentsRef.current,
                  argumentTextRef.current.trim()
                );
                if (merged) {
                  analysis = merged;
                  setMultimodalResult(merged);
                } else {
                  setMultimodalResult(analysis);
                }
              }
            } catch (err) {
              console.error("Error analyzing multimodal turn (using local fallback):", err);
              if (needsWhisper && audioBlob.size > 0) {
                // Preserve recorded audio so the user can retry transcription without re-speaking
                failedWhisperSegmentRef.current = {
                  audioBlob,
                  segmentRecord,
                  segmentPrefixAtStart,
                  segmentTimeline,
                  segmentFrames,
                  segmentDurationSec,
                };
                setCanRetryWhisper(true);
                setRecordingWarning(
                  "Chưa thể chuyển giọng nói thành văn bản do quá thời gian xử lý. Bạn có thể bấm Thử lại nhận diện mà không cần nói lại."
                );
              }
            } finally {
              setIsTranscribingWhisper(false);
              setIsAnalyzingMultimodal(false);
            }
            return analysis;
          };

          if (isAutoSubmit) {
            // Official deadline timeout (00:00): run analysis and submit according to deadline rule
            const analysis = await runMultimodalAnalysis();
            const speech =
              argumentTextRef.current.trim() ||
              joinTranscriptSegments(segmentPrefixAtStart, analysis?.voice?.transcript_text?.trim() || "") ||
              opts.fallbackText?.trim() ||
              "";
            if (!speech) {
              setRecordingState("IDLE");
              return;
            }
            const combinedTimeline = recordedSegmentsRef.current.flatMap((s) => s.emotionTimeline);
            const combinedFrames = recordedSegmentsRef.current.reduce((sum, s) => sum + s.totalFramesCaptured, 0);
            const fallbackAnalytics = analysis
              ? null
              : buildFallbackDeliveryAnalytics(
                  speech,
                  totalTurnDurationSec,
                  combinedTimeline,
                  combinedFrames
                );
            setArgumentText(speech);
            setRoomFeedback({
              text: "Hết giờ, đã tự động nộp lượt nói cùng chỉ số phong thái.",
              type: "success",
            });
            setRecordingState("SUBMITTING");
            await sendArgumentRef.current({
              text: speech,
              multimodal: analysis,
              deliveryAnalyticsFallback: fallbackAnalytics,
              durationSeconds: totalTurnDurationSec,
              auto: true,
            });
            return;
          }

          // Manual Stop Recording: NEVER auto-submit! Unlock composer for transcript review immediately
          // while multimodal analysis completes in the background.
          originalTranscriptRef.current = argumentTextRef.current.trim();
          userEditedTranscriptRef.current = false;
          setRecordingState("REVIEWING");
          setRoomFeedback({
            text: "Đã dừng ghi âm. Bạn có thể sửa lỗi chính tả, bấm Tiếp tục ghi âm hoặc Gửi lập luận.",
            type: "info",
          });

          const analysisGen = recordingGenerationRef.current;
          const analysisPromise = runMultimodalAnalysis().then((analysis) => {
            // If user hasn't edited after stopping and live STT produced nothing for THIS segment,
            // append Whisper fallback onto the committed prefix without overwriting earlier edited segments
            if (
              analysisGen === recordingGenerationRef.current &&
              !userEditedTranscriptRef.current &&
              !segmentSpokenText &&
              segmentRecord.spokenText
            ) {
              const mergedText = joinTranscriptSegments(segmentPrefixAtStart, segmentRecord.spokenText);
              originalTranscriptRef.current = mergedText;
              setArgumentText(mergedText);
            }
            return analysis;
          });
          pendingMultimodalPromiseRef.current = analysisPromise;
          void analysisPromise.finally(() => {
            if (pendingMultimodalPromiseRef.current === analysisPromise) {
              pendingMultimodalPromiseRef.current = null;
            }
          });
        } else {
          // Recorder never started
          if (stopGen === recordingGenerationRef.current) {
            recordingGenerationRef.current += 1;
          }
          stopMediaCaptureResources();
          if (isAutoSubmit) {
            const written = argumentTextRef.current.trim() || opts.fallbackText?.trim() || "";
            if (written) {
              setRecordingState("SUBMITTING");
              await sendArgumentRef.current({
                text: written,
                multimodal: null,
                durationSeconds: totalTurnDurationSec,
                auto: true,
              });
            }
          } else {
            setRecordingState(argumentTextRef.current.trim() ? "REVIEWING" : "IDLE");
          }
        }
      } finally {
        isStoppingRecordingRef.current = false;
      }
    },
    [isP2pOr2v2, stopMediaCaptureResources]
  );

  const handleToggleRecording = useCallback(async () => {
    if (isRecording) {
      await stopRecordingAndSubmit();
      return;
    }
    if (isStoppingRecordingRef.current || recordingState === "STARTING" || recordingState === "STOPPING" || recordingState === "FINALIZING_TRANSCRIPT") {
      return;
    }
    if (isP2pOr2v2 && (!isMyP2pTurn || isTeammateSpeaking)) {
      setRoomFeedback({
        text: isTeammateSpeaking
          ? "Tắt mic (lượt đồng đội) — Vui lòng chờ đồng đội tắt mic rồi bạn mới được mở mic."
          : "Tắt mic (lượt đối thủ).",
        type: "info",
      });
      return;
    }

    // Start or continue recording (Webcam + Microphone, fallback to Microphone-only if camera unavailable)
    // The AI must not keep talking into the learner's microphone
    const gen = ++recordingGenerationRef.current;
    setRecordingState("STARTING");
    setRecordingWarning(null);
    stopReasonRef.current = "recording";
    stopAllReading();
    try {
      // Snapshot any existing (possibly edited) transcript as an immutable prefix for this segment
      committedTranscriptRef.current = argumentTextRef.current.trim();
      currentSegmentFinalRef.current = "";
      liveSpokenTextRef.current = "";
      liveSttFailedRef.current = false;
      userEditedTranscriptRef.current = false;
      audioChunksRef.current = [];
      emotionTimelineRef.current = [];
      totalFramesCapturedRef.current = 0;
      audioChunksSentRef.current = 0;
      liveSeqRef.current = 0;
      lastInterimBroadcastRef.current = 0;
      setLiveInterimTranscript("");

      // 1. Acquire live MediaStream and guarantee an active, live, enabled microphone track
      let acquired = await devices.acquire();
      if (gen !== recordingGenerationRef.current) return;

      let recordingAudioTrack =
        acquired.stream.getAudioTracks().find((t) => t.readyState === "live") ??
        acquired.stream.getAudioTracks()[0];

      // Never reuse an ended audio track: release & re-acquire once on user gesture
      if (!recordingAudioTrack || recordingAudioTrack.readyState !== "live") {
        devices.release();
        acquired = await devices.acquire();
        if (gen !== recordingGenerationRef.current) return;
        recordingAudioTrack =
          acquired.stream.getAudioTracks().find((t) => t.readyState === "live") ??
          acquired.stream.getAudioTracks()[0];
      }

      if (!recordingAudioTrack || recordingAudioTrack.readyState !== "live") {
        throw new Error("Không tìm thấy microphone đang hoạt động. Vui lòng kiểm tra thiết bị và thử lại.");
      }

      // Explicitly re-enable microphone track (may have been muted on previous Stop)
      recordingAudioTrack.enabled = true;
      mutedAudioTrackRef.current = recordingAudioTrack;

      // In competition matches, ensure TurnRecorder is capturing from this freshly-verified live audio stream
      // (fixes cases where the recorder started before a live audio track was active on Round 2/3)
      if (shouldRecordTurn && !turnRecorderRef.current?.isRecording) {
        const nextRecorder = turnRecorderRef.current ?? new TurnRecorder();
        turnRecorderRef.current = nextRecorder;
        recordedTurnKeyRef.current = nextRecorder.start(acquired.stream) ? currentTurnKey : null;
      }

      const { stream, hasVideo, reopened } = acquired;
      if (reopened) {
        setRoomFeedback({ text: "Micro hoặc camera đã được mở lại cho lần ghi âm này.", type: "warning" });
      }

      mediaStreamRef.current = stream;
      setHasActiveCamera(hasVideo);
      if (hasVideo && videoPreviewRef.current) {
        videoPreviewRef.current.srcObject = stream;
      }

      // 2. Ensure no stale STT socket remains, then create a fresh STT client bound strictly to `gen`
      if (realtimeSttRef.current) {
        realtimeSttRef.current.disconnectImmediate();
        realtimeSttRef.current = null;
      }

      const sttClient = new RealtimeSttClient({
        onStatusChange: (status) => {
          if (gen !== recordingGenerationRef.current) return;
          if (status === "error") {
            liveSttFailedRef.current = true;
            setRecordingWarning("Không thể kết nối dịch vụ nhận diện giọng nói. Vui lòng thử lại.");
          } else if (status === "connected") {
            setRecordingWarning((prev) =>
              prev?.includes("nhận diện giọng nói") ? null : prev
            );
          }
          setLiveSttStatus(status);
        },
        onTranscript: ({ transcript, isFinal, speechFinal }) => {
          // Strict generation guard: ignore any late STT callback from an older segment
          if (gen !== recordingGenerationRef.current) return;
          const cleanText = transcript.trim();
          if (isFinal) {
            setLiveInterimTranscript("");
            if (cleanText) {
              currentSegmentFinalRef.current = joinTranscriptSegments(currentSegmentFinalRef.current, cleanText);
              liveSpokenTextRef.current = currentSegmentFinalRef.current;
              setArgumentText(joinTranscriptSegments(committedTranscriptRef.current, currentSegmentFinalRef.current));
              if (isBackendSession) {
                liveSeqRef.current += 1;
                if (!teamCallBusyRef.current) void debateHubService.sendLiveTranscript(cleanText, true, speechFinal, liveSeqRef.current);
              }
            }
          } else {
            setLiveInterimTranscript(transcript);
            if (isBackendSession && cleanText) {
              const now = Date.now();
              if (now - lastInterimBroadcastRef.current >= 250) {
                lastInterimBroadcastRef.current = now;
                liveSeqRef.current += 1;
                if (!teamCallBusyRef.current) void debateHubService.sendLiveTranscript(transcript, false, false, liveSeqRef.current);
              }
            }
          }
        },
        onError: (code, message) => {
          if (gen !== recordingGenerationRef.current) return;
          liveSttFailedRef.current = true;
          setRecordingWarning("Không thể kết nối dịch vụ nhận diện giọng nói. Vui lòng thử lại.");
          console.warn(`Realtime STT fallback (${code}): ${message}`);
        },
      });
      realtimeSttRef.current = sttClient;

      const audioOnlyStream = new MediaStream([recordingAudioTrack]);
      setMicLabel(recordingAudioTrack.label || "Microphone");

      // 3. Recover or rebuild AudioContext + AudioWorklet pipeline and AWAIT running state
      const awaitAudioContextRunning = async (ctx: AudioContext): Promise<boolean> => {
        if (ctx.state === "running") return true;
        if (ctx.state === "closed") return false;
        try {
          await Promise.race([
            ctx.resume(),
            new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
          ]);
        } catch {
          return false;
        }
        return (ctx.state as AudioContextState) === "running";
      };

      let useLinear16Pcm = false;
      try {
        const AudioContextCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioContextCtor) {
          let pipeline = micPipelineRef.current;
          let pipelineReady = false;

          if (pipeline && pipeline.trackId === recordingAudioTrack.id && pipeline.audioCtx.state !== "closed") {
            pipelineReady = await awaitAudioContextRunning(pipeline.audioCtx);
            if (gen !== recordingGenerationRef.current) return;
          }

          // If missing, closed, track changed, or suspended resume did not reach "running", recreate cleanly
          if (!pipelineReady || !pipeline) {
            closeMicPipeline();
            const audioCtx = new AudioContextCtor();
            const running = await awaitAudioContextRunning(audioCtx);
            if (gen !== recordingGenerationRef.current) {
              void audioCtx.close().catch(() => {});
              return;
            }
            if (!running) {
              void audioCtx.close().catch(() => {});
              pipeline = null;
            } else {
              const src = audioCtx.createMediaStreamSource(audioOnlyStream);
              const analyser = audioCtx.createAnalyser();
              analyser.fftSize = 256;
              src.connect(analyser);

              let workletNode: AudioWorkletNode | null = null;
              let scriptNode: ScriptProcessorNode | null = null;
              const silentGain = audioCtx.createGain();
              silentGain.gain.value = 0;

              if (audioCtx.audioWorklet && typeof AudioWorkletNode !== "undefined") {
                try {
                  workletNode = await createPcm16WorkletNode(audioCtx, 16000, 1600);
                  src.connect(workletNode);
                  workletNode.connect(silentGain);
                  silentGain.connect(audioCtx.destination);
                } catch {
                  workletNode = null;
                }
              }

              if (!workletNode && typeof audioCtx.createScriptProcessor === "function") {
                scriptNode = audioCtx.createScriptProcessor(4096, 1, 1);
                src.connect(scriptNode);
                scriptNode.connect(silentGain);
                silentGain.connect(audioCtx.destination);
              }

              pipeline = {
                trackId: recordingAudioTrack.id,
                audioCtx,
                analyser,
                workletNode,
                scriptNode,
              };
              micPipelineRef.current = pipeline;
            }
          }

          if (pipeline && pipeline.audioCtx.state === "running") {
            // Re-bind handlers strictly to the current generation `gen`
            if (pipeline.workletNode) {
              pipeline.workletNode.port.onmessage = (ev) => {
                if (!isSttStreamingRef.current || gen !== recordingGenerationRef.current) return;
                const data = ev.data as { pcm?: ArrayBuffer } | undefined;
                if (data?.pcm && data.pcm.byteLength > 0) {
                  audioChunksSentRef.current += 1;
                  realtimeSttRef.current?.sendAudioChunk(data.pcm);
                }
              };
            } else if (pipeline.scriptNode) {
              const ctxSampleRate = pipeline.audioCtx.sampleRate || 44100;
              pipeline.scriptNode.onaudioprocess = (ev) => {
                if (!isSttStreamingRef.current || gen !== recordingGenerationRef.current) return;
                const input = ev.inputBuffer.getChannelData(0);
                audioChunksSentRef.current += 1;
                realtimeSttRef.current?.sendAudioChunk(
                  downsampleFloat32ToInt16Pcm(input, ctxSampleRate, 16000)
                );
              };
            }

            const analyser = pipeline.analyser;
            const dataArray = new Uint8Array(analyser.frequencyBinCount);
            micMeterIntervalRef.current = window.setInterval(() => {
              analyser.getByteTimeDomainData(dataArray);
              let sum = 0;
              for (let i = 0; i < dataArray.length; i += 1) {
                const v = (dataArray[i] - 128) / 128;
                sum += v * v;
              }
              const rms = Math.sqrt(sum / dataArray.length);
              setMicLevel(Math.min(100, Math.round(rms * 350)));
            }, 100);

            if (pipeline.workletNode || pipeline.scriptNode) {
              sttClient.connect({ encoding: "linear16", sampleRate: 16000 });
              isSttStreamingRef.current = true;
              pipeline.workletNode?.port.postMessage({ type: "active", active: true });
              useLinear16Pcm = true;
            }
          }
        }
      } catch {
        // Ignore AudioContext errors; fall back to MediaRecorder WebM streaming below
      }

      if (!useLinear16Pcm) {
        sttClient.connect();
        isSttStreamingRef.current = true;
      }

      // 4. Initialize fresh MediaRecorder for this segment and verify it actually starts recording
      const mimeType = pickSupportedAudioMimeType();
      const recorder = new MediaRecorder(audioOnlyStream, mimeType ? { mimeType } : undefined);
      sttSendChainRef.current = Promise.resolve();
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
          if (!useLinear16Pcm && isSttStreamingRef.current && gen === recordingGenerationRef.current) {
            const chunk = e.data;
            sttSendChainRef.current = sttSendChainRef.current.then(async () => {
              if (!isSttStreamingRef.current || gen !== recordingGenerationRef.current) return;
              try {
                const buf = await chunk.arrayBuffer();
                if (buf.byteLength > 0) {
                  audioChunksSentRef.current += 1;
                  realtimeSttRef.current?.sendAudioChunk(buf);
                }
              } catch {
                // Ignore streaming chunk read errors; Whisper batch fallback remains intact
              }
            });
          }
        }
      };
      recorder.start(100);
      if (recorder.state !== "recording") {
        throw new Error("Không thể khởi động bộ ghi âm. Vui lòng thử lại.");
      }
      mediaRecorderRef.current = recorder;

      // 5. Only show REC state AFTER live track, AudioContext/MediaRecorder, and STT are initialized
      recordingStartTimeRef.current = Date.now();
      setIsRecording(true);
      setRecordingState("RECORDING");

      // Watchdog: warn if zero audio chunks reach STT after 6s (broken/stalled mic pipeline, not natural silence)
      noAudioWatchdogRef.current = window.setTimeout(() => {
        if (gen !== recordingGenerationRef.current || !isSttStreamingRef.current) return;
        if (audioChunksSentRef.current === 0) {
          setRecordingWarning("Chưa nhận được tín hiệu âm thanh. Vui lòng kiểm tra microphone.");
        }
      }, 6000);

      if (hasVideo) {
        frameIntervalRef.current = window.setInterval(() => {
          void captureAndAnalyzeWebcamFrame();
        }, 500);
      } else {
        const snap = cameraIntegrityTrackerRef.current.observeCameraUnavailable(
          "CAMERA_DISABLED",
          currentRoundRef.current,
          isCompetition
        );
        applyIntegritySnapshot(snap);
      }
    } catch (mediaErr) {
      console.warn("Media device access unavailable:", mediaErr);
      stopMediaCaptureResources();
      setIsRecording(false);
      setRecordingState(argumentTextRef.current.trim() ? "REVIEWING" : "ERROR");
      setRoomFeedback({
        text: `Không thể truy cập Microphone/Camera: ${getErrorMessage(mediaErr, "Vui lòng cấp quyền trình duyệt và thử lại.")}`,
        type: "error",
      });
    }
  }, [captureAndAnalyzeWebcamFrame, closeMicPipeline, devices, isBackendSession, isRecording, recordingState, stopAllReading, stopMediaCaptureResources, stopRecordingAndSubmit]);

  const handleReRecord = useCallback(async () => {
    if (isP2pOr2v2 || isCompetition || isRecording || isStoppingRecordingRef.current) return;
    if (argumentTextRef.current.trim()) {
      const confirmed = window.confirm("Bạn muốn xóa toàn bộ nội dung hiện tại và ghi âm lại từ đầu?");
      if (!confirmed) return;
    }
    recordingGenerationRef.current += 1;
    pendingMultimodalPromiseRef.current = null;
    failedWhisperSegmentRef.current = null;
    setCanRetryWhisper(false);
    setIsTranscribingWhisper(false);
    originalTranscriptRef.current = "";
    committedTranscriptRef.current = "";
    currentSegmentFinalRef.current = "";
    recordedSegmentsRef.current = [];
    cumulativeSpokenSecondsRef.current = 0;
    userEditedTranscriptRef.current = false;
    setRecordingWarning(null);
    setMultimodalResult(null);
    setRecordedDurationSeconds(null);
    setArgumentText("");
    setRecordingState("IDLE");
    await handleToggleRecording();
  }, [handleToggleRecording, isCompetition, isP2pOr2v2, isRecording]);

  const handleRetryWhisperTranscription = useCallback(async () => {
    const failed = failedWhisperSegmentRef.current;
    if (!failed || isTranscribingWhisper || isRecording) return;

    const retryGen = recordingGenerationRef.current;
    setIsTranscribingWhisper(true);
    setIsAnalyzingMultimodal(true);
    setRecordingWarning(null);

    try {
      const audioBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ""));
        reader.onerror = reject;
        reader.readAsDataURL(failed.audioBlob);
      });

      const res = await aiApi.analyzeTurn(
        {
          audio_base64: audioBase64,
          emotion_timeline: failed.segmentTimeline,
          total_frames_captured: failed.segmentFrames,
          duration_seconds: failed.segmentDurationSec,
          transcript_override: null,
          include_report_chart: false,
        },
        resolveAnalyzeTurnTimeoutMs(true, false, false)
      );

      if (retryGen !== recordingGenerationRef.current) return;

      failed.segmentRecord.analysis = res;
      const recovered = res?.voice?.transcript_text?.trim() || "";
      if (recovered) {
        failed.segmentRecord.spokenText = recovered;
        if (!userEditedTranscriptRef.current) {
          const mergedText = joinTranscriptSegments(failed.segmentPrefixAtStart, recovered);
          originalTranscriptRef.current = mergedText;
          setArgumentText(mergedText);
        }
      }

      const merged = mergeMultimodalSegments(
        recordedSegmentsRef.current,
        argumentTextRef.current.trim()
      );
      setMultimodalResult(merged ?? res);
      failedWhisperSegmentRef.current = null;
      setCanRetryWhisper(false);
      setRoomFeedback({
        text: "Đã chuyển giọng nói thành văn bản thành công.",
        type: "success",
      });
    } catch (err) {
      console.error("Retry Whisper transcription failed:", err);
      setCanRetryWhisper(true);
      setRecordingWarning(
        "Chưa thể chuyển giọng nói thành văn bản. Bạn có thể thử lại hoặc nhập trực tiếp nội dung."
      );
    } finally {
      setIsTranscribingWhisper(false);
      setIsAnalyzingMultimodal(false);
    }
  }, [isRecording, isTranscribingWhisper]);

  const handleRunSampleMultimodal = useCallback(async () => {
    stopMediaCaptureResources();
    setIsRecording(false);
    setIsAnalyzingMultimodal(true);
    try {
      const sampleRes = await aiApi.runDemoSampleAudio();
      setMultimodalResult(sampleRes);
      setRecordedDurationSeconds(Math.round(sampleRes.voice.duration_seconds || 16));
      if (sampleRes.voice?.transcript_text?.trim()) {
        setArgumentText(sampleRes.voice.transcript_text.trim());
      }
      setRoomFeedback({
        text: "Đã phân tích mẫu giọng nói & biểu cảm — kết quả sẽ được tổng hợp ở đánh giá cuối trận.",
        type: "success",
      });
    } catch (err) {
      setRoomFeedback({
        text: `Lỗi khi chạy mẫu Multimodal: ${getErrorMessage(err, "Lỗi không xác định")}`,
        type: "error",
      });
    } finally {
      setIsAnalyzingMultimodal(false);
    }
  }, [stopMediaCaptureResources]);

  // Evaluate one submitted turn. On failure the debate is blocked (see pendingTurnEvaluation) until a retry succeeds.
  const runTurnEvaluation = useCallback(
    async (ctx: TurnEvaluationContext) => {
      setIsEvaluating(true);
      setEvaluatingMessageId(ctx.messageId ?? null);
      setEvaluatorError(null);
      try {
        // Use Integrated Multimodal + Content Evaluator pipeline when multimodal turn data exists,
        // or call AI Evaluator directly with delivery_analytics attached.
        let res: ArgumentEvaluationResult | null = null;
        if (ctx.multimodalResult) {
          try {
            const integrated = await aiApi.evaluateSpeechMultimodal({
              motion: resolvedMotion,
              side: debaterSide,
              stage: ctx.stage,
              opponent_argument_text: ctx.opponentText,
              turn_data: {
                transcript_override: ctx.argumentText,
                duration_seconds: ctx.durationSeconds,
              },
              existing_multimodal_result: ctx.multimodalResult,
            });
            if (integrated?.content_evaluation) {
              res = integrated.content_evaluation;
            }
          } catch (multiEvalErr) {
            console.warn("Fallback to direct /evaluate after multimodal pipeline warning:", multiEvalErr);
          }
        }

        if (!res) {
          res = await aiApi.evaluateSpeechArgument({
            motion: resolvedMotion,
            side: debaterSide,
            stage: ctx.stage,
            argument_text: ctx.argumentText,
            opponent_argument_text: ctx.opponentText,
            delivery_analytics: ctx.deliveryAnalytics ?? undefined,
          });
        }

        setEvaluationResult(res);
        setHasNewEvaluation(true);
        setPendingTurnEvaluation(null);
      } catch (evalErr) {
        console.error("Error evaluating turn:", evalErr);
        setPendingTurnEvaluation(ctx);
        setEvaluatorError(
          `${TURN_EVALUATION_ERROR} (${getErrorMessage(evalErr, "lỗi không xác định")})`
        );
      } finally {
        setEvaluatingMessageId(null);
        setIsEvaluating(false);
      }
    },
    [debaterSide, resolvedMotion]
  );

  // Mobile-only: unlock shared TTS audio element on the first touch/click inside an AI room so iOS Safari allows async AI voice playback
  useEffect(() => {
    if (isP2pOr2v2 || !isMobileBrowser() || isMobileSpeechAudioUnlocked()) return;
    const handleFirstGesture = () => {
      unlockMobileSpeechAudio();
      if (isMobileSpeechAudioUnlocked()) {
        window.removeEventListener("pointerdown", handleFirstGesture);
        window.removeEventListener("touchstart", handleFirstGesture);
        window.removeEventListener("click", handleFirstGesture);
      }
    };
    window.addEventListener("pointerdown", handleFirstGesture, { passive: true });
    window.addEventListener("touchstart", handleFirstGesture, { passive: true });
    window.addEventListener("click", handleFirstGesture, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", handleFirstGesture);
      window.removeEventListener("touchstart", handleFirstGesture);
      window.removeEventListener("click", handleFirstGesture);
    };
  }, [isP2pOr2v2]);

  // `auto`: called by the timeout handler at 00:00 — the time checks are skipped, every other guard still applies
  const handleSendArgument = async (opts: SendArgumentOptions = {}) => {
    const isAutoSubmit = opts.auto === true;
    if (!isAutoSubmit && !isP2pOr2v2) {
      unlockMobileSpeechAudio();
    }
    const currentText = opts.text?.trim() || argumentText.trim() || opts.fallbackText?.trim() || "";
    // Nothing said or written: the fallback notice stands in for the speech, and the AI is told it was a skipped turn
    const skippedTurn = !opts.text?.trim() && !argumentText.trim() && Boolean(opts.fallbackText?.trim());
    if (isPreparing) {
      setRoomFeedback({ text: PREPARATION_IN_PROGRESS_MESSAGE, type: "info" });
      return;
    }
    // Never allow submitting while recording or finalizing STT: user must click "Dừng ghi âm" first
    if (!isAutoSubmit && (isRecording || recordingState === "STARTING" || recordingState === "STOPPING" || recordingState === "FINALIZING_TRANSCRIPT")) {
      return;
    }
    if (
      isSubmittingRef.current ||
      isAiGeneratingRef.current ||
      !currentText ||
      (isAutoSubmit && Boolean(pendingTurnEvaluation)) ||
      (!isAutoSubmit && (!canSpeak || EffectiveExpired || secondsRemaining <= 0))
    ) {
      if (!isAutoSubmit && (EffectiveExpired || secondsRemaining <= 0)) {
        setRoomFeedback({ text: "Đã hết thời gian phát biểu cho lượt này.", type: "error" });
      }
      return;
    }

    if (isP2pOr2v2 && !isMyP2pTurn) {
      setRoomFeedback({ text: "Chưa tới lượt phát biểu của bạn hoặc phe của bạn!", type: "error" });
      return;
    }

    // Prevent duplicate submission in the same round in AI mode
    if (!isP2pOr2v2 && (submittedRoundsRef.current.has(currentRound) || hasDebaterSpokenInCurrentRound)) {
      return;
    }

    isSubmittingRef.current = true;
    if (!isP2pOr2v2) {
      submittedRoundsRef.current.add(currentRound);
    }
    setIsSubmitting(true);
    setRecordingState("SUBMITTING");
    setIsRecording(false);
    if (realtimeSttRef.current) {
      realtimeSttRef.current.disconnectImmediate();
      realtimeSttRef.current = null;
    }
    setLiveInterimTranscript("");
    setLiveSttStatus("idle");
    setRoomFeedback(null);

    // Clear the active turn deadline so the timer cannot fire a timeout while awaiting response
    const deadlineStorageKey = DEADLINE_STORAGE_PREFIX + activeTurnKey;
    const previousDeadlineMs = readStoredNumber(deadlineStorageKey);
    removeStoredValue(deadlineStorageKey);

    const roundAtSubmission = currentRound;
    const stage: DebateRoundType =
      roundAtSubmission === 1 ? "opening" : roundAtSubmission === 2 ? "rebuttal" : "closing";

    const defaultTurnSec =
      roundAtSubmission === 1 ? ROUND_1_DEFAULT_SECONDS : SUBSEQUENT_ROUND_SECONDS;
    const elapsedTurnSec = Math.max(1, defaultTurnSec - Math.max(0, secondsRemaining));
    const recordedSec = opts.durationSeconds ?? recordedDurationSeconds;
    const turnDurationSec = recordedSec ?? elapsedTurnSec;
    const currentMultimodal =
      opts.multimodal !== undefined
        ? opts.multimodal
        : multimodalResult !== consumedMultimodalRef.current
          ? multimodalResult
          : null;
    const combinedRecordedTimeline = recordedSegmentsRef.current.flatMap((s) => s.emotionTimeline);
    const combinedRecordedFrames = recordedSegmentsRef.current.reduce((sum, s) => sum + s.totalFramesCaptured, 0);
    const localDeliveryFallback =
      (recordedSegmentsRef.current.length > 0 || (recordedSec != null && recordedSec > 0)) && currentText
        ? buildFallbackDeliveryAnalytics(
            currentText,
            recordedSec ?? Math.max(1, Math.round(recordedSegmentsRef.current.reduce((sum, s) => sum + s.durationSeconds, 0))),
            combinedRecordedTimeline,
            combinedRecordedFrames
          )
        : null;
    const normalizedAnalytics = normalizeDeliveryAnalytics(
      currentMultimodal?.delivery_analytics ?? opts.deliveryAnalyticsFallback ?? localDeliveryFallback
    );
    const computedWordCount = currentText ? currentText.split(/\s+/).length : 0;

    // The Backend rejected (or could not receive) the argument: nothing was submitted, the user keeps
    // their text and the same turn (including its remaining time).
    const abortSubmission = (message: string, type: "error" | "info" = "error") => {
      if (!isP2pOr2v2) {
        submittedRoundsRef.current.delete(roundAtSubmission);
      }
      if (previousDeadlineMs) {
        writeStoredValue(deadlineStorageKey, String(previousDeadlineMs));
      }
      setRoomFeedback({ text: message, type });
      setIsSubmitting(false);
      isSubmittingRef.current = false;
    };

    // 1. Persist the argument to Backend .NET DebateController BEFORE touching local state
    let submittedSession: DebateSessionResponse | undefined;
    if (isBackendSession && !argumentsSubmittedRoundsRef.current.has(roundAtSubmission)) {
      // Stop and capture the turn recording BEFORE awaiting submitArgument so that a fast SignalR
      // SessionCompleted event on the final Round 3 turn can never race and discard the recording.
      let pendingTurnRecording: Promise<FinishedRecording | null> | null = null;
      if (turnRecorderRef.current?.isRecording) {
        recordedTurnKeyRef.current = null;
        pendingTurnRecording = turnRecorderRef.current.stop();
      }
      try {
        const res = await debateApi.submitArgument(numSessionId, {
          content: currentText,
          ...(recordedSec !== null && recordedSec !== undefined ? { durationSeconds: recordedSec } : {}),
          ...(normalizedAnalytics ? { deliveryAnalytics: normalizedAnalytics } : {}),
        });
        if (!res?.success) {
          abortSubmission(getDebateErrorMessage(res, "Máy chủ từ chối lập luận của bạn. Vui lòng thử lại."));
          return;
        }
        // Upload the captured turn recording; on the final round (Round 3) wait up to 8s so upload completes before room teardown
        if (pendingTurnRecording) {
          const submittedArgId =
            (res.data as { lastSubmittedArgumentId?: number; argumentId?: number } | undefined)?.lastSubmittedArgumentId ??
            (res.data as { argumentId?: number } | undefined)?.argumentId;
          const uploadPromise = saveTurnRecording(pendingTurnRecording, submittedArgId);
          if (roundAtSubmission >= 3) {
            await Promise.race([uploadPromise, new Promise((r) => window.setTimeout(r, 8000))]);
          }
        }
        argumentsSubmittedRoundsRef.current.add(roundAtSubmission);
        if (res.data) {
          submittedSession = res.data;
          setSessionDetails(res.data);
        }
      } catch (submitErr) {
        if (isPreparationInProgressError(submitErr)) {
          // Not a network error: Round 1 has not begun on the server. Keep the text and resync the session
          abortSubmission(PREPARATION_IN_PROGRESS_MESSAGE, "info");
          void loadBackendSession(numSessionId);
          return;
        }
        console.error("Error submitting argument:", submitErr);
        const errCode = (submitErr as { error?: { code?: string }; code?: string })?.error?.code
          ?? (submitErr as { code?: string })?.code;
        if (is2v2 && (errCode === "NOT_YOUR_TURN" || errCode === "CONCURRENT_SUBMISSION")) {
          setIsSubmitting(false);
          isSubmittingRef.current = false;
          setRoomFeedback({ text: "Đồng đội đã nộp lượt phát biểu của đội.", type: "info" });
          void loadBackendSession(numSessionId);
          void loadBackendTranscript(numSessionId);
          return;
        }
        abortSubmission(getDebateErrorMessage(submitErr, "Lỗi khi nộp bài tranh biện. Vui lòng thử lại."));
        return;
      }
    }

    // The learner's own turn comes from the shared TURN_ORDER table (CON speaks first in the closing round);
    // the AI turns that follow come from the Backend's currentTurn, with the table as a fallback.
    const debaterTurnIndex = getTurnIndex(roundAtSubmission, debaterSide);
    const backendState = readBackendTurnState(submittedSession);
    const aiTurnsAfter = backendState
      ? getAiTurnsFromBackendState(backendState, aiSide)
      : getAiTurnsAfterLearnerTurn(debaterTurnIndex, aiSide);

    const newDebaterMsg: DebateRoomMessage = {
      id: `msg-debater-r${roundAtSubmission}-${Date.now()}`,
      speaker: "Debater",
      speakerName: "Bạn",
      side: debaterSide === "pro" ? "Ủng hộ" : "Phản đối",
      stage: roundAtSubmission === 1 ? "Mở đầu" : roundAtSubmission === 2 ? "Phản biện" : "Kết luận",
      roundNumber: roundAtSubmission,
      timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
      content: currentText,
      isCurrentUser: true,
      speakerUserId: currentUserId ?? undefined,
      wordCount: computedWordCount,
      durationSeconds: turnDurationSec,
      deliveryAnalytics: normalizedAnalytics ?? null,
    };

    setMessages((prev) => [...prev, newDebaterMsg]);
    setArgumentText("");
    setRecordedDurationSeconds(null);
    setRecordingWarning(null);
    failedWhisperSegmentRef.current = null;
    setCanRetryWhisper(false);
    setIsTranscribingWhisper(false);
    committedTranscriptRef.current = "";
    currentSegmentFinalRef.current = "";
    recordedSegmentsRef.current = [];
    cumulativeSpokenSecondsRef.current = 0;
    originalTranscriptRef.current = "";
    userEditedTranscriptRef.current = false;
    if (currentMultimodal) consumedMultimodalRef.current = currentMultimodal;

    if (isP2pOr2v2) {
      try {
        await loadBackendTranscript(numSessionId);
      } finally {
        setIsSubmitting(false);
        isSubmittingRef.current = false;
      }
      return;
    }

    setOpponentError(null);

    // 2. Call AI Evaluator Microservice (POST /evaluate or /multimodal/evaluate-speech) — independent of AI Opponent turn state
    const opponentRecentSpeech =
      messages
        .filter((m) => m.speaker === "AI")
        .slice(-1)[0]?.content || null;

    void runTurnEvaluation({
      messageId: newDebaterMsg.id,
      stage,
      argumentText: currentText,
      opponentText: opponentRecentSpeech,
      durationSeconds: turnDurationSec,
      deliveryAnalytics: normalizedAnalytics ?? null,
      multimodalResult: currentMultimodal,
    });

    // 3. Call AI Opponent Microservice (POST /opponent/sessions/{id}/turns) for every AI turn that follows.
    // It can be none: the learner speaks again next round, or this was the last turn of the debate.
    if (aiTurnsAfter.length === 0) {
      setIsSubmitting(false);
      isSubmittingRef.current = false;
      advanceToNextRoundOrComplete(roundAtSubmission);
      return;
    }

    await executeAiOpponentTurn({
      learnerRound: roundAtSubmission,
      aiTurnIndex: aiTurnsAfter[0],
      remainingAiTurns: aiTurnsAfter.slice(1),
      learnerSpeech: {
        turn_index: toOpponentTurnIndex(debaterTurnIndex),
        round_type: stage,
        text: currentText,
        ...(skippedTurn ? { skipped: true } : {}),
      },
    });
  };

  const handlePassTurn = useCallback(() => {
    if (!canSpeak || isSubmitting || isAiGenerating || EffectiveExpired || secondsRemaining <= 0 || EffectiveDebateCompleted) return;
    void handleSendArgument({ auto: true, fallbackText: "(Thí sinh chủ động bỏ lượt)" });
    setRoomFeedback({
      text: isP2pOr2v2
        ? "Bạn đã bỏ lượt. Đang chuyển lượt sang đối thủ..."
        : "Bạn đã bỏ lượt. Đang chuyển lượt sang Đối thủ AI...",
      type: "warning",
    });
  }, [canSpeak, isSubmitting, isAiGenerating, EffectiveExpired, secondsRemaining, EffectiveDebateCompleted, isP2pOr2v2]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    argumentTextRef.current = argumentText;
    sendArgumentRef.current = handleSendArgument;
    stopRecordingAndSubmitRef.current = stopRecordingAndSubmit;
  });

  // ── Free AI Hint (Rebuttal only) ──
  // The BE allows one per player per session and answers a repeat (any requestId, after a reload, another tab)
  // with the same hint (alreadyProcessed). sessionStorage only caches what is on screen: it never stops the call.
  const clearHintRetry = useCallback(() => {
    if (hintRetryTimerRef.current) clearTimeout(hintRetryTimerRef.current);
    hintRetryTimerRef.current = null;
  }, []);
  const hintSessionRef = useRef(numSessionId);
  hintSessionRef.current = numSessionId;
  // Answers or retries that land after the Rebuttal is over (round 3, room finished) change nothing
  const freeHintEligibleRef = useRef(false);

  const requestFreeHint = useCallback(
    (sid: number) => {
      clearHintRetry();
      if (hintSessionRef.current !== sid || !freeHintEligibleRef.current) return;
      // A new requestId every call: the BE dedupes per player and session, not per request
      const requestId = `auto-hint-${sid}-r2-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setFreeHintStatus((st) => (st === "retrying" ? st : "loading"));

      const onFailure = (failure: unknown) => {
        if (unmountedRef.current || hintSessionRef.current !== sid || !freeHintEligibleRef.current) return;
        const code = getAiHintErrorCode(failure);
        if (code === "AI_HINT_REBUTTAL_ONLY") {
          setFreeHintStatus("idle"); // not the Rebuttal any more: nothing to show
        } else if (code === "AI_HINT_IN_PROGRESS" && hintInProgressRetriesRef.current < AI_HINT_IN_PROGRESS_MAX_RETRIES) {
          // Another tab is writing it: ask again in 5 s (at most 6 times)
          hintInProgressRetriesRef.current += 1;
          setFreeHintStatus("retrying");
          hintRetryTimerRef.current = setTimeout(() => requestFreeHint(sid), AI_HINT_RETRY_MS);
        } else {
          // AI_HINT_FAILED (the hint is not used up), still in progress after 6 tries, or any other error
          setFreeHintStatus("failed");
        }
      };

      void paymentApi
        .requestArgumentHint({ sessionId: sid, roundNumber: 2, requestId })
        .then((res) => {
          if (unmountedRef.current || hintSessionRef.current !== sid || !freeHintEligibleRef.current) return;
          if (res?.success && res.data) {
            const extractedEvidence = extractSuggestedEvidence(res.data.hint);
            setAiHintEvidence(extractedEvidence);
            const priority = extractPriorityFocus(res.data.hint);
            setAiHintPriority(priority);
            try {
              // Only the part that is read back (priority_criterion + focus_criteria), for a reload of the room
              const key = AI_HINT_STORAGE_PREFIX + "priority_" + sid;
              const rawHint = res.data.hint as { priority_criterion?: unknown; focus_criteria?: unknown };
              if (priority) {
                sessionStorage.setItem(
                  key,
                  JSON.stringify({ priority_criterion: rawHint.priority_criterion, focus_criteria: rawHint.focus_criteria })
                );
              } else {
                sessionStorage.removeItem(key);
              }
            } catch {
              // Ignore storage errors
            }
            setAiHintText(formatAiHintContent(res.data.hint, { includeEvidence: extractedEvidence.length === 0 }));
            setFreeHintStatus("idle");
          } else {
            onFailure(res);
          }
        })
        .catch(onFailure);
    },
    [clearHintRetry]
  );

  // "Thử lại" after a failure: a fresh request (new requestId), the in-progress budget starts again
  const retryFreeHint = useCallback(() => {
    if (!numSessionId) return;
    hintInProgressRetriesRef.current = 0;
    setFreeHintStatus("loading");
    requestFreeHint(numSessionId);
  }, [numSessionId, requestFreeHint]);

  // Automatically fetch the free AI Hint ONCE when entering Round 2 (Rebuttal) in AI Debate & P2P 1v1/2v2.
  // Never triggered in Opening (Round 1), Closing (Round 3), or Competition matches.
  const freeHintEligible =
    isBackendSession && !isCompetition && userRoleInRoom === "Debater" && currentRound === 2 && !EffectiveDebateCompleted && Boolean(numSessionId);
  freeHintEligibleRef.current = freeHintEligible;
  useEffect(() => {
    if (!freeHintEligible) {
      // Left the Rebuttal (or the room is over): no more retries.
      // The key stays: one automatic request per room visit (the BE answers a later one with the same hint anyway).
      clearHintRetry();
      setFreeHintStatus("idle");
      return;
    }
    const hintKey = `auto-hint-${numSessionId}-r2`;
    if (autoHintRequestedRef.current.has(hintKey)) return;
    autoHintRequestedRef.current.add(hintKey);
    hintInProgressRetriesRef.current = 0;
    setSidebarTab("coach");
    setIsSidebarOpen(true);
    requestFreeHint(numSessionId);
  }, [freeHintEligible, numSessionId, requestFreeHint, clearHintRetry]);

  // Unmount or another session in the same room component: a pending retry of the old one never fires
  useEffect(() => clearHintRetry, [clearHintRetry, numSessionId]);

  // Show the free Rebuttal hint in Round 2 and keep it visible in Round 3 without making any new request
  const showRebuttalHint =
    currentRound >= 2 && !isCompetition && (Boolean(aiHintText) || aiHintEvidence.length > 0 || aiHintPriority !== null);
  // Loading / failed: shown in place of the hint card, never on top of a hint already there (cached)
  const freeHintState: FreeHintState | null =
    currentRound === 2 && !isCompetition && !showRebuttalHint && freeHintStatus !== "idle"
      ? { status: freeHintStatus, onRetry: retryFreeHint }
      : null;
  const coachingAdvice: CoachingAdvice[] = showRebuttalHint
    ? [
      {
        type: "strategy" as const,
        label: "Gợi ý phản biện AI (Miễn phí)",
        content: aiHintText || "",
        suggestedEvidence: aiHintEvidence.length > 0 ? aiHintEvidence : undefined,
        priorityFocus: aiHintPriority,
      },
    ]
    : [];

  const handleFinishDebate = async () => {
    if (
      isFinishingRef.current ||
      (!EffectiveDebateCompleted && !isDebateCompleted && !isBackendCompleted) ||
      isSubmittingRef.current
    ) {
      return;
    }
    isFinishingRef.current = true;
    setIsEvaluating(true);
    setEvaluatorError(null);
    setFinishEvaluationFailed(false);
    try {
      // Until the Backend session has loaded a P2P room looks like an AI one, where every human is the learner.
      // Polling has stopped by now (the debate is over), so this also fetches it for the retry.
      if (isBackendSession && !sessionDetails) {
        void loadBackendSession(numSessionId);
        throw new Error("chưa tải xong thông tin phiên tranh biện");
      }

      // The user's seat (so the side whose result is shown) needs the account: temporary, the retry fixes it.
      if (isBackendSession && currentUserId === null) {
        throw new Error("chưa tải xong thông tin tài khoản");
      }
      // Without a seat in the session the URL's side would only be a guess: no result shown.
      if (isBackendSession && !myParticipant && userRoleInRoom !== "Judge" && userRoleInRoom !== "Spectator") {
        const hasMyMessages = messages.some((m) => m.isCurrentUser);
        if (!hasMyMessages && sessionDetails?.participants && sessionDetails.participants.length > 0) {
          console.warn("User not in session participants, but proceeding to result page.");
        }
      }

      // The official result is the Backend's: it started grading the debate in the background when the last turn
      // was submitted. The result page waits for it (GET /evaluation) behind the "Đang tổng hợp kết quả" overlay.
      navigate(`/debater/debate/${sessionId}/result`);
    } catch (finishErr) {
      console.error("Error evaluating debate session:", finishErr);
      setFinishEvaluationFailed(true);
      setEvaluatorError(
        `${FINISH_EVALUATION_ERROR} (${getErrorMessage(finishErr, "lỗi không xác định")})`
      );
    } finally {
      isFinishingRef.current = false;
      setIsEvaluating(false);
    }
  };

  // When a Backend debate finishes during this visit, refresh the transcript so everyone can read the final
  // closing speech; do NOT auto-redirect to /result — only open the grading popup when the user clicks "Nộp bài".
  const openedCompletedRef = useRef<boolean | null>(null);
  const completedTranscriptSyncedRef = useRef(false);
  const backendCompleted = sessionDetails ? sessionDetails.status === 3 || String(sessionDetails.status) === "Completed" : null;
  useEffect(() => {
    if (!isBackendSession || backendCompleted === null) return;
    if (openedCompletedRef.current === null) {
      openedCompletedRef.current = backendCompleted;
      return;
    }
    if (!openedCompletedRef.current && backendCompleted && EffectiveDebateCompleted && !isSubmitting && !isAiGenerating
      && !completedTranscriptSyncedRef.current) {
      completedTranscriptSyncedRef.current = true;
      if (numSessionId > 0) {
        void loadBackendTranscript(numSessionId);
      }
    }
  }, [isBackendSession, backendCompleted, EffectiveDebateCompleted, isSubmitting, isAiGenerating, numSessionId, loadBackendTranscript]);

  // Auto-leave countdown when a session is cancelled while the user is in the room:
  // non-host players in P2P/2v2 go directly to the public rooms list ("Danh sách các trận đấu").
  const cancelledExitPath = isP2pOr2v2
    ? !isHost
      ? matchesTabPath("rooms")
      : is2v2
        ? matchesTabPath("2v2")
        : matchesTabPath("1v1")
    : "/debater/dashboard";

  useEffect(() => {
    if (!cancelledNotice) return;
    if (cancelledNotice.secondsLeft <= 0) {
      navigate(cancelledExitPath);
      return;
    }
    const timer = window.setTimeout(() => {
      setCancelledNotice((prev) =>
        prev ? { ...prev, secondsLeft: prev.secondsLeft - 1 } : null
      );
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cancelledNotice, cancelledExitPath, navigate]);

  // Also trigger cancelled notice via polling if SignalR missed the Cancelled broadcast during an active visit
  const openedCancelledRef = useRef<boolean | null>(null);
  useEffect(() => {
    if (!isBackendSession || !sessionDetails) return;
    const isNowCancelled =
      sessionDetails.status === 4 || String(sessionDetails.status) === "Cancelled";
    if (openedCancelledRef.current === null) {
      openedCancelledRef.current = isNowCancelled;
      return;
    }
    if (!openedCancelledRef.current && isNowCancelled && !cancelledNotice && !kickedNotice) {
      clearDebateRoomStorage(sessionId);
      setIsRecording(false);
      setCancelledNotice({
        message: isHost
          ? "Đối thủ đã rời trận nên phiên tranh biện đã bị hủy. Hệ thống sẽ chuyển bạn ra ngoài phòng chờ đối thủ."
          : "Chủ phòng đã rời phòng nên phòng tranh biện đã bị hủy. Hệ thống sẽ tự động chuyển bạn ra Danh sách các trận đấu.",
        secondsLeft: 5,
      });
    }
  }, [isBackendSession, sessionDetails, cancelledNotice, kickedNotice, sessionId, isHost]);

  // Team Roster Groups for DebateSidebar (when in 1v1 / 2v2 / competition mode)
  const proTeamGroup: DebateTeamGroup = {
    teamName: "Đội Ủng hộ",
    members:
      proParticipants.length > 0
        ? proParticipants.map((p, idx) => ({
          speakerName: p.speakerName || `Debater PRO ${idx + 1}`,
          // The AI has no public ID
          userCode: p.isAI ? null : p.userCode ?? null,
          isCurrentUser: isSameUserId(p.userId, currentUserId),
          roleTag: isSameUserId(p.userId, sessionDetails?.createdByUserId) ? "Chủ phòng" : `PRO ${idx + 1}`,
          isAI: p.isAI,
        }))
        : [
          {
            speakerName: debaterSide === "pro" ? "Bạn" : "Đối thủ AI",
            isCurrentUser: debaterSide === "pro",
            roleTag: "PRO 1",
            isAI: debaterSide !== "pro",
          },
        ],
  };

  const conTeamGroup: DebateTeamGroup = {
    teamName: "Đội Phản đối",
    members:
      conParticipants.length > 0
        ? conParticipants.map((p, idx) => ({
          speakerName: p.speakerName || `Debater CON ${idx + 1}`,
          userCode: p.isAI ? null : p.userCode ?? null,
          isCurrentUser: isSameUserId(p.userId, currentUserId),
          roleTag: isSameUserId(p.userId, sessionDetails?.createdByUserId) ? "Chủ phòng" : `CON ${idx + 1}`,
          isAI: p.isAI,
        }))
        : [
          {
            speakerName: debaterSide === "con" ? "Bạn" : "Đối thủ AI",
            isCurrentUser: debaterSide === "con",
            roleTag: "CON 1",
            isAI: debaterSide !== "con",
          },
        ],
  };

  // An AI speech on screen that the Backend has not recorded yet says why (waiting for the minute, or the record failed)
  const messagesForChat = messages.map((m) => {
    if (!m.pending) return m;
    const pendingLabel = isWaitingToRecordAi
      ? "Đang chờ ghi…"
      : !isAiGenerating && (opponentError || opponentInitFailed)
        ? "Chưa ghi lên máy chủ"
        : undefined;
    return pendingLabel ? { ...m, pendingLabel } : m;
  });

  // Blocking failures keep a banner on screen even after the transient message was dismissed
  const bannerText =
    roomFeedback?.text ||
    (EffectiveDebateCompleted ? null : opponentError) ||
    evaluatorError ||
    (opponentInitFailed && !EffectiveDebateCompleted ? "Chưa kết nối được Đối thủ AI. Vui lòng thử lại." : null) ||
    (pendingTurnEvaluation ? TURN_EVALUATION_ERROR : null) ||
    (finishEvaluationFailed ? FINISH_EVALUATION_ERROR : null);

  // Block direct link entry into a Cancelled or Non-Existent room (when not currently showing the live cancel countdown modal)
  const isOpenedAlreadyCancelled =
    isBackendSession &&
    Boolean(sessionDetails) &&
    (sessionDetails?.status === 4 || String(sessionDetails?.status) === "Cancelled") &&
    !cancelledNotice;

  // Reject unauthorized 3rd-party debaters pasting the URL of a full/active room
  const isUnauthorizedThirdParty =
    isBackendSession &&
    Boolean(sessionDetails) &&
    currentUserId !== null &&
    !isParticipant &&
    !isCompetition &&
    user?.role?.toLowerCase() !== "admin" &&
    user?.role?.toLowerCase() !== "organizer" &&
    queryRole !== "judge" &&
    ((sessionDetails?.participants.length ?? 0) >= seatCount ||
      sessionDetails?.status === 2 ||
      String(sessionDetails?.status) === "InProgress");

  // Keep ALL hooks above early returns to satisfy React's Rules of Hooks
  useEffect(() => {
    if (isOpenedAlreadyCancelled) {
      void debateHubService.disconnect();
    }
  }, [isOpenedAlreadyCancelled]);

  useEffect(() => {
    if (isUnauthorizedThirdParty && !roomAccessDenied) {
      setRoomAccessDenied(
        "Phòng tranh biện đã đủ người hoặc đang diễn ra. Bạn không thể truy cập bằng đường dẫn trực tiếp."
      );
      void debateHubService.disconnect();
    }
  }, [isUnauthorizedThirdParty, roomAccessDenied]);

  if (accessDenied) return <AccessDeniedScreen message={accessDenied} />;
  if (matchEnded) return <CompetitionMatchEnded info={matchEnded} notice={matchEndedNotice} />;

  if (sessionLoadError && !sessionDetails && messages.length === 0) {
    return (
      <div
        data-testid="room-load-error"
        className="flex flex-col items-center justify-center min-h-[calc(100vh-8rem)] p-6 text-center"
      >
        <div className="w-full max-w-md rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#0F1726] p-7 shadow-xl space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
            <AlertCircle size={28} />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-black text-slate-900 dark:text-slate-100">
              Không thể tải phiên tranh biện
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {sessionLoadError}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setSessionLoadError(null);
                void loadBackendSession(numSessionId);
              }}
              className="w-full sm:flex-1 py-2.5 rounded-xl bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              Thử lại
            </button>
            <button
              type="button"
              onClick={() => navigate("/debater/dashboard")}
              className="w-full sm:flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              Quay về trang chủ
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (roomUnavailableMessage || isOpenedAlreadyCancelled) {
    const isActuallyCancelled = isOpenedAlreadyCancelled || roomUnavailableKind === "cancelled";
    const opponentForRematch =
      isActuallyCancelled && isP2pOr2v2 && !is2v2 && !isCompetition && userRoleInRoom === "Debater"
        ? sessionDetails?.participants?.find(
            (p) => !p.isAI && p.userId != null && !isSameUserId(p.userId, currentUserId)
          )
        : null;
    const canRematchFromRoom = Boolean(opponentForRematch);
    const matchesBackPath = is2v2 ? matchesTabPath("2v2") : matchesTabPath("1v1");

    return (
      <div
        data-testid="room-unavailable"
        className="flex flex-col items-center justify-center min-h-[calc(100vh-8rem)] p-6 text-center"
      >
        <div className="w-full max-w-md rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-white dark:bg-[#0F1726] p-7 shadow-xl space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
            <AlertCircle size={28} />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-black text-slate-900 dark:text-slate-100">
              {isActuallyCancelled ? "Phiên tranh biện đã bị hủy" : "Không tìm thấy phiên tranh biện"}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {roomUnavailableMessage ||
                (isActuallyCancelled
                  ? "Phiên tranh biện đã bị hủy và không thể tiếp tục."
                  : "Không tìm thấy phiên tranh biện này hoặc đường dẫn không hợp lệ.")}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
            <button
              type="button"
              data-testid="cancelled-back-to-matches-btn"
              onClick={() => navigate(matchesBackPath, { replace: true })}
              className="w-full sm:flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              Quay về danh sách trận đấu
            </button>
            {canRematchFromRoom ? (
              <button
                type="button"
                data-testid="cancelled-rematch-btn"
                onClick={() =>
                  navigate(matchesTabPath("1v1"), {
                    replace: true,
                    state: {
                      rematch: {
                        opponentUserCode: (opponentForRematch as { userCode?: string | null })?.userCode ?? null,
                        topicId: (sessionDetails as { topicId?: number | null } | null)?.topicId ?? null,
                        topicTitle: sessionDetails?.topic || sessionDetails?.title || motionText || null,
                        preferredSide:
                          myParticipant?.side === 2 || String(myParticipant?.side) === "CON" ? 2 : 1,
                        turnTimeLimitSeconds:
                          (sessionDetails as { roundDurationSeconds?: number | null } | null)?.roundDurationSeconds ?? 180,
                      },
                    },
                  })
                }
                className="w-full sm:flex-1 py-2.5 rounded-xl bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
              >
                Thách đấu lại
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate("/debater/dashboard", { replace: true })}
                className="w-full sm:flex-1 py-2.5 rounded-xl bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
              >
                Quay về trang chủ
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (roomAccessDenied || isUnauthorizedThirdParty) {
    return (
      <div
        data-testid="room-access-denied"
        className="flex flex-col items-center justify-center min-h-[calc(100vh-8rem)] p-6 text-center"
      >
        <div className="w-full max-w-md rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#0F1726] p-7 shadow-xl space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
            <ShieldAlert size={28} />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-black text-slate-900 dark:text-slate-100">
              Truy cập bị từ chối
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {roomAccessDenied ||
                "Phòng tranh biện đã đủ người hoặc đang diễn ra. Bạn không có quyền vào phòng này."}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => navigate("/debater/dashboard")}
              className="w-full sm:flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              Quay về trang chủ
            </button>
            <button
              type="button"
              onClick={() => navigate(matchesTabPath("rooms"))}
              className="w-full sm:flex-1 py-2.5 rounded-xl bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              Danh sách trận đấu
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Before anyone has spoken, a debater of the session first reads the briefing (every kind of room)
  const showBriefing =
    briefingPending && Boolean(sessionDetails) && !EffectiveDebateCompleted && !isTerminalBackendStatus;


  return (
    <div className="w-full flex flex-col min-h-[calc(100dvh-4rem)] lg:h-[calc(100vh-5.5rem)] lg:min-h-[580px] bg-white dark:bg-[#080F1B] rounded-xl sm:rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs lg:overflow-hidden">
      {/* 1. COMPACT STICKY HEADER */}
      <DebateHeader
        motionText={isTopicHidden ? "Đề chưa công bố" : motionText}
        difficulty={isAiSession ? sessionDetails?.difficulty ?? null : null}
        mode={roomMode}
        userRoleInRoom={userRoleInRoom}
        debaterSide={debaterSide}
        secondsRemaining={secondsRemaining}
        canSpeak={canSpeak}
        isTurnExpired={EffectiveExpired}
        isAiGenerating={isAiGenerating || isWaitingForAiFirstTurn}
        isSubmitting={isSubmitting}
        isWaitingForOpponent={
          isP2pOr2v2
            ? !isMyP2pTurn
            : isWaitingForOpponentInAiMode && !isAiGenerating && !isWaitingForAiFirstTurn
        }
        isEvaluating={isEvaluating}
        isDebateCompleted={EffectiveDebateCompleted}
        canSubmitDebate={EffectiveDebateCompleted}
        onExit={() => requestExit(isP2pOr2v2 ? matchesTabPath("rooms") : "/debater/dashboard")}
        onSubmitDebate={handleFinishDebate}
        onOpenGuide={briefingApplies && sessionDetails && !isTopicHidden ? () => setBriefingReopened(true) : undefined}
      />

      <OutOfPassesDialog
        open={startOutOfPasses !== null}
        currentPasses={startOutOfPasses?.currentPasses ?? null}
        beforeLeave={leaveUnstartableRoom}
        onClose={() => {
          // "Để sau": back to the AI start screen, never left in a room that cannot start
          void leaveUnstartableRoom().finally(() => navigate("/debater/debate", { replace: true }));
        }}
      />

      {(showBriefing || (briefingReopened && briefingApplies)) && sessionDetails && !isTopicHidden && (
        <MatchBriefing
          motion={motionText}
          mode={roomMode}
          side={debaterSide}
          isTeam={is2v2}
          proGuide={sessionDetails.proGuide}
          conGuide={sessionDetails.conGuide}
          turnSeconds={sessionDetails.currentTurn?.timeLimitSeconds ?? null}
          preparationSeconds={sessionDetails.preparationSeconds ?? null}
          clockRunning={isP2pOr2v2 && isPreparing}
          reopened={!showBriefing}
          onContinue={() => {
            if (showBriefing) acknowledgeBriefing();
            setBriefingReopened(false);
          }}
        />
      )}

      {/* Competition match: "Chuẩn bị thi đấu" while Waiting; staff who are not players watch instead */}
      {isBackendSession && (
        <div className={competitionMatch?.mySide && isWaitingInLobby ? "flex-1 min-h-0 overflow-y-auto" : undefined}>
          <CompetitionReadyPanel
            sessionId={numSessionId}
            waiting={sessionDetails?.status === 1 || String(sessionDetails?.status) === "Waiting"}
            onStaff={() => setWatchRedirect(true)}
            onContext={setCompetitionMatch}
            players={readyPlayers}
            myUserId={myNumericUserId}
            topicHidden={isTopicHidden}
          />
        </div>
      )}

      {isRevealPrep && (
        <TopicRevealCard motion={motionText} secondsLeft={prepSecondsLeft} animate={topicRevealedLive} />
      )}
      {showPrepStarting && <PrepStartingBanner secondsLeft={prepSecondsLeft} />}

      {!isAiDeviceSetup && !isWaitingInLobby && !isLoadingBackendSession && (
        <RoundStatusBar
          round={displayRound}
          totalRounds={totalRounds}
          roundLabel={displayRoundLabel}
          isPreparing={isPreparing}
          prepTotalSeconds={preparationSeconds}
          prepSide={prepSide}
          prepIsMine={prepIsMine}
          afterASpeech={messages.some((m) => Boolean(m.content?.trim()))}
          isPrepStarting={prepClockExpired}
          prepSecondsLeft={prepSecondsLeft}
          secondsRemaining={secondsRemaining}
          isAiWriting={!isP2pOr2v2 && (isAiGenerating || isWaitingForAiFirstTurn || liveAiSpeech !== null)}
          isAiPresenting={isAiPresenting}
          canSpeak={canSpeak}
          isExpired={EffectiveExpired}
          isCompleted={EffectiveDebateCompleted}
          isWaitingForOpponent={isP2pOr2v2 ? !isMyP2pTurn : isWaitingForOpponentInAiMode}
          canSkipPreparation={Boolean(sessionDetails?.canSkipPreparation) && userRoleInRoom === "Debater" && !isLockedToTeammateByTurn}
          isSkippingPreparation={isSkippingPreparation}
          onSkipPreparation={() => void handleSkipPreparation()}
          p2pPreparationReady={
            isP2pOr2v2 && userRoleInRoom === "Debater" && myNumericUserId !== null
              ? (() => {
                  const isInitialPrep = currentRound === 1 && messages.length === 0;
                  const isRound3OpeningPrep =
                    is2v2 &&
                    currentRound === 3 &&
                    messages.filter((m) => m.roundNumber === 3 && !m.pending && Boolean(m.content?.trim())).length === 0;
                  const requiresAllPlayers = isInitialPrep || isRound3OpeningPrep;
                  return {
                    isReady: prepReadyUserIds.includes(myNumericUserId),
                    isSubmitting: isMarkingPrepReady,
                    readyCount: prepReadyUserIds.length,
                    totalCount: requiresAllPlayers ? Math.max(2, p2pPeers.length + 1) : 1,
                    requiresBothSides: requiresAllPlayers,
                    canClickReady: requiresAllPlayers || (isMyP2pTurn && !isLockedToTeammateByTurn),
                    waitingLabel: isLockedToTeammateByTurn
                      ? `Đang chờ đồng đội${effectiveExpectedSpeakerName ? ` ${effectiveExpectedSpeakerName}` : ""} sẵn sàng...`
                      : "Đang chờ đối thủ sẵn sàng...",
                    onReady: () => void handleMarkPreparationReady(),
                  };
                })()
              : undefined
          }
          readingPartName={
            !isP2pOr2v2 && isAiReadingAloud ? (readingStage ? STAGE_NAMES[readingStage] : "AI đọc") : null
          }
          onSkipReading={skipAiReading}
          announcedRound={roundBanner}
          notes={isNotesDebater ? { open: notes.open, hasNotes: notes.hasNotes, onToggle: notes.toggleOpen } : undefined}
        />
      )}

      {isNotesDebater && notes.open && <DebateNotesPanel notes={notes} roundLabel={displayRoundLabel} />}

      {isP2pOr2v2 && sessionDetails && (
        <AbandonmentStatusBanner
          isPaused={Boolean(sessionDetails.isPaused)}
          abandonmentType={sessionDetails.abandonmentType}
          abandonmentDeadlineUtc={sessionDetails.abandonmentDeadlineUtc}
          abandonmentTargetSide={sessionDetails.abandonmentTargetSide}
          completionReason={sessionDetails.completionReason}
          winnerSide={sessionDetails.winnerSide}
          endReason={sessionDetails.endReason}
          mySide={debaterSide}
          serverClockOffsetMs={serverOffsetRef.current}
          participants={sessionDetails.participants ?? []}
          canRejoin={Boolean(sessionDetails.canRejoin)}
          isRejoining={isRejoiningMatch}
          onRejoin={() => void handleRejoinMatch()}
        />
      )}

      {/* Reconnecting / Restoring / Disconnected Indicator */}
      {(connectionBanner || (isReconnecting && isDebateActivelyInProgress)) && (
        <div
          data-testid="debate-reconnecting-indicator"
          className={`px-4 py-1.5 border-b text-xs font-semibold flex items-center justify-center gap-2 shrink-0 ${
            connectionBanner === "reconnected"
              ? "bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200/80 dark:border-emerald-800/50 text-emerald-800 dark:text-emerald-300"
              : connectionBanner === "disconnected"
                ? "bg-rose-50/90 dark:bg-rose-950/40 border-rose-200/80 dark:border-rose-800/50 text-rose-800 dark:text-rose-300"
                : "bg-amber-50/90 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-800/50 text-amber-800 dark:text-amber-300"
          }`}
        >
          {(connectionBanner === "reconnecting" || connectionBanner === "restoring" || (!connectionBanner && isReconnecting)) && (
            <Loader2 size={13} className="animate-spin text-amber-600" />
          )}
          <span>
            {connectionBanner === "restoring"
              ? "Đang khôi phục phiên tranh biện..."
              : connectionBanner === "reconnected"
                ? "Đã kết nối lại thành công."
                : connectionBanner === "disconnected"
                  ? "Mất kết nối. Vui lòng kiểm tra mạng."
                  : "Đang kết nối lại..."}
          </span>
        </div>
      )}

      {isSessionCancelled && (
        <div
          role="status"
          data-testid="debate-cancelled-notice"
          className="px-4 py-2 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200/80 dark:border-rose-800/50 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3"
        >
          <span>Phiên tranh biện này đã bị huỷ vì có người rời trận. Không thể tiếp tục.</span>
          <button
            type="button"
            onClick={() => navigate("/debater/dashboard")}
            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] shrink-0 transition-colors cursor-pointer"
          >
            Quay về trang chính
          </button>
        </div>
      )}

      {/* Compact Toast / Timeout / Error Strip */}
      {bannerText && (
        <div
          data-testid="debate-feedback-banner"
          className={`px-4 py-2 border-b text-xs flex items-center justify-between gap-2 shrink-0 ${roomFeedback?.type === "success"
            ? "bg-blue-50/80 dark:bg-blue-950/30 border-blue-200/70 dark:border-blue-800/50"
            : roomFeedback?.type === "warning"
              ? "bg-amber-50/80 dark:bg-amber-950/30 border-amber-200/70 dark:border-amber-800/50"
              : roomFeedback?.type === "info"
                ? "bg-sky-50/80 dark:bg-sky-950/30 border-sky-200/70 dark:border-sky-800/50"
                : "bg-rose-50/80 dark:bg-rose-950/30 border-rose-200/70 dark:border-rose-800/50"
            }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle
              size={14}
              className={
                roomFeedback?.type === "success"
                  ? "text-[#0B5ED7] shrink-0"
                  : roomFeedback?.type === "warning"
                    ? "text-amber-600 dark:text-amber-400 shrink-0"
                    : roomFeedback?.type === "info"
                      ? "text-sky-600 dark:text-sky-400 shrink-0"
                      : "text-rose-600 dark:text-rose-400 shrink-0"
              }
            />
            <span className="text-slate-800 dark:text-slate-200 font-medium truncate">
              {bannerText}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {opponentError && pendingAiTurn && !isAiGenerating && (
              <button
                type="button"
                data-testid="retry-ai-turn-btn"
                onClick={() => executeAiOpponentTurn(pendingAiTurn)}
                className="px-2.5 py-1 rounded-lg bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white font-semibold text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <RefreshCw size={11} />
                <span>Thử lại</span>
              </button>
            )}

            {opponentError && pendingAiRecord && !isAiGenerating && (
              <button
                type="button"
                data-testid="retry-ai-record-btn"
                onClick={() => executeAiOpponentTurn(pendingAiRecord.ctx, pendingAiRecord.speechText)}
                className="px-2.5 py-1 rounded-lg bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white font-semibold text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <RefreshCw size={11} />
                <span>Thử lại</span>
              </button>
            )}

            {opponentInitFailed && !isAiGenerating && (
              <button
                type="button"
                data-testid="retry-opponent-init-btn"
                onClick={() => setOpponentInitNonce((n) => n + 1)}
                className="px-2.5 py-1 rounded-lg bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white font-semibold text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <RefreshCw size={11} />
                <span>Thử lại</span>
              </button>
            )}

            {pendingTurnEvaluation && !isEvaluating && (
              <button
                type="button"
                data-testid="retry-turn-evaluation-btn"
                onClick={() => runTurnEvaluation(pendingTurnEvaluation)}
                className="px-2.5 py-1 rounded-lg bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white font-semibold text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <RefreshCw size={11} />
                <span>Thử lại</span>
              </button>
            )}

            {finishEvaluationFailed && !isEvaluating && (
              <button
                type="button"
                data-testid="retry-finish-evaluation-btn"
                onClick={handleFinishDebate}
                className="px-2.5 py-1 rounded-lg bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white font-semibold text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <RefreshCw size={11} />
                <span>Thử lại</span>
              </button>
            )}

            {!isP2pOr2v2 &&
              !isBackendSession &&
              EffectiveExpired &&
              !EffectiveDebateCompleted &&
              currentRound < 3 && (
                <button
                  type="button"
                  onClick={handleAdvanceTimedOutRound}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>
                    Sang Vòng {currentRound + 1} (
                    {currentRound === 1 ? "Phản biện" : "Kết luận"})
                  </span>
                  <ArrowRight size={12} />
                </button>
              )}

            <button
              type="button"
              onClick={() => {
                setRoomFeedback(null);
                setOpponentError(null);
                setEvaluatorError(null);
              }}
              className="text-slate-400 hover:text-slate-600 cursor-pointer shrink-0"
              aria-label="Đóng thông báo"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* ── LOBBY / WAITING ROOM (Khi phòng P2P / 2v2 chưa bắt đầu) ── */}
      {isLoadingBackendSession ? (
        <div
          data-testid="debate-lobby-loading"
          className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3"
        >
          <Loader2 size={28} className="animate-spin text-[#0B5ED7]" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
            Đang kết nối vào phòng chờ tranh biện...
          </p>
        </div>
      ) : isWaitingInLobby && sessionDetails ? (
        competitionMatch?.mySide ? null : (
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  <span>Phòng chờ</span>
                </span>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {is2v2 ? "Tranh biện 2 vs 2" : "Đối kháng 1 vs 1 P2P"}
                </span>
                <span
                  data-testid="waiting-room-visibility-badge"
                  className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                    sessionDetails.isPublic
                      ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60"
                      : "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60"
                  }`}
                >
                  {sessionDetails.isPublic ? <Globe size={12} /> : <Lock size={12} />}
                  <span>{sessionDetails.isPublic ? "Công khai (Public)" : "Riêng tư (Private)"}</span>
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-[#F8FAFC]">
                {sessionDetails.title || (isTopicHidden ? "Trận đấu giải" : motionText)}
              </h2>
              {!isTopicHidden && (
                <p className="text-xs sm:text-sm text-slate-500">
                  Kiến nghị:{" "}
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    &ldquo;{sessionDetails.topic || motionText}&rdquo;
                  </span>
                </p>
              )}
            </div>

            <div className="p-3.5 bg-slate-50 dark:bg-[#060d1a] rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center gap-3 shrink-0">
              <div>
                <p className="text-[11px] text-slate-400 font-medium">Mã phòng tranh biện</p>
                <p className="text-xl font-black font-mono tracking-widest text-[#0B5ED7] dark:text-[#60A5FA]">
                  {sessionDetails.roomCode || `#${sessionDetails.sessionId}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(sessionDetails.roomCode || String(sessionDetails.sessionId));
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 2000);
                }}
                className="px-3 py-1.5 text-xs font-bold bg-white dark:bg-[#0F1726] border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer flex items-center gap-1"
              >
                {copiedCode ? <Check size={14} className="text-[#0B5ED7]" /> : <Copy size={14} />}
                <span>{copiedCode ? "Đã chép!" : "Copy mã"}</span>
              </button>
            </div>
          </div>

          {isTopicHidden && !competitionMatch?.mySide && <HiddenTopicNotice />}

          {taskSide && hasTaskGuides && !isTopicHidden && (
            <TaskGuidePanel
              side={taskSide}
              proGuide={sessionDetails.proGuide}
              conGuide={sessionDetails.conGuide}
              defaultOpen
            />
          )}

          {pendingSwapRequests.length > 0 && (
            <div className="space-y-2">
              {pendingSwapRequests.map((req, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs sm:text-sm animate-fade-in"
                >
                  <div className="space-y-0.5">
                    <p className="font-bold text-purple-950 dark:text-purple-200">
                      Yêu cầu đổi phe từ {req.requesterName} (Phe {req.requesterSide})
                    </p>
                    <p className="text-purple-700 dark:text-purple-400 text-xs">
                      Thời gian còn lại: <strong>{req.expiresInSeconds}s</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRespondSwapRequest(req.requesterUserId, true)}
                      className="px-3 py-1.5 bg-[#0B5ED7] text-white rounded-lg font-bold text-xs hover:bg-[#0a4fb4] transition-colors cursor-pointer"
                    >
                      Đồng ý đổi phe
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRespondSwapRequest(req.requesterUserId, false)}
                      className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg font-bold text-xs hover:bg-slate-300 transition-colors cursor-pointer"
                    >
                      Từ chối
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-blue-50/60 dark:bg-[rgba(59,130,246,0.08)] border border-blue-200/70 dark:border-blue-800/40 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-blue-100 dark:border-slate-800">
                <div className="flex items-center gap-2 font-bold text-[#0B5ED7] dark:text-[#60A5FA] text-sm">
                  <Shield size={16} />
                  <span>Phe Ủng hộ</span>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300">
                  {proParticipants.length}/{seatsPerSide}
                </span>
              </div>
              <div className="space-y-2">
                {proParticipants.map((p, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-white dark:bg-[#0F1726] rounded-xl border border-blue-100 dark:border-slate-800 flex items-center justify-between text-xs sm:text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-[#0B5ED7] text-white font-bold flex items-center justify-center text-xs">
                        {p.isAI ? "AI" : p.speakerName?.slice(0, 2).toUpperCase() || "U"}
                      </div>
                      <div>
                        <p className="font-bold text-slate-800 dark:text-[#F8FAFC]">
                          {p.speakerName} {isSameUserId(p.userId, currentUserId) && "(Bạn)"}
                        </p>
                        {!p.isAI && <UserCodeTag code={p.userCode} copyable className="text-[11px] text-slate-500 dark:text-slate-400" />}
                        <p className="text-[11px] text-slate-400">
                          {isSameUserId(p.userId, sessionDetails.createdByUserId)
                            ? "Chủ phòng (Host)"
                            : `Debater PRO ${idx + 1}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {is2v2 && mySide === 2 && p.userId !== undefined && p.userId !== null && (
                        <button
                          type="button"
                          onClick={() => handleSendSwapRequest(p.userId!)}
                          className="text-[11px] px-2.5 py-1 bg-purple-50 text-purple-700 hover:bg-purple-100 rounded-lg font-semibold transition-colors cursor-pointer"
                        >
                          Mời tráo phe
                        </button>
                      )}
                      {isHost && isWaitingInLobby && !p.isAI && p.userId != null && !isSameUserId(p.userId, currentUserId) && (
                        <button
                          type="button"
                          onClick={() => {
                            setKickTarget({ userId: p.userId!, speakerName: p.speakerName || "Người tham gia" });
                            setKickReason("");
                          }}
                          className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/70 rounded-lg font-semibold transition-colors cursor-pointer"
                        >
                          <UserX size={12} />
                          <span>Mời ra</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {proParticipants.length < seatsPerSide && (
                  <div className="p-3 rounded-xl border border-dashed border-blue-300 text-center text-xs text-blue-700/70 py-4">
                    Đang chờ Debater tham gia slot PRO...
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-rose-50/60 dark:bg-[rgba(244,63,94,0.08)] border border-rose-200/70 dark:border-rose-800/40 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-rose-100 dark:border-slate-800">
                <div className="flex items-center gap-2 font-bold text-rose-700 dark:text-rose-400 text-sm">
                  <Flame size={16} />
                  <span>Phe Phản đối</span>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300">
                  {conParticipants.length}/{seatsPerSide}
                </span>
              </div>
              <div className="space-y-2">
                {conParticipants.map((p, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-white dark:bg-[#0F1726] rounded-xl border border-rose-100 dark:border-slate-800 flex items-center justify-between text-xs sm:text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-rose-600 text-white font-bold flex items-center justify-center text-xs">
                        {p.isAI ? "AI" : p.speakerName?.slice(0, 2).toUpperCase() || "U"}
                      </div>
                      <div>
                        <p className="font-bold text-slate-800 dark:text-[#F8FAFC]">
                          {p.speakerName} {isSameUserId(p.userId, currentUserId) && "(Bạn)"}
                        </p>
                        {!p.isAI && <UserCodeTag code={p.userCode} copyable className="text-[11px] text-slate-500 dark:text-slate-400" />}
                        <p className="text-[11px] text-slate-400">
                          {isSameUserId(p.userId, sessionDetails.createdByUserId)
                            ? "Chủ phòng (Host)"
                            : `Debater CON ${idx + 1}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {is2v2 && mySide === 1 && p.userId !== undefined && p.userId !== null && (
                        <button
                          type="button"
                          onClick={() => handleSendSwapRequest(p.userId!)}
                          className="text-[11px] px-2.5 py-1 bg-purple-50 text-purple-700 hover:bg-purple-100 rounded-lg font-semibold transition-colors cursor-pointer"
                        >
                          Mời tráo phe
                        </button>
                      )}
                      {isHost && isWaitingInLobby && !p.isAI && p.userId != null && !isSameUserId(p.userId, currentUserId) && (
                        <button
                          type="button"
                          onClick={() => {
                            setKickTarget({ userId: p.userId!, speakerName: p.speakerName || "Người tham gia" });
                            setKickReason("");
                          }}
                          className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/70 rounded-lg font-semibold transition-colors cursor-pointer"
                        >
                          <UserX size={12} />
                          <span>Mời ra</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {conParticipants.length < seatsPerSide && (
                  <div className="p-3 rounded-xl border border-dashed border-rose-300 text-center text-xs text-rose-700/70 py-4">
                    Đang chờ Debater tham gia slot CON...
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
              <button
                type="button"
                data-testid="lobby-leave-room-btn"
                onClick={() => requestExit(isP2pOr2v2 ? matchesTabPath("rooms") : "/debater/dashboard")}
                className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <LogOut size={14} />
                <span>Rời phòng</span>
              </button>
              {is2v2 && (
                <button
                  type="button"
                  onClick={handleSwitchSide}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-[#CBD5E1] rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <RefreshCw size={14} />
                  <span>Đổi sang phe đối diện</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
              {isCompetition ? null : isHost ? (
                <button
                  type="button"
                  onClick={handleStartDebateSession}
                  disabled={!canHostStart || isStarting}
                  className="w-full sm:w-auto px-6 py-3 bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white rounded-xl font-bold text-sm transition-all shadow-md shadow-[#0B5ED7]/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isStarting ? <Loader2 size={16} className="animate-spin" /> : <Swords size={16} />}
                  <span>
                    {canHostStart
                      ? "Bắt đầu trận tranh biện ngay"
                      : `Chờ đủ người (${sessionDetails.participants.length}/${seatCount})`}
                  </span>
                </button>
              ) : (
                <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-semibold">
                  <Loader2 size={14} className="animate-spin" />
                  <span>Bạn đã vào phòng. Đang chờ chủ phòng bắt đầu trận đấu...</span>
                </div>
              )}
            </div>
          </div>
        </div>
        )
      ) : (
        /* ── MAIN CONVERSATION + LEFT CAMERA SPLIT (AI) + COLLAPSIBLE AI ASSISTANCE PANEL ── */
        <div className="flex-1 flex flex-col lg:flex-row lg:min-h-0 relative lg:overflow-clip">
          {/* AI practice: own camera + own expression analysis; a 1v1/2v2/competition debater: the P2P panel (own analysis + the others' cameras) */}
          {!isP2pOr2v2 ? (
            <AiCameraPanel
              isRecording={isRecording}
              recordingState={recordingState}
              recordingSeconds={recordingElapsedSeconds}
              isAnalyzingMultimodal={isAnalyzingMultimodal}
              isTranscribingWhisper={isTranscribingWhisper}
              canRetryWhisper={canRetryWhisper}
              hasActiveCamera={hasActiveCamera}
              canSpeak={canSpeak && !isSessionCancelled}
              isPreparingRoom={isAiDeviceSetup}
              isAiGenerating={isAiGenerating || isWaitingForAiFirstTurn}
              isTurnExpired={EffectiveExpired}
              isDebateCompleted={EffectiveDebateCompleted}
              liveFrameAnalysis={liveFrameAnalysis}
              cameraIntegrity={cameraIntegrity}
              liveInterimTranscript={liveInterimTranscript}
              liveSttStatus={liveSttStatus}
              recordingWarning={recordingWarning}
              micLevel={micLevel}
              micLabel={micLabel}
              videoPreviewRef={videoPreviewRef}
              overlayCanvasRef={overlayCanvasRef}
              hasTranscript={Boolean(argumentText.trim())}
              canReRecord={!isP2pOr2v2 && !isCompetition && canSpeak && !EffectiveExpired && !EffectiveDebateCompleted}
              onToggleRecording={handleToggleRecording}
              onReRecord={handleReRecord}
              onRetryWhisper={handleRetryWhisperTranscription}
            />
          ) : userRoleInRoom === "Debater" ? (
            <P2pCameraPanel
              myName={user?.fullName || "Bạn"}
              mySideLabel={debaterSide === "pro" ? "Ủng hộ" : "Phản đối"}
              peers={p2pPeers}
              localStream={devices.stream}
              remoteStreams={roomVideo.streams}
              peerStates={p2pPeerStates}
              cameraEnabled={roomVideo.cameraOn}
              micEnabled={roomVideo.micOn}
              isMicLockedByTurn={isP2pMicMutedByTurn || isPreparing}
              micLockReason={micLockReason}
              cameraError={devices.cameraError}
              isRecording={isRecording}
              canRecord={canSpeak && !EffectiveExpired && !EffectiveDebateCompleted && !isPreparing && !isSubmitting}
              isAnalyzingMultimodal={isAnalyzingMultimodal}
              hasActiveCamera={hasActiveCamera}
              remoteSpeakingUserId={remoteSpeakingUser?.userId ?? null}
              liveFrameAnalysis={liveFrameAnalysis}
              cameraIntegrity={cameraIntegrity}
              liveInterimTranscript={liveInterimTranscript}
              liveSttStatus={liveSttStatus}
              micLevel={micLevel}
              micLabel={micLabel}
              videoPreviewRef={videoPreviewRef}
              overlayCanvasRef={overlayCanvasRef}
              onToggleCamera={roomVideo.toggleCamera}
              onToggleMic={roomVideo.toggleMic}
              onToggleRecording={handleToggleRecording}
              onRetryPeer={roomVideo.retry}
            />
          ) : null}

          {/* Primary Chat Column */}
          <div className="flex-1 flex flex-col min-w-0 lg:min-h-0 lg:overflow-hidden">
            {isP2pOr2v2 && !EffectiveDebateCompleted && videoTiles.length > 0 && userRoleInRoom !== "Debater" && (
              <div className="mx-auto w-full max-w-xl px-4 pt-3">
                <RoomVideoGrid
                  mode="viewer"
                  tiles={videoTiles}
                />
              </div>
            )}
            {is2v2 && !EffectiveDebateCompleted && (
              <TeamTurnBoard
                currentRound={currentRound}
                currentTurnSide={sessionDetails?.currentTurnSide}
                proParticipants={proParticipants}
                conParticipants={conParticipants}
                messages={messages}
                currentUserId={currentUserId}
                remoteSpeakingUser={remoteSpeakingUser}
                isCurrentUserRecording={isRecording}
                expectedSpeakerUserId={effectiveExpectedSpeakerUserId}
                expectedSpeakerName={effectiveExpectedSpeakerName}
                round3ProSpeaker={round3SelectedBySide.PRO ?? null}
                round3ConSpeaker={round3SelectedBySide.CON ?? null}
                isMicHandedOff={false}
                canPassMic={false}
              />
            )}
            {!remoteSpeakingUser && !remoteLiveTranscript && remoteTypingUser && (
              <div
                data-testid="remote-typing-indicator"
                className="mx-4 mt-2 px-3.5 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 flex items-center justify-between text-xs text-sky-800 dark:text-sky-300"
              >
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-bounce [animation-delay:-0.25s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-bounce [animation-delay:-0.12s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-bounce" />
                  </span>
                  <span>
                    <strong className="font-bold">{remoteTypingUser.fullName}</strong> đang gõ lập luận...
                  </span>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 tracking-wide uppercase">
                  Đang gõ
                </span>
              </div>
            )}
            {(remoteSpeakingUser || remoteLiveTranscript) && (
              <div className="mx-4 mt-2 px-3.5 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 space-y-1 text-xs text-purple-700 dark:text-purple-300">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-purple-600 animate-ping shrink-0" />
                    <span>
                      <strong className="font-bold">
                        {remoteSpeakingUser?.fullName || remoteLiveTranscript?.fullName}
                      </strong>{" "}
                      đang phát biểu trực tiếp...
                    </span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 tracking-wide uppercase">
                    Live
                  </span>
                </div>
                {remoteLiveTranscript &&
                  (remoteLiveTranscript.confirmedText || remoteLiveTranscript.interimText) && (
                    <p className="text-xs text-purple-900 dark:text-purple-100 bg-white/70 dark:bg-purple-900/30 rounded-lg px-2.5 py-1.5 leading-relaxed">
                      <span>{remoteLiveTranscript.confirmedText}</span>
                      {remoteLiveTranscript.interimText && (
                        <span className="italic opacity-75">
                          {remoteLiveTranscript.confirmedText ? " " : ""}
                          {remoteLiveTranscript.interimText}
                        </span>
                      )}
                    </p>
                  )}
              </div>
            )}

            {userRoleInRoom !== "Debater" && canReviewIntegrity && numSessionId && (
              <div className="mx-4 mt-3">
                <IntegrityReviewPanel
                  sessionId={numSessionId}
                  events={judgeIntegrityEvents}
                  canReview={canReviewIntegrity}
                  onEventUpdated={(updated) =>
                    setJudgeIntegrityEvents((prev) =>
                      prev.map((ev) =>
                        ev.eventId === updated.eventId ? updated : ev
                      )
                    )
                  }
                />
              </div>
            )}

            {isAiDeviceSetup && (
              <RoomLoadingPanel
                phase={devices.phase}
                stream={devices.stream}
                hasVideo={devices.hasVideo}
                micError={devices.micError}
                cameraError={devices.cameraError}
                softTimedOut={devices.softTimedOut}
                onRetryDevices={devices.retry}
                onContinueWithoutMic={devices.skip}
                opponentState={
                  opponentReady
                    ? "done"
                    : aiOpponentStatus === "error"
                      ? "error"
                      : aiOpponentStatus === "planning"
                        ? "loading"
                        : "waiting"
                }
                openingState={
                  !aiNeedsPreparedOpening
                    ? null
                    : openingPrep === "ready"
                      ? "done"
                      : openingPrep === "error"
                        ? "error"
                        : openingPrep === "writing"
                          ? "loading"
                          : "waiting"
                }
                onRetryOpponent={() => setOpponentInitNonce((n) => n + 1)}
              />
            )}

            {taskSide && hasTaskGuides && !isAiDeviceSetup && (
              <TaskGuidePanel
                floating
                side={taskSide}
                proGuide={sessionDetails?.proGuide}
                conGuide={sessionDetails?.conGuide}
                defaultOpen
              />
            )}

            {isPreparing &&
              !isAiSession &&
              !messages.some((m) => !m.pending && Boolean(m.content?.trim())) && (
                <PreparationPanel
                  motion={motionText}
                  side={userRoleInRoom === "Debater" && isParticipant ? debaterSide : null}
                  roundNumber={currentRound}
                />
              )}

            {is2v2 &&
              isPreparing &&
              (currentRound === 1 || currentRound === 3) &&
              messages.filter((m) => m.roundNumber === currentRound && !m.pending && Boolean(m.content?.trim())).length === 0 &&
              userRoleInRoom === "Debater" &&
              myTeamMembers.length >= 2 && (
                <Round3VotePopup
                  roundNumber={currentRound}
                  candidates={myTeamMembers}
                  currentUserId={currentUserId}
                  myNumericUserId={myNumericUserId}
                  votes={round3VotesBySide.votes}
                  selectedSpeakerUserId={round3VotesBySide.selectedSpeakerUserId}
                  selectedSpeakerName={round3VotesBySide.selectedSpeakerName}
                  isVoting={isVotingRound3}
                  onVote={async (candidateId) => {
                    if (isVotingRound3) return;
                    setIsVotingRound3(true);
                    try {
                      const res = await debateHubService.voteRound3Speaker(candidateId);
                      if (!res.ok) {
                        setRoomFeedback({
                          text: res.message || "Không thể bỏ phiếu lúc này.",
                          type: "error",
                        });
                      } else if (res.votes) {
                        setRound3VotesBySide({
                          votes: res.votes,
                          selectedSpeakerUserId: res.selectedSpeakerUserId ?? null,
                          selectedSpeakerName: res.selectedSpeakerName ?? null,
                          wasRandom: Boolean(res.wasRandom),
                        });
                      }
                    } finally {
                      setIsVotingRound3(false);
                    }
                  }}
                />
              )}

            {isPreparing && teamCall.isActive && (
              <TeamCallPanel
                teammateName={teamCall.teammateName}
                status={teamCall.status}
                muted={teamCall.muted}
                audioBlocked={teamCall.audioBlocked}
                remoteStream={teamCall.remoteStream}
                onToggleMute={teamCall.toggleMute}
                onRetry={teamCall.retry}
                onEnableAudio={teamCall.enableAudio}
              />
            )}

            {!isP2pOr2v2 && (hasServerVoice || viVoice) && isAiTurnStreamEnabled() && (
              <div className="mx-4 mt-2 flex flex-wrap items-center justify-end gap-2">
                {hasServerVoice && aiVoice !== null && (
                  // Picked on the topic page before the room; shown so the learner knows which voice is used
                  <span data-testid="ai-voice-current" className="text-xs text-slate-500 dark:text-slate-400">
                    Giọng: {currentVoiceLabel}
                  </span>
                )}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsRateMenuOpen((open) => !open)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setIsRateMenuOpen(false);
                    }}
                    aria-haspopup="menu"
                    aria-expanded={isRateMenuOpen}
                    aria-label={`Tốc độ đọc của AI: ${readRate}×`}
                    data-testid="ai-read-rate-btn"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/30"
                  >
                    Tốc độ: {readRate}×
                  </button>
                  {isRateMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Chọn tốc độ đọc"
                      data-testid="ai-read-rate-menu"
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setIsRateMenuOpen(false);
                      }}
                      className="absolute right-0 z-30 mt-1 min-w-[7rem] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1726] shadow-lg py-1"
                    >
                      {READ_RATE_CHOICES.map((choice) => (
                        <button
                          key={choice}
                          type="button"
                          role="menuitemradio"
                          aria-checked={choice === readRate}
                          data-testid={`ai-read-rate-option-${choice}`}
                          onClick={() => {
                            changeReadRate(choice);
                            setIsRateMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 ${choice === readRate ? "font-bold text-[#0B5ED7] dark:text-blue-400" : "text-slate-700 dark:text-slate-200"
                            }`}
                        >
                          {choice}×
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={toggleReadAloud}
                  aria-pressed={readAloud}
                  data-testid="ai-read-aloud-toggle"
                  title={`Đọc to bài nói của Đối thủ AI bằng giọng ${hasServerVoice ? "Azure (tiếng Việt) đã chọn" : viVoice?.name ?? ""}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/30"
                >
                  {readAloud ? <Volume2 size={14} aria-hidden="true" /> : <VolumeX size={14} aria-hidden="true" />}
                  {readAloud ? "AI đọc to: bật" : "AI đọc to: tắt"}
                </button>
              </div>
            )}

            <DebateChat
              messages={messagesForChat}
              mode={roomMode}
              debaterSide={debaterSide}
              currentRound={currentRound}
              isAiGenerating={isAiGenerating || isWaitingForAiFirstTurn}
              liveAiSpeech={liveAiSpeech}
              isAiRewriting={isAiRewriting}
              readProgressByRound={Object.fromEntries(
                Object.entries(readProgress).filter(([, chars]) => chars !== READ_PROGRESS_DONE)
              )}
              liveReadProgress={
                liveTurnStage !== null && readProgress[liveTurnStage] === READ_PROGRESS_DONE
                  ? null
                  : liveTurnStage !== null && readProgress[liveTurnStage] !== undefined
                    ? readProgress[liveTurnStage]
                    : // Voice not made yet (it starts a moment after the first words): grey until it speaks
                    liveTurnStage !== null && readAloud && (hasServerVoice || viVoice)
                      ? 0
                      : null
              }
              aiSide={aiSide}
              timedOutRounds={timedOutRounds}
              isTurnExpired={EffectiveExpired}
              isDebateCompleted={EffectiveDebateCompleted}
              canSubmitDebate={EffectiveDebateCompleted}
              isEvaluating={isEvaluating}
              evaluatingMessageId={evaluatingMessageId}
              isP2pOr2v2={isP2pOr2v2}
              onAdvanceTimedOutRound={isBackendSession ? undefined : handleAdvanceTimedOutRound}
              onSubmitDebate={handleFinishDebate}
            />

            <DebateComposer
              argumentText={argumentText}
              isAiGenerating={isAiGenerating || isWaitingForAiFirstTurn}
              isSubmitting={isSubmitting}
              isRecording={isRecording}
              recordingState={recordingState}
              isFinalizingTranscript={recordingState === "STOPPING" || recordingState === "FINALIZING_TRANSCRIPT"}
              isAnalyzingMultimodal={isAnalyzingMultimodal}
              isTranscribingWhisper={isTranscribingWhisper}
              canRetryWhisper={canRetryWhisper}
              liveInterimTranscript={liveInterimTranscript}
              liveSttStatus={liveSttStatus}
              micLevel={micLevel}
              micLabel={micLabel}
              liveFrameAnalysis={liveFrameAnalysis}
              videoPreviewRef={videoPreviewRef}
              overlayCanvasRef={overlayCanvasRef}
              hasActiveCamera={hasActiveCamera}
              isTurnExpired={EffectiveExpired}
              isDebateCompleted={EffectiveDebateCompleted}
              canSpeak={canSpeak && !isSessionCancelled}
              cannotSpeakReason={isSessionCancelled ? "Phiên tranh biện đã bị huỷ." : cannotSpeakReason}
              onSkipAiReading={!isP2pOr2v2 && isAiReadingAloud ? skipAllAiReading : undefined}
              userRoleInRoom={userRoleInRoom}
              activeSidebarTab={isSidebarOpen ? sidebarTab : null}
              hasNewEvaluation={hasNewEvaluation}
              latestScore={!isBackendSession || competitionMatch === null ? evaluationResult?.overall_score ?? null : null}
              hideRecordingBanner={!isP2pOr2v2 || userRoleInRoom === "Debater"}
              recordingWarning={recordingWarning}
              canReRecord={!isP2pOr2v2 && !isCompetition && canSpeak && !EffectiveExpired && !EffectiveDebateCompleted}
              onArgumentChange={(nextValue) => {
                if (recordingState === "REVIEWING") {
                  userEditedTranscriptRef.current = true;
                }
                setArgumentText(nextValue);
                if (!isBackendSession || !isP2pOr2v2 || !canSpeak || isSessionCancelled) return;
                if (localTypingStopTimerRef.current !== null) {
                  window.clearTimeout(localTypingStopTimerRef.current);
                  localTypingStopTimerRef.current = null;
                }
                const hasText = nextValue.trim().length > 0;
                if (!hasText) {
                  if (localTypingSentRef.current) {
                    localTypingSentRef.current = false;
                    void debateHubService.sendTypingStatus(false);
                  }
                  return;
                }
                const nowMs = Date.now();
                if (!localTypingSentRef.current || nowMs - lastLocalTypingPingMsRef.current >= 2000) {
                  localTypingSentRef.current = true;
                  lastLocalTypingPingMsRef.current = nowMs;
                  void debateHubService.sendTypingStatus(true);
                }
                localTypingStopTimerRef.current = window.setTimeout(() => {
                  localTypingStopTimerRef.current = null;
                  if (localTypingSentRef.current) {
                    localTypingSentRef.current = false;
                    void debateHubService.sendTypingStatus(false);
                  }
                }, 2500);
              }}
              onSend={handleSendArgument}
              onPassTurn={handlePassTurn}
              onToggleRecording={handleToggleRecording}
              onReRecord={handleReRecord}
              onRetryWhisper={handleRetryWhisperTranscription}
              onRunSampleMultimodal={handleRunSampleMultimodal}
              onToggleAssistantTab={handleToggleAssistantTab}
              showTaskTab={Boolean(aiTaskGuide)}
            />
          </div>

          {/* Single Collapsible Right-Side Panel for AI Hints, Case Plan, and Evaluation */}
          <DebateSidebar
            isOpen={isSidebarOpen}
            mode={roomMode}
            userRoleInRoom={userRoleInRoom}
            activeTab={sidebarTab}
            proTeam={proTeamGroup}
            conTeam={conTeamGroup}
            currentRound={currentRound}
            casePlan={casePlan}
            evaluationResult={evaluationResult}
            multimodalResult={multimodalResult}
            isEvaluating={isEvaluating}
            evaluatorError={evaluatorError}
            coachingAdvice={coachingAdvice}
            onTabChange={(tab) => {
              setSidebarTab(tab);
              if (tab === "evaluator") setHasNewEvaluation(false);
            }}
            onClose={() => setIsSidebarOpen(false)}
            freeHint={freeHintState}
            evidenceSessionId={evidenceSessionId}
            taskGuide={aiTaskGuide}
          />
        </div>
      )}

      {recordingToast && <AppToast message={recordingToast} tone="warning" onClose={() => setRecordingToast(null)} />}
      {connectionToast && (
        <AppToast
          message={connectionToast.message}
          tone={connectionToast.tone === "warning" || connectionToast.tone === "danger" ? "warning" : "default"}
          onClose={() => setConnectionToast(null)}
        />
      )}

      {/* Host Kick Participant Modal (Waiting Lobby Only) */}
      {kickTarget && isWaitingInLobby && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
          onClick={() => {
            if (!isKicking) setKickTarget(null);
          }}
        >
          <div
            className="bg-white dark:bg-[#0F1726] w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <UserX size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-slate-100">
                    Mời ra khỏi phòng
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Mời <strong className="text-slate-800 dark:text-slate-200">{kickTarget.speakerName}</strong> ra khỏi phòng chờ
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isKicking}
                onClick={() => setKickTarget(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Lý do mời rời phòng <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                maxLength={500}
                value={kickReason}
                onChange={(e) => setKickReason(e.target.value)}
                placeholder="Nhập lý do mời rời phòng (sẽ hiển thị trực tiếp cho người được mời ra)..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/40 focus:border-rose-500 resize-none"
              />
              <p className="text-[11px] text-slate-400 text-right">{kickReason.trim().length}/500</p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isKicking}
                onClick={() => setKickTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isKicking || !kickReason.trim()}
                onClick={async () => {
                  if (!kickTarget || !kickReason.trim() || isKicking) return;
                  setIsKicking(true);
                  try {
                    const res = await debateApi.kickParticipant(numSessionId, {
                      targetUserId: kickTarget.userId,
                      reason: kickReason.trim(),
                    });
                    if (res.success && res.data) {
                      setSessionDetails(res.data);
                      setRoomFeedback({
                        text: `Đã mời ${kickTarget.speakerName} ra khỏi phòng.`,
                        type: "success",
                      });
                      setKickTarget(null);
                      setKickReason("");
                    } else {
                      setRoomFeedback({
                        text: res.message || "Không thể mời người tham gia ra khỏi phòng.",
                        type: "error",
                      });
                    }
                  } catch (err) {
                    setRoomFeedback({
                      text: getErrorMessage(err, "Lỗi khi mời người tham gia ra khỏi phòng."),
                      type: "error",
                    });
                  } finally {
                    setIsKicking(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isKicking ? <Loader2 size={14} className="animate-spin" /> : <UserX size={14} />}
                <span>Xác nhận mời ra</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Kicked Participant Notification Modal */}
      {kickedNotice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-[#0F1726] w-full max-w-md rounded-2xl border border-rose-200 dark:border-rose-900/60 shadow-2xl p-6 space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
              <UserX size={24} />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                Bạn đã bị mời ra khỏi phòng
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chủ phòng <strong className="text-slate-800 dark:text-slate-200">{kickedNotice.hostFullName}</strong> đã mời bạn rời khỏi phòng chờ.
              </p>
            </div>
            <div className="rounded-xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/50 p-3.5 text-left">
              <p className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 mb-1">
                Lý do từ chủ phòng
              </p>
              <p className="text-xs sm:text-sm font-medium text-rose-900 dark:text-rose-100 whitespace-pre-wrap break-words">
                {kickedNotice.reason}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(matchesTabPath(is2v2 ? "2v2" : "1v1"))}
              className="w-full py-2.5 rounded-xl bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              Quay lại danh sách phòng
            </button>
          </div>
        </div>
      )}

      {/* Cancelled Match Auto-Exit Notification Modal */}
      {cancelledNotice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-[#0F1726] w-full max-w-md rounded-2xl border border-amber-200 dark:border-amber-900/60 shadow-2xl p-6 space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <AlertCircle size={24} />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                Trận tranh biện đã bị hủy
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {cancelledNotice.message}
              </p>
            </div>
            <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
              Tự động rời phòng sau <strong className="font-mono font-bold">{Math.max(0, cancelledNotice.secondsLeft)}s</strong>...
            </div>
            <button
              type="button"
              onClick={() => navigate(cancelledExitPath)}
              className="w-full py-2.5 rounded-xl bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              {isHost ? "Ra ngoài phòng chờ đối thủ ngay" : "Ra Danh sách các trận đấu ngay"}
            </button>
          </div>
        </div>
      )}

      {/* Active-Debate Navigation Protection Confirmation Modal */}
      <LeaveDebateConfirmModal
        isOpen={isLeaveConfirmOpen}
        isLeaving={isLeaving}
        onStay={cancelLeave}
        onConfirmLeave={confirmLeave}
        {...(isCompetitionLive
          ? {
            title: "Rời trận đấu?",
            description: COMPETITION_LEAVE_WARNING,
            stayLabel: "Ở lại",
            leaveLabel: "Rời và chịu xử thua",
            tone: "danger" as const,
          }
          : isDebateLeaveEnabled() && isBackendSession
          ? {
            title: isWaitingInLobby ? "Bạn có chắc muốn rời phòng chờ?" : "Bạn có chắc muốn rời trận tranh biện?",
            description: !isHost && isP2pOr2v2
              ? isWaitingInLobby
                ? "Bạn sẽ rời khỏi phòng chờ này. Chủ phòng sẽ tiếp tục ở lại chờ đối thủ khác."
                : "Bạn sẽ rời khỏi trận đấu này. Chủ phòng sẽ được chuyển về phòng chờ để đợi đối thủ mới."
              : isP2pOr2v2
                ? "Nếu chủ phòng rời đi, phòng này sẽ bị huỷ ngay lập tức và tất cả người chơi khác sẽ được chuyển ra Danh sách các trận đấu."
                : "Nếu rời đi, phiên này sẽ bị huỷ và không thể tiếp tục. Lần sau vào lại chủ đề sẽ là một phiên mới.",
          }
          : {})}
      />
    </div>
  );
};

export default DebateRoom;
