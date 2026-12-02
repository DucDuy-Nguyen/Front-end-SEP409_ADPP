import type { EvidenceFact } from "../types";

export const EVIDENCE_BANK_PATH = "/debater/evidence";
export const EVIDENCE_SEARCH_DEBOUNCE_MS = 400;
export const EVIDENCE_PAGE_SIZE = 20;

export const EVIDENCE_BANK_UNAVAILABLE = "EVIDENCE_BANK_UNAVAILABLE";
export const SAVED_LIMIT_REACHED = "SAVED_LIMIT_REACHED";
export const EVIDENCE_NOT_ALLOWED_IN_COMPETITION = "EVIDENCE_NOT_ALLOWED_IN_COMPETITION";

type ErrorShape = {
  status?: number;
  statusCode?: number;
  message?: string;
  errors?: { code?: string } | null;
  response?: { status?: number; data?: { message?: string; errors?: { code?: string } | null } };
};

/** errors.code of a rejected call (the body, or axios' response.data). */
export const evidenceErrorCode = (error: unknown): string | null => {
  const e = (error ?? {}) as ErrorShape;
  return e.errors?.code ?? e.response?.data?.errors?.code ?? null;
};

export const evidenceErrorStatus = (error: unknown): number | null => {
  const e = (error ?? {}) as ErrorShape;
  return e.status ?? e.statusCode ?? e.response?.status ?? null;
};

/** The store or the AI evaluator is off: show "Thử lại", never crash. */
export const isEvidenceUnavailable = (error: unknown) =>
  evidenceErrorCode(error) === EVIDENCE_BANK_UNAVAILABLE || evidenceErrorStatus(error) === 503;

export const EVIDENCE_UNAVAILABLE_MESSAGE = "Ngân hàng dẫn chứng tạm thời không khả dụng. Vui lòng thử lại sau ít phút.";

/** What to tell the learner when saving / unsaving fails. */
export const saveErrorMessage = (error: unknown, saving: boolean): string => {
  const code = evidenceErrorCode(error);
  if (code === SAVED_LIMIT_REACHED) return "Bạn đã lưu tối đa 500 dẫn chứng. Hãy bỏ lưu bớt để lưu thêm.";
  if (isEvidenceUnavailable(error)) return EVIDENCE_UNAVAILABLE_MESSAGE;
  if (evidenceErrorStatus(error) === 404) return saving ? "Dẫn chứng này không còn tồn tại." : "Dẫn chứng này chưa được lưu.";
  return saving ? "Không lưu được dẫn chứng. Vui lòng thử lại." : "Không bỏ lưu được dẫn chứng. Vui lòng thử lại.";
};

/** A gentle relevance hint for semantic results (no raw number). */
export const relevanceLabel = (score?: number | null): string | null => {
  if (score === null || score === undefined) return null;
  if (score >= 0.6) return "Rất liên quan";
  if (score >= 0.5) return "Liên quan";
  return null;
};

/** `"content" — publisher, url` (missing parts are left out). */
export const citationText = (fact: Pick<EvidenceFact, "content" | "publisher" | "url">): string => {
  const source = [fact.publisher, fact.url].filter(Boolean).join(", ");
  return source ? `"${fact.content}" — ${source}` : `"${fact.content}"`;
};

/** "publisher · 12/03/2024" (no date when there is none). */
export const sourceLine = (fact: Pick<EvidenceFact, "publisher" | "publishedDate">): string => {
  const parts: string[] = [];
  if (fact.publisher) parts.push(fact.publisher);
  if (fact.publishedDate) {
    const d = new Date(fact.publishedDate);
    if (!Number.isNaN(d.getTime())) parts.push(d.toLocaleDateString("vi-VN"));
  }
  return parts.join(" · ");
};

/** Only http(s) links are opened (never `javascript:` or other schemes from the data). */
export const safeArticleUrl = (url?: string | null): string | null =>
  url && /^https?:\/\//i.test(url.trim()) ? url.trim() : null;

/** The fact right before comes from the same article (same url). */
export const isSameArticleAsPrevious = (items: EvidenceFact[], index: number): boolean =>
  index > 0 && Boolean(items[index].url) && items[index].url === items[index - 1].url;
