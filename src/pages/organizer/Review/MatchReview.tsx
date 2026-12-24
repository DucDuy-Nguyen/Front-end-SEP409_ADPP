import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronDown, ChevronLeft, Loader2, RefreshCw, Sparkles, Trophy } from "lucide-react";
import organizerApi from "../../../api/organizerApi";
import competitionApi from "../../../api/competitionApi";
import debateApi from "../../../api/debateApi";
import { AuthContext } from "../../../context/AuthContext";
import type { CompetitionJudge, DebateIntegritySummaryDto, DebateTranscriptResponse, FinalizeDecisionRequest, MatchResult, MatchResultRoundCriterion, MatchReviewDossier, RoundRubricRow } from "../../../types";
import { useMyMatchEvents } from "../../../hooks/useCompetitionStarted";
import { MatchStatusBadge } from "../../../components/competition/bracket/BracketMatchCard";
import { errorMessage, primaryBtn, surface } from "../shared/organizerUi";
import {
  buildFinalizeScores,
  DECISION_LABEL,
  DEFAULT_CLOSE_SCORE_MARGIN,
  formatScore,
  gridTotals,
  isScoresTooCloseError,
  isTooClose,
  tooCloseText,
  groupRubrics,
  prefillScores,
  scoreKey,
  scoringRounds,
  sideOf,
  type ScoreCell,
} from "./reviewLogic";
import { isAssignedTo, NO_JUDGE_LABEL } from "../shared/matchAccess";
import MatchRecordings from "./MatchRecordings";
import { JUDGING_PATH, useBackLink } from "../shared/organizerNav";
import DeliveryEvaluationPanel from "../../../components/debate/grading/DeliveryEvaluationPanel";
import IntegritySummaryCard from "../../../components/debate/integrity/IntegritySummaryCard";
import { buildSideDeliverySummary } from "../../../utils/deliverySummary";

type Mode = "ACCEPT" | "OVERRIDE" | "MANUAL_FINALIZE";

/** While the AI grades, ask again this often. */
export const REVIEW_POLL_MS = 5_000;

const isPending = (s?: string | null) => s === "Pending" || s === "Processing";
const isFailed = (s?: string | null) => s === "Failed" || s === "TimedOut";

/** SCORES_TOO_CLOSE (by code, the old message match as a fallback) → the Vietnamese text; other errors as usual. */
const finalizeError = (err: unknown, margin: number = DEFAULT_CLOSE_SCORE_MARGIN) =>
  isScoresTooCloseError(err) ? tooCloseText(margin) : errorMessage(err, "Không chốt được kết quả.");

/** One AI score cell: "4/5", the feedback opens on click. */
const AiScoreCell: React.FC<{ row?: RoundRubricRow; label: string }> = ({ row, label }) => {
  const [open, setOpen] = useState(false);
  if (!row) return <span className="text-label-tertiary">—</span>;
  const score = (
    <span className="font-semibold tabular-nums">
      {Number(row.aiScore).toFixed(Number.isInteger(row.aiScore) ? 0 : 1)}
      <span className="font-normal text-label-secondary">/5</span>
    </span>
  );
  if (!row.aiFeedback) return score;
  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`${label}: ${row.aiScore}/5, ${open ? "ẩn" : "xem"} nhận xét`}
        className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-ap-sm px-1 text-left hover:bg-canvas-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
      >
        {score}
        <ChevronDown size={14} className={`text-label-secondary transition-transform duration-(--t-fast) ease-ap ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && <p className="text-(length:--text-caption) leading-(--leading-body) text-label-secondary">{row.aiFeedback}</p>}
    </div>
  );
};

const JUDGE_STAGE_LABEL: Record<string, string> = {
  opening: "Mở đầu",
  rebuttal: "Phản biện",
  closing: "Kết luận",
};

/** One judge score cell (from published MatchResult): "4/5", feedback opens on click. */
const JudgeScoreCell: React.FC<{ item?: MatchResultRoundCriterion; label: string }> = ({ item, label }) => {
  const [open, setOpen] = useState(false);
  if (!item) return <span className="text-label-tertiary">—</span>;
  const max = item.maxScore > 0 ? item.maxScore : 5;
  const score = (
    <span className="font-semibold tabular-nums">
      {Number(item.score).toFixed(Number.isInteger(item.score) ? 0 : 1)}
      <span className="font-normal text-label-secondary">/{max}</span>
    </span>
  );
  if (!item.feedback) return score;
  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`${label}: ${item.score}/${max}, ${open ? "ẩn" : "xem"} nhận xét giám khảo`}
        className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-ap-sm px-1 text-left hover:bg-canvas-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
      >
        {score}
        <ChevronDown size={14} className={`text-label-secondary transition-transform duration-(--t-fast) ease-ap ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && <p className="text-(length:--text-caption) leading-(--leading-body) text-label-secondary">{item.feedback}</p>}
    </div>
  );
};

/** /organizer/competitions/:id/matches/:mid/review */
const MatchReview: React.FC = () => {
  const { id = "", mid = "" } = useParams<{ id: string; mid: string }>();
  const navigate = useNavigate();
  const auth = useContext(AuthContext);
  const currentUser = auth?.user ?? null;
  const isAdminUser = Boolean(
    currentUser &&
      (currentUser.role === "Admin" ||
        currentUser.roles?.some((r) => ["admin", "administrator"].includes(r.toLowerCase())))
  );
  const verificationStatus = String(currentUser?.organizerVerificationStatus ?? "").toUpperCase();
  const isJudgeOnlyUser = verificationStatus === "JUDGEONLY";
  const isVerifiedOrganizer = verificationStatus === "VERIFIED";
  // Assigned judges (JudgeOnly), verified organizers, and admins can score/override; backend enforces match assignment.
  const canManualJudge = currentUser
    ? isJudgeOnlyUser || isVerifiedOrganizer || Boolean(currentUser.canJudgeMatches) || isAdminUser
    : true;
  // Back to where grading was opened from (queue, bracket, sessions board); a direct link goes to the queue
  const back = useBackLink(JUDGING_PATH);
  const [review, setReview] = useState<MatchReviewDossier | null>(null);
  const [judgeResult, setJudgeResult] = useState<MatchResult | null>(null);
  const [judgeResultLoading, setJudgeResultLoading] = useState(false);
  const [transcript, setTranscript] = useState<DebateTranscriptResponse | null>(null);
  const [integritySummary, setIntegritySummary] = useState<DebateIntegritySummaryDto | null>(null);
  const [integrityLoading, setIntegrityLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [invitedJudges, setInvitedJudges] = useState<CompetitionJudge[]>([]);
  const [assigningJudge, setAssigningJudge] = useState(false);
  const [judgeAssignNotice, setJudgeAssignNotice] = useState("");

  useEffect(() => {
    if (canManualJudge || !id) return;
    let cancelled = false;
    competitionApi
      .getJudges(id)
      .then((res) => {
        if (cancelled) return;
        const list = res?.success && Array.isArray(res.data) ? res.data : [];
        setInvitedJudges(list.filter((j) => Number(j.userId) !== Number(currentUser?.userId)));
      })
      .catch(() => {
        if (!cancelled) setInvitedJudges([]);
      });
    return () => {
      cancelled = true;
    };
  }, [canManualJudge, id, currentUser?.userId]);

  const assignTier2Judge = async (judgeId: number) => {
    setAssigningJudge(true);
    setSubmitError("");
    setJudgeAssignNotice("");
    try {
      await organizerApi.assignMatchJudge(id, mid, judgeId);
      const picked = invitedJudges.find((j) => Number(j.userId) === judgeId);
      setJudgeAssignNotice(`Đã phân công Giám khảo (${picked?.fullName || "Giám khảo"}) chấm phân định trận này.`);
    } catch (err) {
      setSubmitError(errorMessage(err, "Không thể phân công giám khảo cho trận này."));
    } finally {
      setAssigningJudge(false);
    }
  };
  const [mode, setMode] = useState<Mode>("ACCEPT");
  const [reason, setReason] = useState("");
  const [scores, setScores] = useState<Record<string, ScoreCell>>({});
  // A speech clicked in the transcript: its recording scrolls into view and plays
  const [playRequest, setPlayRequest] = useState<{ argumentId: number; nonce: number } | null>(null);
  const [deliverySideTab, setDeliverySideTab] = useState<"PRO" | "CON">("PRO");
  const [integritySideTab, setIntegritySideTab] = useState<"PRO" | "CON">("PRO");
  const proDelivery = useMemo(() => buildSideDeliverySummary(transcript?.arguments, "PRO"), [transcript]);
  const conDelivery = useMemo(() => buildSideDeliverySummary(transcript?.arguments, "CON"), [transcript]);

  const buildSideIntegritySummary = useCallback(
    (summary: DebateIntegritySummaryDto | null, side: "PRO" | "CON", sideUserId?: number | null): DebateIntegritySummaryDto | null => {
      if (!summary) return null;
      const sideEvents = (summary.events ?? []).filter((ev) => {
        if (ev.participantSide) return sideOf(ev.participantSide) === side;
        if (sideUserId != null) return Number(ev.userId) === Number(sideUserId);
        return false;
      });
      const multipleFaceEventCount = sideEvents.filter((e) => e.eventType === "MULTIPLE_FACES").length;
      const noFaceEventCount = sideEvents.filter((e) => e.eventType === "NO_FACE").length;
      const cameraUnavailableSeconds = sideEvents
        .filter((e) => e.eventType === "CAMERA_DISCONNECTED" || e.eventType === "CAMERA_DISABLED")
        .reduce((acc, e) => acc + Math.max(0, Number(e.durationSeconds) || 0), 0);
      const totalAnomalySeconds = sideEvents.reduce((acc, e) => acc + Math.max(0, Number(e.durationSeconds) || 0), 0);
      const totalMonitoredSeconds = summary.totalMonitoredSeconds;
      const singleFaceSeconds = Math.max(0, totalMonitoredSeconds - totalAnomalySeconds);
      const singleFaceRatio =
        totalMonitoredSeconds > 0
          ? Math.round((singleFaceSeconds / totalMonitoredSeconds) * 1000) / 10
          : summary.singleFaceRatio;
      return {
        ...summary,
        totalMonitoredSeconds,
        singleFaceSeconds,
        singleFaceRatio,
        multipleFaceEventCount,
        noFaceEventCount,
        totalAnomalySeconds,
        cameraUnavailableSeconds,
        canReview: false,
        events: sideEvents,
      };
    },
    []
  );
  // Bumped on every load and on unmount, so a late response is ignored
  const loadIdRef = useRef(0);
  useEffect(() => () => void (loadIdRef.current += 1), []);
  // The grid is (re)filled from the AI only when the AI result changed (a refresh keeps the judge's edits)
  const filledFor = useRef<string | null>(null);
  const transcriptFor = useRef<number | null>(null);

  const load = useCallback(
    async (silent = false) => {
      const loadId = ++loadIdRef.current;
      if (!silent) {
        setLoading(true);
        setError("");
      }
      try {
        const res = await organizerApi.getMatchReview(id, mid);
        if (loadId !== loadIdRef.current) return;
        if (!res?.success || !res.data) {
          if (!silent) setError(res?.message || "Không tải được hồ sơ chấm.");
          return;
        }
        const data = res.data;
        setReview(data);
        const evalKey = `${data.evaluationStatus ?? ""}:${(data.roundRubrics ?? []).length}`;
        if (filledFor.current !== evalKey) {
          filledFor.current = evalKey;
          setMode(isFailed(data.evaluationStatus) ? "MANUAL_FINALIZE" : "ACCEPT");
          setScores(prefillScores(data.roundRubrics ?? []));
        }
        if (data.debateSessionId && transcriptFor.current !== data.debateSessionId) {
          transcriptFor.current = data.debateSessionId;
          debateApi
            .getTranscript(data.debateSessionId)
            .then((t) => setTranscript(t?.success && t.data ? t.data : null))
            .catch(() => setTranscript(null));
          if (typeof debateApi.getIntegritySummary === "function") {
            setIntegrityLoading(true);
            debateApi
              .getIntegritySummary(data.debateSessionId)
              .then((resIntegrity) => {
                if (resIntegrity?.success && resIntegrity.data) {
                  setIntegritySummary(resIntegrity.data);
                } else {
                  setIntegritySummary(null);
                }
              })
              .catch(() => setIntegritySummary(null))
              .finally(() => setIntegrityLoading(false));
          }
        }
      } catch (err) {
        if (!silent && loadId === loadIdRef.current) setError(errorMessage(err, "Không tải được hồ sơ chấm."));
      } finally {
        if (!silent && loadId === loadIdRef.current) setLoading(false);
      }
    },
    [id, mid]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const finalized = review?.status === "Completed";
  const decisionUpper = String(review?.decisionType ?? "").toUpperCase();
  const isJudgeScored = finalized && (decisionUpper === "OVERRIDE" || decisionUpper === "MANUAL_FINALIZE");

  // When a match was finalized by judge override / manual scoring, load the published match result to show the judge's per-round breakdown
  useEffect(() => {
    if (!isJudgeScored || !id || !mid || typeof competitionApi.getMatchResult !== "function") {
      setJudgeResult(null);
      return;
    }
    let cancelled = false;
    setJudgeResultLoading(true);
    competitionApi
      .getMatchResult(id, mid)
      .then((res) => {
        if (cancelled) return;
        if (res?.success && res.data && String(res.data.scoreSource ?? "").toUpperCase() === "JUDGE") {
          setJudgeResult(res.data);
        } else {
          setJudgeResult(null);
        }
      })
      .catch(() => {
        if (!cancelled) setJudgeResult(null);
      })
      .finally(() => {
        if (!cancelled) setJudgeResultLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isJudgeScored, id, mid]);

  const judgeRounds = useMemo(() => {
    if (!judgeResult) return [];
    const proRounds = judgeResult.pro?.rounds ?? [];
    const conRounds = judgeResult.con?.rounds ?? [];
    const roundNums = Array.from(new Set([...proRounds.map((r) => r.roundNumber), ...conRounds.map((r) => r.roundNumber)])).sort(
      (a, b) => a - b
    );
    const critKey = (c: { criteriaId?: number; criterionCode?: string | null; name: string }) =>
      c.criteriaId != null ? `id:${c.criteriaId}` : c.criterionCode ? `code:${c.criterionCode}` : `name:${c.name}`;
    const orderedCriteria = (judgeResult.criteria?.length ? judgeResult.criteria : review?.criteria ?? []).map((c) => ({
      key: critKey(c),
      name: c.name,
    }));

    return roundNums
      .map((roundNumber) => {
        const proR = proRounds.find((r) => r.roundNumber === roundNumber);
        const conR = conRounds.find((r) => r.roundNumber === roundNumber);
        const stageRaw = String(proR?.stage ?? conR?.stage ?? "").toLowerCase();
        const label = JUDGE_STAGE_LABEL[stageRaw] ?? (proR?.stage || conR?.stage || `Vòng ${roundNumber}`);
        const proList = proR?.criteria ?? [];
        const conList = conR?.criteria ?? [];
        const seen = new Map<string, string>();
        for (const c of orderedCriteria) seen.set(c.key, c.name);
        for (const c of [...proList, ...conList]) {
          const k = critKey(c);
          if (!seen.has(k)) seen.set(k, c.name);
        }
        const rows = [...seen.entries()]
          .map(([key, name]) => ({
            key,
            name,
            pro: proList.find((c) => critKey(c) === key),
            con: conList.find((c) => critKey(c) === key),
          }))
          .filter((row) => row.pro || row.con);
        return {
          roundNumber,
          label,
          proWeighted: proR?.weightedScore,
          conWeighted: conR?.weightedScore,
          rows,
        };
      })
      .filter((r) => r.rows.length > 0);
  }, [judgeResult, review?.criteria]);
  // Only the judge assigned to this match reviews and finalizes it (never the owner). An answer without the field
  // (older BE) leaves it to the server.
  const canDecide = review?.assignedJudgeUserId === undefined || isAssignedTo(review?.assignedJudgeUserId, currentUser?.userId);
  const evalStatus = review?.evaluationStatus ?? null;
  const pending = Boolean(review) && !finalized && isPending(evalStatus);

  // AI still grading: ask every 5 s, and at once when the hub says this match changed
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(() => void load(true), REVIEW_POLL_MS);
    return () => clearInterval(t);
  }, [pending, load]);
  useMyMatchEvents({
    onStatusChanged: (e) => {
      if (Number(e.matchId) === Number(mid)) void load(true);
    },
  });

  const rubric = useMemo(() => groupRubrics(review?.roundRubrics ?? [], review?.criteria ?? []), [review]);
  const rounds = useMemo(() => (review ? scoringRounds(review) : []), [review]);

  if (loading && !review) {
    return (
      <div role="status" className={`${surface} mx-auto mt-(--s-6) flex max-w-6xl items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary`}>
        <RefreshCw size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
        Đang tải hồ sơ chấm...
      </div>
    );
  }

  if (!review) {
    return (
      <div className="mx-auto max-w-6xl space-y-(--s-4) pt-(--s-6)">
        <Link to={back.to} className="inline-flex items-center gap-1 text-(length:--text-callout) text-accent hover:underline">
          <ChevronLeft size={16} aria-hidden="true" /> {back.label}
        </Link>
        <div role="alert" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          {error || "Không tìm thấy trận."}
        </div>
      </div>
    );
  }

  const participants = review.participants ?? [];
  const criteria = review.criteria ?? [];
  const aiDone = evalStatus === "Completed";
  const aiFailed = isFailed(evalStatus);
  const effectiveMode: Mode = !canManualJudge && aiDone ? "ACCEPT" : mode;
  const manual = canManualJudge && effectiveMode !== "ACCEPT";
  const byside = (side: string) => participants.find((p) => sideOf(p.side) === side);
  const nameOf = (side: string) => {
    const p = byside(side);
    return p?.displayName || p?.teamName || side;
  };
  const suggestedSide = review.aiSuggestedWinnerSide ? sideOf(review.aiSuggestedWinnerSide) : null;
  const confidence =
    review.aiConfidenceScore != null ? Math.round(review.aiConfidenceScore <= 1 ? review.aiConfidenceScore * 100 : review.aiConfidenceScore) : null;
  const margin = Number.isFinite(Number(review.closeScoreMargin)) && review.closeScoreMargin != null ? Number(review.closeScoreMargin) : DEFAULT_CLOSE_SCORE_MARGIN;
  const closeText = tooCloseText(margin);
  const totals = gridTotals(scores, participants, criteria);
  const proTotal = totals.get(byside("PRO")?.matchParticipantId ?? -1) ?? 0;
  const conTotal = totals.get(byside("CON")?.matchParticipantId ?? -1) ?? 0;
  const roundCount = rounds.length > 0 ? rounds.length : 3;
  const weightSumPerRound =
    criteria.length > 0
      ? criteria.reduce((acc, c) => acc + (Number.isFinite(Number(c.weight)) ? Number(c.weight) : 1), 0)
      : 5;
  const maxWeightedTotal = Math.round(roundCount * weightSumPerRound * 5 * 100) / 100;
  // Only a complete grid is judged too close (an empty one is not "0 – 0")
  const gridComplete = rounds.length > 0 && buildFinalizeScores(rounds, participants, criteria, scores) !== null;
  const gridTooClose = gridComplete && isTooClose(proTotal, conTotal, margin);
  // "Đồng ý với AI" would be refused: its totals are too close
  const acceptBlocked = effectiveMode === "ACCEPT" && Boolean(review.acceptTooClose);
  const goOverride = () => {
    if (!canManualJudge) return;
    setSubmitError("");
    setMode("OVERRIDE");
  };

  const setCell = (k: string, patch: Partial<ScoreCell>) =>
    setScores((prev) => ({ ...prev, [k]: { score: prev[k]?.score ?? "", feedback: prev[k]?.feedback ?? "", ...patch } }));

  const submit = async () => {
    setSubmitError("");
    let body: FinalizeDecisionRequest;
    if (effectiveMode === "ACCEPT") {
      if (review.acceptTooClose) return setSubmitError(closeText);
      body = { decisionType: "ACCEPT" };
    } else {
      if (!canManualJudge) return setSubmitError("Tài khoản chưa được cấp quyền giám khảo nên không thể chấm lại hoặc chấm tay.");
      if (!reason.trim()) return setSubmitError("Vui lòng nhập lý do quyết định.");
      if (rounds.length === 0) return setSubmitError("Thiếu dữ liệu vòng đấu để chấm tay.");
      const built = buildFinalizeScores(rounds, participants, criteria, scores);
      if (!built) return setSubmitError("Chấm đủ mọi tiêu chí của mọi vòng cho cả hai bên, mỗi ô từ 1 đến 5.");
      if (gridTooClose) return setSubmitError(closeText);
      // No winner sent: the BE takes the higher total
      body = { decisionType: effectiveMode, decisionReason: reason.trim(), scores: built };
    }
    setSubmitting(true);
    try {
      await organizerApi.finalizeMatch(id, mid, body);
      navigate(back.to, { replace: true, state: { finalizedMatchId: Number(mid) } });
    } catch (err) {
      // Too close: nothing was saved; from ACCEPT a Tier-2 judge goes straight to scoring again
      if (isScoresTooCloseError(err) && effectiveMode === "ACCEPT" && canManualJudge) setMode("OVERRIDE");
      setSubmitError(finalizeError(err, margin));
    } finally {
      setSubmitting(false);
    }
  };

  const winner = participants.find((p) => p.isWinner);

  return (
    <div className="mx-auto max-w-7xl space-y-(--s-5) pb-(--s-8)">
      <section className="space-y-(--s-2) pt-(--s-4)">
        <Link to={back.to} className="inline-flex min-h-9 items-center gap-1 text-(length:--text-callout) text-accent hover:underline">
          <ChevronLeft size={16} aria-hidden="true" /> {back.label}
        </Link>
        <div className="flex flex-wrap items-center gap-(--s-3)">
          <h1 className="text-(length:--text-title) font-bold leading-(--leading-tight) tracking-(--tracking-display)">
            <span className="text-accent">{nameOf("PRO")}</span> <span className="text-label-tertiary">vs</span>{" "}
            <span className="text-ap-danger">{nameOf("CON")}</span>
          </h1>
          <MatchStatusBadge status={review.status ?? "Evaluating"} evaluationStatus={evalStatus} decisionType={review.decisionType} />
        </div>
      </section>

      {/* AI summary */}
      <section aria-labelledby="ai-title" className={`${surface} space-y-(--s-4) p-(--s-6)`}>
        <h2 id="ai-title" className="flex items-center gap-(--s-2) text-(length:--text-headline) font-semibold">
          <Sparkles size={18} className="text-accent" aria-hidden="true" /> Tóm tắt của AI
        </h2>
        {pending ? (
          <p role="status" data-testid="ai-pending" className="flex items-center gap-(--s-2) text-(length:--text-body) text-label-secondary">
            <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            AI đang chấm… Trang tự cập nhật khi có kết quả.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-(--s-3)" data-testid="ai-scores">
              {(["PRO", "CON"] as const).map((side) => {
                const score = side === "PRO" ? review.aiScorePro : review.aiScoreCon;
                const weightedScore = side === "PRO" ? review.acceptScorePro : review.acceptScoreCon;
                const suggested = suggestedSide === side;
                return (
                  <div
                    key={side}
                    className={`rounded-ap-lg p-(--s-4) transition-colors duration-(--t-base) ${suggested ? "bg-accent-soft ring-1 ring-accent/40" : "bg-canvas-secondary"}`}
                  >
                    <p className="text-(length:--text-caption) font-medium text-label-secondary">
                      <span className={side === "PRO" ? "text-accent" : "text-ap-danger"}>{side}</span> · {nameOf(side)}
                    </p>
                    <p className="text-(length:--text-title) font-semibold tabular-nums">
                      {score != null ? (
                        <>
                          {Number(score).toFixed(1)}
                          <span className="ml-1 text-(length:--text-callout) font-normal text-label-secondary">/10</span>
                        </>
                      ) : (
                        "—"
                      )}
                    </p>
                    <p className="text-(length:--text-caption) text-label-secondary">
                      Trung bình AI thang 10
                      {weightedScore != null ? (
                        <>
                          {" "}
                          · Tổng trọng số {roundCount} vòng:{" "}
                          <span className="font-semibold tabular-nums text-label">
                            {formatScore(weightedScore)}/{formatScore(maxWeightedTotal)}
                          </span>
                        </>
                      ) : null}
                    </p>
                    {suggested && (
                      <p className="mt-1 inline-flex items-center gap-1 text-(length:--text-caption) font-medium text-accent">
                        <Trophy size={13} aria-hidden="true" /> AI đề xuất {nameOf(side)} thắng
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
            {confidence != null && (
              <p className="text-(length:--text-callout) text-label-secondary">
                Độ tin cậy của AI: <span className="font-semibold tabular-nums text-label">{confidence}%</span>
              </p>
            )}
            {review.aiSummary && <p className="max-w-[68ch] text-(length:--text-body) leading-(--leading-body)">{review.aiSummary}</p>}
            {review.aiOverallFeedback && (
              <p className="max-w-[68ch] text-(length:--text-callout) leading-(--leading-body) text-label-secondary">{review.aiOverallFeedback}</p>
            )}
            {aiFailed && (
              <p role="alert" className="rounded-ap-md bg-ap-warning/15 p-(--s-3) text-(length:--text-callout)">
                AI chấm không thành công{review.evaluationError ? `: ${review.evaluationError}` : "."} Hãy chấm tay toàn bộ trận.
              </p>
            )}
          </>
        )}
      </section>

      <div className="grid grid-cols-1 gap-(--s-5) lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-(--s-5)">
          {/* AI rubric, per round */}
          {rubric.length > 0 && (
            <section aria-labelledby="rubric-title" className={`${surface} space-y-(--s-4) p-(--s-5)`}>
              <h2 id="rubric-title" className="text-(length:--text-headline) font-semibold">
                Điểm AI theo vòng
              </h2>
              {rubric.map((r) => (
                <div key={r.roundNumber} className="space-y-(--s-2)" data-testid={`rubric-round-${r.roundNumber}`}>
                  <h3 className="text-(length:--text-callout) font-semibold">
                    Vòng {r.roundNumber} · {r.label}
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-(length:--text-callout)">
                      <caption className="sr-only">
                        Điểm AI vòng {r.roundNumber} ({r.label})
                      </caption>
                      <thead>
                        <tr className="text-(length:--text-caption) text-label-secondary">
                          <th scope="col" className="py-1 pr-(--s-3) text-left font-medium">
                            Tiêu chí
                          </th>
                          <th scope="col" className="w-2/5 py-1 pr-(--s-3) text-left font-medium text-accent">
                            PRO · {nameOf("PRO")}
                          </th>
                          <th scope="col" className="w-2/5 py-1 text-left font-medium text-ap-danger">
                            CON · {nameOf("CON")}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {r.rows.map((row) => (
                          <tr key={row.criteriaId} data-testid="rubric-row" className="border-t border-separator align-top">
                            <th scope="row" className="py-(--s-2) pr-(--s-3) text-left font-normal">
                              {row.name}
                            </th>
                            <td className="py-(--s-2) pr-(--s-3)">
                              <AiScoreCell row={row.pro} label={`${row.name}, PRO`} />
                            </td>
                            <td className="py-(--s-2)">
                              <AiScoreCell row={row.con} label={`${row.name}, CON`} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Camera / voice recordings of each speech */}
          {review.debateSessionId ? (
            <MatchRecordings sessionId={review.debateSessionId} arguments={transcript?.arguments ?? []} playRequest={playRequest} />
          ) : null}

          {/* Reference Voice & Facial Delivery Analytics (PRO vs CON, separate from rubric score) */}
          {review.debateSessionId ? (
            <div className="space-y-3" data-testid="judge-delivery-reference">
              {(proDelivery || conDelivery) && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDeliverySideTab("PRO")}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                      deliverySideTab === "PRO"
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    Ủng hộ (PRO){proDelivery ? ` · ${proDelivery.overallDemeanorScore}/100` : ""}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliverySideTab("CON")}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                      deliverySideTab === "CON"
                        ? "bg-rose-600 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    Phản đối (CON){conDelivery ? ` · ${conDelivery.overallDemeanorScore}/100` : ""}
                  </button>
                </div>
              )}
              <DeliveryEvaluationPanel
                compact
                title={
                  proDelivery || conDelivery
                    ? `Đánh giá giọng nói & Phong thái — ${deliverySideTab === "PRO" ? "Đội Ủng hộ (PRO)" : "Đội Phản đối (CON)"}`
                    : "Đánh giá giọng nói & Phong thái (Tham khảo)"
                }
                emptyMessage={
                  proDelivery || conDelivery
                    ? `Đội ${deliverySideTab === "PRO" ? "Ủng hộ (PRO)" : "Phản đối (CON)"} chưa có dữ liệu ghi âm giọng nói hoặc camera.`
                    : "Trận đấu này chưa có dữ liệu ghi âm giọng nói hoặc camera."
                }
                summary={deliverySideTab === "PRO" ? proDelivery : conDelivery}
              />
            </div>
          ) : null}

          {/* Camera Integrity Monitoring Alerts (PRO vs CON, alert-only view without review actions) */}
          {review.debateSessionId ? (() => {
            const proIntegrity = buildSideIntegritySummary(integritySummary, "PRO", byside("PRO")?.userId);
            const conIntegrity = buildSideIntegritySummary(integritySummary, "CON", byside("CON")?.userId);
            const activeIntegrity = integritySideTab === "PRO" ? proIntegrity : conIntegrity;
            return (
              <div className="space-y-3" data-testid="judge-integrity-section">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIntegritySideTab("PRO")}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                      integritySideTab === "PRO"
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    Ủng hộ (PRO){proIntegrity ? ` · ${proIntegrity.events.length} cảnh báo` : ""}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIntegritySideTab("CON")}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                      integritySideTab === "CON"
                        ? "bg-rose-600 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    Phản đối (CON){conIntegrity ? ` · ${conIntegrity.events.length} cảnh báo` : ""}
                  </button>
                </div>
                <IntegritySummaryCard summary={activeIntegrity} loading={integrityLoading} hideReviewStatus />
              </div>
            );
          })() : null}

          {/* Decision */}
          <section aria-labelledby="decision-title" className={`${surface} space-y-(--s-4) p-(--s-5)`}>
            <h2 id="decision-title" className="text-(length:--text-headline) font-semibold">
              {finalized ? "Kết quả đã chốt" : "Chốt kết quả"}
            </h2>

            {finalized ? (
              <div className="space-y-(--s-3)" data-testid="finalized">
                <p className="flex items-center gap-(--s-2) text-(length:--text-callout)">
                  <CheckCircle2 size={16} className="text-ap-success" aria-hidden="true" />
                  {DECISION_LABEL[String(review.decisionType ?? "")] ?? review.decisionType ?? "Đã chốt"}
                </p>
                {review.decisionReason && <p className="text-(length:--text-callout) leading-(--leading-body) text-label-secondary">Lý do: {review.decisionReason}</p>}
                <div className="grid grid-cols-2 gap-(--s-3)">
                  {(["PRO", "CON"] as const).map((side) => {
                    const p = byside(side);
                    const aiSideScore10 = side === "PRO" ? review.aiScorePro : review.aiScoreCon;
                    const normalized10 =
                      p?.finalScore != null && maxWeightedTotal > 0
                        ? Math.round((Number(p.finalScore) / maxWeightedTotal) * 10 * 10) / 10
                        : null;
                    return (
                      <div key={side} className={`rounded-ap-lg p-(--s-4) ${p?.isWinner ? "bg-accent-soft ring-1 ring-accent/40" : "bg-canvas-secondary"}`}>
                        <p className="text-(length:--text-caption) font-medium text-label-secondary">
                          {side} · {nameOf(side)}
                        </p>
                        <p className="text-(length:--text-title) font-semibold tabular-nums">
                          {p?.finalScore != null ? (
                            <>
                              {Number(p.finalScore).toFixed(1)}
                              <span className="ml-1 text-(length:--text-callout) font-normal text-label-secondary">/{formatScore(maxWeightedTotal)}</span>
                            </>
                          ) : (
                            "—"
                          )}
                        </p>
                        <p className="text-(length:--text-caption) text-label-secondary">
                          Tổng điểm trọng số {roundCount} vòng
                          {String(review.decisionType ?? "") === "ACCEPT" && aiSideScore10 != null ? (
                            <>
                              {" "}
                              · Thang 10 AI: <span className="font-semibold tabular-nums text-label">{Number(aiSideScore10).toFixed(1)}/10</span>
                            </>
                          ) : normalized10 != null ? (
                            <>
                              {" "}
                              · Quy đổi thang 10: <span className="font-semibold tabular-nums text-label">~{normalized10.toFixed(1)}/10</span>
                            </>
                          ) : null}
                        </p>
                        {p?.isWinner && (
                          <p className="mt-1 inline-flex items-center gap-1 text-(length:--text-caption) font-medium text-accent">
                            <Trophy size={13} aria-hidden="true" /> Thắng
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
                {winner && <p className="sr-only">Người thắng: {winner.displayName || winner.teamName}</p>}

                {isJudgeScored && judgeResultLoading && (
                  <p role="status" className="flex items-center gap-(--s-2) pt-(--s-2) text-(length:--text-caption) text-label-secondary">
                    <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    Đang tải bảng điểm chi tiết giám khảo...
                  </p>
                )}

                {isJudgeScored && judgeRounds.length > 0 && (
                  <div className="space-y-(--s-4) border-t border-separator pt-(--s-4)" data-testid="judge-rubric-scores">
                    <h3 className="text-(length:--text-callout) font-semibold text-label">
                      {decisionUpper === "OVERRIDE" ? "Điểm giám khảo chấm lại theo vòng" : "Điểm giám khảo chấm theo vòng"}
                    </h3>
                    {judgeRounds.map((r) => (
                      <div key={r.roundNumber} className="space-y-(--s-2)" data-testid={`judge-rubric-round-${r.roundNumber}`}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h4 className="text-(length:--text-callout) font-semibold">
                            Vòng {r.roundNumber} · {r.label}
                          </h4>
                          {(r.proWeighted != null || r.conWeighted != null) && (
                            <span className="text-(length:--text-caption) tabular-nums text-label-secondary">
                              PRO <strong className="text-accent">{r.proWeighted != null ? formatScore(r.proWeighted) : "—"}</strong> · CON{" "}
                              <strong className="text-ap-danger">{r.conWeighted != null ? formatScore(r.conWeighted) : "—"}</strong>
                            </span>
                          )}
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-(length:--text-callout)">
                            <caption className="sr-only">
                              Điểm giám khảo vòng {r.roundNumber} ({r.label})
                            </caption>
                            <thead>
                              <tr className="text-(length:--text-caption) text-label-secondary">
                                <th scope="col" className="py-1 pr-(--s-3) text-left font-medium">
                                  Tiêu chí
                                </th>
                                <th scope="col" className="w-2/5 py-1 pr-(--s-3) text-left font-medium text-accent">
                                  PRO · {nameOf("PRO")}
                                </th>
                                <th scope="col" className="w-2/5 py-1 text-left font-medium text-ap-danger">
                                  CON · {nameOf("CON")}
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {r.rows.map((row) => (
                                <tr key={row.key} data-testid="judge-rubric-row" className="border-t border-separator align-top">
                                  <th scope="row" className="py-(--s-2) pr-(--s-3) text-left font-normal">
                                    {row.name}
                                  </th>
                                  <td className="py-(--s-2) pr-(--s-3)">
                                    <JudgeScoreCell item={row.pro} label={`Giám khảo, ${row.name}, PRO`} />
                                  </td>
                                  <td className="py-(--s-2)">
                                    <JudgeScoreCell item={row.con} label={`Giám khảo, ${row.name}, CON`} />
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : !canDecide ? (
              <p
                data-testid="not-assigned-judge"
                className="flex items-start gap-(--s-2) rounded-ap-md bg-ap-warning/15 p-(--s-3) text-(length:--text-callout) leading-(--leading-body) text-label"
              >
                <AlertTriangle size={16} className="mt-0.5 shrink-0 text-ap-warning" aria-hidden="true" />
                {review.assignedJudgeUserId == null
                  ? NO_JUDGE_LABEL
                  : "Chỉ giám khảo được phân công cho trận này mới được chấm và chốt kết quả."}
              </p>
            ) : pending ? (
              <p className="flex items-center gap-(--s-2) rounded-ap-md bg-canvas-secondary p-(--s-3) text-(length:--text-callout) text-label-secondary">
                <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                Chờ AI chấm xong để chốt.
              </p>
            ) : !aiDone && !aiFailed ? (
              <div data-testid="no-ai" className="flex items-center justify-between gap-(--s-3) rounded-ap-md bg-canvas-secondary p-(--s-3) text-(length:--text-callout)">
                <span className="text-label-secondary">Chưa có kết quả chấm của AI cho trận này.</span>
                <button type="button" onClick={() => void load()} className="min-h-9 cursor-pointer font-medium text-accent hover:underline">
                  Tải lại
                </button>
              </div>
            ) : (
              <>
                {aiDone && canManualJudge && (
                  <div role="radiogroup" aria-label="Cách chốt" className="inline-flex gap-1 rounded-ap-pill bg-canvas-secondary p-1">
                    {(
                      [
                        ["ACCEPT", "Đồng ý với AI"],
                        ["OVERRIDE", "Chấm lại"],
                      ] as const
                    ).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        role="radio"
                        aria-checked={effectiveMode === m}
                        onClick={() => setMode(m)}
                        className={`min-h-10 cursor-pointer rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                          effectiveMode === m ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}

                {aiDone && !canManualJudge && (
                  <div
                    data-testid="tier2-judging-notice"
                    className="rounded-ap-md bg-canvas-secondary p-(--s-3) text-(length:--text-callout) text-label-secondary"
                  >
                    Tài khoản chưa được xác minh nên chỉ có thể chọn{" "}
                    <strong className="text-label">Đồng ý với AI</strong>.{" "}
                    <Link to="/organizer/verification" className="font-medium text-accent hover:underline">
                      Xác minh hồ sơ
                    </Link>
                  </div>
                )}

                {aiFailed && !canManualJudge && (
                  <div
                    role="alert"
                    data-testid="tier2-manual-blocked"
                    className="rounded-ap-md bg-ap-warning/15 p-(--s-4) text-(length:--text-callout) text-label"
                  >
                    AI chấm không thành công và tài khoản của bạn chưa được cấp quyền chấm tay trận này. Vui lòng phân công giám khảo cho trận đấu.
                  </div>
                )}

                {acceptBlocked && (
                  <div
                    role="alert"
                    data-testid="accept-too-close"
                    className="flex flex-col gap-(--s-3) rounded-ap-md bg-ap-warning/15 p-(--s-4) text-(length:--text-callout) sm:flex-row sm:items-center"
                  >
                    <AlertTriangle size={18} className="shrink-0 text-ap-warning" aria-hidden="true" />
                    <p className="min-w-0 flex-1 leading-(--leading-body)">
                      Kết quả AI: <span className="font-semibold tabular-nums text-accent">PRO {formatScore(review.acceptScorePro)}</span> –{" "}
                      <span className="font-semibold tabular-nums text-ap-danger">CON {formatScore(review.acceptScoreCon)}</span>.{" "}
                      {canManualJudge ? (
                        closeText
                      ) : (
                        <>
                          Hai bên chênh nhau không quá {margin.toLocaleString("vi-VN")} điểm nên không thể chốt tự động theo AI. Vui lòng mời & phân công <strong>Giám khảo</strong> chấm phân định trận này.
                        </>
                      )}
                    </p>
                    {canManualJudge ? (
                      <button
                        type="button"
                        onClick={goOverride}
                        className="inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-ap-pill bg-elevated px-(--s-5) text-(length:--text-callout) font-medium text-label shadow-ap-sm transition-[background-color,color,transform] duration-(--t-fast) ease-ap hover:text-accent active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
                      >
                        Chấm lại
                      </button>
                    ) : (
                      <div className="flex w-full flex-col gap-(--s-2) sm:w-auto sm:items-end">
                        {invitedJudges.length > 0 && (
                          <select
                            aria-label="Chọn Giám khảo đã mời"
                            defaultValue=""
                            disabled={assigningJudge}
                            onChange={(e) => {
                              if (e.target.value) void assignTier2Judge(Number(e.target.value));
                            }}
                            className="h-10 min-w-[220px] cursor-pointer rounded-ap-pill bg-elevated px-(--s-4) text-(length:--text-caption) font-medium text-label shadow-ap-sm outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
                          >
                            <option value="">— Phân công Giám khảo —</option>
                            {invitedJudges.map((j) => (
                              <option key={j.userId} value={j.userId}>
                                {j.fullName}
                              </option>
                            ))}
                          </select>
                        )}
                        {judgeAssignNotice && (
                          <p role="status" className="text-(length:--text-caption) font-medium text-accent">
                            {judgeAssignNotice}
                          </p>
                        )}
                        <div className="flex shrink-0 flex-wrap items-center gap-(--s-2)">
                          <Link
                            to={`/organizer/competitions/${id}?tab=judges`}
                            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-ap-pill bg-elevated px-(--s-4) text-(length:--text-callout) font-medium text-accent shadow-ap-sm hover:bg-canvas-secondary"
                          >
                            Mời Giám khảo
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {manual && (
                  <div className="space-y-(--s-4)">
                    {rounds.length === 0 && (
                      <p role="alert" className="rounded-ap-md bg-ap-warning/15 p-(--s-3) text-(length:--text-callout)">
                        Hồ sơ chưa có danh sách vòng đấu nên chưa thể chấm tay. Tải lại trang hoặc liên hệ quản trị.
                      </p>
                    )}
                    {rounds.map((r) => (
                      <fieldset key={r.roundId} className="space-y-(--s-2)">
                        <legend className="text-(length:--text-callout) font-semibold">
                          Vòng {r.roundNumber} · {r.label}
                        </legend>
                        <div className="overflow-x-auto">
                          <table className="w-full text-(length:--text-caption)">
                            <thead>
                              <tr className="text-label-secondary">
                                <th className="py-1 text-left font-medium">Tiêu chí</th>
                                {participants.map((p) => (
                                  <th key={p.matchParticipantId} className={`py-1 text-left font-medium ${sideOf(p.side) === "PRO" ? "text-accent" : "text-ap-danger"}`}>
                                    {sideOf(p.side)}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {criteria.map((c) => (
                                <tr key={c.criteriaId} className="border-t border-separator align-top">
                                  <td className="py-(--s-2) pr-2 text-(length:--text-callout)">{c.name}</td>
                                  {participants.map((p) => {
                                    const k = scoreKey(r.roundId, p.matchParticipantId, c.criteriaId);
                                    return (
                                      <td key={p.matchParticipantId} className="space-y-1 py-(--s-2) pr-2">
                                        <select
                                          aria-label={`Vòng ${r.roundNumber}, ${c.name}, ${sideOf(p.side)}`}
                                          value={scores[k]?.score ?? ""}
                                          onChange={(e) => setCell(k, { score: e.target.value })}
                                          className="h-10 w-20 cursor-pointer rounded-ap-sm bg-canvas-secondary px-(--s-2) text-(length:--text-callout) outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
                                        >
                                          <option value="">–</option>
                                          {[1, 2, 3, 4, 5].map((n) => (
                                            <option key={n} value={n}>
                                              {n}
                                            </option>
                                          ))}
                                        </select>
                                        <input
                                          aria-label={`Nhận xét vòng ${r.roundNumber}, ${c.name}, ${sideOf(p.side)}`}
                                          placeholder="Nhận xét"
                                          value={scores[k]?.feedback ?? ""}
                                          onChange={(e) => setCell(k, { feedback: e.target.value })}
                                          className="h-9 w-full min-w-28 rounded-ap-sm bg-canvas-secondary px-(--s-2) text-(length:--text-caption) outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
                                        />
                                      </td>
                                    );
                                  })}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </fieldset>
                    ))}

                    <p
                      data-testid="grid-totals"
                      data-too-close={gridTooClose || undefined}
                      aria-live="polite"
                      className={`flex flex-wrap items-center gap-x-(--s-4) gap-y-1 rounded-ap-md p-(--s-3) text-(length:--text-callout) tabular-nums transition-colors duration-(--t-base) ease-ap motion-reduce:transition-none ${
                        gridTooClose ? "bg-ap-warning/15 ring-1 ring-ap-warning/50" : "bg-canvas-secondary"
                      }`}
                    >
                      <span className="inline-flex items-center gap-(--s-2)">
                        {gridTooClose && <AlertTriangle size={16} className="shrink-0 text-ap-warning" aria-hidden="true" />}
                        Tổng (có trọng số): <span className="font-semibold text-accent">PRO {formatScore(proTotal)}</span> –{" "}
                        <span className="font-semibold text-ap-danger">CON {formatScore(conTotal)}</span>
                      </span>
                      <span className={gridTooClose ? "font-medium text-label" : "text-label-secondary"}>{gridTooClose ? closeText : "Bên tổng cao hơn sẽ thắng"}</span>
                    </p>

                    <div className="space-y-(--s-2)">
                      <label htmlFor="decision-reason" className="text-(length:--text-callout) font-medium">
                        Lý do quyết định <span className="text-ap-danger">*</span>
                      </label>
                      <textarea
                        id="decision-reason"
                        rows={3}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        className="w-full resize-none rounded-ap-md border border-transparent bg-canvas-secondary p-(--s-3) text-(length:--text-callout) outline-none focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/25"
                      />
                    </div>
                  </div>
                )}

                {submitError && (
                  <div role="alert" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
                    <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
                    {submitError}
                  </div>
                )}

                {!(aiFailed && !canManualJudge) && (
                  <button type="button" onClick={() => void submit()} disabled={submitting || acceptBlocked} className={`${primaryBtn} w-full sm:w-auto`}>
                    {submitting && <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                    {effectiveMode === "ACCEPT" ? "Chốt theo kết quả AI" : "Chốt kết quả"}
                  </button>
                )}
              </>
            )}
          </section>
        </div>

        {/* Transcript */}
        <aside aria-labelledby="transcript-title" className={`${surface} flex max-h-[80vh] flex-col overflow-hidden lg:sticky lg:top-20`}>
          <h2 id="transcript-title" className="border-b border-separator px-(--s-5) py-(--s-3) text-(length:--text-headline) font-semibold">
            Biên bản tranh biện
          </h2>
          <div className="flex-1 space-y-(--s-3) overflow-y-auto p-(--s-5)">
            {!review.debateSessionId ? (
              <p className="text-label-secondary">Trận này chưa có phiên tranh biện.</p>
            ) : !transcript ? (
              <p className="text-label-secondary">Đang tải biên bản...</p>
            ) : transcript.arguments.length === 0 ? (
              <p className="text-label-secondary">Chưa có lượt nói nào.</p>
            ) : (
              transcript.arguments.map((a) => (
                <article key={a.argumentId}>
                  <button
                    type="button"
                    onClick={() => setPlayRequest((p) => ({ argumentId: a.argumentId, nonce: (p?.nonce ?? 0) + 1 }))}
                    aria-label={`Lượt của ${a.speakerName}: xem bản ghi`}
                    data-testid={`transcript-arg-${a.argumentId}`}
                    className={`block w-full cursor-pointer space-y-1 rounded-ap-md p-(--s-2) text-left transition-colors duration-(--t-fast) hover:bg-canvas-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                      playRequest?.argumentId === a.argumentId ? "bg-accent-soft" : ""
                    }`}
                  >
                    <span className="block text-(length:--text-caption) font-medium">
                      <span className={sideOf(a.side) === "PRO" ? "text-accent" : "text-ap-danger"}>{sideOf(a.side)}</span>{" "}
                      <span className="text-label-secondary">· {a.speakerName}</span>
                    </span>
                    <span className="block whitespace-pre-line text-(length:--text-callout) leading-(--leading-body)">{a.content}</span>
                  </button>
                </article>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};

export default MatchReview;
