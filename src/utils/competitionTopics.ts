import type { CompetitionTopicDto } from "../types/competitionTopic.types";

export const DIFFICULTY_LABEL: Record<string, string> = { Easy: "Dễ", Medium: "Trung bình", Hard: "Khó" };
export const difficultyLabel = (d?: string | null) => (d ? DIFFICULTY_LABEL[d] ?? d : "—");

export interface TopicGroup {
  /** null: for every round */
  round: number | null;
  label: string;
  topics: CompetitionTopicDto[];
}

/** "Vòng 1", "Vòng 2"… then "Dùng cho mọi vòng" last. */
export const groupTopicsByRound = (topics: CompetitionTopicDto[]): TopicGroup[] => {
  const rounds = [...new Set(topics.filter((t) => t.roundNumber != null).map((t) => t.roundNumber as number))].sort((a, b) => a - b);
  const groups: TopicGroup[] = rounds.map((r) => ({ round: r, label: `Vòng ${r}`, topics: topics.filter((t) => t.roundNumber === r) }));
  const any = topics.filter((t) => t.roundNumber == null);
  if (any.length > 0) groups.push({ round: null, label: "Dùng cho mọi vòng", topics: any });
  return groups;
};

/** Why a topic cannot be picked for a new match, or null when it can. */
export const unusableReason = (t: CompetitionTopicDto): string | null =>
  t.isUsable ? null : t.adminBlockReason ? `Bị quản trị viên khóa: ${t.adminBlockReason}` : "Bị quản trị viên khóa";

/** Usable topics for the round first (matching round, then any round), then the rest. */
export const sortForRound = (topics: CompetitionTopicDto[], round?: number | null) => {
  const suggested = (t: CompetitionTopicDto) => round != null && t.roundNumber === round;
  const rank = (t: CompetitionTopicDto) => (!t.isUsable ? 3 : suggested(t) ? 0 : t.roundNumber == null ? 1 : 2);
  return [...topics].sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, "vi"));
};
