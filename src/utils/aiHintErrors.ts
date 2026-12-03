/** BE codes of POST /api/credits/hint/argument (the free Rebuttal hint). */
export type AiHintErrorCode = "AI_HINT_REBUTTAL_ONLY" | "AI_HINT_IN_PROGRESS" | "AI_HINT_FAILED";

/** "Đang tạo dở" (another tab): ask again after this long… */
export const AI_HINT_RETRY_MS = 5_000;
/** …at most this many times. */
export const AI_HINT_IN_PROGRESS_MAX_RETRIES = 6;

/**
 * The BE code of a failed hint: from an answer with success=false, or from the axios rejection
 * (axiosClient rejects with the body: `{ ...body, status }`, so the code sits at `code`).
 */
export const getAiHintErrorCode = (failure: unknown): string | null => {
  if (!failure || typeof failure !== "object") return null;
  const f = failure as { code?: unknown; errors?: { code?: unknown } | null; data?: { code?: unknown } | null; response?: { data?: { code?: unknown } } };
  const code = f.code ?? f.errors?.code ?? f.data?.code ?? f.response?.data?.code;
  return typeof code === "string" ? code : null;
};
