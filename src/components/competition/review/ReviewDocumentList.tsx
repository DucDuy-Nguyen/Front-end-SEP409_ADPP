import React, { useEffect, useRef, useState } from "react";
import { Download, Eye, File as FileIcon, FileImage, FileText, Loader2, Trash2, X } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import type { CompetitionDocumentDto } from "../../../types/competitionReview.types";
import { formatLocalDateTime } from "../../../utils/competitionTime";
import { canPreview, documentKind, formatBytes } from "../../../utils/competitionReview";
import { errorMessage } from "../../../pages/organizer/shared/organizerUi";

interface Props {
  competitionId: number;
  documents: CompetitionDocumentDto[];
  /** Delete buttons (only when the review is editable) */
  onDelete?: (doc: CompetitionDocumentDto) => void;
  deletingId?: number | null;
  /** PDF and images open in a modal ("Xem") besides "Tải về" */
  allowPreview?: boolean;
}

const KIND_ICON = { pdf: FileText, word: FileText, image: FileImage, other: FileIcon } as const;

const saveBlob = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const iconBtn =
  "inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-label-secondary transition-colors duration-(--t-fast) hover:bg-canvas-secondary hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-50";

/** The files of a competition: a row each with its icon, name, type, size, date, note; download (a blob, with the JWT) and delete. */
const ReviewDocumentList: React.FC<Props> = ({ competitionId, documents, onDelete, deletingId, allowPreview }) => {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rowError, setRowError] = useState<{ id: number; message: string } | null>(null);
  const [preview, setPreview] = useState<{ doc: CompetitionDocumentDto; url: string } | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  // The blob URL of a preview lives as long as the modal
  useEffect(() => {
    if (!preview) return;
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setPreview(null);
      // Tab stays inside the modal
      if (e.key === "Tab" && dialogRef.current) {
        const items = dialogRef.current.querySelectorAll<HTMLElement>("button, iframe, [href]");
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      URL.revokeObjectURL(preview.url);
      opener?.focus?.();
    };
  }, [preview]);

  const fetchBlob = async (doc: CompetitionDocumentDto) => {
    const blob = await competitionApi.downloadDocument(competitionId, doc.documentId);
    // The type comes from the file name, never from a header: a file can not turn itself into a page that runs scripts
    const kind = documentKind(doc.fileName, doc.contentType);
    const ext = doc.fileName.split(".").pop()?.toLowerCase();
    const type = kind === "pdf" ? "application/pdf" : kind === "image" ? (ext === "png" ? "image/png" : "image/jpeg") : "application/octet-stream";
    return new Blob([blob], { type });
  };

  const run = async (doc: CompetitionDocumentDto, then: (blob: Blob) => void) => {
    setBusyId(doc.documentId);
    setRowError(null);
    try {
      then(await fetchBlob(doc));
    } catch (err) {
      setRowError({ id: doc.documentId, message: errorMessage(err, "Không tải được file.") });
    } finally {
      setBusyId(null);
    }
  };

  if (documents.length === 0) {
    return <p className="text-(length:--text-callout) text-label-secondary">Chưa có giấy tờ nào.</p>;
  }

  return (
    <>
      <ul className="divide-y divide-separator" aria-label="Giấy tờ đã tải lên">
        {documents.map((d) => {
          const Icon = KIND_ICON[documentKind(d.fileName, d.contentType)];
          const busy = busyId === d.documentId;
          const customNameMatch = d.documentType === "OTHER" && d.note ? d.note.match(/^\[([^\]]+)\]\s*(.*)$/) : null;
          const displayTypeLabel = customNameMatch ? `${d.documentTypeLabel}: ${customNameMatch[1]}` : d.documentTypeLabel;
          const displayNote = customNameMatch ? customNameMatch[2].trim() : d.note;
          return (
            <li key={d.documentId} data-testid="review-document" className="py-(--s-3)">
              <div className="flex items-start gap-(--s-3)">
                <span aria-hidden="true" className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-ap-md bg-canvas-secondary text-accent">
                  <Icon size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-(length:--text-callout) font-medium text-label">{d.fileName}</p>
                  <p className="text-(length:--text-caption) text-label-secondary">
                    {displayTypeLabel} · {formatBytes(d.sizeBytes)} · {formatLocalDateTime(d.uploadedAt)}
                  </p>
                  {displayNote && <p className="mt-0.5 text-(length:--text-caption) text-label-secondary">Ghi chú: {displayNote}</p>}
                </div>
                <div className="flex shrink-0 items-center">
                  {allowPreview && canPreview(d.fileName, d.contentType) && (
                    <button
                      type="button"
                      aria-label={`Xem ${d.fileName}`}
                      title="Xem"
                      disabled={busy}
                      onClick={() => void run(d, (blob) => setPreview({ doc: d, url: URL.createObjectURL(blob) }))}
                      className={iconBtn}
                    >
                      <Eye size={17} aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`Tải về ${d.fileName}`}
                    title="Tải về"
                    disabled={busy}
                    onClick={() => void run(d, (blob) => saveBlob(blob, d.fileName))}
                    className={iconBtn}
                  >
                    {busy ? <Loader2 size={17} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Download size={17} aria-hidden="true" />}
                  </button>
                  {onDelete && (
                    <button
                      type="button"
                      aria-label={`Xóa ${d.fileName}`}
                      title="Xóa"
                      disabled={deletingId === d.documentId}
                      onClick={() => onDelete(d)}
                      className={`${iconBtn} hover:bg-ap-danger/10 hover:text-ap-danger`}
                    >
                      <Trash2 size={17} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
              {rowError?.id === d.documentId && (
                <p role="alert" className="mt-(--s-2) pl-[52px] text-(length:--text-caption) text-ap-danger">
                  {rowError.message}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      {preview && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Xem ${preview.doc.fileName}`}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-(--scrim) p-4 backdrop-blur-sm animate-fade-in motion-reduce:animate-none"
          onClick={(e) => e.target === e.currentTarget && setPreview(null)}
        >
          <div className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-ap-xl bg-elevated shadow-ap-lg">
            <div className="flex items-center justify-between gap-(--s-3) border-b border-separator px-(--s-5) py-(--s-3)">
              <p className="truncate text-(length:--text-callout) font-medium">{preview.doc.fileName}</p>
              <button ref={closeRef} type="button" onClick={() => setPreview(null)} aria-label="Đóng" className={iconBtn}>
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 bg-canvas-secondary">
              {documentKind(preview.doc.fileName, preview.doc.contentType) === "image" ? (
                <img src={preview.url} alt={preview.doc.fileName} className="h-full w-full object-contain" />
              ) : (
                <iframe title={preview.doc.fileName} src={preview.url} className="h-full w-full border-0" />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ReviewDocumentList;
