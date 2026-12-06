import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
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

const Where = () => <p data-testid="where">{useLocation().pathname + useLocation().search}</p>;

const openTab = async () => {
  render(
    <MemoryRouter>
      <Competitions />
      <Where />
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

  it("out of a running competition: neutral 'Đã dừng bước' card after the ones I still play, last loss, 'Xem nhánh đấu', no check-in", async () => {
    const out = comp({
      competitionId: 5,
      title: "Giải mùa thu",
      result: "Eliminated",
      currentMatch: null,
      reachedRound: 2,
      totalRounds: 3,
      matches: [match(), match({ matchId: 6, roundNumber: 2, roundName: "Bán kết", outcome: "Lost", myScore: 5, opponentScore: 8, opponentName: "Cường", hasResult: true })],
    });
    api.getMyCompetitions.mockResolvedValue(ok([out, comp()]));
    await openTab();

    const card = await screen.findByTestId("eliminated-5");
    expect(card).toHaveTextContent("Đã dừng bước ở Bán kết (vòng 2/3)");
    expect(card).toHaveTextContent("Thua 5–8 trước Cường");
    expect(screen.getByText("Đã dừng bước")).toBeInTheDocument();
    // Still playing first, then the one I am out of
    const titles = screen.getAllByText(/Giải mùa (đông|thu)/).map((n) => n.textContent);
    expect(titles).toEqual(["Giải mùa đông", "Giải mùa thu"]);
    // The badge counts only the competition I still play
    expect(screen.getByRole("tab", { name: /Cuộc thi của tôi/ })).toHaveTextContent("1");
    // No check-in / enter-room on the eliminated card (only the active one has a room link)
    const outItem = card.closest("li")!;
    expect(within(outItem).queryByRole("button", { name: /Sẵn sàng|Check-in|Điểm danh/i })).not.toBeInTheDocument();
    expect(within(outItem).queryByRole("link", { name: /Vào phòng/ })).not.toBeInTheDocument();

    fireEvent.click(within(card).getByRole("button", { name: /Xem nhánh đấu/ }));
    expect(await screen.findByTestId("where")).toHaveTextContent("/debater/competitions/5?tab=bracket");
  });

  it("the list filter offers only 'Tất cả / Sắp diễn ra / Đang diễn ra' (no ended or cancelled)", async () => {
    api.getCompetitions.mockResolvedValue(
      ok([
        { competitionId: 1, title: "Giải sắp mở", competitionType: "INDIVIDUAL", status: "OpenRegistration", registrationStart: "", registrationEnd: "", startDate: "", isPublic: true },
        { competitionId: 2, title: "Giải đang đấu", competitionType: "INDIVIDUAL", status: "Ongoing", registrationStart: "", registrationEnd: "", startDate: "", isPublic: true },
      ])
    );
    api.getMyCompetitions.mockResolvedValue(ok([]));
    render(
      <MemoryRouter>
        <Competitions />
      </MemoryRouter>
    );
    await screen.findByText("Giải sắp mở");
    const select = screen.getByRole("combobox", { name: "Lọc theo trạng thái" });
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["Tất cả", "Sắp diễn ra", "Đang diễn ra"]);
    expect(within(select).queryByRole("option", { name: /kết thúc|hoàn thành|hủy/i })).toBeNull();

    fireEvent.change(select, { target: { value: "upcoming" } });
    await waitFor(() => expect(screen.queryByText("Giải đang đấu")).not.toBeInTheDocument());
    expect(screen.getByText("Giải sắp mở")).toBeInTheDocument();
  });

  it("history empty state", async () => {
    api.getMyCompetitions.mockResolvedValue(ok([]));
    await openTab();
    fireEvent.click(screen.getByRole("button", { name: "Lịch sử" }));
    expect(await screen.findByText("Chưa có lịch sử thi đấu")).toBeInTheDocument();
  });

  it("history prioritizes most recent played competitions over future cancelled ones and supports filtering", async () => {
    api.getMyCompetitions.mockImplementation(((scope: string) =>
      Promise.resolve(
        scope === "history"
          ? ok([
              comp({
                competitionId: 10,
                title: "Giải hủy xa",
                competitionType: "TEAM",
                result: "Cancelled",
                isHistory: true,
                startDate: "2099-12-20T17:41:00Z",
                completedAt: null,
                matchesPlayed: 0,
                wins: 0,
                losses: 0,
                currentMatch: null,
                matches: [],
              }),
              comp({
                competitionId: 11,
                title: "Giải vừa đấu xong",
                competitionType: "INDIVIDUAL",
                result: "Champion",
                isHistory: true,
                startDate: "2026-12-06T10:00:00Z",
                completedAt: "2026-12-06T12:00:00Z",
                matchesPlayed: 2,
                wins: 2,
                losses: 0,
                currentMatch: null,
                matches: [match({ matchId: 91, completedAt: "2026-12-06T12:00:00Z" })],
              }),
              comp({
                competitionId: 12,
                title: "Giải hủy gần hơn",
                competitionType: "TEAM",
                result: "Cancelled",
                isHistory: true,
                startDate: "2099-12-15T10:34:00Z",
                completedAt: null,
                matchesPlayed: 0,
                wins: 0,
                losses: 0,
                currentMatch: null,
                matches: [],
              }),
            ])
          : ok([])
      )) as never);

    await openTab();
    fireEvent.click(screen.getByRole("button", { name: "Lịch sử" }));
    await screen.findByText("Giải vừa đấu xong");

    const ordered = screen.getAllByText(/Giải (vừa đấu xong|hủy gần hơn|hủy xa)/).map((n) => n.textContent);
    expect(ordered).toEqual(["Giải vừa đấu xong", "Giải hủy gần hơn", "Giải hủy xa"]);

    // Filter by result = Champion
    fireEvent.change(screen.getByRole("combobox", { name: "Lọc cuộc thi của tôi theo trạng thái" }), { target: { value: "Champion" } });
    expect(screen.getByText("Giải vừa đấu xong")).toBeInTheDocument();
    expect(screen.queryByText("Giải hủy xa")).not.toBeInTheDocument();

    // Clear filter and search by keyword
    fireEvent.click(screen.getByRole("button", { name: /Xóa lọc/ }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Tìm kiếm cuộc thi của tôi" }), { target: { value: "gần hơn" } });
    expect(screen.getByText("Giải hủy gần hơn")).toBeInTheDocument();
    expect(screen.queryByText("Giải vừa đấu xong")).not.toBeInTheDocument();
  });
});
