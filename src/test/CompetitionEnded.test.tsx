import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import CompetitionPodium, { podiumFromBracket } from "../components/competition/bracket/CompetitionPodium";
import MyCompetitionCertificate, { pickMyCertificate } from "../components/competition/certificate/MyCompetitionCertificate";
import Competitions from "../pages/debater/Competitions/Competitions";
import competitionApi from "../api/competitionApi";
import certificateApi from "../api/certificateApi";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 7, fullName: "An", role: "Debater" }, role: "Debater", isAuthenticated: true }),
}));
vi.mock("../api/competitionApi", () => ({
  default: { getBracket: vi.fn(), getCompetitions: vi.fn(), getMyCompetitions: vi.fn(), getCompetitionById: vi.fn() },
}));
vi.mock("../api/certificateApi", () => ({ default: { getMyCertificates: vi.fn(), getDownloadPayload: vi.fn() } }));
vi.mock("../components/competition/certificate/CertificateCardPreview", () => ({
  default: ({ data }: { data: { recipientName: string } }) => <div data-testid="certificate-preview">{data.recipientName}</div>,
}));

const comp = vi.mocked(competitionApi);
const certs = vi.mocked(certificateApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const slot = (name: string, isWinner: boolean, userId: number) => ({ kind: "Entrant", isWinner, entrant: { displayName: name, userId } });
const bracket = {
  competitionId: 9,
  isPreview: false,
  competitionType: "INDIVIDUAL",
  competitionStatus: "Completed",
  bracketSize: 4,
  entrantCount: 4,
  entrants: [],
  rounds: [
    { roundNumber: 1, roundName: "Bán kết", status: "Completed", matches: [{ matchId: 1, bracketPosition: 1, status: "Completed", pro: slot("An", true, 7), con: slot("Bình", false, 8) }, { matchId: 2, bracketPosition: 2, status: "Completed", pro: slot("Cường", true, 9), con: slot("Dung", false, 10) }] },
    { roundNumber: 2, roundName: "Chung kết", status: "Completed", matches: [{ matchId: 3, bracketPosition: 1, status: "Completed", pro: slot("An", false, 7), con: slot("Cường", true, 9) }] },
  ],
};

const cert = (over: Record<string, unknown> = {}) => ({
  id: 1,
  certificateCode: "ADPP-0001",
  userId: 7,
  tournamentId: 9,
  organizerId: 99,
  recipientName: "An",
  tournamentName: "Giải mùa xuân",
  organizerName: "Cô Lan",
  representativeName: "Cô Lan",
  representativeTitle: "Trưởng ban",
  achievement: "Runner-up",
  achievementLabel: "Á quân",
  citation: "",
  tournamentStartDate: "2026-12-01",
  tournamentEndDate: "2026-12-10",
  issuedAt: "2026-12-11",
  issuedBy: 99,
  status: "Valid",
  createdAt: "2026-12-11",
  ...over,
});

beforeEach(() => vi.clearAllMocks());

describe("completed competition: top 1 and top 2", () => {
  it("the final's winner is top 1, its loser top 2", () => {
    const p = podiumFromBracket(bracket as never);
    expect(p.first?.name).toBe("Cường");
    expect(p.second?.name).toBe("An");
    expect(podiumFromBracket({ ...bracket, rounds: [] } as never)).toEqual({ first: null, second: null });
    // A team final: teams by teamId; the final wins over a differing champion field
    const team = {
      ...bracket,
      champion: { displayName: "Đội khác" },
      rounds: [{ roundNumber: 1, roundName: "Chung kết", status: "Completed", matches: [{ matchId: 5, bracketPosition: 1, status: "Completed", pro: { kind: "Entrant", isWinner: true, entrant: { displayName: "Sao Mai", teamId: 3 } }, con: { kind: "Entrant", isWinner: false, entrant: { displayName: "Bình Minh", teamId: 4 } } }] }],
    };
    const t = podiumFromBracket(team as never);
    expect(t.first).toMatchObject({ name: "Sao Mai", teamId: 3 });
    expect(t.second).toMatchObject({ name: "Bình Minh", teamId: 4 });
  });

  it("shows 'Top 1 · Vô địch' and 'Top 2 · Á quân', and marks me", async () => {
    comp.getBracket.mockResolvedValue(ok(bracket));
    render(<CompetitionPodium competitionId={9} competitionType="INDIVIDUAL" championName="Cường" myUserId={7} />);
    expect(await screen.findByTestId("podium-top-2")).toHaveTextContent("Á quân");
    await waitFor(() => expect(screen.getByTestId("podium-top-2")).toHaveTextContent("An"));
    expect(screen.getByTestId("podium-top-2")).toHaveTextContent("(Bạn)");
    expect(screen.getByTestId("podium-top-1")).toHaveTextContent("Top 1 · Vô địch");
    expect(screen.getByTestId("podium-top-1")).toHaveTextContent("Cường");
  });

  it("the bracket cannot be read: the champion of the competition still shows", async () => {
    comp.getBracket.mockRejectedValue({ status: 500 });
    render(<CompetitionPodium competitionId={9} competitionType="INDIVIDUAL" championName="Cường" />);
    expect(await screen.findByTestId("podium-top-1")).toHaveTextContent("Cường");
    expect(screen.getByTestId("podium-top-2")).toHaveTextContent("—");
  });
});

describe("completed competition: my certificate", () => {
  const renderCert = (participated: boolean) =>
    render(
      <MemoryRouter>
        <MyCompetitionCertificate competitionId={9} participated={participated} />
      </MemoryRouter>
    );

  it("picks the valid certificate of this competition", () => {
    const list = [cert({ id: 1, tournamentId: 3 }), cert({ id: 2, status: "Revoked" }), cert({ id: 3 })];
    expect(pickMyCertificate(list as never, 9)?.id).toBe(3);
    expect(pickMyCertificate(list as never, 5)).toBeNull();
  });

  it("a participant sees their certificate and opens it", async () => {
    certs.getMyCertificates.mockResolvedValue(ok([cert()]));
    renderCert(true);
    const box = await screen.findByTestId("my-competition-certificate");
    expect(box).toHaveTextContent("Á quân");
    expect(box).toHaveTextContent("ADPP-0001");
    fireEvent.click(within(box).getByRole("button", { name: /Xem chứng nhận/ }));
    expect(screen.getByTestId("certificate-preview")).toHaveTextContent("An");
    expect(within(box).getByRole("button", { name: /Tải PNG/ })).toBeInTheDocument();
    expect(within(box).getByRole("link", { name: "Tất cả chứng nhận" })).toHaveAttribute("href", "/debater/certificates");
  });

  it("a revoked certificate cannot be opened, downloaded or printed", async () => {
    certs.getMyCertificates.mockResolvedValue(ok([cert({ status: "Revoked" })]));
    renderCert(true);
    const box = await screen.findByTestId("my-competition-certificate");
    expect(box).toHaveTextContent("Đã bị thu hồi");
    expect(within(box).queryByRole("button", { name: /Xem chứng nhận|Tải PNG|In \/ PDF/ })).not.toBeInTheDocument();
  });

  it("a failed read is an error with 'Thử lại', not 'chưa cấp'", async () => {
    certs.getMyCertificates.mockRejectedValueOnce({ status: 500 }).mockResolvedValueOnce(ok([cert()]));
    renderCert(true);
    const box = await screen.findByRole("alert");
    expect(box).toHaveTextContent("Không tải được chứng nhận của bạn.");
    expect(screen.queryByText(/chưa cấp/)).not.toBeInTheDocument();
    fireEvent.click(within(box).getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText(/ADPP-0001/)).toBeInTheDocument();
  });

  it("a participant without a certificate yet is told so; someone who did not take part sees nothing", async () => {
    certs.getMyCertificates.mockResolvedValue(ok([]));
    const { unmount } = renderCert(true);
    expect(await screen.findByText(/Ban tổ chức chưa cấp chứng nhận cho bạn/)).toBeInTheDocument();
    unmount();

    renderCert(false);
    await waitFor(() => expect(certs.getMyCertificates).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId("my-competition-certificate")).not.toBeInTheDocument();
  });
});

describe("competition list: ended competitions", () => {
  it("'Đã kết thúc' asks for scope=past and hides the status filter", async () => {
    comp.getMyCompetitions.mockResolvedValue(ok([]));
    comp.getCompetitions.mockResolvedValue(ok([]));
    render(
      <MemoryRouter>
        <Competitions />
      </MemoryRouter>
    );
    await waitFor(() => expect(comp.getCompetitions).toHaveBeenCalled());
    expect(screen.getByRole("combobox", { name: "Lọc theo trạng thái" })).toBeInTheDocument();

    comp.getCompetitions.mockResolvedValue(
      ok([{ competitionId: 9, title: "Giải mùa xuân", competitionType: "INDIVIDUAL", status: "Completed", registrationStart: "", registrationEnd: "", startDate: "", isPublic: true }])
    );
    fireEvent.click(screen.getByRole("button", { name: "Đã kết thúc" }));
    await waitFor(() => expect(comp.getCompetitions).toHaveBeenLastCalledWith(expect.objectContaining({ scope: "past" })));
    expect(await screen.findByText("Giải mùa xuân")).toBeInTheDocument();
    expect(screen.getByText(/Xem kết quả & chứng nhận/)).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Lọc theo trạng thái" })).not.toBeInTheDocument();
  });
});
