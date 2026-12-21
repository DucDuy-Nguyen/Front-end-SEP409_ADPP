import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useLocation, useParams } from "react-router-dom";
import { CriterionCard, InsightCard, SummaryTile } from "../../../components/debate/result/ResultCards";
import EvidenceCheckPanel from "../../../components/debate/EvidenceCheckPanel";
import DeliveryEvaluationPanel from "../../../components/debate/grading/DeliveryEvaluationPanel";
import IntegritySummaryCard from "../../../components/debate/integrity/IntegritySummaryCard";
import IntegrityReviewPanel from "../../../components/debate/integrity/IntegrityReviewPanel";
import type { DebateIntegrityEventDto, DebateIntegritySummaryDto, DebateSessionResponse } from "../../../types/debate.types";
import GradingOverlay from "../../../components/debate/GradingOverlay";
import { AiDifficultyBadge } from "../../../components/debate/AiDifficulty";
import { ScoringPresetLabel } from "../../../components/debate/ScoringPreset";
import { PriorityCoachingCard } from "../../../components/debate/coaching/PriorityCoaching";
import { extractPriorityFocus, type PriorityFocus } from "../../../utils/priorityCoaching";
import { CheckCircle2, AlertCircle, RotateCcw, ArrowRight, FileText, Lightbulb, Mic, FileSearch, ShieldCheck } from "lucide-react";
import CompetitionMatchEnded from "../../../components/competition/common/CompetitionMatchEnded";
import { getCompetitionMatchEnded, getNotParticipantMessage, type CompetitionMatchEndedInfo } from "../../../utils/debateErrors";
import AccessDeniedScreen from "../../../components/debate/AccessDeniedScreen";
import type { CompetitionMatchContext } from "../../../types";
import { debateApi } from "../../../api";
import { useAuth } from "../../../hooks/useAuth";
import { isSameUserId } from "../../../utils/debateSpeaker";
import { buildSessionDeliverySummary, SessionDeliverySummary } from "../../../utils/deliverySummary";
import {
  DebateResultData,
  MatchOutcome,
  PERCENT_MAX,
  buildDebateResultFromEvaluation,
  getErrorMessage,
} from "../../../utils/debateScoring";

const LOAD_ERROR = "Không tải được kết quả tranh biện.";

type DebateResultViewData = DebateResultData & {
  deliverySummary?: SessionDeliverySummary | null;
  /** The session's `difficulty` for an AI practice; null for a debate between learners. */
  difficulty?: string | null;
  /** The session's scoring preset for an AI practice ("balanced" when missing); null for a debate between learners. */
  scoringPreset?: string | null;
  /** How to improve the criterion the learner chose to prioritise; null when there is nothing to explain. */
  priorityFocus?: PriorityFocus | null;
};

/**
 * The result of the debate the user took part in, from the official result (GET /evaluation) when the page is
 * opened without the room's navigation state: F5 in a new tab, the history page, a shared link.
 */
async function loadOfficialResult(sessionId: number, userId: number | string | null): Promise<DebateResultViewData> {
  const [sessionRes, evaluationRes, transcriptRes] = await Promise.all([
    debateApi.getSessionDetails(sessionId),
    debateApi.getEvaluation(sessionId),
    typeof debateApi.getTranscript === "function"
      ? Promise.resolve(debateApi.getTranscript(sessionId)).catch(() => null)
      : Promise.resolve(null),
  ]);
  // 403 NOT_PARTICIPANT answered as success: false: kept whole, so the page shows "Không có quyền truy cập"
  for (const res of [sessionRes, evaluationRes, transcriptRes]) {
    if (getNotParticipantMessage(res)) throw res;
  }
  if (!sessionRes?.success || !sessionRes.data) throw new Error(sessionRes?.message || "không tải được phiên tranh biện");
  if (!evaluationRes?.success || !evaluationRes.data) throw new Error(evaluationRes?.message || "chưa có kết quả chấm");

  const session = sessionRes.data;
  const me = session.participants.find((p) => !p.isAI && isSameUserId(p.userId, userId));
  const side = me?.side === 1 || String(me?.side) === "PRO" ? "pro" : me?.side === 2 || String(me?.side) === "CON" ? "con" : null;
  if (!side) throw new Error("bạn không tham gia phiên tranh biện này");

  // A debate between learners (no AI seat) also shows who won
  const isMatch = session.participants.every((p) => !p.isAI);
  const opponentNames = session.participants
    .filter((p) => !p.isAI && sideOf(p.side) !== null && sideOf(p.side) !== side)
    .map((p) => p.speakerName)
    .filter(Boolean);
  const result = buildDebateResultFromEvaluation(
    evaluationRes.data,
    side,
    session.topic || session.title,
    isMatch ? { opponentNames } : undefined
  );
  if (!result) throw new Error("AI Evaluator không trả về điểm tổng kết");
  return {
    ...result,
    deliverySummary: buildSessionDeliverySummary(transcriptRes?.data?.arguments, userId),
    difficulty: isMatch ? null : session.difficulty ?? null,
    scoringPreset: isMatch ? null : session.scoringPreset || "balanced",
    priorityFocus: extractPriorityFocus(
      (side === "pro" ? evaluationRes.data.proEvaluation : evaluationRes.data.conEvaluation)?.priorityCoaching
    ),
  };
}

function sideOf(value: unknown): "pro" | "con" | null {
  return value === 1 || String(value) === "PRO" ? "pro" : value === 2 || String(value) === "CON" ? "con" : null;
}

const OUTCOME_TEXT: Record<MatchOutcome["result"], { title: string; style: string }> = {
  win: {
    title: "Bạn thắng",
    style: "bg-[#EAF2FF] text-[#1d4ed8] border-[#0B5ED7]/50 dark:bg-[rgba(59,130,246,0.12)] dark:text-[#60A5FA] dark:border-[#60A5FA]/30",
  },
  lose: {
    title: "Bạn thua",
    style: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-800/50",
  },
  draw: {
    title: "Hòa",
    style: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-800/50",
  },
};

const ScoreValue: React.FC<{ testId: string; score: number | null }> = ({ testId, score }) =>
  score === null ? (
    <span data-testid={testId} className="text-2xl font-black">
      <span aria-hidden="true">—</span>
      <span className="sr-only">chưa có điểm</span>
    </span>
  ) : (
    <span data-testid={testId} className="text-2xl font-black">{score}</span>
  );

/** Win / lose / draw of a debate between learners: both sides' overall scores, judged by the AI. */
const MatchOutcomeBanner: React.FC<{ outcome: MatchOutcome }> = ({ outcome }) => {
  const text = OUTCOME_TEXT[outcome.result];
  const opponents = outcome.opponentNames.length > 0 ? outcome.opponentNames.join(", ") : "Đối thủ";
  return (
    <section
      data-testid="match-outcome"
      aria-labelledby="match-outcome-title"
      className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${text.style}`}
    >
      <h2 id="match-outcome-title" data-testid="match-outcome-title" className="text-lg font-black tracking-tight">{text.title}</h2>
      <div className="flex items-center gap-4 text-sm font-semibold" style={{ fontVariantNumeric: "tabular-nums" }}>
        <div className="text-center">
          <span className="block text-[11px] font-medium">Bạn</span>
          <ScoreValue testId="match-outcome-my-score" score={outcome.myScore} />
        </div>
        <span aria-hidden="true">vs</span>
        <div className="text-center">
          <span className="block text-[11px] font-medium max-w-[12rem] truncate" title={opponents}>{opponents}</span>
          <ScoreValue testId="match-outcome-opponent-score" score={outcome.opponentScore} />
        </div>
      </div>
    </section>
  );
};

/**
 * The competition match of this room (GET /debate/{id}/competition-match), or null for any other debate.
 * Fails closed: an error is thrown (the page offers "Thử lại"), so a competition debater never sees AI scores.
 */
async function loadCompetitionMatch(sessionId: number): Promise<CompetitionMatchContext | null> {
  if (typeof debateApi.getCompetitionMatch !== "function") return null;
  const res = await debateApi.getCompetitionMatch(sessionId);
  if (!res?.success) throw getNotParticipantMessage(res) ? res : new Error(res?.message || "không kiểm tra được loại phiên");
  return res.data ?? null;
}

type DetailPanel = "delivery" | "evidence" | "integrity";

/** "3/5 hợp lệ": supported claims over all checked claims; null when nothing was checked. */
function evidenceTileValue(rounds: DebateResultData["evidenceRounds"]): string | null {
  if (!rounds?.length) return null;
  let total = 0;
  let supported = 0;
  for (const r of rounds)
    for (const t of r.turns)
      for (const c of t.claims) {
        total += 1;
        if (c.label === "SUPPORTED") supported += 1;
      }
  return total > 0 ? `${supported}/${total} hợp lệ` : "Không có nhận định";
}

function integrityTileValue(summary: DebateIntegritySummaryDto | null, loading: boolean): string {
  if (loading && !summary) return "Đang tải...";
  if (!summary || summary.singleFaceRatio === null) return "Chưa đủ dữ liệu";
  const warnings = summary.multipleFaceEventCount + summary.noFaceEventCount;
  return warnings > 0 ? `${warnings} cảnh báo` : `${summary.singleFaceRatio.toFixed(0)}% ổn định`;
}

const DebateResult: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { sessionId } = useParams();
  const { user } = useAuth();
  const currentUserId = user?.userId ?? user?.id ?? null;
  const stateResult: DebateResultViewData | null = (location.state as { result?: DebateResultViewData })?.result || null;
  const numSessionId = Number(sessionId);
  const canLoad = !stateResult && Number.isInteger(numSessionId) && numSessionId > 0;

  const [loadedResult, setLoadedResult] = useState<DebateResultViewData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(canLoad);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [integritySummary, setIntegritySummary] = useState<DebateIntegritySummaryDto | null>(null);
  const [integrityLoading, setIntegrityLoading] = useState<boolean>(false);
  // A competition match: its debaters only get the way to the official result (or "waiting"), never the AI scores
  const [competitionEnded, setCompetitionEnded] = useState<CompetitionMatchEndedInfo | null>(null);
  // 403 NOT_PARTICIPANT (MSG11): the Backend's message; no report, no "Thử lại"
  const [accessDenied, setAccessDenied] = useState<string | null>(null);
  // Match cancelled due to abandonment: show a clean cancelled outcome screen instead of an AI evaluation error
  const [cancelledSession, setCancelledSession] = useState<DebateSessionResponse | null>(null);

  // Number of the latest load; 0 once the page is gone. An answer of an older load (or after leaving) is ignored.
  const latestLoadRef = useRef(0);
  const [activeTab, setActiveTab] = useState<string>("overview");
  // The detail panel opened from the summary tiles (delivery, evidence, camera); all stay mounted, only one is shown
  const [openPanel, setOpenPanel] = useState<DetailPanel | null>(null);
  const roundSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => () => {
    latestLoadRef.current = 0;
  }, []);

  // State is only set once the requests answer (the initial loading state comes from useState)
  const fetchResult = useCallback(async () => {
    const load = ++latestLoadRef.current;
    try {
      // A competition match: its debaters only get a thank-you, never the AI scores or feedback
      const match = await loadCompetitionMatch(numSessionId);
      if (match) {
        if (load !== latestLoadRef.current) return;
        const matchStatus = String(match.status ?? "");
        setCompetitionEnded({ competitionId: match.competitionId, matchId: match.matchId, matchStatus, hasResult: matchStatus === "Completed" });
        setLoadError(null);
        setIsLoading(false);
        return;
      }

      // If the session was cancelled (e.g. player abandonment), show the clean cancelled screen without calling AI evaluation
      if (typeof debateApi.getSessionDetails === "function") {
        const sessionRes = await debateApi.getSessionDetails(numSessionId).catch(() => null);
        const sess = sessionRes?.success ? sessionRes.data : null;
        if (
          sess &&
          (sess.completionReason === "CancelledDueToAbandonment" ||
            sess.completionReason === "Forfeit" ||
            Number(sess.status) === 4)
        ) {
          if (load !== latestLoadRef.current) return;
          setCancelledSession(sess);
          setLoadError(null);
          setIsLoading(false);
          return;
        }
      }

      const loaded = await loadOfficialResult(numSessionId, currentUserId);
      if (load !== latestLoadRef.current) return;
      setLoadedResult(loaded);
      setLoadError(null);
    } catch (err) {
      if (load !== latestLoadRef.current) return;
      const denied = getNotParticipantMessage(err);
      if (denied) {
        setAccessDenied(denied);
        setLoadError(null);
        setIsLoading(false);
        return;
      }
      // A player of a finished competition match: GET /debate/{id} answers 409 with where the result is
      const ended = getCompetitionMatchEnded(err);
      if (ended) {
        setCompetitionEnded(ended);
        setLoadError(null);
        setIsLoading(false);
        return;
      }
      console.error("Error loading the debate result:", err);
      setLoadError(`${LOAD_ERROR} (${getErrorMessage(err, "lỗi không xác định")})`);
    }
    setIsLoading(false);
  }, [numSessionId, currentUserId]);

  const retry = () => {
    setIsLoading(true);
    setLoadError(null);
    void fetchResult();
  };

  useEffect(() => {
    if (canLoad) void fetchResult();
  }, [canLoad, fetchResult]);

  // Fetch persistent integrity summary from Backend DB (survives F5, history, other devices)
  useEffect(() => {
    if (!Number.isFinite(numSessionId) || numSessionId <= 0) return;
    if (typeof debateApi.getIntegritySummary !== "function") return;
    let cancelled = false;
    setIntegrityLoading(true);
    debateApi
      .getIntegritySummary(numSessionId)
      .then((res) => {
        if (!cancelled && res?.success && res.data) {
          setIntegritySummary(res.data);
        }
      })
      .catch(() => {
        // Non-blocking: never break official result if integrity summary is unavailable
      })
      .finally(() => {
        if (!cancelled) setIntegrityLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [numSessionId]);

  const handleIntegrityEventUpdated = useCallback((updated: DebateIntegrityEventDto) => {
    setIntegritySummary((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        events: prev.events.map((ev) =>
          ev.eventId === updated.eventId ? updated : ev
        ),
      };
    });
  }, []);

  const result = stateResult ?? loadedResult;

  if (accessDenied) return <AccessDeniedScreen message={accessDenied} />;
  if (competitionEnded) return <CompetitionMatchEnded info={competitionEnded} />;

  if (!result && isLoading) {
    // Right after the last turn the Backend is still grading: GET /evaluation waits for it (15-30 s)
    return (
      <div data-testid="result-loading" className="max-w-4xl mx-auto py-16">
        <GradingOverlay
          message="Đang tổng hợp kết quả..."
          onBack={() => (sessionId ? navigate(`/debater/debate/${sessionId}`) : navigate(-1))}
        />
      </div>
    );
  }

  if (!result && cancelledSession) {
    const proPlayers = (cancelledSession.participants ?? []).filter((p) => Number(p.side) === 1);
    const conPlayers = (cancelledSession.participants ?? []).filter((p) => Number(p.side) === 2);

    return (
      <div data-testid="cancelled-result-view" className="max-w-3xl mx-auto py-10 px-4 space-y-6">
        <div className="rounded-3xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900/70 p-6 sm:p-8 text-center space-y-3 shadow-sm">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-300 flex items-center justify-center">
            <AlertCircle size={28} />
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
            Trận đấu đã bị hủy
          </h1>
          <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300">
            Trận đấu đã bị hủy do có người chơi rời trận hoặc mất kết nối quá thời gian chờ. Không ghi nhận phe thắng hoặc phe thua.
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            Hệ thống không tiến hành chấm điểm AI cho trận đấu đã bị hủy.
          </p>
        </div>

        {(cancelledSession.motion || cancelledSession.title) && (
          <div className="rounded-2xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-[#0F1726] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">Kiến nghị trận đấu</p>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-1">
              {cancelledSession.motion || cancelledSession.title}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { label: "Phe Ủng hộ (PRO)", list: proPlayers },
            { label: "Phe Phản đối (CON)", list: conPlayers },
          ].map((team) => (
            <div
              key={team.label}
              className="rounded-2xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-[#0F1726] p-4 space-y-2"
            >
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{team.label}</span>
              <ul className="space-y-1">
                {team.list.map((p) => (
                  <li key={p.participantId} className="text-xs text-slate-800 dark:text-slate-300 flex items-center justify-between">
                    <span>
                      {p.speakerName}
                      {currentUserId != null && String(p.userId) === String(currentUserId) ? " (Bạn)" : ""}
                    </span>
                    {p.connectionStatus && p.connectionStatus !== "Connected" && (
                      <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                        {p.connectionStatus === "Disconnected" ? "Mất kết nối" : "Rời trận"}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-center gap-3 pt-2">
          <Link
            to="/debater/history"
            className="inline-flex items-center gap-2 px-5 py-2.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1726] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-2xl"
          >
            Lịch sử tranh biện
          </Link>
          <Link
            to="/debater/debate"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white text-xs font-bold rounded-2xl shadow-xs"
          >
            <span>Tạo trận mới</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    );
  }

  if (!result && loadError) {
    return (
      <div data-testid="result-load-error" className="space-y-3 max-w-4xl mx-auto py-16 text-center">
        <AlertCircle size={36} className="mx-auto text-amber-600" />
        <p className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">{loadError}</p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            data-testid="result-retry-btn"
            onClick={retry}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white text-xs font-bold rounded-2xl"
          >
            <RotateCcw size={14} />
            <span>Thử lại</span>
          </button>
          <Link
            to="/debater/history"
            className="px-5 py-2.5 border border-slate-300 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-2xl"
          >
            Lịch sử tranh biện
          </Link>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto py-16 text-center">
        <FileText size={40} className="mx-auto text-slate-300" />
        <h2 className="text-lg font-black text-slate-900 dark:text-[#F8FAFC]">Không tìm thấy kết quả đánh giá</h2>
        <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-1">
          Phiên tranh biện này chưa có dữ liệu chấm điểm từ AI hoặc phiên chưa kết thúc.
        </p>
        <Link
          to="/debater/debate"
          className="inline-flex items-center gap-2 mt-4 px-5 py-2.5 bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white text-xs font-bold rounded-2xl shadow-xs transition-colors"
        >
          <span>Luyện tập phiên mới</span>
          <ArrowRight size={14} />
        </Link>
      </div>
    );
  }

  const roundDetails = result.roundDetails ?? [];
  const selectedRound = roundDetails.find((r) => r.stage === activeTab) ?? null;

  // SVG progress ring geometry for Hero score
  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const scoreRatio = Math.max(0, Math.min(1, result.overallScore / PERCENT_MAX));
  const ringOffset = ringCircumference * (1 - scoreRatio);
  const scoreStrokeColor =
    result.overallScore >= 80 ? "#10B981" : result.overallScore >= 60 ? "#0B5ED7" : "#F59E0B";

  const evidenceValue = evidenceTileValue(result.evidenceRounds);
  const togglePanel = (panel: DetailPanel) => setOpenPanel((cur) => (cur === panel ? null : panel));

  const selectRoundTab = (stage: string) => {
    setActiveTab(stage);
    roundSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-12">
      {/* 1. RESULT CARD: outcome (P2P), score ring, topic, one-line verdict, 3 round tiles */}
      <section className="bg-white dark:bg-[#0C1627] p-5 sm:p-6 rounded-3xl border border-slate-300 dark:border-slate-800 shadow-xs space-y-5">
        {result.matchOutcome && <MatchOutcomeBanner outcome={result.matchOutcome} />}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Left: Overall Score Progress Ring + Topic */}
          <div className="flex flex-col sm:flex-row items-center sm:items-center gap-5">
            <div
              className="relative w-32 h-32 shrink-0 flex items-center justify-center"
              title="Điểm tổng do AI đánh giá toàn diện, không phải trung bình các tiêu chí"
            >
              <svg className="w-full h-full -rotate-90" viewBox="0 0 132 132" aria-hidden="true">
                <circle
                  cx="66"
                  cy="66"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  className="text-slate-100 dark:text-slate-800"
                />
                <circle
                  cx="66"
                  cy="66"
                  r={ringRadius}
                  fill="none"
                  stroke={scoreStrokeColor}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-700 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span
                  data-testid="result-overall-score"
                  className="text-4xl font-black text-slate-900 dark:text-[#F8FAFC] font-mono leading-none"
                >
                  {result.overallScore}
                </span>
                <span className="text-xs font-bold text-slate-600 dark:text-[#94A3B8] mt-1">
                  / {PERCENT_MAX}
                </span>
              </div>
            </div>

            <div className="space-y-2 text-center sm:text-left min-w-0">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-[#F8FAFC] tracking-tight">
                  Kết quả tranh biện
                </h1>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#EAF2FF] text-[#0A4FB4] dark:bg-[rgba(59,130,246,0.15)] dark:text-[#60A5FA] border border-[#0B5ED7]/50">
                  {result.ratingText}
                </span>
                <AiDifficultyBadge difficulty={result.difficulty} />
                {result.scoringPreset && <ScoringPresetLabel preset={result.scoringPreset} />}
              </div>
              <p className="text-sm font-semibold text-[#0A4FB4] dark:text-[#60A5FA] max-w-xl line-clamp-2" title={result.topicTitle}>
                &ldquo;{result.topicTitle}&rdquo;
              </p>
              {result.progressTrend && (
                <p
                  data-testid="result-progress-trend"
                  className="text-sm text-slate-700 dark:text-[#94A3B8] max-w-xl line-clamp-2"
                  title={result.progressTrend}
                >
                  {result.progressTrend}
                </p>
              )}
            </div>
          </div>

          {/* Right: 3 Quick Round KPI Cards */}
          {result.stageBreakdown && result.stageBreakdown.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 lg:w-[400px] shrink-0">
              {result.stageBreakdown.map((s, idx) => {
                const hasRoundDetail = roundDetails.some((r) => r.stage === s.stage);
                const isSelected = activeTab === s.stage;
                const pct = s.score !== null ? Math.round((s.score / s.maxScore) * 100) : 0;
                return (
                  <button
                    key={s.stage}
                    type="button"
                    disabled={!hasRoundDetail}
                    onClick={() => hasRoundDetail && selectRoundTab(s.stage)}
                    className={`p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between gap-2 ${
                      isSelected
                        ? "border-[#0B5ED7] bg-[#EAF2FF] dark:bg-blue-950/40 ring-2 ring-[#0B5ED7]/25"
                        : "border-slate-300 dark:border-slate-800 bg-slate-100 dark:bg-[#081020] hover:border-[#0B5ED7]/50"
                    } ${hasRoundDetail ? "cursor-pointer" : "cursor-default"}`}
                  >
                    <div className="space-y-0.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-500 block">
                        Vòng {idx + 1}
                      </span>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">
                        {s.label}
                      </span>
                    </div>
                    {s.score === null ? (
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-500">
                        Không phát biểu
                      </span>
                    ) : (
                      <div className="space-y-1.5">
                        <span className="text-lg font-black font-mono text-[#0A4FB4] dark:text-[#60A5FA] block leading-none">
                          {s.score}
                          <span className="text-xs font-bold text-slate-600">/{s.maxScore}</span>
                        </span>
                        <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#0B5ED7] dark:bg-[#60A5FA] transition-all"
                            style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* How to improve the criterion the learner chose to prioritise (scoring preset), right under the total */}
      {result.priorityFocus && <PriorityCoachingCard priority={result.priorityFocus} />}

      {/* 3. TABBED EVALUATION SECTION: Overview + Individual Rounds (clean, spacious text-sm) */}
      <section
        ref={roundSectionRef}
        data-testid="result-round-details"
        className="bg-white dark:bg-[#0C1627] rounded-3xl border border-slate-300 dark:border-slate-800 shadow-xs overflow-hidden"
      >
        {/* Tab Bar */}
        <div className="px-4 sm:px-6 pt-4 pb-0 border-b border-slate-300 dark:border-slate-800 bg-slate-100 dark:bg-[#081020] flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className={`px-4 py-2.5 text-sm font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "overview"
                ? "border-[#0B5ED7] text-[#0A4FB4] dark:text-[#60A5FA]"
                : "border-transparent text-slate-600 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            Tổng quan cả trận
          </button>
          {roundDetails.map((round) => (
            <button
              key={`${round.roundNumber}-${round.stage}`}
              type="button"
              onClick={() => setActiveTab(round.stage)}
              className={`px-4 py-2.5 text-sm font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 cursor-pointer ${
                activeTab === round.stage
                  ? "border-[#0B5ED7] text-[#0A4FB4] dark:text-[#60A5FA]"
                  : "border-transparent text-slate-600 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              <span>
                Vòng {round.roundNumber} · {round.label}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-mono font-bold ${
                  round.score === null
                    ? "bg-slate-200 dark:bg-slate-800 text-slate-600"
                    : activeTab === round.stage
                    ? "bg-[#EAF2FF] dark:bg-blue-950/60 text-[#0A4FB4] dark:text-[#60A5FA]"
                    : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                {round.score === null ? "—" : `${round.score}/${round.maxScore}`}
              </span>
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="p-5 sm:p-6">
          {activeTab === "overview" || !selectedRound ? (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3" data-testid="result-criteria-cards">
                {result.criteria.map((c) => (
                  <CriterionCard key={c.key} criterion={c} />
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <InsightCard
                  testId="result-strengths"
                  title="Điểm mạnh"
                  tone="blue"
                  icon={<CheckCircle2 size={15} className="text-[#0A4FB4]" aria-hidden="true" />}
                  items={result.strengths}
                />
                <InsightCard
                  testId="result-improvements"
                  title="Cần cải thiện"
                  tone="amber"
                  icon={<AlertCircle size={15} className="text-amber-600" aria-hidden="true" />}
                  items={result.improvements}
                />
              </div>
            </div>
          ) : (
            /* Single Selected Round View */
            <div data-testid={`round-detail-${selectedRound.stage}`} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-black text-slate-900 dark:text-slate-100">
                  Vòng {selectedRound.roundNumber} · {selectedRound.label}
                </h2>
                {selectedRound.score === null ? (
                  <span className="px-3 py-1 rounded-full text-sm font-semibold bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                    Không phát biểu
                  </span>
                ) : (
                  <span className="px-3 py-1 rounded-full text-sm font-black font-mono bg-[#EAF2FF] dark:bg-blue-950/60 text-[#0A4FB4] dark:text-[#60A5FA] border border-[#0B5ED7]/50">
                    {selectedRound.score}/{selectedRound.maxScore}
                  </span>
                )}
              </div>

              {selectedRound.score === null ? (
                <p className="text-sm text-slate-600 dark:text-slate-400 italic">Bạn không gửi lập luận ở vòng này.</p>
              ) : (
                <>
                  {selectedRound.consistencyNote && (
                    <p
                      className="text-sm text-slate-800 dark:text-slate-200 line-clamp-2"
                      title={selectedRound.consistencyNote}
                    >
                      <span className="mr-1.5 px-2 py-0.5 rounded-full text-xs font-bold bg-[#EAF2FF] dark:bg-blue-950/60 text-[#0A4FB4] dark:text-[#60A5FA]">
                        Nhất quán
                      </span>
                      {selectedRound.consistencyNote}
                    </p>
                  )}

                  {selectedRound.criteria.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {selectedRound.criteria.map((c) => (
                        <CriterionCard key={c.key} criterion={c} />
                      ))}
                    </div>
                  )}

                  {(selectedRound.strengths.length > 0 ||
                    selectedRound.weaknesses.length > 0 ||
                    selectedRound.suggestions.length > 0) && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {selectedRound.strengths.length > 0 && (
                        <InsightCard
                          title="Điểm mạnh"
                          tone="blue"
                          icon={<CheckCircle2 size={14} aria-hidden="true" />}
                          items={selectedRound.strengths}
                          limit={2}
                        />
                      )}
                      {selectedRound.weaknesses.length > 0 && (
                        <InsightCard
                          title="Điểm yếu"
                          tone="amber"
                          icon={<AlertCircle size={14} aria-hidden="true" />}
                          items={selectedRound.weaknesses}
                          limit={2}
                        />
                      )}
                      {selectedRound.suggestions.length > 0 && (
                        <InsightCard
                          title="Gợi ý"
                          tone="emerald"
                          icon={<Lightbulb size={14} aria-hidden="true" />}
                          items={selectedRound.suggestions}
                          limit={2}
                        />
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 2. SUMMARY TILES: delivery, evidence, camera. Each opens its detail panel below (all stay mounted). */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" data-testid="result-summary-tiles">
        <SummaryTile
          testId="tile-delivery"
          controls="result-panel-delivery"
          icon={<Mic size={18} />}
          title="Giọng nói & phong thái"
          value={result.deliverySummary ? `${result.deliverySummary.overallDemeanorScore}/100 · ${result.deliverySummary.avgWpm} từ/phút` : "Chưa có dữ liệu"}
          active={openPanel === "delivery"}
          onClick={() => togglePanel("delivery")}
        />
        {evidenceValue !== null && (
          <SummaryTile
            testId="tile-evidence"
            controls="result-panel-evidence"
            icon={<FileSearch size={18} />}
            title="Kiểm chứng dẫn chứng"
            value={evidenceValue}
            active={openPanel === "evidence"}
            onClick={() => togglePanel("evidence")}
          />
        )}
        <SummaryTile
          testId="tile-integrity"
          controls="result-panel-integrity"
          icon={<ShieldCheck size={18} />}
          title="Camera"
          value={integrityTileValue(integritySummary, integrityLoading)}
          active={openPanel === "integrity"}
          onClick={() => togglePanel("integrity")}
        />
      </div>

      <div id="result-panel-delivery" hidden={openPanel !== "delivery"}>
        <DeliveryEvaluationPanel summary={result.deliverySummary ?? null} />
      </div>
      <div id="result-panel-evidence" hidden={openPanel !== "evidence"}>
        <EvidenceCheckPanel rounds={result.evidenceRounds} />
      </div>
      <div id="result-panel-integrity" hidden={openPanel !== "integrity"}>
        <IntegritySummaryCard
          summary={integritySummary}
          loading={integrityLoading}
          hideReviewStatus={!result.matchOutcome}
        />
      </div>

      {/* 6. Judge / Organizer Review Panel (only visible for non-AI-practice matches when authorized) */}
      {Boolean(result.matchOutcome) && integritySummary?.canReview && numSessionId > 0 && (
        <IntegrityReviewPanel
          sessionId={numSessionId}
          events={integritySummary.events}
          canReview={integritySummary.canReview}
          onEventUpdated={handleIntegrityEventUpdated}
        />
      )}

      {/* BOTTOM ACTIONS BAR */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-300 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <Link
          to={`/debater/debate/${result.sessionId}`}
          className="text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 flex items-center gap-1.5 transition-colors self-start sm:self-auto"
        >
          <FileText size={15} />
          <span>Xem lại toàn bộ bản ghi lời nói</span>
        </Link>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
          <button
            type="button"
            onClick={() => navigate("/debater/debate")}
            className="flex-1 sm:flex-none px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs sm:text-sm font-bold rounded-xl transition-all inline-flex items-center justify-center gap-1.5 shadow-xs"
          >
            <RotateCcw size={14} />
            <span>Luyện lại chủ đề này</span>
          </button>
          <button
            type="button"
            onClick={() => navigate("/debater/topics")}
            className="flex-1 sm:flex-none px-5 py-2.5 bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white text-xs sm:text-sm font-bold rounded-xl transition-all inline-flex items-center justify-center gap-1.5 shadow-sm shadow-[#0B5ED7]/20 hover:scale-102"
          >
            <span>Chọn chủ đề mới</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default DebateResult;
