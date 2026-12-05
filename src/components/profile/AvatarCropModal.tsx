import React, { useEffect, useRef, useState } from "react";
import { Loader2, RotateCcw, Upload, X, ZoomIn, ZoomOut } from "lucide-react";
import {
  AVATAR_MESSAGES,
  computeSquareCropRect,
  decodeAvatarImage,
  DecodedAvatarSource,
  formatAvatarFileSize,
  optimizeAvatarFromSource,
  OptimizedAvatarResult,
} from "../../utils/avatarImage";

interface AvatarCropModalProps {
  file: File | null;
  isUploading?: boolean;
  onCancel: () => void;
  onConfirm: (result: OptimizedAvatarResult) => Promise<void> | void;
}

const PREVIEW_SIZE = 280;

const AvatarCropModal: React.FC<AvatarCropModalProps> = ({
  file,
  isUploading = false,
  onCancel,
  onConfirm,
}) => {
  const [source, setSource] = useState<DecodedAvatarSource | null>(null);
  const [decoding, setDecoding] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0); // normalized -1..1
  const [panY, setPanY] = useState(0); // normalized -1..1
  const [dragging, setDragging] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; startPanX: number; startPanY: number } | null>(null);

  useEffect(() => {
    if (!file) {
      setSource(null);
      setError("");
      setZoom(1);
      setPanX(0);
      setPanY(0);
      return;
    }

    let cancelled = false;
    let decoded: DecodedAvatarSource | null = null;
    setDecoding(true);
    setError("");
    setZoom(1);
    setPanX(0);
    setPanY(0);

    decodeAvatarImage(file)
      .then((res) => {
        if (cancelled) {
          res.cleanup();
          return;
        }
        decoded = res;
        setSource(res);
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = err instanceof Error && err.message ? err.message : AVATAR_MESSAGES.processFailed;
        setError(msg);
      })
      .finally(() => {
        if (!cancelled) setDecoding(false);
      });

    return () => {
      cancelled = true;
      decoded?.cleanup();
    };
  }, [file]);

  // Redraw 1:1 square preview canvas whenever source / zoom / pan changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !source) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const crop = computeSquareCropRect(source.width, source.height, zoom, panX, panY);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
    ctx.drawImage(source.drawable, crop.sx, crop.sy, crop.sSize, crop.sSize, 0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
  }, [source, zoom, panX, panY]);

  if (!file) return null;

  const busy = decoding || processing || isUploading;

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!source || busy) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startPanX: panX,
      startPanY: panY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragging || !dragStartRef.current || !source) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const sensitivity = 1.6 / PREVIEW_SIZE;
    setPanX(Math.max(-1, Math.min(1, dragStartRef.current.startPanX + dx * sensitivity)));
    setPanY(Math.max(-1, Math.min(1, dragStartRef.current.startPanY + dy * sensitivity)));
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleReset = () => {
    setZoom(1);
    setPanX(0);
    setPanY(0);
  };

  const handleConfirm = async () => {
    if (!source || busy) return;
    setError("");
    setProcessing(true);
    try {
      const crop = computeSquareCropRect(source.width, source.height, zoom, panX, panY);
      const optimized = await optimizeAvatarFromSource(source, crop, file.name);
      await onConfirm(optimized);
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : AVATAR_MESSAGES.processFailed;
      setError(msg);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Cắt và tối ưu ảnh đại diện"
      data-testid="avatar-crop-modal"
    >
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0C131F]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Chỉnh sửa ảnh đại diện
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Kéo để căn chỉnh, thu phóng tỷ lệ 1:1 (tự động tối ưu WebP ≤ 512×512)
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Đóng"
            className="rounded-xl p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="flex flex-col items-center">
            <div
              className="relative flex items-center justify-center overflow-hidden rounded-2xl border-2 border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-900"
              style={{ width: PREVIEW_SIZE, height: PREVIEW_SIZE }}
            >
              {decoding ? (
                <div className="flex flex-col items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <Loader2 size={24} className="animate-spin text-[#0B5ED7]" />
                  <span>{AVATAR_MESSAGES.processing}</span>
                </div>
              ) : source ? (
                <>
                  <canvas
                    ref={canvasRef}
                    width={PREVIEW_SIZE}
                    height={PREVIEW_SIZE}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    className={`h-full w-full touch-none select-none ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
                  />
                  {/* Circular overlay guide showing how avatar appears in round frames */}
                  <div className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/80 shadow-[0_0_0_9999px_rgba(15,23,42,0.35)]" />
                </>
              ) : (
                <span className="px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  {AVATAR_MESSAGES.processFailed}
                </span>
              )}
            </div>

            <div className="mt-2.5 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>Ảnh gốc: {formatAvatarFileSize(file.size)}</span>
              {source && (
                <>
                  <span>•</span>
                  <span>
                    {source.width} × {source.height} px
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Zoom slider */}
          {source && (
            <div className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-900/70">
              <ZoomOut size={16} className="shrink-0 text-slate-500 dark:text-slate-400" />
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                disabled={busy}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                aria-label="Thu phóng ảnh đại diện"
                className="h-1.5 w-full cursor-pointer accent-[#0B5ED7]"
              />
              <ZoomIn size={16} className="shrink-0 text-slate-500 dark:text-slate-400" />
              <button
                type="button"
                disabled={busy}
                onClick={handleReset}
                title="Đặt lại khung cắt"
                className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                <RotateCcw size={14} />
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={busy || !source}
            onClick={handleConfirm}
            data-testid="avatar-crop-confirm"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B5ED7] px-4 py-2 text-xs font-bold text-white shadow-xs transition-all hover:bg-[#0a4fb4] disabled:opacity-50 cursor-pointer"
          >
            {busy ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>{isUploading ? AVATAR_MESSAGES.uploading : AVATAR_MESSAGES.processing}</span>
              </>
            ) : (
              <>
                <Upload size={14} />
                <span>Lưu ảnh đại diện</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AvatarCropModal;
