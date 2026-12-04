import { getAbsoluteApiBaseUrl } from "./apiOrigin";

/** What the BE accepts for a cover image. */
export const COVER_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const COVER_IMAGE_ACCEPT = ".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp";
export const COVER_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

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
  if (file.size > COVER_IMAGE_MAX_BYTES) return "Ảnh vượt quá 5 MB. Hãy chọn ảnh nhỏ hơn.";
  if (file.size === 0) return "Tệp ảnh trống.";
  return null;
}

/** The first letter of a competition's name, for the placeholder. */
export function coverInitial(title: string | null | undefined): string {
  const letter = Array.from((title ?? "").trim())[0];
  return letter ? letter.toLocaleUpperCase("vi-VN") : "G";
}

/** The BE message of a failed upload/delete, with a Vietnamese fallback per status. */
export function coverErrorMessage(err: unknown, fallback: string): string {
  const e = (err ?? {}) as { status?: number; statusCode?: number; message?: string };
  const status = e.status || e.statusCode;
  if (e.message && typeof e.message === "string" && e.message.trim()) return e.message;
  if (status === 400) return "Ảnh không hợp lệ (sai định dạng, quá dung lượng hoặc không phải ảnh).";
  if (status === 403) return "Bạn không có quyền đổi ảnh bìa của giải này.";
  if (status === 409) return "Giải đang bị khoá, không thể đổi ảnh bìa.";
  return fallback;
}
