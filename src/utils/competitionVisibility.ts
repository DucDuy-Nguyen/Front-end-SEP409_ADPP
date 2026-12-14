/** A competition the organizer cancelled: never offered to learners. */
export const isCancelledCompetition = (status: unknown): boolean => String(status ?? "").toUpperCase() === "CANCELLED";

/** A competition still in draft (not opened for registration yet): never offered to learners. */
export const isDraftCompetition = (status: unknown): boolean => String(status ?? "").toUpperCase() === "DRAFT";

/**
 * The competitions a learner may see: GET /competitions may still list draft or cancelled ones,
 * so every learner-facing list (competitions page, dashboard, events) drops them here.
 */
export const visibleToLearners = <T extends { status?: unknown }>(list: T[]): T[] =>
  list.filter((c) => !isCancelledCompetition(c.status) && !isDraftCompetition(c.status));
