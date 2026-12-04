import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import axiosClient from "../api/axiosClient";
import CompetitionCover from "../components/competition/cover/CompetitionCover";
import CompetitionCoverEditor from "../components/competition/cover/CompetitionCoverEditor";
import AdminCoverPanel from "../components/competition/cover/AdminCoverPanel";
import { resolveImageUrl, validateCoverFile } from "../utils/competitionImage";

vi.mock("../api/axiosClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const put = vi.mocked(axiosClient.put);
const del = vi.mocked(axiosClient.delete);

const fileOf = (name: string, type: string, bytes = 1024) => new File([new Uint8Array(bytes)], name, { type });
const pick = (file: File) => fireEvent.change(screen.getByTestId("cover-file-input"), { target: { files: [file] } });

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => vi.unstubAllEnvs());

describe("resolveImageUrl", () => {
  it("keeps the relative path in dev (proxy /api)", () => {
    vi.stubEnv("VITE_API_BASE_URL", "/api");
    expect(resolveImageUrl("/api/competitions/5/image?v=3")).toBe("/api/competitions/5/image?v=3");
  });

  it("puts the path on the API origin when the base URL is absolute, without doubling /api", () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://gw.example.com/api/");
    expect(resolveImageUrl("/api/competitions/5/image?v=3")).toBe("https://gw.example.com/api/competitions/5/image?v=3");
  });

  it("returns null for no image and leaves absolute URLs alone", () => {
    expect(resolveImageUrl(null)).toBeNull();
    expect(resolveImageUrl("  ")).toBeNull();
    expect(resolveImageUrl("https://cdn.example.com/a.png")).toBe("https://cdn.example.com/a.png");
  });
});

describe("validateCoverFile", () => {
  it("accepts PNG/JPG/WebP up to 50 MB (5/10/25/50 MB) and refuses other types, empty or >50 MB files", () => {
    expect(validateCoverFile(fileOf("a.png", "image/png"))).toBeNull();
    expect(validateCoverFile(fileOf("5mb.png", "image/png", 5 * 1024 * 1024))).toBeNull();
    expect(validateCoverFile(fileOf("10mb.jpg", "image/jpeg", 10 * 1024 * 1024))).toBeNull();
    expect(validateCoverFile(fileOf("25mb.webp", "image/webp", 25 * 1024 * 1024))).toBeNull();
    expect(validateCoverFile(fileOf("50mb.png", "image/png", 50 * 1024 * 1024))).toBeNull();
    expect(validateCoverFile(fileOf("empty.png", "image/png", 0))).toMatch(/Tệp ảnh trống/);
    expect(validateCoverFile(fileOf("a.gif", "image/gif"))).toMatch(/PNG, JPG hoặc WebP/);
    expect(validateCoverFile(fileOf("a.jpg", "image/jpeg", 50 * 1024 * 1024 + 1))).toBe(
      "Ảnh vượt quá 50 MB. Vui lòng chọn ảnh nhỏ hơn."
    );
  });
});

describe("CompetitionCover", () => {
  it("shows the gradient placeholder with the first letter when imageUrl is null", () => {
    render(<CompetitionCover imageUrl={null} title="đấu trường ý tưởng" />);
    const ph = screen.getByTestId("competition-cover-placeholder");
    expect(ph).toHaveAccessibleName("đấu trường ý tưởng");
    expect(screen.getByTestId("competition-cover-initial")).toHaveAttribute("data-initial", "Đ");
    expect(screen.queryByTestId("competition-cover-image")).toBeNull();
  });

  it("renders a lazy, covering image with the name as alt, and falls back to the placeholder on error", () => {
    render(<CompetitionCover imageUrl="/api/competitions/5/image?v=1" title="Giải Mùa Xuân" />);
    const img = screen.getByTestId("competition-cover-image");
    expect(img).toHaveAttribute("alt", "Giải Mùa Xuân");
    expect(img).toHaveAttribute("loading", "lazy");
    expect(img).toHaveClass("object-cover");
    fireEvent.error(img);
    expect(screen.queryByTestId("competition-cover-image")).toBeNull();
    expect(screen.getByTestId("competition-cover-initial")).toHaveAttribute("data-initial", "G");
  });
});

describe("CompetitionCoverEditor", () => {
  it("blocks a wrong file type and a file over 50 MB on the client, while allowing 25 MB and showing file metadata", () => {
    render(<CompetitionCoverEditor competitionId={5} title="Giải A" imageUrl={null} />);
    expect(screen.getByText(/Dung lượng ảnh tối đa: 50 MB\./)).toBeInTheDocument();
    pick(fileOf("doc.pdf", "application/pdf"));
    expect(screen.getByRole("alert")).toHaveTextContent("Chỉ nhận ảnh PNG, JPG hoặc WebP.");
    pick(fileOf("big.png", "image/png", 50 * 1024 * 1024 + 1));
    expect(screen.getByRole("alert")).toHaveTextContent("Ảnh vượt quá 50 MB. Vui lòng chọn ảnh nhỏ hơn.");
    expect(screen.queryByTestId("cover-preview")).toBeNull();
    expect(screen.queryByRole("button", { name: /Tải ảnh lên/ })).toBeNull();
    expect(put).not.toHaveBeenCalled();

    pick(fileOf("hero-25mb.png", "image/png", 25 * 1024 * 1024));
    expect(screen.getByTestId("cover-preview")).toHaveAttribute("src", "blob:preview");
    expect(screen.getByTestId("cover-file-meta")).toHaveTextContent("hero-25mb.png · 25.0 MB");
  });

  it("previews, uploads as multipart field \"file\" and shows the new imageUrl", async () => {
    put.mockImplementation(async (_url, _body, config) => {
      config?.onUploadProgress?.({ loaded: 50, total: 100 } as never);
      return { success: true, message: "", data: { competitionId: 5, imageUrl: "/api/competitions/5/image?v=9", imageUpdatedAt: "2026-12-04T00:00:00Z" } };
    });
    const onChange = vi.fn();
    render(<CompetitionCoverEditor competitionId={5} title="Giải A" imageUrl={null} onChange={onChange} />);
    const file = fileOf("cover.png", "image/png");
    pick(file);
    expect(screen.getByTestId("cover-preview")).toHaveAttribute("src", "blob:preview");
    expect(put).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Tải ảnh lên/ }));

    await waitFor(() => expect(onChange).toHaveBeenCalledWith("/api/competitions/5/image?v=9"));
    const [url, body, config] = put.mock.calls[0];
    expect(url).toBe("/competitions/5/image");
    expect(body).toBeInstanceOf(FormData);
    const sent = (body as FormData).get("file") as File;
    expect(sent).toBeInstanceOf(File);
    expect([sent.name, sent.type, sent.size]).toEqual([file.name, file.type, file.size]);
    expect((config as { headers: Record<string, string> }).headers["Content-Type"]).toBe("multipart/form-data");
    expect(await screen.findByTestId("competition-cover-image")).toHaveAttribute("src", "/api/competitions/5/image?v=9");
    expect(screen.queryByTestId("cover-preview")).toBeNull();
    expect(screen.getByRole("button", { name: /Đổi ảnh/ })).toBeInTheDocument();
  });

  it("shows the BE message when the upload is refused", async () => {
    put.mockRejectedValue({ status: 409, message: "Giải đang bị khoá." });
    render(<CompetitionCoverEditor competitionId={5} title="Giải A" imageUrl={null} />);
    pick(fileOf("cover.jpg", "image/jpeg"));
    fireEvent.click(screen.getByRole("button", { name: /Tải ảnh lên/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Giải đang bị khoá.");
  });

  it("deletes the image after confirming and goes back to the placeholder", async () => {
    del.mockResolvedValue({ success: true, message: "", data: { competitionId: 5, imageUrl: null } } as never);
    const onChange = vi.fn();
    render(<CompetitionCoverEditor competitionId={5} title="Giải A" imageUrl="/api/competitions/5/image?v=2" onChange={onChange} />);
    expect(screen.getByTestId("competition-cover-image")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Xoá ảnh" }));
    expect(del).not.toHaveBeenCalled();
    const confirm = screen.getByRole("group", { name: "Xác nhận xoá ảnh bìa" });
    fireEvent.click(confirm.querySelector("button:last-child") as HTMLButtonElement);

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(null));
    expect(del).toHaveBeenCalledWith("/competitions/5/image");
    expect(await screen.findByRole("button", { name: /Kéo thả ảnh vào đây/ })).toBeInTheDocument();
    expect(screen.queryByTestId("competition-cover-image")).toBeNull();
  });

  it("create mode only hands the picked file back (no id yet, nothing uploaded)", () => {
    const onPending = vi.fn();
    render(<CompetitionCoverEditor title="Giải mới" onPendingFileChange={onPending} />);
    const file = fileOf("c.webp", "image/webp");
    pick(file);
    expect(onPending).toHaveBeenCalledWith(file);
    expect(screen.queryByRole("button", { name: /Tải ảnh lên/ })).toBeNull();
    expect(put).not.toHaveBeenCalled();
  });
});

describe("AdminCoverPanel", () => {
  it("removes an unsuitable image with DELETE after confirming", async () => {
    del.mockResolvedValue({ success: true, message: "", data: { competitionId: 8, imageUrl: null } } as never);
    const onRemoved = vi.fn();
    render(<AdminCoverPanel competitionId={8} title="Giải B" imageUrl="/api/competitions/8/image?v=1" onRemoved={onRemoved} />);
    fireEvent.click(screen.getByRole("button", { name: "Gỡ ảnh" }));
    const group = screen.getByRole("group", { name: "Xác nhận gỡ ảnh bìa" });
    fireEvent.click(group.querySelector("button:last-child") as HTMLButtonElement);
    await waitFor(() => expect(onRemoved).toHaveBeenCalled());
    expect(del).toHaveBeenCalledWith("/competitions/8/image");
  });

  it("has no remove button when there is no image", () => {
    render(<AdminCoverPanel competitionId={8} title="Giải B" imageUrl={null} onRemoved={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Gỡ ảnh" })).toBeNull();
    expect(screen.getByTestId("competition-cover-placeholder")).toBeInTheDocument();
  });
});
