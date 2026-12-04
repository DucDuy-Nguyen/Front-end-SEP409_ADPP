import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import CompetitionFormModal from "../components/competition/management/CompetitionFormModal";
import competitionApi from "../api/competitionApi";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 7, id: 7, fullName: "Organizer", role: "Organizer" }, role: "Organizer", isAuthenticated: true }),
}));
vi.mock("../hooks/useCredit", () => ({
  useCredit: () => ({
    organizerEntitlements: { remainingByScale: { SMALL: 5, MEDIUM: 5, LARGE: 5 } },
    refreshEntitlements: vi.fn(async () => {}),
    loading: false,
  }),
}));
vi.mock("../api/competitionApi", () => ({
  default: { createCompetition: vi.fn(), patchCompetition: vi.fn(), uploadImage: vi.fn(), deleteImage: vi.fn() },
}));

const comp = vi.mocked(competitionApi);

const fill = () => {
  fireEvent.change(screen.getByPlaceholderText(/Giải Tranh Biện Sinh Viên Toàn Quốc/), { target: { value: "Giải có ảnh" } });
  const file = new File([new Uint8Array(2048)], "cover.png", { type: "image/png" });
  fireEvent.change(screen.getByTestId("cover-file-input"), { target: { files: [file] } });
  return file;
};

describe("CompetitionFormModal: the cover is uploaded after the competition is created", () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
    comp.createCompetition.mockResolvedValue({ success: true, message: "", data: { competitionId: 42, title: "Giải có ảnh" } } as never);
  });

  it("creates first, then uploads the picked file with the new id and hands back the new imageUrl", async () => {
    comp.uploadImage.mockResolvedValue({ success: true, message: "", data: { competitionId: 42, imageUrl: "/api/competitions/42/image?v=1" } } as never);
    const onSuccess = vi.fn();
    render(
      <MemoryRouter>
        <CompetitionFormModal isOpen onClose={vi.fn()} onSuccess={onSuccess} />
      </MemoryRouter>
    );
    const file = fill();
    expect(comp.uploadImage).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Tạo cuộc thi" }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(comp.createCompetition.mock.invocationCallOrder[0]).toBeLessThan(comp.uploadImage.mock.invocationCallOrder[0]);
    expect(comp.uploadImage).toHaveBeenCalledWith(42, file, expect.any(Function));
    expect(onSuccess).toHaveBeenCalledWith(expect.objectContaining({ competitionId: 42, imageUrl: "/api/competitions/42/image?v=1" }), undefined);
  });

  it("still finishes the create when the upload fails, passing the BE message on", async () => {
    comp.uploadImage.mockRejectedValue({ status: 400, message: "Tệp không phải ảnh hợp lệ." });
    const onSuccess = vi.fn();
    render(
      <MemoryRouter>
        <CompetitionFormModal isOpen onClose={vi.fn()} onSuccess={onSuccess} />
      </MemoryRouter>
    );
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Tạo cuộc thi" }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(onSuccess).toHaveBeenCalledWith(expect.objectContaining({ competitionId: 42 }), { coverError: "Tệp không phải ảnh hợp lệ." });
  });
});
