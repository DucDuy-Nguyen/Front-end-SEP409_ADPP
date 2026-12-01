/** "Thi đấu trực tuyến": the open rooms, 1 vs 1 and 2 vs 2 on one page. */
export const MATCHES_PATH = "/debater/matches";

export const MATCH_TABS = ["rooms", "1v1", "2v2"] as const;
export type MatchTab = (typeof MATCH_TABS)[number];

export const parseMatchTab = (value: string | null | undefined): MatchTab =>
  MATCH_TABS.includes(value as MatchTab) ? (value as MatchTab) : "rooms";

export const matchesTabPath = (tab: MatchTab) => `${MATCHES_PATH}?tab=${tab}`;
