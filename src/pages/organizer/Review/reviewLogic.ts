import type { FinalizeScore, MatchReviewDossier, ReviewCriterion, ReviewParticipant, RoundRubricRow } from "../../../types";

export const STAGE_LABEL: Record<string, string> = { opening: "Mở đầu", rebuttal: "Phản biện", closing: "Kết luận" };

export const stageLabel = (stage: string | null | undefined, roundNumber: number) =>
  STAGE_LABEL[String(stage ?? "").toLowerCase()] ?? `Vòng ${roundNumber}`;

export const sideOf = (side: unknown): "PRO" | "CON" | string => {
  const s = String(side ?? "").toUpperCase();
  return s === "1" || s === "PRO" ? "PRO" : s === "2" || s === "CON" ? "CON" : String(side ?? "");
};

export interface RubricCriterionRow {
  criteriaId: number;
  name: string;
  pro?: RoundRubricRow;
  con?: RoundRubricRow;
}

export interface RubricRound {
  roundId: number;
  roundNumber: number;
  stage: string;
  label: string;
  rows: RubricCriterionRow[];
}

/**
 * The flat roundRubrics, grouped: one table per round (by roundNumber), one row per criterion, PRO | CON.
 * Criteria follow the order of `criteria` (then first appearance).
 */
export const groupRubrics = (rows: RoundRubricRow[], criteria: ReviewCriterion[] = []): RubricRound[] => {
  const order = new Map(criteria.map((c, i) => [c.criteriaId, i]));
  const rounds = new Map<number, RubricRound>();
  rows.forEach((r) => {
    let round = rounds.get(r.roundNumber);
    if (!round) {
      round = { roundId: r.roundId, roundNumber: r.roundNumber, stage: r.stage, label: stageLabel(r.stage, r.roundNumber), rows: [] };
      rounds.set(r.roundNumber, round);
    }
    let row = round.rows.find((x) => x.criteriaId === r.criteriaId);
    if (!row) {
      row = { criteriaId: r.criteriaId, name: r.criteriaName || criteria.find((c) => c.criteriaId === r.criteriaId)?.name || `#${r.criteriaId}` };
      round.rows.push(row);
    }
    if (sideOf(r.side) === "PRO") row.pro = r;
    else row.con = r;
  });
  const rank = (id: number) => order.get(id) ?? Number.MAX_SAFE_INTEGER;
  return [...rounds.values()]
    .sort((a, b) => a.roundNumber - b.roundNumber)
    .map((r) => ({ ...r, rows: [...r.rows].sort((a, b) => rank(a.criteriaId) - rank(b.criteriaId)) }));
};

export const scoreKey = (roundId: number, matchParticipantId: number, criteriaId: number) => `${roundId}-${matchParticipantId}-${criteriaId}`;

export interface ScoreCell {
  score: string;
  feedback: string;
}

export const clampScore = (aiScore: number) => Math.min(5, Math.max(1, Math.round(aiScore)));

/** The judge's grid, prefilled from the AI rubric. */
export const prefillScores = (rows: RoundRubricRow[]): Record<string, ScoreCell> => {
  const out: Record<string, ScoreCell> = {};
  for (const r of rows) {
    const v = Number(r.aiScore);
    out[scoreKey(r.roundId, r.matchParticipantId, r.criteriaId)] = {
      score: Number.isFinite(v) ? String(clampScore(v)) : "",
      feedback: r.aiFeedback ?? "",
    };
  }
  return out;
};

/** The rounds the judge scores: from the rubric, or (AI failed: no rubric) from the dossier's own round list. */
export const scoringRounds = (review: MatchReviewDossier): { roundId: number; roundNumber: number; label: string }[] => {
  const grouped = groupRubrics(review.roundRubrics ?? [], review.criteria);
  if (grouped.length) return grouped.map((r) => ({ roundId: r.roundId, roundNumber: r.roundNumber, label: r.label }));
  const extra = (review as unknown as { rounds?: { roundId: number; roundNumber?: number; stage?: string }[] }).rounds ?? [];
  return [...extra]
    .sort((a, b) => (a.roundNumber ?? 0) - (b.roundNumber ?? 0))
    .map((r, i) => ({ roundId: r.roundId, roundNumber: r.roundNumber ?? i + 1, label: stageLabel(r.stage, r.roundNumber ?? i + 1) }));
};

/** Every round × side × criterion (e.g. 3 × 2 × 5 = 30), each 1–5; null with the first gap. */
export const buildFinalizeScores = (
  rounds: { roundId: number }[],
  participants: ReviewParticipant[],
  criteria: ReviewCriterion[],
  cells: Record<string, ScoreCell>
): FinalizeScore[] | null => {
  const out: FinalizeScore[] = [];
  for (const r of rounds)
    for (const p of participants)
      for (const c of criteria) {
        const cell = cells[scoreKey(r.roundId, p.matchParticipantId, c.criteriaId)];
        const v = Number(cell?.score);
        if (!Number.isInteger(v) || v < 1 || v > 5) return null;
        out.push({ roundId: r.roundId, matchParticipantId: p.matchParticipantId, criteriaId: c.criteriaId, score: v, feedback: cell?.feedback?.trim() ?? "" });
      }
  return out;
};

/** Totals this close (equal included) cannot be finalized, when the dossier does not say otherwise. */
export const DEFAULT_CLOSE_SCORE_MARGIN = 0.5;

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** "0,5", "7,25": Vietnamese decimals, at most 2 digits. */
export const formatScore = (n: number | null | undefined) =>
  n == null || !Number.isFinite(Number(n)) ? "—" : Number(n).toLocaleString("vi-VN", { maximumFractionDigits: 2 });

/** The text for totals too close to finalize (client check and the BE's SCORES_TOO_CLOSE). */
export const tooCloseText = (margin: number = DEFAULT_CLOSE_SCORE_MARGIN) =>
  `Hai bên chênh nhau không quá ${formatScore(margin)} điểm — vui lòng chấm lại để có chênh lệch lớn hơn.`;

/** |pro − con| ≤ margin (both already rounded to 2 digits; the epsilon only absorbs float noise). */
export const isTooClose = (pro: number, con: number, margin: number = DEFAULT_CLOSE_SCORE_MARGIN) =>
  Math.abs(pro - con) <= margin + 1e-9;

/** The finalize error for totals too close: by code first, the old message match as a fallback. */
export const isScoresTooCloseError = (err: unknown) => {
  const e = (err ?? {}) as { status?: number; statusCode?: number; message?: string; errors?: unknown; code?: string; data?: { errors?: unknown; code?: string } | null };
  if (e.data?.errors === "SCORES_TOO_CLOSE" || e.errors === "SCORES_TOO_CLOSE" || e.code === "SCORES_TOO_CLOSE" || e.data?.code === "SCORES_TOO_CLOSE") return true;
  // Another error code: never this one, whatever the message says
  const otherCode = [e.data?.errors, e.errors, e.code, e.data?.code].some((v) => typeof v === "string" && v.trim() !== "");
  const status = e.status || e.statusCode;
  return !otherCode && status === 400 && Boolean(e.message) && /tie|tied|draw|equal|hòa|bằng điểm/i.test(String(e.message));
};

/**
 * Totals of the judge's grid per participant, computed like the BE: Σ(score × criterion.weight), rounded to 2 digits.
 * A criterion missing from `criteria` counts with weight 1.
 */
export const gridTotals = (cells: Record<string, ScoreCell>, participants: ReviewParticipant[], criteria: ReviewCriterion[] = []) => {
  const weights = new Map(criteria.map((c) => [c.criteriaId, Number.isFinite(Number(c.weight)) ? Number(c.weight) : 1]));
  const totals = new Map<number, number>(participants.map((p) => [p.matchParticipantId, 0]));
  for (const [k, cell] of Object.entries(cells)) {
    const [, mpPart, criteriaPart] = k.split("-");
    const mp = Number(mpPart);
    const v = Number(cell.score);
    if (!totals.has(mp) || cell.score === "" || !Number.isFinite(v)) continue;
    totals.set(mp, (totals.get(mp) ?? 0) + v * (weights.get(Number(criteriaPart)) ?? 1));
  }
  for (const [mp, t] of totals) totals.set(mp, round2(t));
  return totals;
};

export const DECISION_LABEL: Record<string, string> = {
  ACCEPT: "Đồng ý với AI",
  OVERRIDE: "Giám khảo chấm lại",
  MANUAL_FINALIZE: "Chấm tay",
  FORFEIT: "Xử thua do vắng mặt",
};
