import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import CompetitionFormModal from "../components/competition/management/CompetitionFormModal";
import competitionApi from "../api/competitionApi";
import type { CompetitionDetail } from "../types";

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
  default: {
    createCompetition: vi.fn(),
    patchCompetition: vi.fn(),
  },
}));

const comp = vi.mocked(competitionApi);

const renderModal = (competitionToEdit?: CompetitionDetail) =>
  render(
    <MemoryRouter>
      <CompetitionFormModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} competitionToEdit={competitionToEdit} />
    </MemoryRouter>
  );

const typeSelect = () => document.getElementById("competitionType") as HTMLSelectElement;

describe("CompetitionFormModal: the format follows the competition type", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    comp.createCompetition.mockResolvedValue({ success: true, message: "", data: { competitionId: 1 } } as never);
    comp.patchCompetition.mockResolvedValue({ success: true, message: "", data: { competitionId: 9 } } as never);
  });

  it("no format dropdown: a read-only 'Hình thức: 1 vs 1' that becomes '2 vs 2' for a team competition", () => {
    renderModal();

    expect(screen.queryByText(/FormatId/)).not.toBeInTheDocument();
    expect(screen.queryByText("Thể thức tranh biện")).not.toBeInTheDocument();
    // Only the competition type and the per-turn preparation: no format dropdown
    expect(screen.getAllByRole("combobox")).toHaveLength(2);
    expect(screen.getByRole("combobox", { name: /Chuẩn bị trước mỗi lượt/ })).toBeInTheDocument();
    expect(screen.getByTestId("competition-format-readonly")).toHaveTextContent("Hình thức:1 vs 1");

    fireEvent.change(typeSelect(), { target: { value: "TEAM" } });
    expect(screen.getByTestId("competition-format-readonly")).toHaveTextContent("Hình thức:2 vs 2");

    fireEvent.change(typeSelect(), { target: { value: "INDIVIDUAL" } });
    expect(screen.getByTestId("competition-format-readonly")).toHaveTextContent("Hình thức:1 vs 1");
  });

  it("creating a team competition sends its type and no formatId (the Backend picks '2 vs 2')", async () => {
    renderModal();
    fireEvent.change(screen.getByPlaceholderText(/Giải Tranh Biện Sinh Viên Toàn Quốc/), { target: { value: "Giải đồng đội" } });
    fireEvent.change(typeSelect(), { target: { value: "TEAM" } });

    fireEvent.click(screen.getByRole("button", { name: "Tạo cuộc thi" }));

    await waitFor(() => expect(comp.createCompetition).toHaveBeenCalledTimes(1));
    const body = comp.createCompetition.mock.calls[0][0] as unknown as Record<string, unknown>;
    expect(body.competitionType).toBe("TEAM");
    expect(body).not.toHaveProperty("formatId");
  });

  it("editing never sends formatId, even when the competition has one; the format shown is the competition's type", async () => {
    renderModal({
      competitionId: 9,
      title: "Giải cũ",
      createdBy: 7,
      competitionType: "TEAM",
      formatId: 4,
      maxParticipants: 8,
      registrationStart: "2027-01-01T00:00:00Z",
      registrationEnd: "2027-01-05T00:00:00Z",
      startDate: "2027-01-10T00:00:00Z",
      status: "Draft",
      isPublic: true,
      createdAt: "2026-12-01T00:00:00Z",
    });
    expect(screen.getByTestId("competition-format-readonly")).toHaveTextContent("Hình thức:2 vs 2");

    fireEvent.change(screen.getByDisplayValue("Giải cũ"), { target: { value: "Giải mới" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));

    await waitFor(() => expect(comp.patchCompetition).toHaveBeenCalledTimes(1));
    const [, patch] = comp.patchCompetition.mock.calls[0] as unknown as [number, Record<string, unknown>];
    expect(patch.title).toBe("Giải mới");
    expect(patch).not.toHaveProperty("formatId");
  });
});
