/** A competition the organizer cancelled: never offered to learners. */
export const isCancelledCompetition = (status: unknown): boolean => String(status ?? "").toUpperCase() === "CANCELLED";

/**
 * The competitions a learner may see: GET /competitions still lists the cancelled ones, so every learner-facing list
 * (competitions page, dashboard, events) drops them here.
 */
export const visibleToLearners = <T extends { status?: unknown }>(list: T[]): T[] =>
  list.filter((c) => !isCancelledCompetition(c.status));
