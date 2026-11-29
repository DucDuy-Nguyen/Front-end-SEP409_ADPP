/** One wording and colour for a match status, everywhere (bracket, sheets, schedule, sessions, judging, my competitions). */

export type MatchStatusTone = "neutral" | "accent" | "danger" | "warning";

export interface MatchStatusInfo {
  label: string;
  tone: MatchStatusTone;
  /** Ongoing: a pulsing dot. */
  live?: boolean;
}

export interface MatchStatusContext {
  /** Both seats are filled. */
  bothSides?: boolean;
  /** The competition has started (Ongoing or later). */
  competitionStarted?: boolean;
}

/**
 * Status → label + tone. An unknown status shows the raw string, never an empty badge.
 * - Scheduled: "Chờ đối thủ"; both seats filled but the competition not started: "Chưa diễn ra".
 * - Evaluating: by the AI evaluation status (Pending → "AI đang chấm", Completed → "Chờ giám khảo chốt",
 *   Failed/TimedOut → "Chấm AI lỗi – chấm tay").
 * - Completed: "Kết thúc", or "Kết thúc (xử thua)" for a forfeit.
 */
export const matchStatusInfo = (
  status: string | null | undefined,
  evaluationStatus?: string | null,
  decisionType?: string | null,
  ctx: MatchStatusContext = {}
): MatchStatusInfo => {
  const s = String(status ?? "").trim();
  switch (s) {
    case "Scheduled":
    case "Pending":
      return {
        label: ctx.bothSides && ctx.competitionStarted === false ? "Chưa diễn ra" : "Chờ đối thủ",
        tone: "neutral",
      };
    case "Ready":
      return { label: "Sẵn sàng", tone: "accent" };
    case "Ongoing":
    case "InProgress":
      return { label: "Đang đấu", tone: "danger", live: true };
    case "Evaluating": {
      const e = String(evaluationStatus ?? "");
      if (e === "Completed") return { label: "Chờ giám khảo chốt", tone: "warning" };
      if (e === "Failed" || e === "TimedOut") return { label: "Chấm AI lỗi – chấm tay", tone: "warning" };
      return { label: "AI đang chấm", tone: "warning" };
    }
    case "Completed":
      return { label: String(decisionType ?? "").toUpperCase() === "FORFEIT" ? "Kết thúc (xử thua)" : "Kết thúc", tone: "neutral" };
    case "Bye":
      return { label: "Miễn đấu", tone: "neutral" };
    case "Cancelled":
      return { label: "Đã hủy", tone: "neutral" };
    default:
      return { label: s || "—", tone: "neutral" };
  }
};

/** Badge colours by tone (Tailwind tokens, light and dark). */
export const MATCH_TONE_CLASS: Record<MatchStatusTone, string> = {
  neutral: "bg-canvas-secondary text-label-secondary",
  accent: "bg-accent-soft text-accent",
  danger: "bg-ap-danger/10 text-ap-danger",
  warning: "bg-ap-warning/15 text-label",
};

/** The official result (win/lose, score) is shown only for a finished match. */
export const hasOfficialResult = (status: string | null | undefined) => String(status ?? "") === "Completed";
