import type { ArgumentDetailDto, DeliveryAnalytics } from "../types";
import { isSameUserId } from "./debateSpeaker";

export interface DeliveryTurnSummary {
  argumentId: number;
  stageLabel: string;
  speakerName?: string;
  wpm: number;
  paceScore: number;
  paceEvaluation: string;
  fluencyScore: number;
  fillerCount: number;
  composureScore: number;
  eyeContactRate: number;
  dominantEmotion: string;
  overallDemeanorScore: number;
}

export interface SessionDeliverySummary {
  overallDemeanorScore: number;
  avgWpm: number;
  avgPaceScore: number;
  paceEvaluation: string;
  avgFluency: number;
  totalFillers: number;
  avgComposure: number;
  avgEyeContact: number;
  dominantEmotion: string;
  turns: DeliveryTurnSummary[];
}

function stageLabelOf(stage: ArgumentDetailDto["stage"]): string {
  const raw = String(stage ?? "").toLowerCase();
  if (raw === "1" || raw === "opening") return "Mở đầu";
  if (raw === "2" || raw === "rebuttal") return "Phản biện";
  if (raw === "3" || raw === "closing") return "Kết luận";
  return "Lượt nói";
}

function readNum(primary: number | undefined, fallback: number | undefined, defaultVal = 0): number {
  const val = primary ?? fallback;
  return typeof val === "number" && Number.isFinite(val) ? val : defaultVal;
}

function derivePaceScore(wpm: number): number {
  if (wpm <= 0) return 0;
  if (wpm >= 110 && wpm <= 170) return 100;
  if ((wpm >= 80 && wpm < 110) || (wpm > 170 && wpm <= 200)) return 80;
  return 50;
}

function normalizeTurn(arg: ArgumentDetailDto, da: DeliveryAnalytics): DeliveryTurnSummary {
  const wpm = Math.round(readNum(da.wpm, undefined, 0));
  const rawPaceScore = da.paceScore ?? da.pace_score;
  const paceScore =
    typeof rawPaceScore === "number" && Number.isFinite(rawPaceScore)
      ? Math.round(rawPaceScore)
      : derivePaceScore(wpm);
  return {
    argumentId: arg.argumentId,
    stageLabel: stageLabelOf(arg.stage),
    speakerName: arg.speakerName || undefined,
    wpm,
    paceScore,
    paceEvaluation: (da.paceEvaluation ?? da.pace_evaluation ?? "").trim(),
    fluencyScore: Math.round(readNum(da.fluencyScore, da.fluency_score, 0)),
    fillerCount: Math.round(readNum(da.fillerCount, da.filler_count, 0)),
    composureScore: Math.round(readNum(da.composureScore, da.composure_score, 0)),
    eyeContactRate: Math.round(readNum(da.eyeContactRate, da.eye_contact_rate, 0)),
    dominantEmotion: (da.dominantEmotion ?? da.dominant_emotion ?? "neutral").trim() || "neutral",
    overallDemeanorScore: Math.round(readNum(da.overallDemeanorScore, da.overall_demeanor_score, 0)),
  };
}

function mostFrequent(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) {
    if (!v || v === "none") continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  let best = "neutral";
  let max = 0;
  for (const [k, c] of counts.entries()) {
    if (c > max) {
      best = k;
      max = c;
    }
  }
  return best;
}

function aggregateTurns(turns: DeliveryTurnSummary[]): SessionDeliverySummary | null {
  if (turns.length === 0) return null;

  const n = turns.length;
  const avg = (getter: (t: DeliveryTurnSummary) => number) =>
    Math.round(turns.reduce((sum, t) => sum + getter(t), 0) / n);

  const totalFillers = turns.reduce((sum, t) => sum + t.fillerCount, 0);
  const paces = turns.map((t) => t.paceEvaluation).filter(Boolean);

  return {
    overallDemeanorScore: avg((t) => t.overallDemeanorScore),
    avgWpm: avg((t) => t.wpm),
    avgPaceScore: avg((t) => t.paceScore),
    paceEvaluation: paces[paces.length - 1] ?? "",
    avgFluency: avg((t) => t.fluencyScore),
    totalFillers,
    avgComposure: avg((t) => t.composureScore),
    avgEyeContact: avg((t) => t.eyeContactRate),
    dominantEmotion: mostFrequent(turns.map((t) => t.dominantEmotion)),
    turns,
  };
}

/**
 * Aggregates voice & facial delivery analytics across the learner's recorded turns in a session.
 * Returns null if no turn has deliveryAnalytics (e.g. text-only debate).
 */
export function buildSessionDeliverySummary(
  args: ArgumentDetailDto[] | undefined,
  userId: number | string | null
): SessionDeliverySummary | null {
  if (!args || args.length === 0) return null;

  const learnerTurns = args
    .filter((a) => !a.isAI && a.deliveryAnalytics != null && (userId == null || isSameUserId(a.userId, userId)))
    .map((a) => normalizeTurn(a, a.deliveryAnalytics!));

  return aggregateTurns(learnerTurns);
}

/**
 * Aggregates voice & facial delivery analytics for a specific side ("PRO" or "CON")
 * so Judges can inspect both teams' speaking delivery on the Match Review screen.
 */
/** Backend may serialize DebateSide as a number (1 = PRO, 2 = CON) or as a string. */
function normalizeSide(side: unknown): string {
  const s = String(side ?? "").trim().toUpperCase();
  if (s === "1" || s === "PRO") return "PRO";
  if (s === "2" || s === "CON") return "CON";
  return s;
}

export function buildSideDeliverySummary(
  args: ArgumentDetailDto[] | undefined,
  side: "PRO" | "CON"
): SessionDeliverySummary | null {
  if (!args || args.length === 0) return null;
  const target = side.toUpperCase();
  const sideTurns = args
    .filter((a) => !a.isAI && a.deliveryAnalytics != null && normalizeSide(a.side) === target)
    .map((a) => normalizeTurn(a, a.deliveryAnalytics!));

  return aggregateTurns(sideTurns);
}

