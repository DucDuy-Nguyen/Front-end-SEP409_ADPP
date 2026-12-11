import React, { useId, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Loader2, Upload, X } from "lucide-react";
import organizerApi from "../../../../api/organizerApi";
import type { JudgeInviteResult } from "../../../../types";
import { badge, errorMessage, primaryBtn } from "../../shared/organizerUi";
import { OUTCOME_BADGE, OUTCOME_TEXT, checkExcelFile, fileSizeLabel } from "./judgeInvite";

interface Props {
  competitionId: number;
  /** Reloads the judge list after an import went through. */
  onChanged: () => Promise<void> | void;
  /** Tells the form an import is running (it cannot be closed meanwhile). */
  onBusyChange?: (busy: boolean) => void;
}

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * "Nhập từ Excel": the template to fill (Họ tên, Email), a drop zone for one .xlsx of at most 1 MB, then
 * POST …/judges/invite-excel. The results are listed by Excel row; a refusal (wrong format, over 50 rows,
 * not the owner) shows right under the drop zone.
 */
const JudgeExcelImport: React.FC<Props> = ({ competitionId, onChanged, onBusyChange }) => {
  const inputId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [templateError, setTemplateError] = useState("");
  const [summary, setSummary] = useState("");
  const [results, setResults] = useState<JudgeInviteResult[] | null>(null);

  const pick = (f: File | null | undefined) => {
    if (!f) return;
    const problem = checkExcelFile(f);
    setError(problem);
    setFile(problem ? null : f);
  };

  const clearFile = () => {
    setFile(null);
    setError("");
    if (inputRef.current) inputRef.current.value = "";
  };

  const downloadTemplate = async () => {
    setDownloading(true);
    setTemplateError("");
    try {
      await organizerApi.downloadJudgeInviteTemplate();
    } catch (err) {
      setTemplateError(errorMessage(err, "Không tải được file mẫu."));
    } finally {
      setDownloading(false);
    }
  };

  const send = async () => {
    if (!file) return;
    // Checked again: the file may have been picked by a path that skipped pick()
    const problem = checkExcelFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    setSending(true);
    onBusyChange?.(true);
    setError("");
    try {
      const res = await organizerApi.inviteJudgesExcel(competitionId, file, window.location.origin);
      if (!res?.success) {
        setError(res?.message || "Không nhập được file.");
        return;
      }
      const list = Array.isArray(res.data?.results) ? res.data.results : [];
      setResults([...list].sort((a, b) => (a.row ?? 0) - (b.row ?? 0)));
      setSummary(res.message || "");
      clearFile();
    } catch (err) {
      setError(errorMessage(err, "Không nhập được file."));
      return;
    } finally {
      setSending(false);
      onBusyChange?.(false);
    }
    // The import went through: a failed reload must not read as a failed import
    try {
      await onChanged();
    } catch {
      /* the list reloads on the next change */
    }
  };

  return (
    <div className="space-y-(--s-4)" data-testid="judge-excel-import">
      <div className="flex flex-wrap items-center justify-between gap-(--s-3)">
        <p className="text-(length:--text-callout) text-label-secondary">
          File .xlsx có 2 cột <span className="font-medium text-label">Họ tên</span>, <span className="font-medium text-label">Email</span>, tối đa 50 dòng.
        </p>
        <button
          type="button"
          onClick={() => void downloadTemplate()}
          disabled={downloading}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-ap-pill px-(--s-2) text-(length:--text-callout) font-medium text-accent hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:opacity-60"
        >
          {downloading ? <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
          Tải file mẫu
        </button>
      </div>
      {templateError && (
        <p role="alert" className="text-(length:--text-caption) text-ap-danger">
          {templateError}
        </p>
      )}

      {file ? (
        <div className="flex items-center gap-(--s-3) rounded-ap-lg bg-canvas-secondary p-(--s-4)">
          <FileSpreadsheet size={28} className="shrink-0 text-ap-success" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium" data-testid="excel-file-name">
              {file.name}
            </p>
            <p className="text-(length:--text-caption) text-label-secondary">{fileSizeLabel(file.size)}</p>
          </div>
          <button
            type="button"
            onClick={clearFile}
            disabled={sending}
            aria-label="Bỏ file đã chọn"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-label-secondary hover:bg-elevated hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:opacity-40"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          data-testid="excel-dropzone"
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            pick(e.dataTransfer.files?.[0]);
          }}
          className={`flex cursor-pointer flex-col items-center justify-center gap-(--s-2) rounded-ap-lg border-2 border-dashed px-(--s-5) py-(--s-7) text-center transition-colors duration-(--t-fast) ease-ap focus-within:ring-4 focus-within:ring-accent/30 ${
            dragging ? "border-accent bg-accent-soft" : error ? "border-ap-danger/50 bg-canvas-secondary" : "border-separator bg-canvas-secondary hover:border-accent/50"
          }`}
        >
          <Upload size={24} className="text-accent" aria-hidden="true" />
          <span className="text-(length:--text-callout) font-medium text-label">Kéo thả file vào đây hoặc chọn file</span>
          <span className="text-(length:--text-caption) text-label-secondary">Chỉ nhận .xlsx, tối đa 1 MB</span>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={`.xlsx,${XLSX_MIME}`}
            aria-label="Chọn file Excel"
            aria-describedby={error ? errorId : undefined}
            className="sr-only"
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </label>
      )}

      {error && (
        <p id={errorId} role="alert" data-testid="excel-error" className="flex items-start gap-(--s-2) text-(length:--text-callout) text-ap-danger">
          <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      <div className="flex justify-end">
        <button type="button" onClick={() => void send()} disabled={!file || sending} className={primaryBtn}>
          {sending ? <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Upload size={16} aria-hidden="true" />}
          {sending ? "Đang nhập..." : "Nhập và gửi lời mời"}
        </button>
      </div>

      {results && (
        <section aria-labelledby="excel-results-title" data-testid="excel-results" className="overflow-hidden rounded-ap-lg bg-canvas-secondary">
          <div className="space-y-0.5 px-(--s-4) pt-(--s-4) pb-(--s-3)">
            <h4 id="excel-results-title" className="text-(length:--text-callout) font-semibold">
              Kết quả nhập
            </h4>
            {summary && (
              <p role="status" data-testid="excel-summary" className="text-(length:--text-callout) text-label-secondary">
                {summary}
              </p>
            )}
          </div>
          {results.length > 0 && (
            <table className="w-full text-left text-(length:--text-callout)">
              <thead className="sr-only">
                <tr>
                  <th scope="col">Dòng</th>
                  <th scope="col">Email</th>
                  <th scope="col">Kết quả</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-separator border-t border-separator">
                {results.map((r, i) => (
                  <tr key={`${r.row ?? "x"}-${r.email}-${i}`} data-testid={`excel-result-${r.row ?? i}`} className="align-top">
                    <td className="w-24 whitespace-nowrap px-(--s-4) py-(--s-3) tabular-nums text-label-secondary">Dòng {r.row ?? "?"}</td>
                    <td className="min-w-0 px-(--s-2) py-(--s-3)">
                      <p className="break-all font-medium">{r.email || "(trống)"}</p>
                      {r.fullName && <p className="text-(length:--text-caption) text-label-secondary">{r.fullName}</p>}
                    </td>
                    <td className="px-(--s-4) py-(--s-3) text-right">
                      {r.outcome === "Failed" ? (
                        <span className="text-ap-danger">{r.message || "Không mời được."}</span>
                      ) : (
                        <span className={`${badge} ${OUTCOME_BADGE[r.outcome] ?? OUTCOME_BADGE.AlreadyJudge}`}>
                          {r.outcome !== "AlreadyJudge" && <CheckCircle2 size={13} aria-hidden="true" />}
                          {OUTCOME_TEXT[r.outcome as keyof typeof OUTCOME_TEXT] ?? r.outcome}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
};

export default JudgeExcelImport;
