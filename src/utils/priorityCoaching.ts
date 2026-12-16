/**
 * "Giải thích chi tiết tiêu chí ưu tiên": when the learner chose a scoring preset (logic / evidence / persuasion), the
 * coaching (AI Hint `hint`, or `priorityCoaching` of the learner's side on the result) names the criterion in
 * `priority_criterion`, and its first `focus_criteria` entry carries `priority_detail`. Keys stay snake_case.
 * Anything missing (balanced preset, an older judgement) reads as "nothing to show".
 */

import { criterionLabel } from "./debateScoring";

export type PriorityCriterionKey = "Logic" | "Evidence" | "Persuasiveness";

export interface PriorityDetail {
  where_to_fix: string;
  drill: string;
  checklist: string[];
}

export interface CoachingCriterionView {
  name: string;
  diagnosis: string;
  methods: string[];
  application: string;
}

export interface PriorityFocus {
  criterion: PriorityCriterionKey;
  /** From CRITERION_LABELS: "Lập luận" / "Dẫn chứng" / "Tính thuyết phục". */
  label: string;
  focus: CoachingCriterionView;
  detail: PriorityDetail;
  /** The other `focus_criteria` entries (no priority detail). */
  others: CoachingCriterionView[];
}

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const textList = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(text).filter((s) => s.length > 0) : [];

function toCriterion(raw: unknown): CoachingCriterionView | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  const view = {
    name: text(c.name),
    diagnosis: text(c.diagnosis),
    methods: textList(c.methods),
    application: text(c.application),
  };
  return view.name || view.diagnosis || view.methods.length > 0 || view.application ? view : null;
}

function toPriorityDetail(raw: unknown): PriorityDetail | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  const detail = { where_to_fix: text(d.where_to_fix), drill: text(d.drill), checklist: textList(d.checklist) };
  return detail.where_to_fix || detail.drill || detail.checklist.length > 0 ? detail : null;
}

/** The priority criterion of a coaching result, or null when there is none to explain. */
export function extractPriorityFocus(coaching: unknown): PriorityFocus | null {
  if (!coaching || typeof coaching !== "object") return null;
  const c = coaching as Record<string, unknown>;
  const criterion = c.priority_criterion;
  if (criterion !== "Logic" && criterion !== "Evidence" && criterion !== "Persuasiveness") return null;
  const list = Array.isArray(c.focus_criteria) ? c.focus_criteria : [];
  const first = list[0] as Record<string, unknown> | undefined;
  const focus = toCriterion(first);
  const detail = toPriorityDetail(first?.priority_detail);
  if (!focus || !detail) return null;
  return {
    criterion,
    label: criterionLabel(criterion),
    focus,
    detail,
    others: list.slice(1).map(toCriterion).filter((v): v is CoachingCriterionView => v !== null),
  };
}
