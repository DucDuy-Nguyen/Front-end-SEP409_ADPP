export interface FeaturedLearner {
  rank: number;
  userId: number | string;
  /** Public 5-character user ID (e.g. "47th5"): the only ID shown to people. */
  userCode?: string | null;
  fullName: string;
  avatarUrl?: string | null;
  debatesCompleted: number;
  wins: number;
  /** 0–1 */
  winRate: number;
  /** 0–10 */
  averageScore: number;
  bestScore: number;
  lastDebateAt?: string | null;
}

export interface FeaturedLearnersParams {
  /** 0 = mọi thời gian */
  days?: number;
  limit?: number;
  minDebates?: number;
}
