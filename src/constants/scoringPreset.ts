/** How the total of an AI practice session is computed from the criteria (the AI still grades all 5). */
export type ScoringPresetValue = "balanced" | "logic" | "evidence" | "persuasion";

export interface ScoringPresetInfo {
  value: ScoringPresetValue;
  label: string;
  /** The weights, one short line. */
  weights: string;
}

export const SCORING_PRESET_OPTIONS: ScoringPresetInfo[] = [
  { value: "balanced", label: "Cân bằng", weights: "Logic, Bằng chứng, Liên quan, Cấu trúc 25%" },
  { value: "logic", label: "Ưu tiên Logic", weights: "Logic 40%, còn lại 20%" },
  { value: "evidence", label: "Ưu tiên Bằng chứng", weights: "Bằng chứng 40%, còn lại 20%" },
  { value: "persuasion", label: "Ưu tiên Thuyết phục", weights: "Thuyết phục 30%, Cấu trúc 10%, còn lại 20%" },
];

export const DEFAULT_SCORING_PRESET: ScoringPresetValue = "balanced";

export const SCORING_PRESET_NOTE = "AI vẫn chấm đủ 5 tiêu chí, lựa chọn này chỉ đổi cách tính điểm tổng.";

/** The option of a value from the API; an unknown or missing value is the default ("balanced"). */
export function getScoringPresetInfo(value: unknown): ScoringPresetInfo {
  const v = String(value ?? "").trim().toLowerCase();
  return (
    SCORING_PRESET_OPTIONS.find((o) => o.value === v) ??
    SCORING_PRESET_OPTIONS.find((o) => o.value === DEFAULT_SCORING_PRESET)!
  );
}

/** The Backend's 400 for a scoring preset it does not know ("Kiểu tính điểm không hợp lệ..."). */
export function isScoringPresetError(message: unknown): boolean {
  return typeof message === "string" && message.trim().toLowerCase().startsWith("kiểu tính điểm không hợp lệ");
}
