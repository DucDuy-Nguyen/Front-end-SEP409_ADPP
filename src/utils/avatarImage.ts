import { resolveImageUrl } from "./competitionImage";

export const AVATAR_ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type AvatarAllowedMime = (typeof AVATAR_ALLOWED_MIME_TYPES)[number];

export const AVATAR_ACCEPT = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";
export const AVATAR_MAX_INPUT_BYTES = 50 * 1024 * 1024; // 50 MB
export const AVATAR_OUTPUT_MAX_DIMENSION = 512; // 512 x 512 px max
export const AVATAR_TARGET_MAX_BYTES = 300 * 1024; // < 300 KB target
export const AVATAR_MAX_DECODE_PIXELS = 40_000_000; // 40 MP memory guard
export const AVATAR_DEFAULT_WEBP_QUALITY = 0.88;

export const AVATAR_MESSAGES = {
  selectPrompt: "Chọn ảnh đại diện (tối đa 50 MB).",
  processing: "Đang xử lý ảnh...",
  uploading: "Đang cập nhật ảnh đại diện...",
  uploadSuccess: "Cập nhật ảnh đại diện thành công.",
  removeSuccess: "Đã gỡ ảnh đại diện.",
  fileTooLarge: "Dung lượng ảnh không được vượt quá 50 MB.",
  unsupportedFormat: "Định dạng ảnh không được hỗ trợ.",
  processFailed: "Không thể xử lý ảnh. Vui lòng chọn ảnh khác.",
  uploadFailed: "Không thể cập nhật ảnh đại diện. Vui lòng thử lại.",
  pixelLimitExceeded: "Không thể xử lý ảnh. Vui lòng chọn ảnh khác.",
} as const;

/**
 * Resolves an avatar URL (relative "/api/users/..." or absolute http/https/data/blob).
 * Ignores empty or legacy Swagger placeholder "string".
 */
export function resolveAvatarUrl(avatarUrl: string | null | undefined): string | null {
  const raw = (avatarUrl ?? "").trim();
  if (!raw || raw.toLowerCase() === "string") return null;
  return resolveImageUrl(raw);
}

/** Formats bytes cleanly for UI display. */
export function formatAvatarFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 1 : 2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Inspects actual file header magic bytes (JPEG, PNG, WebP).
 * Prevents renamed/spoofed files from bypassing extension/MIME checks.
 */
export function detectImageMimeFromBytes(bytes: Uint8Array): AvatarAllowedMime | null {
  if (bytes.length < 3) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

/**
 * Reads the first 12 bytes of a File/Blob safely (works in browsers and jsdom/Vitest).
 */
async function readHeaderBytes(file: Blob): Promise<Uint8Array> {
  const slice = file.slice(0, 12);
  if (typeof slice.arrayBuffer === "function") {
    const buffer = await slice.arrayBuffer();
    return new Uint8Array(buffer);
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(new Error("Failed to read file header"));
    reader.readAsArrayBuffer(slice);
  });
}

export type AvatarValidationResult =
  | { ok: true; detectedMime: AvatarAllowedMime }
  | { ok: false; error: string };

/**
 * Validates size (<= 50 MB, > 0) and actual binary signature (JPEG/PNG/WebP).
 */
export async function validateAvatarFile(file: File): Promise<AvatarValidationResult> {
  if (!file || file.size <= 0) {
    return { ok: false, error: AVATAR_MESSAGES.processFailed };
  }

  if (file.size > AVATAR_MAX_INPUT_BYTES) {
    return { ok: false, error: AVATAR_MESSAGES.fileTooLarge };
  }

  try {
    const head = await readHeaderBytes(file);
    const detectedMime = detectImageMimeFromBytes(head);
    if (!detectedMime) {
      return { ok: false, error: AVATAR_MESSAGES.unsupportedFormat };
    }
    return { ok: true, detectedMime };
  } catch {
    return { ok: false, error: AVATAR_MESSAGES.processFailed };
  }
}

/** Guard against excessively large pixel dimensions that could exhaust browser memory. */
export function validateImageDimensions(width: number, height: number): string | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return AVATAR_MESSAGES.processFailed;
  }
  if (width * height > AVATAR_MAX_DECODE_PIXELS) {
    return AVATAR_MESSAGES.pixelLimitExceeded;
  }
  return null;
}

export interface AvatarCropRect {
  /** Source X in natural image pixels */
  sx: number;
  /** Source Y in natural image pixels */
  sy: number;
  /** Square source crop width/height in natural image pixels */
  sSize: number;
}

export interface OptimizedAvatarResult {
  file: File;
  width: number;
  height: number;
  sizeBytes: number;
  contentType: string;
}

export interface DecodedAvatarSource {
  drawable: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

/**
 * Decodes an avatar image while honoring phone EXIF orientation and guarding max pixel count.
 */
export async function decodeAvatarImage(file: File): Promise<DecodedAvatarSource> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      const dimError = validateImageDimensions(bitmap.width, bitmap.height);
      if (dimError) {
        bitmap.close?.();
        throw new Error(dimError);
      }
      return {
        drawable: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close?.(),
      };
    } catch (err) {
      if (err instanceof Error && err.message === AVATAR_MESSAGES.pixelLimitExceeded) {
        throw err;
      }
      // Fall through to HTMLImageElement fallback
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(AVATAR_MESSAGES.processFailed));
      el.src = objectUrl;
    });

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const dimError = validateImageDimensions(width, height);
    if (dimError) {
      URL.revokeObjectURL(objectUrl);
      throw new Error(dimError);
    }

    return {
      drawable: img,
      width,
      height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

/**
 * Computes a centered 1:1 square crop rect with pan offset (in normalized -1..1 viewport units) and zoom (>= 1).
 */
export function computeSquareCropRect(
  naturalWidth: number,
  naturalHeight: number,
  zoom: number,
  panXRatio: number,
  panYRatio: number
): AvatarCropRect {
  const safeZoom = Math.max(1, Math.min(4, zoom));
  const baseSide = Math.min(naturalWidth, naturalHeight);
  const sSize = Math.max(1, Math.min(baseSide, baseSide / safeZoom));

  const maxOffsetX = Math.max(0, (naturalWidth - sSize) / 2);
  const maxOffsetY = Math.max(0, (naturalHeight - sSize) / 2);

  const clampedPanX = Math.max(-1, Math.min(1, panXRatio));
  const clampedPanY = Math.max(-1, Math.min(1, panYRatio));

  const centerX = naturalWidth / 2 - clampedPanX * maxOffsetX;
  const centerY = naturalHeight / 2 - clampedPanY * maxOffsetY;

  const sx = Math.max(0, Math.min(naturalWidth - sSize, centerX - sSize / 2));
  const sy = Math.max(0, Math.min(naturalHeight - sSize, centerY - sSize / 2));

  return { sx, sy, sSize };
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality);
  });
}

/**
 * Crops the decoded image to a 1:1 square, resizes to <= 512x512, strips metadata via Canvas,
 * encodes to WebP (quality 85-90%, stepping down if needed to stay under 300 KB), with JPEG fallback.
 */
export async function optimizeAvatarFromSource(
  source: DecodedAvatarSource,
  crop: AvatarCropRect,
  originalFileName = "avatar"
): Promise<OptimizedAvatarResult> {
  const dimError = validateImageDimensions(source.width, source.height);
  if (dimError) {
    throw new Error(dimError);
  }

  const baseTarget = Math.max(1, Math.min(AVATAR_OUTPUT_MAX_DIMENSION, Math.round(crop.sSize)));
  const dimensionsToTry = baseTarget > 384 ? [baseTarget, 384, 256] : baseTarget > 256 ? [baseTarget, 256] : [baseTarget];
  const qualitiesToTry = [AVATAR_DEFAULT_WEBP_QUALITY, 0.85, 0.78, 0.7, 0.6];

  let bestBlob: Blob | null = null;
  let bestDim = baseTarget;
  let bestMime = "image/webp";

  for (const dim of dimensionsToTry) {
    const canvas = document.createElement("canvas");
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error(AVATAR_MESSAGES.processFailed);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, dim, dim);
    ctx.drawImage(source.drawable, crop.sx, crop.sy, crop.sSize, crop.sSize, 0, 0, dim, dim);

    for (const q of qualitiesToTry) {
      let blob = await canvasToBlob(canvas, "image/webp", q);
      let mime = "image/webp";

      // Some older browsers silently fall back to image/png when webp is unsupported
      if (!blob || blob.type !== "image/webp") {
        blob = await canvasToBlob(canvas, "image/jpeg", q);
        mime = "image/jpeg";
      }

      if (!blob || blob.size === 0) continue;

      if (!bestBlob || blob.size < bestBlob.size) {
        bestBlob = blob;
        bestDim = dim;
        bestMime = mime;
      }

      if (blob.size <= AVATAR_TARGET_MAX_BYTES) {
        const ext = mime === "image/webp" ? ".webp" : ".jpg";
        const baseName = originalFileName.replace(/\.[^.]+$/, "") || "avatar";
        const optimizedFile = new File([blob], `${baseName}${ext}`, { type: mime });
        return {
          file: optimizedFile,
          width: dim,
          height: dim,
          sizeBytes: blob.size,
          contentType: mime,
        };
      }
    }
  }

  if (!bestBlob) {
    throw new Error(AVATAR_MESSAGES.processFailed);
  }

  const ext = bestMime === "image/webp" ? ".webp" : ".jpg";
  const baseName = originalFileName.replace(/\.[^.]+$/, "") || "avatar";
  const optimizedFile = new File([bestBlob], `${baseName}${ext}`, { type: bestMime });

  return {
    file: optimizedFile,
    width: bestDim,
    height: bestDim,
    sizeBytes: bestBlob.size,
    contentType: bestMime,
  };
}
