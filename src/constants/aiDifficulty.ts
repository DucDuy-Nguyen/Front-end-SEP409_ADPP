import type { BackendDifficulty } from "../types/ai.types";
import { parseDifficulty } from "../utils/opponentReadiness";

/** The level picked in the UI; the API values stay as they were (see DebatePractice / TopicDetail). */
export type AIDifficultyLevel = "Dễ" | "Trung bình" | "Khó";

export interface AiDifficultyInfo {
  /** The value sent to the AI opponent ("easy" / "medium" / "hard"). */
  value: BackendDifficulty;
  label: AIDifficultyLevel;
  /** 1..3, drawn as that many filled bars. */
  rank: 1 | 2 | 3;
  suitableFor: string;
  points: string[];
}

/**
 * What each AI difficulty changes, shared by the start screens (choice cards) and the room / result badge (popover).
 * Only how the AI argues and rebuts changes: turn time, rounds and grading are the same at every level.
 */
export const AI_DIFFICULTY_LEVELS: readonly AiDifficultyInfo[] = [
  {
    value: "easy",
    label: "Dễ",
    rank: 1,
    suitableFor: "người mới làm quen tranh biện",
    points: [
      "AI đưa ra 2 luận điểm, lập luận đơn giản, dễ hiểu",
      "Lập luận của AI có vài lỗ hổng nhỏ để bạn tập phản biện",
      "Khi phản biện, AI bắt một tiền đề bất kỳ bạn đã nói rõ",
    ],
  },
  {
    value: "medium",
    label: "Trung bình",
    rank: 2,
    suitableFor: "người đã quen cấu trúc một bài tranh biện",
    points: [
      "AI đưa ra 3 luận điểm chặt chẽ, cơ chế rõ ràng",
      "AI nhắm vào tiền đề nền tảng nhất mà bạn chứng minh chưa đủ",
    ],
  },
  {
    value: "hard",
    label: "Khó",
    rank: 3,
    suitableFor: "người chuẩn bị thi đấu",
    points: [
      "AI đưa ra 3 luận điểm mạnh nhất, cơ chế chặt, phần cân nhắc tổng thể sắc bén",
      "AI chặn trước các phản biện phổ biến",
      "AI soi cả những tiền đề bạn không nói ra và so sánh mức độ tác động",
    ],
  },
];

export const AI_DIFFICULTY_NOTE =
  "Mức độ chỉ thay đổi cách AI lập luận và phản biện. Thời gian mỗi lượt, số vòng và cách chấm điểm giống nhau ở cả 3 mức.";

export const DEFAULT_AI_DIFFICULTY: AIDifficultyLevel = "Trung bình";

/** The level of any Backend or UI value ("Medium", "medium", "Trung bình"...), case-insensitive; null when unknown. */
export const getAiDifficultyInfo = (value: unknown): AiDifficultyInfo | null => {
  const parsed = parseDifficulty(value);
  return parsed ? AI_DIFFICULTY_LEVELS.find((level) => level.value === parsed) ?? null : null;
};

/** The whole content of a level as one sentence, for screen readers. */
export const describeAiDifficulty = (info: AiDifficultyInfo): string =>
  `Độ khó ${info.label}, mức ${info.rank} trên 3. Phù hợp với ${info.suitableFor}. ${info.points.join(". ")}.`;
