import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import CompetitionFormModal from "../components/competition/management/CompetitionFormModal";
import competitionApi from "../api/competitionApi";

const refreshEntitlements = vi.fn(async () => {});

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 7, id: 7, fullName: "Organizer", role: "Organizer" }, role: "Organizer", isAuthenticated: true }),
}));
vi.mock("../hooks/useCredit", () => ({
  useCredit: () => ({
    organizerEntitlements: { remainingByScale: { SMALL: 1, MEDIUM: 0, LARGE: 0 } },
    refreshEntitlements,
    loading: false,
  }),
}));
vi.mock("../api/competitionApi", () => ({
  default: { createCompetition: vi.fn(), patchCompetition: vi.fn(), uploadImage: vi.fn(), deleteImage: vi.fn() },
}));

const comp = vi.mocked(competitionApi);

describe("Creating a competition when the organizer right is charged on approval", () => {
  beforeEach(() => {
    refreshEntitlements.mockClear();
    // What the BE now answers: nothing consumed, and no remainingUses at all
    comp.createCompetition.mockResolvedValue({
      success: true,
      message: "Competition created successfully.",
      data: { competitionId: 51, title: "Giải chưa trừ quyền", scale: "SMALL", consumedUses: 0, consumedEntitlementType: null },
    } as never);
  });

  it("says creating charges nothing, then finishes the create normally with consumedUses 0 and no remainingUses", async () => {
    const onSuccess = vi.fn();
    const onClose = vi.fn();
    const updated = vi.fn();
    window.addEventListener("entitlements_updated", updated);
    try {
      render(
        <MemoryRouter>
          <CompetitionFormModal isOpen onClose={onClose} onSuccess={onSuccess} />
        </MemoryRouter>
      );

      // 8 participants = a SMALL competition, the scale the organizer has a right for
      fireEvent.change(screen.getByPlaceholderText(/Ví dụ: 16/i), { target: { value: "8" } });
      expect(await screen.findByText("Đủ quyền")).toBeInTheDocument();
      expect(screen.getByText(/Tạo giải chưa trừ quyền: chỉ trừ 1 quyền khi quản trị viên duyệt giải\./)).toBeInTheDocument();
      // The preview of the right is about the approval, not the creation
      expect(screen.getByText("Quyền sẽ dùng khi giải được duyệt")).toBeInTheDocument();
      expect(screen.queryByText("Quyền sẽ sử dụng")).not.toBeInTheDocument();
      expect(screen.getByText(/còn lại sau khi được duyệt:$/)).toBeInTheDocument();
      expect(screen.getByTestId("expected-remaining-after")).toHaveTextContent("1 → 0");

      fireEvent.change(screen.getByPlaceholderText(/Giải Tranh Biện Sinh Viên Toàn Quốc/), { target: { value: "Giải chưa trừ quyền" } });
      fireEvent.click(screen.getByRole("button", { name: "Tạo cuộc thi" }));

      await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
      expect(onSuccess).toHaveBeenCalledWith(expect.objectContaining({ competitionId: 51, consumedUses: 0 }), undefined);
      expect(onClose).toHaveBeenCalled();
      // The counts are read again from the server instead of being taken from the create answer
      expect(refreshEntitlements).toHaveBeenCalled();
      expect(updated).toHaveBeenCalled();
      expect(screen.queryByText(/Tạo cuộc thi thất bại/)).not.toBeInTheDocument();
    } finally {
      window.removeEventListener("entitlements_updated", updated);
    }
  });
});
