/** 400 from POST /debate/ai-practice (and /debate/p2p with isAI) or from /start: no AI Debate pass left. */
export const INSUFFICIENT_DEBATE_PASSES = "INSUFFICIENT_DEBATE_PASSES";

/** The page where a Debater buys AI Debate passes. */
export const BUY_DEBATE_PASSES_PATH = "/debater/payments?tab=debater";

export interface InsufficientPassesInfo {
  requiredPasses: number | null;
  currentPasses: number | null;
  missingPasses: number | null;
}

const numberOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

/**
 * The pass counts of an INSUFFICIENT_DEBATE_PASSES error, else null. Read by `code` only (never the message), from the
 * rejected body of axiosClient, a raw axios error, or an `ApiResponse` answered with success: false.
 */
export function getInsufficientPasses(error: unknown): InsufficientPassesInfo | null {
  const candidates = [error, (error as { response?: { data?: unknown } } | null)?.response?.data];
  for (const body of candidates) {
    if (!body || typeof body !== "object") continue;
    const { code, errors, data } = body as { code?: unknown; errors?: { code?: unknown }; data?: unknown };
    if (code !== INSUFFICIENT_DEBATE_PASSES && errors?.code !== INSUFFICIENT_DEBATE_PASSES) continue;
    const counts = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
    return {
      requiredPasses: numberOrNull(counts.requiredPasses),
      currentPasses: numberOrNull(counts.currentPasses),
      missingPasses: numberOrNull(counts.missingPasses),
    };
  }
  return null;
}
