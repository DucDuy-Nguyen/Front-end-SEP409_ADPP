import { CORE_CRITERION_KEYS, CRITERION_LABELS, type CriterionKey } from "../utils/debateScoring";

export type BriefingSide = "PRO" | "CON";

export interface BriefingRound {
  round: 1 | 2 | 3;
  label: string;
  /** What each side has to do in this round. Written so it holds whatever the speaking order. */
  tasks: Record<BriefingSide, string>;
}

/** The three rounds of every debate (AI practice, 1v1, 2v2, competition) and the job of each side in them. */
export const BRIEFING_ROUNDS: readonly BriefingRound[] = [
  {
    round: 1,
    label: "Mở đầu",
    tasks: {
      PRO: "Nêu cách hiểu kiến nghị (định nghĩa, phạm vi) rồi trình bày các luận điểm chính ủng hộ, mỗi luận điểm có cơ chế và dẫn chứng.",
      CON: "Nêu cách hiểu của phe mình nếu khác phe Ủng hộ, rồi trình bày các luận điểm chính phản đối, có cơ chế và dẫn chứng.",
    },
  },
  {
    round: 2,
    label: "Phản biện",
    tasks: {
      PRO: "Chỉ ra chỗ yếu trong luận điểm phe Phản đối (tiền đề chưa chứng minh, dẫn chứng thiếu, suy luận nhảy cóc) và củng cố luận điểm của mình.",
      CON: "Phản bác luận điểm phe Ủng hộ, đồng thời trả lời các phản biện vừa nhắm vào phe mình.",
    },
  },
  {
    round: 3,
    label: "Kết luận",
    tasks: {
      PRO: "Tóm tắt các điểm tranh chấp chính, so sánh mức độ tác động và chốt lý do phe Ủng hộ thuyết phục hơn. Không đưa luận điểm mới.",
      CON: "Tóm tắt các điểm tranh chấp chính, so sánh mức độ tác động và chốt lý do phe Phản đối thuyết phục hơn. Không đưa luận điểm mới.",
    },
  },
];

/**
 * Speaking order of each round, as the Backend plays it (DebateTurnOrder.cs for 1v1 / AI; 2v2 alternates sides
 * from PRO in every round, each team member speaking once).
 */
export const briefingTurnOrder = (round: 1 | 2 | 3, isTeam: boolean): BriefingSide[] => {
  if (isTeam) return ["PRO", "CON", "PRO", "CON"];
  return round === 3 ? ["CON", "PRO"] : ["PRO", "CON"];
};

export const BRIEFING_TEAM_NOTE =
  "Mỗi vòng, hai thành viên của mỗi đội lần lượt nói một lượt. Hai bạn cùng đội nên chia việc trước, ví dụ người đầu nêu luận điểm, người sau bổ sung dẫn chứng hoặc phản biện.";

/** One line per grading criterion: what the grader looks for. */
export const BRIEFING_CRITERIA: ReadonlyArray<{ key: CriterionKey; label: string; hint: string }> = (
  [
    ["logic", "Suy luận chặt chẽ, có cơ chế đi từ tiền đề tới kết luận."],
    ["evidence", "Số liệu, ví dụ, nguồn cụ thể và chính xác."],
    ["relevance", "Bám sát kiến nghị và trả lời đúng điều đối phương nói."],
    ["structure", "Bài nói có mở, thân, kết rõ ràng, dễ theo dõi."],
    ["persuasiveness", "Diễn đạt rõ, cân nhắc tác động khiến người nghe đồng ý."],
  ] as const
)
  .filter(([key]) => CORE_CRITERION_KEYS.includes(key))
  .map(([key, hint]) => ({ key, label: CRITERION_LABELS[key], hint }));
