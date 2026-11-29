import { parseApiDate } from "./formatDate";

/** dd/MM/yyyy HH:mm in local time (vi-VN). Empty when the date is missing or invalid. */
export const formatLocalDateTime = (value?: string | Date | null) => {
  const d = parseApiDate(value ?? null);
  if (!d) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export interface CompetitionTimes {
  startDate?: string | null;
  endDate?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
}

export interface TimeLine {
  /** The main line. */
  primary: string;
  /** Planned start, grey, when the real start differs by more than a minute. */
  planned?: string;
}

const ONE_MINUTE = 60_000;

/**
 * StartDate/EndDate are planned; startedAt/completedAt are real.
 * Not started → "Dự kiến bắt đầu: …"; started → "Bắt đầu lúc …" (+ planned if off by > 1 min);
 * finished → "Kết thúc lúc …".
 */
export const competitionTimeLine = (c: CompetitionTimes): TimeLine | null => {
  if (c.completedAt) {
    const at = formatLocalDateTime(c.completedAt);
    if (at) return { primary: `Kết thúc lúc ${at}` };
  }
  if (c.startedAt) {
    const started = parseApiDate(c.startedAt);
    const planned = parseApiDate(c.startDate ?? null);
    if (started) {
      const off = planned ? Math.abs(started.getTime() - planned.getTime()) > ONE_MINUTE : false;
      return {
        primary: `Bắt đầu lúc ${formatLocalDateTime(started)}`,
        planned: off && planned ? `(dự kiến ${formatLocalDateTime(planned)})` : undefined,
      };
    }
  }
  const planned = formatLocalDateTime(c.startDate ?? null);
  return planned ? { primary: `Dự kiến bắt đầu: ${planned}` } : null;
};

/** True while now is before the given time (missing time → false). */
export const isBefore = (value?: string | null, now = Date.now()) => {
  const d = parseApiDate(value ?? null);
  return Boolean(d && now < d.getTime());
};

const WEEKDAYS = ["CN", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
const pad2 = (n: number) => String(n).padStart(2, "0");

/** "Thứ 2, 01/12 · 20:00" in local time; empty when missing. */
export const formatMatchTime = (value?: string | null) => {
  const d = parseApiDate(value ?? null);
  if (!d) return "";
  return `${WEEKDAYS[d.getDay()]}, ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)} · ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

/** "HH:mm" in local time. */
export const formatClock = (value?: string | null) => {
  const d = parseApiDate(value ?? null);
  return d ? `${pad2(d.getHours())}:${pad2(d.getMinutes())}` : "";
};

/** Local day key "yyyy-MM-dd" and its label "Thứ 2, 01/12/2026". */
export const localDay = (value?: string | null) => {
  const d = parseApiDate(value ?? null);
  if (!d) return null;
  return {
    key: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
    label: `${WEEKDAYS[d.getDay()]}, ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`,
  };
};

/** UTC ISO → value for <input type="datetime-local"> in local time. */
export const toLocalInputValue = (value?: string | null) => {
  const d = parseApiDate(value ?? null);
  if (!d) return "";
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

/** <input type="datetime-local"> value (local) → UTC ISO; null when empty or invalid. */
export const fromLocalInputValue = (value: string) => {
  if (!value) return null;
  const d = new Date(value); // no zone: read as local time
  return isNaN(d.getTime()) ? null : d.toISOString();
};

/** "Còn 3 giờ 12 phút" when the time is within the next 24 hours; null otherwise. */
export const countdownText = (value?: string | null, now = Date.now()) => {
  const d = parseApiDate(value ?? null);
  if (!d) return null;
  const ms = d.getTime() - now;
  if (ms <= 0 || ms >= 24 * 3600_000) return null;
  const totalMin = Math.ceil(ms / 60_000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `Còn ${h} giờ ${m} phút` : `Còn ${m} phút`;
};
