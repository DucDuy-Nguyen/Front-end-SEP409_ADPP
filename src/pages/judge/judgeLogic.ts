import { parseApiDate } from "../../utils/formatDate";

/** The judge's own area (judge-only accounts): the competitions they judge and, in each, their matches. */
export const JUDGE_COMPETITIONS_PATH = "/judge/competitions";
export const judgeCompetitionPath = (id: number | string) => `${JUDGE_COMPETITIONS_PATH}/${id}`;

/** The match list refreshes itself this often (and on the hub's match events). */
export const JUDGE_MATCHES_POLL_MS = 30_000;

const pad = (n: number) => String(n).padStart(2, "0");

/** "dd/MM/yyyy". */
const day = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;

/** "dd/MM/yyyy – dd/MM/yyyy"; the start alone without an end; "" without dates. */
export const dateRangeLabel = (start?: string | null, end?: string | null): string => {
  const s = parseApiDate(start);
  const e = parseApiDate(end);
  if (s && e) return `${day(s)} – ${day(e)}`;
  if (s) return day(s);
  return e ? day(e) : "";
};

/** "dd/MM HH:mm" in local time, or "Chưa xếp giờ". */
export const matchTimeLabel = (scheduledAt?: string | null): string => {
  const d = parseApiDate(scheduledAt);
  return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}` : "Chưa xếp giờ";
};

export interface JudgeMatchStatus {
  label: string;
  className: string;
  /** Ongoing: a pulsing red dot. */
  live?: boolean;
}

const MATCH_STATUS: Record<string, JudgeMatchStatus> = {
  Ongoing: { label: "Đang diễn ra", className: "bg-ap-danger/10 text-ap-danger", live: true },
  Ready: { label: "Sắp bắt đầu", className: "bg-accent-soft text-accent" },
  Scheduled: { label: "Chờ xếp cặp", className: "bg-canvas-secondary text-label-secondary" },
  Evaluating: { label: "Chờ chấm điểm", className: "bg-ap-warning/15 text-label" },
  Completed: { label: "Đã xong", className: "bg-ap-success/15 text-label" },
};

/** The status badge of a match row; an unknown status shows as it is. */
export const judgeMatchStatus = (status?: string | null): JudgeMatchStatus =>
  MATCH_STATUS[String(status ?? "")] ?? { label: String(status ?? ""), className: "bg-canvas-secondary text-label-secondary" };

/** The bracket's "Quan sát": a room that exists and is about to start or running. */
export const canWatchFromBracket = (m: { debateSessionId?: number | null; status?: string | null }) =>
  Boolean(m.debateSessionId) && ["Ready", "Ongoing"].includes(String(m.status ?? ""));
