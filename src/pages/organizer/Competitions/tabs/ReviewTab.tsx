import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, ChevronDown, ChevronUp, FileText, Loader2, RefreshCw, UploadCloud } from "lucide-react";
import competitionApi from "../../../../api/competitionApi";
import AppToast from "../../../../components/common/AppToast";
import ReviewStatusCard from "../../../../components/competition/review/ReviewStatusCard";
import ReviewDocumentList from "../../../../components/competition/review/ReviewDocumentList";
import { useNotificationCreated } from "../../../../hooks/useNotificationCreated";
import { useCompetitionUpdated } from "../../../../hooks/useCompetitionStarted";
import { useOrganizerTerms, TERMS_UPDATED_NOTICE } from "../../../../components/terms/OrganizerTermsGate";
import TermsModal from "../../../../components/terms/TermsModal";
import termsApi from "../../../../api/termsApi";
import { useTermsDocument } from "../../../../hooks/useTermsDocument";
import { TERMS_CODES, errorCode } from "../../../../types/terms.types";
import type { CompetitionDetail } from "../../../../types";
import type { CompetitionDocumentDto, CompetitionReviewResponse } from "../../../../types/competitionReview.types";
import { DOCUMENT_ACCEPT, formatBytes, validateDocumentFile } from "../../../../utils/competitionReview";
import ConfirmSheet from "../../shared/ConfirmSheet";
import { openRegistrationConfirm } from "../../shared/competitionActions";
import { errorMessage, fieldClass, primaryBtn, secondaryBtn, surface } from "../../shared/organizerUi";

interface Props {
  competition: CompetitionDetail;
  /** Reload the competition (its approvalStatus changed) */
  onChanged: () => Promise<void> | void;
  /** A toast to show on arrival ("Đã tạo giải. …") */
  initialNotice?: string;
}

const NOTE_MAX = 1000;
const REVIEW_NOTIFICATIONS = ["COMPETITION_APPROVED", "COMPETITION_REVIEW_REJECTED"];

interface RequiredDocumentGuide {
  nameVi: string;
  nameEn: string;
  requirement: string;
  required?: boolean;
}

const REQUIRED_DOCUMENT_GUIDES: RequiredDocumentGuide[] = [
  { nameVi: "Kế hoạch tổ chức giải đấu", nameEn: "Tournament Proposal", requirement: "Bắt buộc", required: true },
  { nameVi: "Điều lệ giải đấu", nameEn: "Tournament Regulations", requirement: "Bắt buộc", required: true },
  { nameVi: "Danh sách ban tổ chức", nameEn: "Organizing Committee List", requirement: "Bắt buộc", required: true },
  { nameVi: "Danh sách ban giám khảo", nameEn: "Adjudicator List", requirement: "Trước khi khai mạc" },
  { nameVi: "Văn bản chấp thuận tổ chức", nameEn: "Tournament Approval Letter", requirement: "Nếu tổ chức dưới danh nghĩa trường hoặc đơn vị khác" },
  { nameVi: "Chính sách hoàn phí", nameEn: "Refund Policy", requirement: "Nếu có thu phí" },
  { nameVi: "Minh chứng nguồn tiền giải thưởng", nameEn: "Prize Funding Evidence", requirement: "Nếu có giải thưởng bằng tiền" },
  { nameVi: "Poster giải đấu", nameEn: "Tournament Poster", requirement: "Không bắt buộc" },
];

type Confirm = "submit" | "withdraw" | "open" | { kind: "delete"; doc: CompetitionDocumentDto };

/** "Duyệt giải": the papers of a competition, sending them to an admin, and what the admin answered. */
const ReviewTab: React.FC<Props> = ({ competition, onChanged, initialNotice }) => {
  const id = competition.competitionId;
  const [review, setReview] = useState<CompetitionReviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(initialNotice ?? "");

  // Upload
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [docType, setDocType] = useState("");
  const [customDocName, setCustomDocName] = useState("");
  const [docNote, setDocNote] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Submit / withdraw / delete / open
  const [requestNote, setRequestNote] = useState("");
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [guideOpen, setGuideOpen] = useState(true);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      try {
        const res = await competitionApi.getReview(id);
        if (res?.success && res.data) setReview(res.data);
        else setError(res?.message || "Không tải được thông tin duyệt giải.");
      } catch (err) {
        setError(errorMessage(err, "Không tải được thông tin duyệt giải."));
      } finally {
        setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    void load();
  }, [load]);

  // The admin answered while this tab is open
  useNotificationCreated((n) => {
    if (!REVIEW_NOTIFICATIONS.includes(n.type)) return;
    if (Number((n.data as { competitionId?: unknown } | null)?.competitionId) !== Number(id)) return;
    void load(true);
    void onChanged();
  });

  useCompetitionUpdated((e) => {
    if (Number(e.competitionId) !== Number(id)) return;
    if (e.kind === "review" || e.kind === "status") {
      void load(true);
      void onChanged();
    }
  });

  // The type to offer first: a required one that is still missing
  useEffect(() => {
    if (!review || docType) return;
    const first = review.documentTypes.find((t) => review.missingDocumentTypes.includes(t.code)) ?? review.documentTypes[0];
    if (first) setDocType(first.code);
  }, [review, docType]);

  const pickFile = (f: File | null | undefined) => {
    if (!f || !review) return;
    setFile(f);
    setFileError(validateDocumentFile(f, review.maxDocumentBytes) ?? "");
  };

  const clearFile = () => {
    setFile(null);
    setFileError("");
    setProgress(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const upload = async () => {
    if (!file || !review || !docType || fileError || progress !== null) return;
    const invalid = validateDocumentFile(file, review.maxDocumentBytes);
    if (invalid) return setFileError(invalid);
    setProgress(0);
    setFileError("");
    try {
      const trimmedCustomName = docType.toUpperCase() === "OTHER" ? customDocName.trim() : "";
      const trimmedNote = docNote.trim();
      const combinedNote = trimmedCustomName
        ? trimmedNote
          ? `[${trimmedCustomName}] ${trimmedNote}`
          : `[${trimmedCustomName}]`
        : trimmedNote;
      await competitionApi.uploadDocument(id, file, docType, combinedNote, setProgress);
      clearFile();
      setCustomDocName("");
      setDocNote("");
      setToast("Đã tải giấy tờ lên");
      await load(true);
    } catch (err) {
      // The Backend also reads the real content: its message belongs to this file
      setFileError(errorMessage(err, "Không tải được file."));
      setProgress(null);
    }
  };

  const terms = useOrganizerTerms();
  // Sending for review: the organizer ticks the terms (read in a dialog) and the version read is recorded first
  const orgTerms = useTermsDocument("organizer", confirm === "submit");
  const [termsAgreed, setTermsAgreed] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [termsNotice, setTermsNotice] = useState("");
  useEffect(() => {
    if (confirm !== "submit") {
      setTermsAgreed(false);
      setTermsOpen(false);
    }
  }, [confirm]);

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setDialogError("");
    try {
      await action();
    } catch (err) {
      setBusy(false);
      if (terms.isRequiredError(err)) {
        // Sending for review needs the organizer terms: the reading screen opens
        terms.openGate();
        setDialogError("Bạn cần đọc và đồng ý Quy định dành cho ban tổ chức trước khi gửi duyệt.");
        return;
      }
      setDialogError(errorMessage(err));
      // 409: someone changed it meanwhile
      if ((err as { status?: number })?.status === 409) void load(true);
      return;
    }
    setConfirm(null);
    setToast(done);
    try {
      await load(true);
      await onChanged();
    } finally {
      setBusy(false);
    }
  };

  const onConfirm = () => {
    if (confirm === "submit") {
      return void run(async () => {
        const doc = orgTerms.terms ?? (await orgTerms.reload());
        if (!doc) throw { message: "Không tải được quy định. Vui lòng thử lại." };
        try {
          await termsApi.acceptOrganizer(doc.version);
        } catch (err) {
          if (errorCode(err) === TERMS_CODES.versionOutdated) {
            // The terms changed meanwhile: fetch the new text and read again
            await orgTerms.reload();
            setTermsAgreed(false);
            setTermsNotice(TERMS_UPDATED_NOTICE);
            setTermsOpen(true);
            throw { message: TERMS_UPDATED_NOTICE };
          }
          throw err;
        }
        return competitionApi.submitReview(id, requestNote);
      }, "Đã gửi duyệt");
    }
    if (confirm === "withdraw") return void run(() => competitionApi.withdrawReview(id), "Đã rút lại yêu cầu duyệt");
    if (confirm === "open") return void run(() => competitionApi.openRegistration(id), "Đã mở đăng ký");
    if (confirm && typeof confirm === "object") {
      const doc = confirm.doc;
      setDeletingId(doc.documentId);
      void run(() => competitionApi.deleteDocument(id, doc.documentId), "Đã xóa giấy tờ").finally(() => setDeletingId(null));
    }
  };

  if (loading && !review) {
    return (
      <div role="status" className={`${surface} flex items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary`}>
        <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
        Đang tải...
      </div>
    );
  }

  if (!review) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
        <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
        <span className="min-w-0 flex-1">{error || "Không tải được thông tin duyệt giải."}</span>
        <button type="button" onClick={() => void load()} className={secondaryBtn}>
          <RefreshCw size={14} aria-hidden="true" /> Thử lại
        </button>
      </div>
    );
  }

  const status = review.approvalStatus;
  const full = review.documents.length >= review.maxDocuments;
  const missing = review.missingDocumentTypes.map((code) => review.documentTypes.find((t) => t.code === code)?.label ?? code);
  const canOpen = status === "Approved" && String(competition.status) === "Draft";
  const showSubmit = status === "NotSubmitted" || status === "Rejected";
  const uploading = progress !== null;

  const confirmCopy =
    confirm === "submit"
      ? {
          title: status === "Rejected" ? "Gửi lại để duyệt?" : "Gửi duyệt giải?",
          message: `Sau khi gửi, giải và giấy tờ sẽ bị khóa đến khi admin xử lý. Thời gian duyệt dự kiến ${review.expectedWorkingDays} ngày làm việc. Khi giải được duyệt, hệ thống trừ 1 quyền tổ chức; bị từ chối thì không mất quyền.`,
          confirmLabel: status === "Rejected" ? "Gửi lại" : "Gửi duyệt",
        }
      : confirm === "withdraw"
        ? { title: "Rút lại yêu cầu?", message: "Giải và giấy tờ được mở khóa để bạn chỉnh sửa. Bạn có thể gửi duyệt lại sau.", confirmLabel: "Rút lại" }
        : confirm === "open"
          ? { title: "Mở đăng ký?", message: openRegistrationConfirm(competition) ?? "Mở đăng ký cho giải này?", confirmLabel: "Mở đăng ký" }
          : confirm && typeof confirm === "object"
            ? { title: "Xóa giấy tờ?", message: `Xóa "${confirm.doc.fileName}"? Thao tác này không hoàn tác được.`, confirmLabel: "Xóa", destructive: true }
            : null;

  return (
    <div className="space-y-(--s-5)">
      {error && (
        <div role="alert" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          {error}
        </div>
      )}

      <ReviewStatusCard
        review={review}
        action={
          canOpen ? (
            <button type="button" onClick={() => { setDialogError(""); setConfirm("open"); }} className={primaryBtn}>
              Mở đăng ký
            </button>
          ) : status === "Pending" ? (
            <button type="button" onClick={() => { setDialogError(""); setConfirm("withdraw"); }} className={secondaryBtn}>
              Rút lại yêu cầu
            </button>
          ) : undefined
        }
      />

      <section className={`${surface} space-y-(--s-4) p-(--s-5)`} aria-labelledby="review-docs-title">
        <div className="flex items-baseline justify-between gap-(--s-3)">
          <h2 id="review-docs-title" className="text-(length:--text-headline) font-semibold">
            Giấy tờ
          </h2>
          <span className="text-(length:--text-caption) text-label-secondary tabular-nums">
            {review.documents.length}/{review.maxDocuments}
          </span>
        </div>

        <div className="overflow-hidden rounded-ap-md border border-separator bg-canvas-secondary/60">
          <button
            type="button"
            onClick={() => setGuideOpen((v) => !v)}
            aria-expanded={guideOpen}
            className="flex w-full cursor-pointer items-center justify-between gap-(--s-2) px-(--s-4) py-(--s-3) text-left text-(length:--text-callout) font-medium text-label transition-colors hover:bg-canvas-secondary"
          >
            <span className="flex items-center gap-(--s-2)">
              <FileText size={16} className="shrink-0 text-accent" aria-hidden="true" />
              <span>Hồ sơ đăng ký tổ chức giải đấu (tài liệu cần nộp)</span>
            </span>
            {guideOpen ? (
              <ChevronUp size={16} className="shrink-0 text-label-secondary" aria-hidden="true" />
            ) : (
              <ChevronDown size={16} className="shrink-0 text-label-secondary" aria-hidden="true" />
            )}
          </button>

          {guideOpen && (
            <div className="space-y-(--s-3) border-t border-separator px-(--s-4) py-(--s-3)">
              <p className="text-(length:--text-caption) text-label-secondary">
                Mỗi lần tạo giải đấu chính thức, Ban tổ chức nên cung cấp đầy đủ các tài liệu sau để Admin xem xét và phê duyệt nhanh chóng:
              </p>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-(length:--text-caption)">
                  <thead>
                    <tr className="border-b border-separator text-label-secondary">
                      <th className="py-2 pr-3 font-semibold">Tên tài liệu</th>
                      <th className="py-2 pr-3 font-semibold">Tên tiếng Anh</th>
                      <th className="py-2 font-semibold">Yêu cầu đề xuất</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-separator/70">
                    {REQUIRED_DOCUMENT_GUIDES.map((item) => (
                      <tr key={item.nameEn}>
                        <td className="py-2 pr-3 font-medium text-label">{item.nameVi}</td>
                        <td className="py-2 pr-3 text-label-secondary">{item.nameEn}</td>
                        <td className="py-2">
                          {item.required ? (
                            <span className="inline-flex items-center rounded-full bg-ap-danger/10 px-2 py-0.5 text-[11px] font-semibold text-ap-danger">
                              {item.requirement}
                            </span>
                          ) : (
                            <span className="text-label-secondary">{item.requirement}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-label-tertiary">
                Lưu ý: Tối đa {review.maxDocuments} tệp (PDF, DOC, DOCX, PNG, JPG · tối đa {formatBytes(review.maxDocumentBytes)}/tệp). Bạn có thể ghi chú tên từng tài liệu khi tải lên để Admin dễ đối chiếu.
              </p>
            </div>
          )}
        </div>

        {missing.length > 0 && status !== "Approved" && (
          <p data-testid="review-missing" role="note" className="rounded-ap-md bg-ap-warning/15 p-(--s-3) text-(length:--text-callout) text-label">
            Còn thiếu giấy tờ bắt buộc: <strong className="font-semibold">{missing.join(", ")}</strong>
          </p>
        )}

        <ReviewDocumentList
          competitionId={id}
          documents={review.documents}
          onDelete={review.canEdit ? (doc) => { setDialogError(""); setConfirm({ kind: "delete", doc }); } : undefined}
          deletingId={deletingId}
        />

        {review.canEdit && (
          <div data-testid="review-upload" className="space-y-(--s-3) border-t border-separator pt-(--s-4)">
            {full ? (
              <p className="text-(length:--text-callout) text-label-secondary">Tối đa {review.maxDocuments} giấy tờ</p>
            ) : (
              <>
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    pickFile(e.dataTransfer.files?.[0]);
                  }}
                  className={`flex flex-col items-center gap-(--s-2) rounded-ap-lg border-2 border-dashed p-(--s-5) text-center transition-colors duration-(--t-fast) ${
                    dragging ? "border-accent bg-accent-soft" : "border-separator bg-canvas-secondary"
                  }`}
                >
                  <UploadCloud size={22} className="text-accent" aria-hidden="true" />
                  <p className="text-(length:--text-callout) text-label-secondary">Kéo thả file vào đây, hoặc</p>
                  <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} className={secondaryBtn}>
                    Chọn file
                  </button>
                  <p className="text-(length:--text-caption) text-label-tertiary">
                    PDF, DOC, DOCX, PNG, JPG · tối đa {formatBytes(review.maxDocumentBytes)}
                  </p>
                  <input
                    ref={inputRef}
                    type="file"
                    accept={DOCUMENT_ACCEPT}
                    aria-label="Chọn file giấy tờ"
                    className="sr-only"
                    onChange={(e) => pickFile(e.target.files?.[0])}
                  />
                </div>

                {file && (
                  <div data-testid="review-selected-file" className="space-y-(--s-3) rounded-ap-lg bg-canvas-secondary p-(--s-4)">
                    <div className="flex items-center justify-between gap-(--s-3)">
                      <p className="min-w-0 truncate text-(length:--text-callout) font-medium">
                        {file.name} <span className="font-normal text-label-secondary">· {formatBytes(file.size)}</span>
                      </p>
                      <button type="button" onClick={clearFile} disabled={uploading} className="cursor-pointer text-(length:--text-caption) font-medium text-accent hover:underline disabled:opacity-50">
                        Bỏ chọn
                      </button>
                    </div>
                    {fileError && (
                      <p role="alert" className="text-(length:--text-caption) text-ap-danger">
                        {fileError}
                      </p>
                    )}
                    <div className="grid gap-(--s-3) sm:grid-cols-2">
                      <label className="space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
                        Loại giấy tờ
                        <select
                          value={docType}
                          onChange={(e) => {
                            const next = e.target.value;
                            setDocType(next);
                            if (next.toUpperCase() !== "OTHER") setCustomDocName("");
                          }}
                          disabled={uploading}
                          className={`${fieldClass} border-separator bg-elevated`}
                        >
                          {review.documentTypes.map((t) => (
                            <option key={t.code} value={t.code}>
                              {t.label}
                              {t.required ? " *" : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                      {docType.toUpperCase() === "OTHER" && (
                        <label className="space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
                          Tên giấy tờ (không bắt buộc)
                          <input
                            value={customDocName}
                            onChange={(e) => setCustomDocName(e.target.value)}
                            maxLength={150}
                            disabled={uploading}
                            placeholder="VD: Chính sách hoàn phí, Poster giải đấu..."
                            className={`${fieldClass} border-separator bg-elevated`}
                          />
                        </label>
                      )}
                      <label
                        className={`space-y-1 text-(length:--text-caption) font-medium text-label-secondary ${
                          docType.toUpperCase() === "OTHER" ? "sm:col-span-2" : ""
                        }`}
                      >
                        Ghi chú (không bắt buộc)
                        <input
                          value={docNote}
                          onChange={(e) => setDocNote(e.target.value)}
                          maxLength={500}
                          disabled={uploading}
                          placeholder="Nhập ghi chú thêm cho quản trị viên (nếu có)..."
                          className={`${fieldClass} border-separator bg-elevated`}
                        />
                      </label>
                    </div>
                    {uploading && (
                      <div
                        role="progressbar"
                        aria-label="Đang tải lên"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={progress ?? 0}
                        className="h-1.5 overflow-hidden rounded-full bg-separator"
                      >
                        <div className="h-full rounded-full bg-accent transition-[width] duration-(--t-fast)" style={{ width: `${progress}%` }} />
                      </div>
                    )}
                    <button type="button" onClick={() => void upload()} disabled={uploading || Boolean(fileError) || !docType} className={primaryBtn}>
                      {uploading && <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                      {uploading ? `Đang tải ${progress}%` : "Tải lên"}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </section>

      {showSubmit && (
        <section className={`${surface} space-y-(--s-3) p-(--s-5)`} aria-labelledby="review-submit-title">
          <h2 id="review-submit-title" className="text-(length:--text-headline) font-semibold">
            {status === "Rejected" ? "Sửa xong, gửi lại" : "Gửi duyệt"}
          </h2>
          <label className="block space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
            Lời nhắn cho admin (không bắt buộc)
            <textarea
              value={requestNote}
              onChange={(e) => setRequestNote(e.target.value.slice(0, NOTE_MAX))}
              rows={3}
              maxLength={NOTE_MAX}
              className={`${fieldClass} h-auto py-(--s-3)`}
            />
            <span className="block text-right tabular-nums text-label-tertiary">
              {requestNote.length}/{NOTE_MAX}
            </span>
          </label>
          <button
            type="button"
            disabled={!review.canSubmit}
            onClick={() => {
              setDialogError("");
              setConfirm("submit");
            }}
            className={primaryBtn}
          >
            {status === "Rejected" ? "Gửi lại" : "Gửi duyệt"}
          </button>
        </section>
      )}

      {confirm && confirmCopy && (
        <ConfirmSheet
          title={confirmCopy.title}
          message={confirmCopy.message}
          confirmLabel={confirmCopy.confirmLabel}
          destructive={"destructive" in confirmCopy ? confirmCopy.destructive : undefined}
          busy={busy}
          error={dialogError}
          confirmDisabled={confirm === "submit" && !termsAgreed}
          onConfirm={onConfirm}
          onCancel={() => setConfirm(null)}
        >
          {confirm === "submit" && (
            <label className="flex cursor-pointer items-start gap-(--s-3) rounded-ap-md border border-separator bg-canvas-secondary/80 px-(--s-4) py-(--s-3) text-(length:--text-callout) transition-colors hover:border-accent/40">
              <input
                type="checkbox"
                checked={termsAgreed}
                onChange={(e) => setTermsAgreed(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-accent"
              />
              <span className="min-w-0 leading-relaxed text-label">
                Tôi đã đọc và đồng ý{" "}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setTermsNotice("");
                    setTermsOpen(true);
                  }}
                  className="inline cursor-pointer text-left font-medium text-accent underline decoration-accent/40 underline-offset-2 transition-colors hover:decoration-accent"
                >
                  Quy định dành cho ban tổ chức
                </button>
              </span>
            </label>
          )}
        </ConfirmSheet>
      )}
      {termsOpen && (
        <TermsModal terms={orgTerms.terms} loading={orgTerms.loading} error={orgTerms.error} notice={termsNotice} onRetry={() => void orgTerms.reload()} onClose={() => setTermsOpen(false)} />
      )}

      {toast && <AppToast message={toast} onClose={() => setToast("")} />}
    </div>
  );
};

export default ReviewTab;
