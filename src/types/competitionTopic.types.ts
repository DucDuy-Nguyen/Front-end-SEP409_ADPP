export type CompetitionTopicDifficulty = "Easy" | "Medium" | "Hard";

/** One topic (đề thi) of a competition's own set. */
export interface CompetitionTopicDto {
  topicId: number;
  title: string;
  description: string | null;
  proGuide: string | null;
  conGuide: string | null;
  difficulty: CompetitionTopicDifficulty | string | null;
  category: string | null;
  /** null: for every round */
  roundNumber: number | null;
  usedInMatches: number;
  /** Used by a match: cannot be edited or deleted */
  isLocked: boolean;
  isBlockedByAdmin: boolean;
  adminBlockReason: string | null;
  /** Not blocked: can be chosen for a new match */
  isUsable: boolean;
  createdAt: string;
  updatedAt: string | null;
  policyAcceptedAt: string | null;
}

/** GET /api/competitions/{id}/topics */
export interface CompetitionTopicSet {
  competitionId: number;
  canManage: boolean;
  /** Why the owner cannot write topics yet (e.g. "Giải cần được quản trị viên duyệt trước khi soạn đề.") */
  manageBlockedReason: string | null;
  maxTopics: number;
  /** The commitment the owner ticks on every save, shown word for word */
  policyText: string;
  topics: CompetitionTopicDto[];
}

/** Body of POST and PUT; acceptPolicy must be true every time. */
export interface CompetitionTopicInput {
  title: string;
  description?: string;
  proGuide?: string;
  conGuide?: string;
  difficulty?: CompetitionTopicDifficulty;
  category?: string;
  roundNumber?: number | null;
  acceptPolicy: true;
}

export const TOPIC_LIMITS = { title: 300, description: 4000, guide: 1000, blockReason: 500, rounds: 20 } as const;
