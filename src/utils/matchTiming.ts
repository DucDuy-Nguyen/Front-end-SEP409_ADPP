/** Preparation before each turn of a competition match (between two turns of a round and at a new round). */
export const TURN_PREP_RANGE = { min: 0, max: 300 } as const;
export const TURN_PREP_STEP = 15;
/** The BE default (it used to be fixed at 60 s). */
export const DEFAULT_TURN_PREP_SECONDS = 60;

/** 75 → "1:15". */
export const clockOf = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** The client check of the per-turn preparation (seconds): "" when it is fine. */
export const turnPrepError = (value: number | "" | null | undefined): string => {
  if (value === "" || value == null || !Number.isFinite(Number(value))) return "Chọn thời gian chuẩn bị trước mỗi lượt.";
  const n = Number(value);
  if (!Number.isInteger(n) || n < TURN_PREP_RANGE.min || n > TURN_PREP_RANGE.max) {
    return `Chọn từ ${clockOf(TURN_PREP_RANGE.min)} đến ${clockOf(TURN_PREP_RANGE.max)}.`;
  }
  return "";
};

/** 0, 15, …, 300 (plus a value from the server that is off the 15 s grid). */
export const turnPrepChoices = (extra?: number | null): number[] => {
  const list: number[] = [];
  for (let s = TURN_PREP_RANGE.min; s <= TURN_PREP_RANGE.max; s += TURN_PREP_STEP) list.push(s);
  if (extra != null && Number.isInteger(extra) && extra >= TURN_PREP_RANGE.min && extra <= TURN_PREP_RANGE.max && !list.includes(extra)) {
    list.push(extra);
    list.sort((a, b) => a - b);
  }
  return list;
};

/** An option of the per-turn preparation: 0 = "Không chuẩn bị, nói ngay", else "1:00". */
export const turnPrepOptionLabel = (seconds: number) => (seconds === 0 ? "Không chuẩn bị, nói ngay" : clockOf(seconds));

/** For sentences: 60 → "1 phút", 90 → "1 phút 30 giây", 45 → "45 giây". */
export const durationText = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m === 0) return `${r} giây`;
  return r === 0 ? `${m} phút` : `${m} phút ${r} giây`;
};

/** "Chuẩn bị 5:00 · Mỗi lượt 3:00 · Chuẩn bị mỗi lượt 1:00" (0: "không, nói ngay"). */
export const timingSummaryText = (t: { prep: number; turn: number; turnPrep: number }) =>
  `Chuẩn bị ${clockOf(t.prep)} · Mỗi lượt ${clockOf(t.turn)} · Chuẩn bị mỗi lượt ${t.turnPrep === 0 ? "không, nói ngay" : clockOf(t.turnPrep)}`;
