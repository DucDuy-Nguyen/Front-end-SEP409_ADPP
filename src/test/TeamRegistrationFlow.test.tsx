import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import CompetitionDetailPage from "../pages/debater/Competitions/CompetitionDetailPage";
import { TEAM_REFRESH_MS } from "../constants/competitionTeam";
import competitionApi from "../api/competitionApi";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 7, fullName: "An", role: "Debater" }, role: "Debater", isAuthenticated: true }),
}));

vi.mock("../api/termsApi", () => ({
  default: { getTerms: vi.fn().mockResolvedValue({ success: false, message: "" }), acceptParticipant: vi.fn() },
}));

vi.mock("../components/competition/bracket/CompetitionBracketView", () => ({ default: () => <p>bracket view</p> }));

vi.mock("../api/competitionApi", () => ({
  default: {
    getCompetitionById: vi.fn(),
    getMyRegistration: vi.fn(),
    getJudges: vi.fn(),
    getTeams: vi.fn(),
    getTeamById: vi.fn(),
    getMyInvitations: vi.fn(),
    getMyCompetitions: vi.fn(),
    submitTeam: vi.fn(),
  },
}));

const api = vi.mocked(competitionApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const competition = {
  competitionId: 9,
  title: "Giải đồng đội",
  createdBy: 99,
  competitionType: "TEAM",
  registrationStart: "2026-12-01T00:00:00Z",
  registrationEnd: "2026-12-20T00:00:00Z",
  startDate: "2026-12-25T00:00:00Z",
  status: "OpenRegistration",
  isPublic: true,
  createdAt: "2026-11-01T00:00:00Z",
};

const teammate = { userId: 8, userCode: "bb222", fullName: "Bình", email: "binh@x.vn", joinedAt: "2026-12-02T00:00:00Z" };

/** My team (I am the captain, userId 7) with a status, and whether the teammate is in. */
const myTeam = (status: string, withTeammate = true) => ({
  teamId: 31,
  competitionId: 9,
  teamName: "Sao Mai",
  captainUserId: 7,
  captainUserCode: "aa111",
  captainName: "An",
  status,
  createdAt: "2026-12-01T00:00:00Z",
  members: withTeammate ? [teammate] : [],
});

const otherTeam = (teamId: number, status: string, teamName: string) => ({
  teamId,
  competitionId: 9,
  teamName,
  captainUserId: 50 + teamId,
  captainUserCode: `c${teamId}xx`.slice(0, 5),
  captainName: `Đội trưởng ${teamId}`,
  status,
  createdAt: "2026-12-01T00:00:00Z",
  members: [],
});

const serve = (teams: ReturnType<typeof myTeam>[]) => {
  api.getTeams.mockResolvedValue(ok(teams.map(({ members: _m, ...t }) => t)));
  api.getTeamById.mockImplementation(async (_c, teamId) => ok(teams.find((t) => t.teamId === Number(teamId))));
};

const renderTeams = () =>
  render(
    <MemoryRouter initialEntries={["/debater/competitions/9?tab=teams"]}>
      <Routes>
        <Route path="/debater/competitions/:id" element={<CompetitionDetailPage />} />
      </Routes>
    </MemoryRouter>
  );

describe("TEAM registration: the captain's team page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getCompetitionById.mockResolvedValue(ok(competition));
    api.getJudges.mockResolvedValue(ok([]));
    api.getMyInvitations.mockResolvedValue(ok([]));
    api.getMyCompetitions.mockResolvedValue(ok([]));
  });

  it("Forming without a teammate: 'Đang lập đội', invite open, 'Gửi đơn đăng ký' disabled with 'Cần đủ 2 người để gửi đơn'", async () => {
    serve([myTeam("Forming", false)]);
    renderTeams();

    expect(await screen.findByTestId("my-team-status")).toHaveTextContent("Đang lập đội");
    expect(screen.getByRole("button", { name: /^Mời$/ })).toBeInTheDocument();
    const submit = screen.getByTestId("submit-team-btn");
    expect(submit).toBeDisabled();
    expect(submit).toHaveAccessibleDescription("Cần đủ 2 người để gửi đơn");
  });

  it("Forming with a teammate: 'Gửi đơn đăng ký' sends POST …/teams/{teamId}/submit", async () => {
    serve([myTeam("Forming")]);
    api.submitTeam.mockResolvedValue(ok({}));
    renderTeams();

    const submit = await screen.findByTestId("submit-team-btn");
    expect(submit).toBeEnabled();
    expect(submit).toHaveTextContent("Gửi đơn đăng ký");
    await act(async () => {
      fireEvent.click(submit);
    });
    await waitFor(() => expect(api.submitTeam).toHaveBeenCalledWith(9, 31));
  });

  it("Rejected: the banner, the invite area and 'Gửi đơn đăng ký' again", async () => {
    serve([myTeam("Rejected")]);
    renderTeams();

    expect(await screen.findByTestId("my-team-status")).toHaveTextContent("Bị từ chối");
    expect(screen.getByTestId("team-rejected-banner")).toHaveTextContent(
      "Ban tổ chức đã từ chối đơn. Bạn có thể đổi đồng đội và gửi lại."
    );
    expect(screen.getByRole("button", { name: "Mời đồng đội ra khỏi đội" })).toBeInTheDocument();
    expect(screen.getByTestId("submit-team-btn")).toHaveTextContent("Gửi đơn đăng ký");
  });

  it("Pending: 'Chờ ban tổ chức duyệt', 'Đã gửi đơn, đang chờ duyệt', both members with their ID, no invite or submit", async () => {
    serve([myTeam("Pending")]);
    renderTeams();

    expect(await screen.findByTestId("my-team-status")).toHaveTextContent("Chờ ban tổ chức duyệt");
    expect(screen.getByTestId("team-pending-note")).toHaveTextContent("Đã gửi đơn, đang chờ duyệt");
    const members = screen.getByRole("list", { name: "Thành viên đội" });
    expect(members).toHaveTextContent("ID: AA111");
    expect(within(members).getByText("Bình")).toBeInTheDocument();
    expect(members).toHaveTextContent("ID: BB222");
    expect(screen.queryByTestId("submit-team-btn")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Mời$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mời đồng đội ra khỏi đội" })).not.toBeInTheDocument();
  });

  it("Active: 'Đã được duyệt', no invite area", async () => {
    serve([myTeam("Active")]);
    renderTeams();
    expect(await screen.findByTestId("my-team-status")).toHaveTextContent("Đã được duyệt");
    expect(screen.queryByTestId("submit-team-btn")).not.toBeInTheDocument();
  });

  it("the public list shows only approved teams ('Đội tham gia'), without any 'Xin vào đội'", async () => {
    serve([myTeam("Pending"), otherTeam(40, "Active", "Đội Bắc"), otherTeam(41, "Forming", "Đội Nam"), otherTeam(42, "Pending", "Đội Tây")]);
    renderTeams();

    expect(await screen.findByRole("heading", { name: "Đội tham gia (1)" })).toBeInTheDocument();
    expect(screen.getByTestId("public-team-40")).toHaveTextContent("Đội Bắc");
    expect(screen.queryByTestId("public-team-41")).not.toBeInTheDocument();
    expect(screen.queryByTestId("public-team-42")).not.toBeInTheDocument();
    expect(screen.queryByTestId("public-team-31")).not.toBeInTheDocument(); // mine is still pending
    expect(screen.queryByText(/Xin vào đội|xin gia nhập/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Yêu cầu xin vào đội/)).not.toBeInTheDocument();
  });

  describe("the team page reloads itself (no push for team changes)", () => {
    afterEach(() => vi.restoreAllMocks());

    it("every 15 s: the teammate left (Pending → Forming) shows on the next tick", async () => {
      const setIntervalSpy = vi.spyOn(globalThis, "setInterval");
      serve([myTeam("Pending")]);
      renderTeams();
      expect(await screen.findByTestId("my-team-status")).toHaveTextContent("Chờ ban tổ chức duyệt");

      // The timer starts in an effect that can land after the first paint when the machine is busy
      let call: (typeof setIntervalSpy.mock.calls)[number] | undefined;
      await waitFor(() => {
        call = setIntervalSpy.mock.calls.find(([, ms]) => ms === TEAM_REFRESH_MS);
        expect(call).toBeDefined();
      });
      serve([myTeam("Forming", false)]);
      await act(async () => {
        (call![0] as () => void)();
      });

      await waitFor(() => expect(screen.getByTestId("my-team-status")).toHaveTextContent("Đang lập đội"));
      expect(screen.getByText("Còn trống (1/2)")).toBeInTheDocument();
      expect(screen.getByTestId("submit-team-btn")).toBeDisabled();
    });

    it("coming back to the tab reloads it too (the organizer approved meanwhile)", async () => {
      serve([myTeam("Pending")]);
      renderTeams();
      expect(await screen.findByTestId("my-team-status")).toHaveTextContent("Chờ ban tổ chức duyệt");

      serve([myTeam("Active")]);
      await act(async () => {
        window.dispatchEvent(new Event("focus"));
      });

      await waitFor(() => expect(screen.getByTestId("my-team-status")).toHaveTextContent("Đã được duyệt"));
    });
  });
});
