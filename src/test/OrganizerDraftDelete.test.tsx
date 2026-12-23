import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import OrganizerCompetitions from "../pages/organizer/Competitions/OrganizerCompetitions";
import OverviewTab from "../pages/organizer/Competitions/tabs/OverviewTab";
import organizerApi from "../api/organizerApi";
import competitionApi from "../api/competitionApi";
import { canDeleteDraft } from "../pages/organizer/shared/competitionActions";
import type { CompetitionDetail } from "../types";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 7, id: 7, fullName: "Owner", role: "Organizer" }, role: "Debater", isAuthenticated: true }),
}));

vi.mock("../api/organizerApi", () => ({ default: { getMyCompetitions: vi.fn() } }));

vi.mock("../api/competitionApi", () => ({
  default: {
    deleteDraftCompetition: vi.fn(),
    cancelCompetition: vi.fn(),
    openRegistration: vi.fn(),
    getBracket: vi.fn(),
    getTopics: vi.fn(),
  },
}));

const org = vi.mocked(organizerApi);
const comp = vi.mocked(competitionApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data });

const item = (over: Record<string, unknown> = {}) => ({
  competitionId: 1,
  title: "Giải nháp",
  type: "INDIVIDUAL",
  status: "Draft",
  approvalStatus: "NotSubmitted",
  myRole: "Owner",
  participants: 0,
  judgeCount: 0,
  ...over,
});

const detail = (over: Record<string, unknown> = {}) =>
  ({
    competitionId: 1,
    title: "Giải nháp",
    createdBy: 7,
    competitionType: "INDIVIDUAL",
    registrationStart: "2027-01-01T00:00:00Z",
    registrationEnd: "2027-01-05T00:00:00Z",
    startDate: "2027-01-10T00:00:00Z",
    status: "Draft",
    approvalStatus: "NotSubmitted",
    isPublic: true,
    createdAt: "2026-12-01T00:00:00Z",
    ...over,
  }) as unknown as CompetitionDetail;

const LocationProbe = () => {
  const loc = useLocation();
  return <p data-testid="location">{loc.pathname + loc.search}</p>;
};

const renderList = () =>
  render(
    <MemoryRouter initialEntries={["/organizer/competitions?status=draft"]}>
      <Routes>
        <Route path="/organizer/competitions" element={<OrganizerCompetitions />} />
      </Routes>
    </MemoryRouter>
  );

describe("canDeleteDraft", () => {
  it("allows a Draft not submitted or rejected, and nothing else", () => {
    expect(canDeleteDraft({ status: "Draft", approvalStatus: "NotSubmitted" })).toBe(true);
    expect(canDeleteDraft({ status: "Draft", approvalStatus: "Rejected" })).toBe(true);
    expect(canDeleteDraft({ status: "Draft", approvalStatus: "Pending" })).toBe(false);
    expect(canDeleteDraft({ status: "Draft", approvalStatus: "Approved" })).toBe(false);
    expect(canDeleteDraft({ status: "Draft", approvalStatus: undefined })).toBe(false);
    expect(canDeleteDraft({ status: "OpenRegistration", approvalStatus: "NotSubmitted" })).toBe(false);
    expect(canDeleteDraft({ status: "Draft", approvalStatus: "Rejected", isBlocked: true })).toBe(false);
  });
});

describe("Xoá nháp in the organizer list", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the button only on my drafts that are not submitted or were rejected", async () => {
    org.getMyCompetitions.mockResolvedValue(
      ok([
        item(),
        item({ competitionId: 2, title: "Giải bị từ chối", approvalStatus: "Rejected" }),
        item({ competitionId: 3, title: "Giải chờ duyệt", approvalStatus: "Pending" }),
        item({ competitionId: 4, title: "Giải tôi chấm", myRole: "Judge" }),
      ]) as never
    );
    renderList();

    expect(await screen.findByRole("button", { name: "Xoá nháp Giải nháp" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Xoá nháp Giải bị từ chối" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Xoá nháp Giải chờ duyệt" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Xoá nháp Giải tôi chấm" })).not.toBeInTheDocument();
  });

  it("asks first, then deletes, drops the card and says the right was refunded", async () => {
    org.getMyCompetitions.mockResolvedValue(ok([item()]) as never);
    comp.deleteDraftCompetition.mockResolvedValue(ok({ competitionId: 1, refundedRights: 1 }) as never);
    renderList();

    fireEvent.click(await screen.findByRole("button", { name: "Xoá nháp Giải nháp" }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveTextContent("không mất quyền tổ chức nào");
    expect(comp.deleteDraftCompetition).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Xoá nháp" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Đã xoá bản nháp và hoàn 1 quyền tổ chức");
    expect(comp.deleteDraftCompetition).toHaveBeenCalledWith(1);
    expect(screen.queryByText("Giải nháp")).not.toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("keeps the card and shows the server's message when deleting fails", async () => {
    org.getMyCompetitions.mockResolvedValue(ok([item()]) as never);
    comp.deleteDraftCompetition.mockRejectedValue({ status: 409, message: "Giải đã có đăng ký nên không thể xoá." });
    renderList();

    fireEvent.click(await screen.findByRole("button", { name: "Xoá nháp Giải nháp" }));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Xoá nháp" }));

    expect(await within(screen.getByRole("alertdialog")).findByText("Giải đã có đăng ký nên không thể xoá.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Giải nháp" })).toBeInTheDocument();
  });
});

describe("Xoá nháp on the overview tab", () => {
  beforeEach(() => vi.clearAllMocks());

  const renderOverview = (competition: CompetitionDetail) =>
    render(
      <MemoryRouter initialEntries={["/organizer/competitions/1"]}>
        <Routes>
          <Route path="/organizer/competitions/1" element={<OverviewTab competition={competition} isOwner onChanged={vi.fn()} />} />
          <Route path="/organizer/competitions" element={<><OrganizerCompetitions /><LocationProbe /></>} />
        </Routes>
      </MemoryRouter>
    );

  it("replaces 'Hủy giải' with 'Xoá nháp' and goes back to the drafts with a toast", async () => {
    org.getMyCompetitions.mockResolvedValue(ok([]) as never);
    comp.deleteDraftCompetition.mockResolvedValue(ok({ competitionId: 1, refundedRights: 1 }) as never);
    renderOverview(detail({ approvalStatus: "Rejected" }));

    expect(screen.queryByRole("button", { name: "Hủy giải" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Xoá nháp" }));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Xoá nháp" }));

    await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent("/organizer/competitions?status=draft"));
    expect(comp.deleteDraftCompetition).toHaveBeenCalledWith(1);
    expect(await screen.findByRole("status")).toHaveTextContent("Đã xoá bản nháp và hoàn 1 quyền tổ chức");
  });

  it("keeps 'Hủy giải' for a draft waiting for review", () => {
    renderOverview(detail({ approvalStatus: "Pending" }));

    expect(screen.getByRole("button", { name: "Hủy giải" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Xoá nháp" })).not.toBeInTheDocument();
  });
});
