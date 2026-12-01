import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act, within, waitFor } from "@testing-library/react";
import TeamsTab from "../pages/organizer/Competitions/tabs/TeamsTab";
import organizerApi from "../api/organizerApi";
import competitionApi from "../api/competitionApi";
import type { OrganizerTeam, OrganizerTeamsResponse } from "../types";

vi.mock("../api/organizerApi", () => ({ default: { getTeams: vi.fn() } }));
vi.mock("../api/competitionApi", () => ({
  default: { approveTeam: vi.fn(), rejectTeam: vi.fn(), removeTeam: vi.fn() },
}));

const org = vi.mocked(organizerApi);
const comp = vi.mocked(competitionApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const player = (userId: number, fullName: string, userCode: string, over: Record<string, unknown> = {}) => ({
  userId,
  userCode,
  fullName,
  email: `${userCode}@x.vn`,
  avatarUrl: null,
  isActive: true,
  ...over,
});

const team = (teamId: number, teamName: string, status: string, over: Partial<OrganizerTeam> = {}): OrganizerTeam => ({
  teamId,
  teamName,
  status,
  captain: player(teamId * 10, `Đội trưởng ${teamId}`, `c${teamId}aaa`.slice(0, 5)),
  member: player(teamId * 10 + 1, `Đồng đội ${teamId}`, `m${teamId}bbb`.slice(0, 5)),
  ...over,
});

const response = (over: Partial<OrganizerTeamsResponse> = {}): OrganizerTeamsResponse => {
  const teams = [
    team(1, "Sao Mai", "Pending"),
    team(2, "Bình Minh", "Active"),
    team(3, "Hoàng Hôn", "Forming", { member: null, invitedUser: { fullName: "Lan", userCode: "ln123" } }),
    team(4, "Mây Trắng", "Rejected"),
    team(5, "Gió Bắc", "Withdrawn"),
    team(6, "Sóng Lớn", "Removed"),
    team(7, "Núi Cao", "Pending", { captain: player(70, "Khoá", "kh777", { isActive: false }) }),
  ];
  return {
    capacity: 8,
    approvedCount: 1,
    counts: { Pending: 2, Active: 1, Forming: 1, Rejected: 1, Withdrawn: 1, Removed: 1 },
    canReview: true,
    canRemove: true,
    teams,
    ...over,
  };
};

const renderTab = async (isOwner = true, onChanged = vi.fn()) => {
  render(<TeamsTab competitionId={9} isOwner={isOwner} onChanged={onChanged} />);
  await screen.findByTestId("teams-approved-summary");
  return onChanged;
};

describe("Organizer: 'Quản lý đội' of a TEAM competition", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    org.getTeams.mockResolvedValue(ok(response()));
  });

  it("header 'Đã duyệt 1/8 đội'; opens on 'Chờ duyệt' when there are pending teams", async () => {
    await renderTab();
    expect(org.getTeams).toHaveBeenCalledWith(9);
    expect(screen.getByTestId("teams-approved-summary")).toHaveTextContent("Đã duyệt 1/8 đội");
    expect(screen.getByRole("tab", { name: "Chờ duyệt, 2 đội" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("team-card-1")).toBeInTheDocument();
    expect(screen.getByTestId("team-card-7")).toBeInTheDocument();
    expect(screen.queryByTestId("team-card-2")).not.toBeInTheDocument();
  });

  it("no pending team: opens on 'Tất cả'", async () => {
    org.getTeams.mockResolvedValue(ok(response({ counts: { Active: 1 }, teams: [team(2, "Bình Minh", "Active")] })));
    await renderTab();
    expect(screen.getByRole("tab", { name: "Tất cả, 1 đội" })).toHaveAttribute("aria-selected", "true");
  });

  it("the filters: Tất cả · Chờ duyệt · Đã duyệt · Đang lập · Bị từ chối · Đã rút/Bị loại (Withdrawn + Removed)", async () => {
    await renderTab();
    expect(screen.getAllByRole("tab").map((t) => t.getAttribute("aria-label"))).toEqual([
      "Tất cả, 7 đội",
      "Chờ duyệt, 2 đội",
      "Đã duyệt, 1 đội",
      "Đang lập, 1 đội",
      "Bị từ chối, 1 đội",
      "Đã rút/Bị loại, 2 đội",
    ]);
    fireEvent.click(screen.getByRole("tab", { name: "Đã rút/Bị loại, 2 đội" }));
    expect(within(screen.getByTestId("team-card-5")).getByTestId("team-status")).toHaveTextContent("Đã rút");
    expect(within(screen.getByTestId("team-card-6")).getByTestId("team-status")).toHaveTextContent("Bị loại");
    expect(screen.queryByTestId("team-card-1")).not.toBeInTheDocument();
  });

  it("a card: both players with avatar, name, 'ID …', email and 'Đội trưởng'; a locked account is flagged", async () => {
    await renderTab();
    const card = screen.getByTestId("team-card-1");
    expect(within(card).getByTestId("team-status")).toHaveTextContent("Chờ duyệt");
    expect(card).toHaveTextContent("Đội trưởng 1");
    expect(card).toHaveTextContent("ID C1AAA");
    expect(card).toHaveTextContent("c1aaa@x.vn");
    expect(within(card).getByText("Đội trưởng")).toBeInTheDocument();
    expect(card).toHaveTextContent("Đồng đội 1");
    expect(card).toHaveTextContent("ID M1BBB");

    expect(within(screen.getByTestId("team-card-7")).getByText("Tài khoản bị khoá")).toBeInTheDocument();
    expect(within(card).queryByText("Tài khoản bị khoá")).not.toBeInTheDocument();
  });

  it("no teammate: 'Chưa có đồng đội' and who is being invited", async () => {
    await renderTab();
    fireEvent.click(screen.getByRole("tab", { name: "Đang lập, 1 đội" }));
    const empty = within(screen.getByTestId("team-card-3")).getByTestId("no-teammate");
    expect(empty).toHaveTextContent("Chưa có đồng đội");
    expect(empty).toHaveTextContent("Đang mời: Lan · LN123");
  });

  it("'Duyệt' → PUT …/approve, a toast, the list again and the page's count refreshed", async () => {
    comp.approveTeam.mockResolvedValue(ok({}));
    const onChanged = await renderTab();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Duyệt đội Sao Mai" }));
    });
    expect(comp.approveTeam).toHaveBeenCalledWith(9, 1);
    expect(await screen.findByText("Đã duyệt đội Sao Mai")).toBeInTheDocument();
    expect(org.getTeams).toHaveBeenCalledTimes(2);
    expect(onChanged).toHaveBeenCalled();
  });

  it("an approval refused shows the Backend's message", async () => {
    comp.approveTeam.mockRejectedValue({ success: false, message: "Competition has reached maximum team capacity.", status: 409 });
    await renderTab();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Duyệt đội Sao Mai" }));
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("Competition has reached maximum team capacity.");
  });

  it("'Từ chối' asks first, then PUT …/reject", async () => {
    comp.rejectTeam.mockResolvedValue(ok({}));
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Từ chối đội Sao Mai" }));
    expect(comp.rejectTeam).not.toHaveBeenCalled();
    expect(screen.getByText("Từ chối đội Sao Mai?")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Từ chối" }));
    });
    expect(comp.rejectTeam).toHaveBeenCalledWith(9, 1);
    expect(await screen.findByText("Đã từ chối đơn của đội Sao Mai")).toBeInTheDocument();
  });

  it("'Loại đội khỏi giải' sits in the team's menu, asks with the team's name, then PUT …/remove", async () => {
    comp.removeTeam.mockResolvedValue(ok({}));
    await renderTab();
    fireEvent.click(screen.getByRole("tab", { name: "Đã duyệt, 1 đội" }));
    fireEvent.click(screen.getByRole("button", { name: "Thao tác khác với đội Bình Minh" }));
    const item = screen.getByRole("menuitem", { name: "Loại đội khỏi giải" });
    await waitFor(() => expect(item).toHaveFocus());
    fireEvent.click(item);

    expect(screen.getByText("Loại đội Bình Minh khỏi giải?")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Loại đội" }));
    });
    expect(comp.removeTeam).toHaveBeenCalledWith(9, 2);
    expect(await screen.findByText("Đã loại đội Bình Minh khỏi giải")).toBeInTheDocument();
  });

  it("a removal refused stays in the confirm sheet with the Backend's message", async () => {
    comp.removeTeam.mockRejectedValue({ success: false, message: "Giải đã bắt đầu.", status: 409 });
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Thao tác khác với đội Sao Mai" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Loại đội khỏi giải" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Loại đội" }));
    });
    expect(await screen.findByText("Giải đã bắt đầu.")).toBeInTheDocument();
    expect(screen.getByText("Loại đội Sao Mai khỏi giải?")).toBeInTheDocument();
  });

  it("no removal menu for a team already out (Withdrawn / Removed)", async () => {
    await renderTab();
    fireEvent.click(screen.getByRole("tab", { name: "Đã rút/Bị loại, 2 đội" }));
    expect(screen.queryByRole("button", { name: /Thao tác khác với đội/ })).not.toBeInTheDocument();
  });

  it("a judge (not the owner) sees the teams but no action, whatever canReview/canRemove say", async () => {
    await renderTab(false);
    expect(screen.getByTestId("team-card-1")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Duyệt đội|Từ chối đội|Thao tác khác/ })).not.toBeInTheDocument();
  });

  it("the Backend says no review/remove: no buttons for the owner either", async () => {
    org.getTeams.mockResolvedValue(ok(response({ canReview: false, canRemove: false })));
    await renderTab();
    expect(screen.queryByRole("button", { name: /Duyệt đội|Từ chối đội|Thao tác khác/ })).not.toBeInTheDocument();
  });

  it("an empty filter says so ('Chưa có đội nào chờ duyệt.' …)", async () => {
    org.getTeams.mockResolvedValue(ok(response({ counts: { Active: 1 }, teams: [team(2, "Bình Minh", "Active")] })));
    await renderTab();
    fireEvent.click(screen.getByRole("tab", { name: "Chờ duyệt, 0 đội" }));
    expect(screen.getByTestId("teams-empty")).toHaveTextContent("Chưa có đội nào chờ duyệt.");
  });
});
