/**
 * "Đã đọc giới thiệu trận" per (session, user), kept for the tab so a reload does not show the briefing again.
 * Its own module so tests of other room behavior can treat the briefing as already read (see src/test/setup.ts).
 */
export const MATCH_BRIEFING_PREFIX = "adpp_match_briefing_";

const keyOf = (sessionId: string | number, userId: string | number | null | undefined) =>
  `${MATCH_BRIEFING_PREFIX}${sessionId}_${userId ?? "anon"}`;

export function hasSeenMatchBriefing(sessionId: string | number, userId: string | number | null | undefined): boolean {
  try {
    return sessionStorage.getItem(keyOf(sessionId, userId)) === "1";
  } catch {
    return false;
  }
}

export function markMatchBriefingSeen(sessionId: string | number, userId: string | number | null | undefined): void {
  try {
    sessionStorage.setItem(keyOf(sessionId, userId), "1");
  } catch {
    // Storage unavailable: the room still remembers it in memory until a reload
  }
}
