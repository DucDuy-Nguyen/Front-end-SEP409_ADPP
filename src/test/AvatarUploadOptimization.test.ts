import { describe, it, expect } from "vitest";
import {
  AVATAR_MAX_INPUT_BYTES,
  AVATAR_MESSAGES,
  computeSquareCropRect,
  detectImageMimeFromBytes,
  resolveAvatarUrl,
  validateAvatarFile,
  validateImageDimensions,
} from "../utils/avatarImage";

const JPEG_HEADER = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const PNG_HEADER = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const WEBP_HEADER = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
const FAKE_TEXT_HEADER = new TextEncoder().encode("Not a real image file");

function mockSizedFile(name: string, type: string, header: Uint8Array, fakeSize: number): File {
  const file = new File([header as BlobPart], name, { type });
  Object.defineProperty(file, "size", { value: fakeSize });
  return file;
}

describe("Avatar Upload Validation, Magic Bytes, Pixel Guard & 1:1 Crop", () => {
  it("TC01-TC05: accepts valid JPEG, PNG, and WebP files from 1 MB up to exact 50 MB limit", async () => {
    const cases = [
      mockSizedFile("1mb.jpg", "image/jpeg", JPEG_HEADER, 1 * 1024 * 1024),
      mockSizedFile("5mb.png", "image/png", PNG_HEADER, 5 * 1024 * 1024),
      mockSizedFile("10mb.webp", "image/webp", WEBP_HEADER, 10 * 1024 * 1024),
      mockSizedFile("25mb.jpg", "image/jpeg", JPEG_HEADER, 25 * 1024 * 1024),
      mockSizedFile("50mb.png", "image/png", PNG_HEADER, AVATAR_MAX_INPUT_BYTES),
    ];

    for (const file of cases) {
      const result = await validateAvatarFile(file);
      expect(result.ok).toBe(true);
    }
  });

  it("TC06: rejects files larger than 50 MB with exact Vietnamese message", async () => {
    const oversized = mockSizedFile("51mb.jpg", "image/jpeg", JPEG_HEADER, AVATAR_MAX_INPUT_BYTES + 1);
    const result = await validateAvatarFile(oversized);
    expect(result).toEqual({ ok: false, error: AVATAR_MESSAGES.fileTooLarge });
  });

  it("TC07: detects JPEG, PNG, and WebP accurately from binary headers", () => {
    expect(detectImageMimeFromBytes(JPEG_HEADER)).toBe("image/jpeg");
    expect(detectImageMimeFromBytes(PNG_HEADER)).toBe("image/png");
    expect(detectImageMimeFromBytes(WEBP_HEADER)).toBe("image/webp");
    expect(detectImageMimeFromBytes(FAKE_TEXT_HEADER)).toBeNull();
  });

  it("TC08: rejects spoofed/fake image files even if extension and MIME claim image/jpeg", async () => {
    const spoofed = mockSizedFile("spoofed.jpg", "image/jpeg", FAKE_TEXT_HEADER, 2048);
    const result = await validateAvatarFile(spoofed);
    expect(result).toEqual({ ok: false, error: AVATAR_MESSAGES.unsupportedFormat });
  });

  it("TC09: rejects images whose pixel count exceeds safe 40 MP memory guard", () => {
    expect(validateImageDimensions(4000, 3000)).toBeNull(); // 12 MP ok
    expect(validateImageDimensions(10000, 5000)).toBe(AVATAR_MESSAGES.pixelLimitExceeded); // 50 MP rejected
    expect(validateImageDimensions(0, 500)).toBe(AVATAR_MESSAGES.processFailed);
  });

  it("TC11: computes strict 1:1 square crop without stretching across zoom and pan", () => {
    const landscape = computeSquareCropRect(1920, 1080, 1, 0, 0);
    expect(landscape.sSize).toBe(1080);
    expect(landscape.sx).toBe(420);
    expect(landscape.sy).toBe(0);

    const zoomed = computeSquareCropRect(1920, 1080, 2, 0.5, -0.5);
    expect(zoomed.sSize).toBe(540);
    expect(zoomed.sx).toBeGreaterThanOrEqual(0);
    expect(zoomed.sx + zoomed.sSize).toBeLessThanOrEqual(1920);
    expect(zoomed.sy).toBeGreaterThanOrEqual(0);
    expect(zoomed.sy + zoomed.sSize).toBeLessThanOrEqual(1080);
  });

  it("resolves managed relative avatar URLs and ignores legacy 'string' placeholder", () => {
    expect(resolveAvatarUrl("/api/users/42/avatar/abc123.webp")).toContain("/api/users/42/avatar/abc123.webp");
    expect(resolveAvatarUrl("https://cdn.example.com/a.webp")).toBe("https://cdn.example.com/a.webp");
    expect(resolveAvatarUrl("string")).toBeNull();
    expect(resolveAvatarUrl("")).toBeNull();
  });
});
