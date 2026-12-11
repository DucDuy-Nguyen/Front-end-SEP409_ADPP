import type { JudgeInviteOutcome, JudgeInviteRow } from "../../../../types";

/** The BE takes at most 50 judges per invitation. */
export const MAX_INVITE_ROWS = 50;

export interface InviteRowDraft {
  /** Stable key for React (rows are added and removed). */
  key: number;
  fullName: string;
  email: string;
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const EMAIL_ONLY_RE = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;

export const isEmail = (value: string) => EMAIL_ONLY_RE.test(value.trim());

let nextKey = 1;
export const newRow = (fullName = "", email = ""): InviteRowDraft => ({ key: nextKey++, fullName, email });

/**
 * Pasted text → rows. One line may be "email", "Họ tên, email", "Họ tên <email>" or "Họ tên<TAB>email" (a spreadsheet
 * column pair); a line with several emails ("a@x.vn, b@x.vn") gives one row per email, without a name.
 */
export function parsePastedJudges(text: string): { fullName: string; email: string }[] {
  const out: { fullName: string; email: string }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const emails = line.match(EMAIL_RE) ?? [];
    if (emails.length === 0) continue;
    if (emails.length > 1) {
      for (const email of emails) out.push({ fullName: "", email });
      continue;
    }
    const email = emails[0] as string;
    const fullName = line
      .replace(email, "")
      .replace(/[<>()[\]"]/g, " ")
      .replace(/[,;\t|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    out.push({ fullName, email });
  }
  return out;
}

/**
 * Merges pasted judges into the current rows: empty rows are filled first, an email already listed is skipped
 * (case-insensitive), and the list never grows past MAX_INVITE_ROWS. Returns the rows and how many were left out.
 */
export function mergeRows(rows: InviteRowDraft[], pasted: { fullName: string; email: string }[]) {
  const next = rows.filter((r) => r.fullName.trim() || r.email.trim());
  const seen = new Set(next.map((r) => r.email.trim().toLowerCase()).filter(Boolean));
  let skipped = 0;
  for (const p of pasted) {
    const key = p.email.toLowerCase();
    if (seen.has(key)) continue;
    if (next.length >= MAX_INVITE_ROWS) {
      skipped += 1;
      continue;
    }
    seen.add(key);
    next.push(newRow(p.fullName, p.email));
  }
  return { rows: next.length > 0 ? next : [newRow()], skipped };
}

/** Problems of each row before sending, by row key ("" = fine). Fully empty rows are ignored. */
export function validateRows(rows: InviteRowDraft[]): Record<number, string> {
  const errors: Record<number, string> = {};
  const counts = new Map<string, number>();
  for (const r of rows) {
    const e = r.email.trim().toLowerCase();
    if (e) counts.set(e, (counts.get(e) ?? 0) + 1);
  }
  for (const r of rows) {
    const email = r.email.trim();
    if (!email && !r.fullName.trim()) continue;
    if (!email) errors[r.key] = "Nhập email.";
    else if (!isEmail(email)) errors[r.key] = "Email không hợp lệ.";
    else if ((counts.get(email.toLowerCase()) ?? 0) > 1) errors[r.key] = "Email bị trùng.";
  }
  return errors;
}

/** The rows to send: non-empty ones, trimmed; an empty name is left out (only needed for an email with no account). */
export function toInviteBody(rows: InviteRowDraft[]): JudgeInviteRow[] {
  return rows
    .filter((r) => r.email.trim())
    .map((r) => {
      const fullName = r.fullName.trim();
      return fullName ? { email: r.email.trim(), fullName } : { email: r.email.trim() };
    });
}

export const OUTCOME_TEXT: Record<Exclude<JudgeInviteOutcome, "Failed">, string> = {
  AccountCreated: "Đã tạo tài khoản và gửi link đặt mật khẩu",
  Added: "Đã thêm",
  AlreadyJudge: "Đã là giám khảo",
};

export const MAX_EXCEL_BYTES = 1024 * 1024;

/** Checked before sending: a .xlsx file of at most 1 MB. Returns the problem, or "" when the file is fine. */
export function checkExcelFile(file: File): string {
  if (!/\.xlsx$/i.test(file.name)) return "Chỉ nhận file Excel .xlsx.";
  if (file.size > MAX_EXCEL_BYTES) return "File vượt quá 1 MB.";
  if (file.size === 0) return "File trống.";
  return "";
}

/** "12 KB", "0,9 MB": the size shown next to the chosen file. */
export const fileSizeLabel = (bytes: number): string =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;

/** Muted badge colours per outcome (a failure shows its message in red instead). */
export const OUTCOME_BADGE: Record<JudgeInviteOutcome, string> = {
  AccountCreated: "bg-ap-success/15 text-label",
  Added: "bg-accent-soft text-accent",
  AlreadyJudge: "bg-canvas-secondary text-label-secondary",
  Failed: "bg-ap-danger/10 text-ap-danger",
};
