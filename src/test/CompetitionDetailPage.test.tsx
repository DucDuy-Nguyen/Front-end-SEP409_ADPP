import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import CompetitionDetailPage from "../pages/debater/Competitions/CompetitionDetailPage";
import competitionApi from "../api/competitionApi";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 7, fullName: "An", role: "Debater" }, role: "Debater", isAuthenticated: true }),
}));

vi.mock("../components/competition/bracket/CompetitionBracketView", () => ({ default: () => <p>bracket view</p> }));

vi.mock("../api/competitionApi", () => ({
  default: {
    getCompetitionById: vi.fn(),
    getMyRegistration: vi.fn(),
    getJudges: vi.fn(),
    registerIndividual: vi.fn(),
    getTeams: vi.fn(),
  },
}));

vi.mock("../api/termsApi", () => ({
  default: {
    getTerms: vi.fn().mockResolvedValue({ success: true, message: "", data: { type: "participant", version: "1.0", effectiveDate: "2026-01-01", title: "Quy định", content: "## Điều 1 Nội dung" } }),
    acceptParticipant: vi.fn().mockResolvedValue({ success: true, message: "" }),
  },
}));

const api = vi.mocked(competitionApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const detail = (over: Record<string, unknown> = {}) => ({
  competitionId: 9,
  title: "Giải mùa xuân",
  description: "Giải dành cho học viên.",
  createdBy: 99,
  createdByName: "Cô Lan",
  competitionType: "INDIVIDUAL",
  registrationStart: "2026-12-01T00:00:00Z",
  registrationEnd: "2026-12-05T00:00:00Z",
  startDate: "2026-12-10T00:00:00Z",
  status: "OpenRegistration",
  isPublic: true,
  createdAt: "2026-11-01T00:00:00Z",
  ...over,
});

const Where = () => <p data-testid="where">{useLocation().search}</p>;

const renderPage = (url = "/debater/competitions/9") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/debater/competitions/:id"
          element={
            <>
              <CompetitionDetailPage />
              <Where />
            </>
          }
        />
      </Routes>
    </MemoryRouter>
  );

describe("CompetitionDetailPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getMyRegistration.mockResolvedValue(ok(null));
    api.getJudges.mockResolvedValue(ok([{ competitionJudgeId: 1, competitionId: 9, userId: 3, fullName: "Thầy Minh", email: "minh@x.vn", assignedAt: "" }]));
  });

  it("shows the competition and registers from the header action", async () => {
    api.getCompetitionById.mockResolvedValue(ok(detail()));
    api.registerIndividual.mockResolvedValue(ok({}));
    renderPage();
    expect(await screen.findByRole("heading", { name: "Giải mùa xuân" })).toBeInTheDocument();
    expect(screen.getByText("Đang mở đăng ký")).toBeInTheDocument();
    expect(screen.getByText("Giải dành cho học viên.")).toBeInTheDocument();
    // The header leads to the Đăng ký tab, where the terms are shown and ticked first
    fireEvent.click(screen.getByRole("button", { name: /Đọc quy định & đăng ký/ }));
    fireEvent.click(await screen.findByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Đăng ký tham gia" }));
    await waitFor(() => expect(api.registerIndividual).toHaveBeenCalledWith(9));
  });

  it("opens the tab named in the URL and keeps the URL in step with tab clicks", async () => {
    api.getCompetitionById.mockResolvedValue(ok(detail()));
    renderPage("/debater/competitions/9?tab=judges");
    expect(await screen.findByText("Thầy Minh")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Giám khảo (1)" })).toHaveAttribute("aria-selected", "true");

    fireEvent.click(screen.getByRole("tab", { name: "Nhánh đấu" }));
    expect(screen.getByText("bracket view")).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("?tab=bracket");
    // Switching tabs does not refetch the competition
    expect(api.getCompetitionById).toHaveBeenCalledTimes(1);
  });

  it("the creator gets a link to the organizer area instead of registering", async () => {
    api.getCompetitionById.mockResolvedValue(ok(detail({ createdBy: 7 })));
    renderPage();
    expect(await screen.findByText("Bạn là chủ giải")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Quản lý giải/ })).toHaveAttribute("href", "/organizer/competitions/9");
    expect(screen.queryByRole("button", { name: "Đăng ký tham gia" })).not.toBeInTheDocument();
  });

  it("shows not found when the competition cannot be loaded", async () => {
    api.getCompetitionById.mockRejectedValue({ message: "Không tìm thấy cuộc thi." });
    renderPage();
    expect(await screen.findByText("Không tìm thấy giải đấu")).toBeInTheDocument();
    expect(screen.getByText("Không tìm thấy cuộc thi.")).toBeInTheDocument();
  });
});
