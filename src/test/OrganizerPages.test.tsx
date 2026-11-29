import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import OrganizerCompetitions from "../pages/organizer/Competitions/OrganizerCompetitions";
import OrganizerCompetitionDetail from "../pages/organizer/Competitions/OrganizerCompetitionDetail";
import organizerApi from "../api/organizerApi";
import competitionApi from "../api/competitionApi";
import { errorMessage } from "../pages/organizer/shared/organizerUi";
import { backLabel, competitionPath } from "../pages/organizer/shared/organizerNav";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 7, id: 7, fullName: "Owner", role: "Debater" }, isAuthenticated: true }),
}));

vi.mock("../api/organizerApi", () => ({
  default: {
    getMyCompetitions: vi.fn(),
    getMatches: vi.fn(),
    getCandidates: vi.fn(),
    addParticipant: vi.fn(),
    addJudge: vi.fn(),
    removeJudge: vi.fn(),
    assignMatchJudge: vi.fn(),
    getMatchReview: vi.fn(),
    finalizeMatch: vi.fn(),
  },
}));

vi.mock("../api/competitionApi", () => ({
  default: {
    getCompetitionById: vi.fn(),
    getJudges: vi.fn(),
    openRegistration: vi.fn(),
    closeRegistration: vi.fn(),
    generateBracket: vi.fn(),
    startCompetition: vi.fn(),
    completeCompetition: vi.fn(),
    cancelCompetition: vi.fn(),
    getBracket: vi.fn(),
  },
}));

vi.mock("../api/debateApi", () => ({ default: { getTranscript: vi.fn() } }));

const org = vi.mocked(organizerApi);
const comp = vi.mocked(competitionApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data });

const item = (over: Record<string, unknown> = {}) => ({
  competitionId: 5,
  title: "Giải mùa thu",
  type: "INDIVIDUAL",
  status: "Draft",
  myRole: "Owner",
  pendingRegistrations: 2,
  participants: 6,
  maxParticipants: 8,
  judgeCount: 1,
  matchesAwaitingReview: 3,
  ...over,
});

const detail = (over: Record<string, unknown> = {}) => ({
  competitionId: 5,
  title: "Giải mùa thu",
  createdBy: 99,
  competitionType: "INDIVIDUAL",
  registrationStart: "2026-12-01T00:00:00Z",
  registrationEnd: "2026-12-05T00:00:00Z",
  startDate: "2026-12-10T00:00:00Z",
  status: "Draft",
  isPublic: true,
  createdAt: "2026-11-01T00:00:00Z",
  ...over,
});

const renderDetail = (entry = "/organizer/competitions/5") =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/organizer/competitions/:id" element={<OrganizerCompetitionDetail />} />
        <Route path="/organizer/competitions/:id/:tab" element={<OrganizerCompetitionDetail />} />
      </Routes>
    </MemoryRouter>
  );

describe("Organizer pages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    comp.getJudges.mockResolvedValue(ok([]) as never);
  });

  it("lists my competitions with role badge, counts and a red badge for matches awaiting review", async () => {
    org.getMyCompetitions.mockResolvedValue(ok([item(), item({ competitionId: 6, title: "Giải B", myRole: "Judge", matchesAwaitingReview: 0 })]) as never);
    render(
      <MemoryRouter>
        <OrganizerCompetitions />
      </MemoryRouter>
    );
    expect(await screen.findByText("Giải mùa thu")).toBeInTheDocument();
    expect(screen.getByText("Chủ giải")).toBeInTheDocument();
    expect(screen.getByText("Giám khảo", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByLabelText("3 trận chờ chấm")).toHaveTextContent("3 chờ chấm");
    expect(screen.queryByLabelText("0 trận chờ chấm")).not.toBeInTheDocument();
    expect(screen.getAllByText("6/8")).toHaveLength(2);
  });

  it("hides management tabs for a judge", async () => {
    org.getMyCompetitions.mockResolvedValue(ok([item({ myRole: "Judge" })]) as never);
    comp.getCompetitionById.mockResolvedValue(ok(detail()) as never);
    renderDetail();
    expect(await screen.findByRole("tab", { name: "Tổng quan" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Sơ đồ thi đấu" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Người đăng ký" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Giám khảo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mở đăng ký" })).not.toBeInTheDocument();
  });

  it("owner of a Draft competition opens registration; a 409 shows the server message", async () => {
    org.getMyCompetitions.mockResolvedValue(ok([item()]) as never);
    comp.getCompetitionById.mockResolvedValue(ok(detail()) as never);
    comp.openRegistration.mockRejectedValueOnce({ status: 409, message: "Giải không ở trạng thái Nháp." });
    renderDetail();

    expect(await screen.findByRole("tab", { name: "Người đăng ký" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sửa" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hủy giải" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Mở đăng ký" }));
    // Registration is planned for later: asks first, and the error stays in the sheet
    const sheet = screen.getByRole("alertdialog");
    fireEvent.click(within(sheet).getByRole("button", { name: "Mở đăng ký" }));
    expect(await within(sheet).findByText("Giải không ở trạng thái Nháp.")).toBeInTheDocument();
    expect(comp.openRegistration).toHaveBeenCalledWith(5);
  });

  it("a tab has its URL: opening …/judges shows that tab, a click changes the URL (replace), a hidden tab falls back to Tổng quan", async () => {
    const LocationProbe = () => <p data-testid="location">{useLocation().pathname}</p>;
    org.getMyCompetitions.mockResolvedValue(ok([item()]) as never);
    comp.getCompetitionById.mockResolvedValue(ok(detail()) as never);
    render(
      <MemoryRouter initialEntries={["/organizer/competitions/5/judges"]}>
        <Routes>
          <Route path="/organizer/competitions/:id" element={<><OrganizerCompetitionDetail /><LocationProbe /></>} />
          <Route path="/organizer/competitions/:id/:tab" element={<><OrganizerCompetitionDetail /><LocationProbe /></>} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByRole("tab", { name: "Giám khảo", selected: true })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Tổng quan" }));
    expect(await screen.findByRole("tab", { name: "Tổng quan", selected: true })).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/organizer\/competitions\/5$/);
    // Tabs in the order a competition is run
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "Tổng quan",
      "Người đăng ký",
      "Giám khảo",
      "Sơ đồ thi đấu",
      "Lịch thi đấu",
      "Phiên thi đấu",
    ]);
  });

  it("a judge opening an owner-only tab by URL gets Tổng quan", async () => {
    org.getMyCompetitions.mockResolvedValue(ok([item({ myRole: "Judge" })]) as never);
    comp.getCompetitionById.mockResolvedValue(ok(detail()) as never);
    const LocationProbe = () => <p data-testid="location">{useLocation().pathname}</p>;
    render(
      <MemoryRouter initialEntries={["/organizer/competitions/5/registrations"]}>
        <Routes>
          <Route path="/organizer/competitions/:id" element={<><OrganizerCompetitionDetail /><LocationProbe /></>} />
          <Route path="/organizer/competitions/:id/:tab" element={<><OrganizerCompetitionDetail /><LocationProbe /></>} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByRole("tab", { name: "Tổng quan", selected: true })).toBeInTheDocument();
    // The URL follows: no "registrations" left in it
    expect(await screen.findByText("/organizer/competitions/5")).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Người đăng ký" })).not.toBeInTheDocument();
  });

  it("back links name the place they return to", () => {
    expect(competitionPath(5, "sessions")).toBe("/organizer/competitions/5/sessions");
    expect(competitionPath(5)).toBe("/organizer/competitions/5");
    expect(backLabel("/organizer/competitions/5/sessions")).toBe("Phiên thi đấu");
    expect(backLabel("/organizer/competitions/5/bracket")).toBe("Sơ đồ thi đấu");
    expect(backLabel("/organizer/competitions/5")).toBe("Trang giải");
    expect(backLabel("/organizer/judging?competitionId=5")).toBe("Chấm điểm");
    expect(backLabel("/organizer/competitions")).toBe("Quản lý giải đấu");
  });

  it("maps 403 to a no-permission message", () => {
    expect(errorMessage({ status: 403, message: "Forbidden" })).toBe("Bạn không có quyền thực hiện thao tác này.");
    expect(errorMessage({ status: 409, message: "Sai trạng thái" })).toBe("Sai trạng thái");
  });
});
