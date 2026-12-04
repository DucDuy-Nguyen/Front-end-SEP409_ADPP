import React, { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, ImagePlus, RefreshCw, Trash2, Upload } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import CompetitionCover from "./CompetitionCover";
import {
  COVER_IMAGE_ACCEPT,
  coverErrorMessage,
  formatCoverFileSize,
  optimizeCoverImage,
  validateCoverFile,
} from "../../../utils/competitionImage";

interface Props {
  /** Absent while creating: the file is only picked (onPendingFileChange) and uploaded once the competition exists. */
  competitionId?: number | null;
  title: string;
  imageUrl?: string | null;
  /** E.g. a blocked competition: look, no change. */
  disabled?: boolean;
  /** After an upload or a delete, with the new imageUrl (null when removed). */
  onChange?: (imageUrl: string | null) => void;
  /** Create mode: the chosen (valid) file, or null when it is cleared. */
  onPendingFileChange?: (file: File | null) => void;
}

const btn =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-(--s-2) rounded-ap-pill px-(--s-5) text-(length:--text-callout) font-medium transition-[background-color,color,transform] duration-(--t-fast) ease-ap active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-60";
const primary = `${btn} bg-accent text-accent-contrast hover:bg-accent-hover focus-visible:ring-accent/40`;
const secondary = `${btn} bg-canvas-secondary text-label hover:bg-accent-soft hover:text-accent focus-visible:ring-accent/30`;
const danger = `${btn} bg-ap-danger/10 text-ap-danger hover:bg-ap-danger/15 focus-visible:ring-ap-danger/30`;

/** "Ảnh bìa" of a competition (organizer): 16:9, drag-and-drop or pick, preview, progress, change, delete. */
const CompetitionCoverEditor: React.FC<Props> = ({ competitionId, title, imageUrl = null, disabled = false, onChange, onPendingFileChange }) => {
  const deferred = competitionId == null;
  const inputId = useId();
  const hintId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState<string | null>(imageUrl);
  const [pendingCover, setPendingCover] = useState<{ file: File; url: string } | null>(null);
  const pending = pendingCover?.file ?? null;
  const preview = pendingCover?.url ?? null;
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const busy = progress !== null || deleting;

  // The parent reloaded the competition: show its image
  const [seenProp, setSeenProp] = useState<string | null>(imageUrl);
  if (seenProp !== imageUrl) {
    setSeenProp(imageUrl);
    setCurrent(imageUrl);
  }

  // The object URL of a picked file is released when it is replaced, cleared, or on unmount
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview]
  );

  const choose = (file: File | undefined | null) => {
    if (!file || disabled || busy) return;
    setConfirmDelete(false);
    const problem = validateCoverFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setPendingCover({ file, url: URL.createObjectURL(file) });
    if (deferred) onPendingFileChange?.(file);
  };

  const clearPending = () => {
    setPendingCover(null);
    if (inputRef.current) inputRef.current.value = "";
    if (deferred) onPendingFileChange?.(null);
  };

  const openPicker = () => {
    if (!disabled && !busy) inputRef.current?.click();
  };

  const upload = async () => {
    if (!pending || competitionId == null) return;
    setError("");
    setProgress(0);
    try {
      const fileToUpload = await optimizeCoverImage(pending);
      const res = await competitionApi.uploadImage(competitionId, fileToUpload, setProgress);
      if (res?.success && res.data) {
        setCurrent(res.data.imageUrl ?? null);
        onChange?.(res.data.imageUrl ?? null);
        clearPending();
      } else {
        setError(res?.message || "Tải ảnh thất bại. Vui lòng thử lại.");
      }
    } catch (err) {
      setError(coverErrorMessage(err, "Tải ảnh thất bại. Vui lòng thử lại."));
    } finally {
      setProgress(null);
    }
  };

  const remove = async () => {
    if (competitionId == null) return;
    setError("");
    setDeleting(true);
    try {
      const res = await competitionApi.deleteImage(competitionId);
      if (res?.success) {
        setCurrent(null);
        onChange?.(null);
        setConfirmDelete(false);
      } else {
        setError(res?.message || "Không xoá được ảnh bìa.");
      }
    } catch (err) {
      setError(coverErrorMessage(err, "Không xoá được ảnh bìa."));
    } finally {
      setDeleting(false);
    }
  };

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    choose(e.dataTransfer.files?.[0]);
  };
  const onDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!disabled && !busy) setDragOver(true);
  };

  const hasImage = Boolean(current);
  const empty = !preview && !hasImage;

  return (
    <section aria-labelledby={`${inputId}-title`} data-testid="cover-editor" className="space-y-(--s-3)">
      <div className="flex flex-wrap items-baseline justify-between gap-(--s-2)">
        <h3 id={`${inputId}-title`} className="text-(length:--text-headline) font-semibold leading-(--leading-snug)">
          Ảnh bìa
        </h3>
        <p id={hintId} className="text-(length:--text-caption) text-label-secondary">
          PNG, JPG hoặc WebP · tối đa 50 MB · tỉ lệ 16:9
        </p>
      </div>

      <div
        data-testid="cover-dropzone"
        onDragOver={onDragOver}
        onDragEnter={onDragOver}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={`relative overflow-hidden rounded-ap-lg transition-shadow duration-(--t-base) ease-ap motion-reduce:transition-none ${
          dragOver ? "ring-4 ring-accent/40" : "ring-1 ring-separator"
        }`}
      >
        {preview ? (
          <img src={preview} alt={`Xem trước ảnh bìa ${title}`} data-testid="cover-preview" className="aspect-video w-full object-cover" />
        ) : hasImage ? (
          <CompetitionCover imageUrl={current} title={title || "Giải đấu"} size="banner" />
        ) : (
          <button
            type="button"
            onClick={openPicker}
            disabled={disabled || busy}
            aria-describedby={hintId}
            className="flex min-h-[150px] sm:min-h-[172px] w-full cursor-pointer flex-col items-center justify-center gap-(--s-2) bg-canvas-secondary px-(--s-5) py-6 text-center text-label-secondary transition-colors duration-(--t-fast) hover:bg-accent-soft hover:text-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none"
          >
            <ImagePlus size={28} aria-hidden="true" />
            <span className="text-(length:--text-callout) font-medium text-label">Kéo thả ảnh vào đây hoặc chọn tệp</span>
            <span className="text-(length:--text-caption)">Dung lượng ảnh tối đa: 50 MB.</span>
          </button>
        )}

        {progress !== null && (
          <div className="absolute inset-x-0 bottom-0 bg-(--glass-bg) px-(--s-4) py-(--s-3) backdrop-blur-md">
            <div className="mb-1 flex justify-between text-(length:--text-caption) text-label">
              <span>Đang tải ảnh lên...</span>
              <span className="tabular-nums">{progress}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="Tiến trình tải ảnh bìa"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              className="h-1.5 overflow-hidden rounded-full bg-separator"
            >
              <div className="h-full rounded-full bg-accent transition-[width] duration-(--t-base) ease-ap motion-reduce:transition-none" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={COVER_IMAGE_ACCEPT}
        aria-label="Chọn ảnh bìa"
        data-testid="cover-file-input"
        className="sr-only"
        tabIndex={-1}
        disabled={disabled || busy}
        onChange={(e) => {
          choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {error && (
        <div role="alert" className="flex items-start gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout) text-label">
          <AlertCircle size={16} className="mt-0.5 shrink-0 text-ap-danger" aria-hidden="true" />
          {error}
        </div>
      )}

      {confirmDelete ? (
        <div role="group" aria-label="Xác nhận xoá ảnh bìa" className="flex flex-wrap items-center gap-(--s-2) rounded-ap-md bg-canvas-secondary p-(--s-3)">
          <p className="mr-auto text-(length:--text-callout)">Xoá ảnh bìa? Giải sẽ hiển thị ảnh mặc định.</p>
          <button type="button" className={secondary} onClick={() => setConfirmDelete(false)} disabled={deleting}>
            Huỷ
          </button>
          <button type="button" className={danger} onClick={() => void remove()} disabled={deleting} autoFocus>
            {deleting ? <RefreshCw size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
            Xoá ảnh
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-(--s-2)">
          {pending && !deferred && (
            <button type="button" className={primary} onClick={() => void upload()} disabled={disabled || busy}>
              <Upload size={16} aria-hidden="true" />
              {progress !== null ? "Đang tải..." : "Tải ảnh lên"}
            </button>
          )}
          {pending && (
            <button type="button" className={secondary} onClick={clearPending} disabled={busy}>
              {deferred ? "Bỏ ảnh" : "Huỷ"}
            </button>
          )}
          {!empty && (
            <button type="button" className={secondary} onClick={openPicker} disabled={disabled || busy}>
              <ImagePlus size={16} aria-hidden="true" />
              Đổi ảnh
            </button>
          )}
          {hasImage && !pending && !deferred && (
            <button type="button" className={danger} onClick={() => setConfirmDelete(true)} disabled={disabled || busy}>
              <Trash2 size={16} aria-hidden="true" />
              Xoá ảnh
            </button>
          )}
        </div>
      )}
      {pending && (
        <p data-testid="cover-file-meta" className="text-(length:--text-caption) text-label-secondary">
          <span className="font-medium text-label">{pending.name}</span> · {formatCoverFileSize(pending.size)}
          {deferred ? " · Ảnh sẽ được tải lên ngay sau khi tạo giải." : ""}
        </p>
      )}
    </section>
  );
};

export default CompetitionCoverEditor;
