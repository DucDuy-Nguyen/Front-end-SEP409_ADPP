import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Competitions from "../pages/debater/Competitions/Competitions";
import competitionApi from "../api/competitionApi";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 7, fullName: "An", role: "Debater" }, role: "Debater", isAuthenticated: true }),
}));

vi.mock("../api/competitionApi", () => ({
  default: { getCompetitions: vi.fn(), getMyCompetitions: vi.fn(), getCompetitionById: vi.fn() },
}));

const api = vi.mocked(competitionApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const match = (over: Record<string, unknown> = {}) => ({
  matchId: 1,
  roundNumber: 1,
  roundName: "Tứ kết",
  side: "PRO",
  opponentName: "Bình",
  status: "Completed",
  outcome: "Won",
  myScore: 8,
  opponentScore: 6,
  debateSessionId: 501,
  ...over,
});

const comp = (over: Record<string, unknown> = {}) => ({
  competitionId: 3,
  title: "Giải mùa đông",
  competitionType: "TEAM",
  competitionStatus: "Ongoing",
  registrationEnd: "2026-12-01T00:00:00Z",
  startDate: "2026-12-05T00:00:00Z",
  endDate: null,
  entryStatus: "Approved",
  joinedAt: "2026-11-20T00:00:00Z",
  teamName: "Sao Mai",
  isCaptain: true,
  result: "Active",
  isHistory: false,
  matchesPlayed: 1,
  wins: 1,
  losses: 0,
  reachedRound: 2,
  totalRounds: 3,
  currentMatch: match({ matchId: 2, roundName: "Bán kết", side: "CON", opponentName: null, status: "Ready", outcome: "Pending", debateSessionId: 777 }),
  matches: [match()],
  ...over,
});

const openTab = async () => {
  render(
    <MemoryRouter>
      <Competitions />
    </MemoryRouter>
  );
  fireEvent.click(await screen.findByRole("tab", { name: /Cuộc thi của tôi/ }));
};

describe("Debater competitions: my competitions tab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getCompetitions.mockResolvedValue(ok([]));
  });

  it("has no create button and no per-competition detail fetch", async () => {
    api.getCompetitions.mockResolvedValue(
      ok([{ competitionId: 1, title: "X", competitionType: "INDIVIDUAL", status: "OpenRegistration", registrationStart: "", registrationEnd: "", startDate: "", isPublic: true }])
    );
    api.getMyCompetitions.mockResolvedValue(ok([]));
    render(
      <MemoryRouter>
        <Competitions />
      </MemoryRouter>
    );
    await screen.findByText("X");
    expect(screen.queryByRole("button", { name: /Tạo cuộc thi/ })).not.toBeInTheDocument();
    expect(api.getCompetitionById).not.toHaveBeenCalled();
  });

  it("a cancelled competition is not listed to learners; the others are", async () => {
    const listed = (id: number, title: string, status: string) => ({
      competitionId: id,
      title,
      competitionType: "INDIVIDUAL",
      status,
      registrationStart: "",
      registrationEnd: "",
      startDate: "",
      isPublic: true,
    });
    api.getCompetitions.mockResolvedValue(
      ok([listed(1, "Giải đang mở", "OpenRegistration"), listed(2, "Giải bị hủy", "Cancelled"), listed(3, "Giải đã xong", "Completed")])
    );
    api.getMyCompetitions.mockResolvedValue(ok([]));
    render(
      <MemoryRouter>
        <Competitions />
      </MemoryRouter>
    );
    expect(await screen.findByText("Giải đang mở")).toBeInTheDocument();
    expect(screen.getByText("Giải đã xong")).toBeInTheDocument();
    expect(screen.queryByText("Giải bị hủy")).not.toBeInTheDocument();
  });

  it("badge counts active competitions; active card shows team, captain, current match and enter-room link", async () => {
    api.getMyCompetitions.mockResolvedValue(ok([comp()]));
    await openTab();
    expect(api.getMyCompetitions).toHaveBeenCalledWith("active");
    expect(await screen.findByText(/Đội Sao Mai · Đội trưởng/)).toBeInTheDocument();
    expect(screen.getByText("Đang thi đấu")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Cuộc thi của tôi/ })).toHaveTextContent("1");
    expect(api.getMyCompetitions).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Vòng Bán kết/).textContent).toContain("CON vs Chờ đối thủ");
    expect(screen.getByRole("link", { name: /Vào phòng đấu/ })).toHaveAttribute("href", "/debater/debate/777");
  });

  it("history shows result, stats, and the expanded match list (status badge, no AI result link)", async () => {
    api.getMyCompetitions.mockImplementation(((scope: string) =>
      Promise.resolve(
        scope === "history"
          ? ok([
              comp({
                result: "Eliminated",
                isHistory: true,
                endDate: "2026-10-02T00:00:00Z",
                startedAt: "2026-10-01T00:00:00Z",
                completedAt: "2026-10-02T05:00:00Z",
                matchesPlayed: 2,
                wins: 1,
                losses: 1,
                currentMatch: null,
              }),
            ])
          : ok([])
      )) as never);
    await openTab();
    expect(await screen.findByText("Bạn chưa tham gia cuộc thi nào")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Lịch sử" }));
    expect(await screen.findByText("Dừng ở vòng 2/3")).toBeInTheDocument();
    expect(api.getMyCompetitions).toHaveBeenCalledWith("history");
    expect(screen.getByText("2 trận · 1 thắng · 1 thua")).toBeInTheDocument();
    expect(screen.getByText(/^Kết thúc lúc 02\/10\/2026 \d{2}:\d{2}$/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Giải mùa đông/ }));
    expect(screen.getByText(/Tứ kết/).textContent).toContain("PRO vs Bình · Thắng · 8–6");
    expect(screen.queryByRole("link", { name: "Xem lại" })).not.toBeInTheDocument();
    expect(screen.getByText(/Tứ kết/).closest("li")).toHaveTextContent("Kết thúc");
  });

  it("empty active list offers to browse competitions; errors can be retried", async () => {
    api.getMyCompetitions.mockRejectedValueOnce({ message: "Lỗi mạng" }).mockResolvedValue(ok([]));
    await openTab();
    expect(await screen.findByText("Lỗi mạng")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    fireEvent.click(await screen.findByRole("button", { name: "Xem các cuộc thi đang mở" }));
    await waitFor(() => expect(screen.getByRole("tab", { name: /Cuộc thi & Giải đấu/ })).toHaveAttribute("aria-selected", "true"));
  });

  it("history empty state", async () => {
    api.getMyCompetitions.mockResolvedValue(ok([]));
    await openTab();
    fireEvent.click(screen.getByRole("button", { name: "Lịch sử" }));
    expect(await screen.findByText("Chưa có lịch sử thi đấu")).toBeInTheDocument();
  });
});
