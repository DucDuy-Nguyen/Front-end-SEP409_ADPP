import type { CompetitionApprovalStatus } from "../types/competitionReview.types";

/** What the file picker offers; the Backend also checks the real content of each file. */
export const DOCUMENT_ACCEPT = ".pdf,.doc,.docx,.png,.jpg,.jpeg";
const ALLOWED_EXTENSIONS = ["pdf", "doc", "docx", "png", "jpg", "jpeg"];

export const APPROVAL_LABEL: Record<CompetitionApprovalStatus, string> = {
  NotSubmitted: "Chưa gửi duyệt",
  Pending: "Đang chờ duyệt",
  Approved: "Đã duyệt",
  Rejected: "Bị từ chối",
};

/** Colour = meaning only. */
export const APPROVAL_TONE: Record<CompetitionApprovalStatus, string> = {
  NotSubmitted: "bg-canvas-secondary text-label-secondary",
  Pending: "bg-ap-warning/15 text-label",
  Approved: "bg-ap-success/15 text-label",
  Rejected: "bg-ap-danger/10 text-ap-danger",
};

export const approvalLabel = (s?: string | null) => (s && s in APPROVAL_LABEL ? APPROVAL_LABEL[s as CompetitionApprovalStatus] : "");
export const approvalTone = (s?: string | null) =>
  s && s in APPROVAL_TONE ? APPROVAL_TONE[s as CompetitionApprovalStatus] : "bg-canvas-secondary text-label-secondary";

export const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "")} MB`;
};

const extensionOf = (name: string) => (name.includes(".") ? name.split(".").pop()!.toLowerCase() : "");

/** The reason a file must not be sent, or null. Nothing is sent to the Backend when this says no. */
export const validateDocumentFile = (file: { name: string; size: number }, maxBytes: number): string | null => {
  if (!ALLOWED_EXTENSIONS.includes(extensionOf(file.name))) {
    return "Chỉ nhận file PDF, DOC, DOCX, PNG, JPG.";
  }
  if (file.size <= 0) return "File rỗng.";
  if (file.size > maxBytes) return `File vượt quá ${formatBytes(maxBytes)}.`;
  return null;
};

export type DocumentKind = "pdf" | "image" | "word" | "other";

export const documentKind = (fileName: string, contentType?: string): DocumentKind => {
  const ext = extensionOf(fileName);
  if (ext === "pdf" || contentType === "application/pdf") return "pdf";
  if (["png", "jpg", "jpeg"].includes(ext) || contentType?.startsWith("image/")) return "image";
  if (["doc", "docx"].includes(ext)) return "word";
  return "other";
};

/** PDF and images can be shown in a modal; Word files are downloaded. */
export const canPreview = (fileName: string, contentType?: string) => {
  const k = documentKind(fileName, contentType);
  return k === "pdf" || k === "image";
};

/** Hours until `iso` (negative when it is past); null when unknown. */
export const hoursUntil = (iso?: string | null, now: number = Date.now()): number | null => {
  if (!iso) return null;
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(iso);
  const t = new Date(hasZone ? iso : `${iso}Z`).getTime();
  return Number.isNaN(t) ? null : (t - now) / 3_600_000;
};
