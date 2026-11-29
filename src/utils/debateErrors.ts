export const PREPARATION_IN_PROGRESS_MESSAGE = "Đang trong thời gian chuẩn bị";

/** Error codes returned by the debate Backend in `errors.code` (/arguments and /ai-arguments). */
const DEBATE_ERROR_MESSAGES: Record<string, string> = {
  INVALID_REQUEST: "Dữ liệu gửi lên không hợp lệ.",
  NOT_AI_SESSION: "Đây không phải phiên luyện tập với AI.",
  NOT_AI_TURN: "Chưa tới lượt của Đối thủ AI.",
  NOT_YOUR_TURN: "Chưa tới lượt của bạn.",
  NOT_PARTICIPANT: "Bạn không phải người tham gia phiên tranh biện này.",
  SESSION_NOT_FOUND: "Không tìm thấy phiên tranh biện.",
  TURN_OUT_OF_ORDER: "Lượt phát biểu không đúng thứ tự — hệ thống đang chờ một lượt khác.",
  SESSION_NOT_IN_PROGRESS: "Phiên tranh biện hiện không diễn ra.",
  SESSION_COMPLETED: "Phiên tranh biện đã kết thúc.",
  CONCURRENT_SUBMISSION: "Hệ thống đang xử lý một lượt khác, vui lòng thử lại.",
  PREPARATION_IN_PROGRESS: PREPARATION_IN_PROGRESS_MESSAGE,
};

type ErrorLike = { message?: unknown; errors?: unknown } | null | undefined;

export function getDebateErrorCode(error: unknown): string | null {
  const errors = (error as ErrorLike)?.errors as { code?: unknown } | undefined;
  return typeof errors?.code === "string" ? errors.code : null;
}

/** Vietnamese message for a debate Backend error, chosen by `errors.code` (never the raw Backend text). */
export function getDebateErrorMessage(error: unknown, fallback: string): string {
  const code = getDebateErrorCode(error);
  if (code && Object.prototype.hasOwnProperty.call(DEBATE_ERROR_MESSAGES, code)) {
    return DEBATE_ERROR_MESSAGES[code];
  }
  return fallback;
}

/** 409 PREPARATION_IN_PROGRESS: a speech was sent before Round 1 began. Not a network error: the room just resyncs. */
export const isPreparationInProgressError = (error: unknown): boolean =>
  getDebateErrorCode(error) === "PREPARATION_IN_PROGRESS";

// ── A competition match that is over (409 COMPETITION_MATCH_ENDED) ──
export const COMPETITION_MATCH_ENDED = "COMPETITION_MATCH_ENDED";

/** errors of a 409 COMPETITION_MATCH_ENDED: where the result is and whether it is published yet. */
export interface CompetitionMatchEndedInfo {
  competitionId: number;
  matchId: number;
  /** "Evaluating" (being scored) | "Completed". */
  matchStatus: string;
  hasResult: boolean;
}

/** GET /debate/{id} answered 409 COMPETITION_MATCH_ENDED (a player opening a finished match): its details, else null. */
export const getCompetitionMatchEnded = (error: unknown): CompetitionMatchEndedInfo | null => {
  if (getDebateErrorCode(error) !== COMPETITION_MATCH_ENDED) return null;
  const e = (error as { errors: Record<string, unknown> }).errors;
  const matchStatus = String(e.matchStatus ?? "");
  return {
    competitionId: Number(e.competitionId),
    matchId: Number(e.matchId),
    matchStatus,
    hasResult: typeof e.hasResult === "boolean" ? e.hasResult : matchStatus === "Completed",
  };
};

/** SignalR JoinRoom refused because the match is over (HubException with the same message as the 409). */
export const isCompetitionMatchEndedHubError = (error: unknown): boolean => {
  const message = String((error as { message?: unknown } | null)?.message ?? error ?? "");
  return message.includes("Trận đấu đã kết thúc") || message.includes(COMPETITION_MATCH_ENDED);
};
