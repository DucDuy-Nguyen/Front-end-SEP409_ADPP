import { getAbsoluteApiBaseUrl } from "./apiOrigin";

/** What the BE accepts for a cover image. */
export const COVER_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const COVER_IMAGE_ACCEPT = ".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp";
export const MAX_COVER_IMAGE_SIZE = 50 * 1024 * 1024;
export const COVER_IMAGE_MAX_BYTES = MAX_COVER_IMAGE_SIZE;

const MAX_COVER_WIDTH = 1920;
const MAX_DECODE_PIXELS = 40_000_000;
const WEBP_QUALITY = 0.88;

/**
 * The BE gives a path relative to its gateway ("/api/competitions/{id}/image?v=…").
 * - VITE_API_BASE_URL absolute ("https://gw.example.com/api"): the path is put on that origin.
 * - Dev through the Vite proxy ("/api" or unset): the path stays as it is.
 * An absolute URL (http(s), data:, blob:) is returned untouched; empty → null.
 */
export function resolveImageUrl(imageUrl: string | null | undefined): string | null {
  const raw = (imageUrl ?? "").trim();
  if (!raw) return null;
  if (/^(https?:|data:|blob:)/i.test(raw) || raw.startsWith("//")) return raw;

  const path = raw.startsWith("/") ? raw : `/${raw}`;
  const apiBase = getAbsoluteApiBaseUrl();
  if (!apiBase) return path;

  try {
    const base = new URL(apiBase);
    const basePath = base.pathname.replace(/\/+$/, "");
    // "/api/competitions/…" on a base that already ends in "/api": keep one "/api"
    if (basePath && (path === basePath || path.startsWith(`${basePath}/`) || path.startsWith(`${basePath}?`))) {
      return `${base.origin}${path}`;
    }
    return `${base.origin}${basePath}${path}`;
  } catch {
    return path;
  }
}

/** Client-side check before uploading; null when the file is fine. */
export function validateCoverFile(file: File): string | null {
  const name = file.name.toLowerCase();
  const typeOk = (COVER_IMAGE_TYPES as readonly string[]).includes(file.type) || (!file.type && /\.(png|jpe?g|webp)$/.test(name));
  if (!typeOk) return "Chỉ nhận ảnh PNG, JPG hoặc WebP.";
  if (file.size > MAX_COVER_IMAGE_SIZE) return "Ảnh vượt quá 50 MB. Vui lòng chọn ảnh nhỏ hơn.";
  if (file.size === 0) return "Tệp ảnh trống.";
  return null;
}

export function formatCoverFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 1 : 2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Optimizes large cover images client-side (WebP, max width 1920px, quality 88%)
 * while preserving aspect ratio and safely falling back to the original file if unsupported.
 */
export async function optimizeCoverImage(file: File): Promise<File> {
  if (
    typeof document === "undefined" ||
    typeof createImageBitmap !== "function" ||
    file.size <= 400 * 1024
  ) {
    return file;
  }

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    if (width <= 0 || height <= 0 || width * height > MAX_DECODE_PIXELS) {
      return file;
    }

    const scale = width > MAX_COVER_WIDTH ? MAX_COVER_WIDTH / width : 1;
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.drawImage(bitmap, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/webp", WEBP_QUALITY)
    );
    if (!blob || blob.size === 0 || blob.size >= file.size) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "cover";
    return new File([blob], `${baseName}.webp`, { type: "image/webp" });
  } catch {
    return file;
  } finally {
    bitmap?.close?.();
  }
}

/** The first letter of a competition's name, for the placeholder. */
export function coverInitial(title: string | null | undefined): string {
  const letter = Array.from((title ?? "").trim())[0];
  return letter ? letter.toLocaleUpperCase("vi-VN") : "G";
}

/** The BE message of a failed upload/delete, with a Vietnamese fallback per status. */
export function coverErrorMessage(err: unknown, fallback: string): string {
  const e = (err ?? {}) as { status?: number; statusCode?: number; message?: string; response?: { status?: number } };
  const status = e.status || e.statusCode || e.response?.status;
  const rawMsg = typeof e.message === "string" ? e.message.trim() : "";
  const isGenericEnglish =
    !rawMsg ||
    /^Request failed with status code \d+$/i.test(rawMsg) ||
    /^Network Error$/i.test(rawMsg) ||
    /timeout of \d+ms exceeded/i.test(rawMsg);

  if (status === 401) return "Phiên đăng nhập đã hết hạn.";
  if (status === 403) return "Bạn không có quyền chỉnh sửa ảnh bìa.";
  if (status === 404) return "Không tìm thấy cuộc thi hoặc dịch vụ tải ảnh.";
  if (status === 413) return "Dung lượng ảnh vượt quá giới hạn.";
  if (status === 415) return "Định dạng ảnh không được hỗ trợ.";
  if (status === 500) return "Hệ thống không thể lưu ảnh. Vui lòng thử lại.";
  if (status === 502 || status === 503) return "Không thể kết nối dịch vụ tải ảnh.";
  if (!isGenericEnglish) return rawMsg;
  if (status === 400) return "Ảnh không hợp lệ (sai định dạng, quá dung lượng hoặc không phải ảnh).";
  if (status === 409) return "Giải đang bị khoá, không thể đổi ảnh bìa.";
  return fallback;
}
