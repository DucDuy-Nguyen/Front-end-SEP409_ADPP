import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import TopicsTab from "../pages/organizer/Competitions/tabs/TopicsTab";
import PrepareSessionSheet from "../pages/organizer/shared/PrepareSessionSheet";
import AdminCompetitionDetail from "../pages/admin/CompetitionManagement/AdminCompetitionDetail";
import { groupTopicsByRound, sortForRound } from "../utils/competitionTopics";
import competitionApi from "../api/competitionApi";
import topicApi from "../api/topicApi";
import adminApi from "../api/adminApi";
import type { CompetitionDetail } from "../types";
import type { CompetitionTopicDto } from "../types/competitionTopic.types";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    user: { userId: 99, id: 99, fullName: "Organizer Test", role: "Organizer", canJudgeMatches: true },
    role: "Organizer",
    isAuthenticated: true,
  }),
}));
vi.mock("../api/competitionApi", () => ({
  default: {
    getTopics: vi.fn(),
    createTopic: vi.fn(),
    updateTopic: vi.fn(),
    deleteTopic: vi.fn(),
    getCompetitionById: vi.fn(),
    prepareDebate: vi.fn(),
    // The sheet lists the invited judges when the match has none yet
    getJudges: vi.fn().mockResolvedValue({ success: true, data: [] }),
  },
}));
vi.mock("../api/topicApi", () => ({ default: { getAll: vi.fn() } }));
// The sheet reads the signed-in user: an organizer who may judge matches, so the Tier-1 judge warning stays out of these tests
vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 7, id: 7, fullName: "Organizer", role: "Organizer", canJudgeMatches: true }, isAuthenticated: true }),
}));
vi.mock("../api/adminApi", () => ({
  default: { getCompetition: vi.fn(), blockTopic: vi.fn(), unblockTopic: vi.fn() },
}));

const comp = vi.mocked(competitionApi);
const bank = vi.mocked(topicApi);
const admin = vi.mocked(adminApi);
const ok = (data: unknown) => ({ success: true, message: "", data }) as never;

const topic = (over: Partial<CompetitionTopicDto> = {}): CompetitionTopicDto => ({
  topicId: 1,
  title: "AI có nên thay giáo viên?",
  description: "Mô tả đề",
  proGuide: "Nhấn mạnh hiệu quả",
  conGuide: "Nhấn mạnh con người",
  difficulty: "Medium",
  category: null,
  roundNumber: null,
  usedInMatches: 0,
  isLocked: false,
  isBlockedByAdmin: false,
  adminBlockReason: null,
  isUsable: true,
  createdAt: "2030-01-01T00:00:00Z",
  updatedAt: null,
  policyAcceptedAt: "2030-01-01T00:00:00Z",
  ...over,
});

const set = (topics: CompetitionTopicDto[], over: Record<string, unknown> = {}) =>
  ok({ competitionId: 5, canManage: true, manageBlockedReason: null, maxTopics: 50, policyText: "Tôi cam kết đề không vi phạm.", topics, ...over });

const competition = { competitionId: 5, title: "Giải A" } as unknown as CompetitionDetail;

describe("TopicsTab", () => {
  beforeEach(() => vi.clearAllMocks());

  it("Lưu stays disabled until the policy is ticked, and the policy is shown word for word", async () => {
    comp.getTopics.mockResolvedValue(set([]));
    comp.createTopic.mockResolvedValue(ok(topic()));
    render(<TopicsTab competition={competition} isOwner />);
    fireEvent.click(await screen.findByRole("button", { name: /Thêm đề/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByTestId("policy-text")).toHaveTextContent("Tôi cam kết đề không vi phạm.");
    fireEvent.change(within(dialog).getAllByRole("textbox")[0], { target: { value: "Đề mới" } });
    const save = within(dialog).getByRole("button", { name: "Lưu" });
    expect(save).toBeDisabled();
    fireEvent.click(within(dialog).getByRole("checkbox"));
    expect(save).toBeEnabled();
    await act(async () => {
      fireEvent.click(save);
    });
    expect(comp.createTopic).toHaveBeenCalledWith(5, expect.objectContaining({ title: "Đề mới", difficulty: "Medium", roundNumber: null, acceptPolicy: true }));
  });

  it("editing asks for the tick again", async () => {
    comp.getTopics.mockResolvedValue(set([topic()]));
    comp.updateTopic.mockResolvedValue(ok(topic()));
    render(<TopicsTab competition={competition} isOwner />);
    fireEvent.click(await screen.findByRole("button", { name: /Sửa AI/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("checkbox")).not.toBeChecked();
    expect(within(dialog).getByRole("button", { name: "Lưu" })).toBeDisabled();
  });

  it("a locked or blocked topic has no Sửa/Xóa; the block shows with its reason", async () => {
    comp.getTopics.mockResolvedValue(
      set([
        topic({ topicId: 1, title: "Đề đã dùng", isLocked: true, usedInMatches: 2 }),
        topic({ topicId: 2, title: "Đề bị khóa", isBlockedByAdmin: true, isUsable: false, adminBlockReason: "Nhạy cảm" }),
        topic({ topicId: 3, title: "Đề tự do" }),
      ])
    );
    render(<TopicsTab competition={competition} isOwner />);
    await screen.findByText("Đề đã dùng");
    expect(screen.getByText(/Đã dùng cho 2 trận/)).toBeInTheDocument();
    expect(screen.getByText("Bị quản trị viên khóa")).toBeInTheDocument();
    expect(screen.getByText(/Lý do: Nhạy cảm/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sửa Đề đã dùng" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Xóa Đề đã dùng" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sửa Đề bị khóa" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sửa Đề tự do" })).toBeInTheDocument();
  });

  it("deleting asks first", async () => {
    comp.getTopics.mockResolvedValue(set([topic()]));
    comp.deleteTopic.mockResolvedValue(ok({}));
    render(<TopicsTab competition={competition} isOwner />);
    fireEvent.click(await screen.findByRole("button", { name: /Xóa AI/ }));
    expect(comp.deleteTopic).not.toHaveBeenCalled();
    const sheet = await screen.findByRole("alertdialog");
    await act(async () => {
      fireEvent.click(within(sheet).getByRole("button", { name: "Xóa đề" }));
    });
    expect(comp.deleteTopic).toHaveBeenCalledWith(5, 1);
  });

  it("canManage=false: the reason shows and nothing can be added, edited or deleted", async () => {
    comp.getTopics.mockResolvedValue(set([topic()], { canManage: false, manageBlockedReason: "Giải cần được quản trị viên duyệt trước khi soạn đề." }));
    render(<TopicsTab competition={competition} isOwner />);
    expect(await screen.findByTestId("topics-blocked")).toHaveTextContent("Giải cần được quản trị viên duyệt trước khi soạn đề.");
    expect(screen.queryByRole("button", { name: /Thêm đề/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Sửa|Xóa/ })).not.toBeInTheDocument();
  });

  it("a judge only looks", async () => {
    comp.getTopics.mockResolvedValue(set([topic()]));
    render(<TopicsTab competition={competition} isOwner={false} />);
    await screen.findByText("AI có nên thay giáo viên?");
    expect(screen.queryByRole("button", { name: /Thêm đề|Sửa|Xóa/ })).not.toBeInTheDocument();
  });

  it("Thêm đề is disabled when the set is full", async () => {
    comp.getTopics.mockResolvedValue(set([topic()], { maxTopics: 1 }));
    render(<TopicsTab competition={competition} isOwner />);
    expect(await screen.findByRole("button", { name: /Thêm đề/ })).toBeDisabled();
  });

  it("groups by round, with the rest last", () => {
    const groups = groupTopicsByRound([topic({ topicId: 1 }), topic({ topicId: 2, roundNumber: 2 }), topic({ topicId: 3, roundNumber: 1 })]);
    expect(groups.map((g) => g.label)).toEqual(["Vòng 1", "Vòng 2", "Dùng cho mọi vòng"]);
  });

  it("sortForRound: the round first, blocked last", () => {
    const sorted = sortForRound(
      [topic({ topicId: 1, title: "B", roundNumber: 2 }), topic({ topicId: 2, title: "A", isUsable: false }), topic({ topicId: 3, title: "C", roundNumber: 1 })],
      1
    );
    expect(sorted.map((t) => t.topicId)).toEqual([3, 1, 2]);
  });
});

describe("PrepareSessionSheet: the competition's own topics", () => {
  beforeEach(() => vi.clearAllMocks());

  const renderSheet = () =>
    render(
      <MemoryRouter>
        <PrepareSessionSheet competitionId={5} roundNumber={2} matchId={9} title="Trận 1" onDone={vi.fn()} onClose={vi.fn()} />
      </MemoryRouter>
    );

  it("loads the topics of the competition, not the shared bank; a blocked one cannot be chosen; the round's topic is suggested", async () => {
    comp.getTopics.mockResolvedValue(
      set([
        topic({ topicId: 1, title: "Đề chung" }),
        topic({ topicId: 2, title: "Đề vòng 2", roundNumber: 2 }),
        topic({ topicId: 3, title: "Đề khóa", isUsable: false, isBlockedByAdmin: true, adminBlockReason: "Nhạy cảm" }),
      ])
    );
    comp.prepareDebate.mockResolvedValue(ok({}));
    renderSheet();
    const select = (await screen.findByLabelText("Chủ đề cho trận")) as HTMLSelectElement;
    await waitFor(() => expect(select).toBeEnabled());
    expect(bank.getAll).not.toHaveBeenCalled();
    const groups = Array.from(select.querySelectorAll("optgroup")).map((g) => g.label);
    expect(groups).toEqual(["Gợi ý cho vòng này", "Đề khác", "Không chọn được"]);
    const blocked = screen.getByRole("option", { name: /Đề khóa/ }) as HTMLOptionElement;
    expect(blocked).toBeDisabled();
    expect(blocked.textContent).toContain("Nhạy cảm");
    fireEvent.change(select, { target: { value: "2" } });
    expect(screen.getByTestId("topic-preview")).toHaveTextContent("Nhấn mạnh hiệu quả");
    expect(screen.getByTestId("topic-preview")).toHaveTextContent("Nhấn mạnh con người");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Tạo phiên" }));
    });
    expect(comp.prepareDebate).toHaveBeenCalledWith(9, { topicId: 2 });
  });

  it("an older competition with no set keeps using the shared bank", async () => {
    comp.getTopics.mockResolvedValue(set([]));
    comp.getCompetitionById.mockResolvedValue(ok({ competitionId: 5 }));
    bank.getAll.mockResolvedValue(ok({ items: [{ topicId: 77, title: "Đề kho chung" }] }));
    renderSheet();
    expect(await screen.findByRole("option", { name: "Đề kho chung" })).toBeInTheDocument();
    expect(bank.getAll).toHaveBeenCalled();
  });

  it("a failed load says so instead of claiming the competition has no topics", async () => {
    comp.getTopics.mockResolvedValue(set([]));
    comp.getCompetitionById.mockRejectedValue({ status: 500, message: "x" });
    const onError = vi.fn();
    render(
      <MemoryRouter>
        <PrepareSessionSheet competitionId={5} matchId={9} title="Trận 1" onDone={vi.fn()} onClose={vi.fn()} />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Không tải được danh sách chủ đề"));
    expect(screen.queryByText(/Giải chưa có đề thi\./)).not.toBeInTheDocument();
    expect(onError).not.toHaveBeenCalled();
  });

  it("an approved competition with no topics: says so and links to the Đề thi tab", async () => {
    comp.getTopics.mockResolvedValue(set([]));
    comp.getCompetitionById.mockResolvedValue(ok({ competitionId: 5, approvalStatus: "Approved" }));
    renderSheet();
    expect(await screen.findByText(/Giải chưa có đề thi\./)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Soạn đề/ })).toHaveAttribute("href", "/organizer/competitions/5/topics");
    expect(bank.getAll).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Tạo phiên" })).toBeDisabled();
  });

  it("allows switching between competition topics and system topics", async () => {
    comp.getTopics.mockResolvedValue(set([topic({ topicId: 2, title: "Đề của giải" })]));
    bank.getAll.mockResolvedValue(ok({ items: [{ topicId: 77, title: "Đề hệ thống", description: "Mô tả đề hệ thống" }] }));
    comp.prepareDebate.mockResolvedValue(ok({}));
    renderSheet();

    const select = (await screen.findByLabelText("Chủ đề cho trận")) as HTMLSelectElement;
    await waitFor(() => expect(select).toBeEnabled());
    expect(screen.getByRole("radio", { name: /Chủ đề của giải/ })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("option", { name: "Đề của giải" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: /Chủ đề của hệ thống/ }));
    expect(await screen.findByRole("option", { name: "Đề hệ thống" })).toBeInTheDocument();
    expect(bank.getAll).toHaveBeenCalledTimes(1);

    fireEvent.change(select, { target: { value: "77" } });
    expect(screen.getByTestId("topic-preview")).toHaveTextContent("Mô tả đề hệ thống");

    fireEvent.click(screen.getByRole("radio", { name: /Chủ đề của giải/ }));
    expect(await screen.findByRole("option", { name: "Đề của giải" })).toBeInTheDocument();
    expect(select.value).toBe("");
  });
});

describe("Admin: blocking a topic", () => {
  beforeEach(() => vi.clearAllMocks());

  const detail = ok({
    competition: {
      competition: { competitionId: 5, title: "Giải A", competitionType: "INDIVIDUAL", status: "OpenRegistration", isPublic: true },
      organizer: null,
      review: { approvalStatus: "Approved", documents: [], missingDocumentTypes: [], canEdit: false },
    },
    moderation: { isHidden: false, hiddenAt: null, hiddenByName: null, hiddenReason: null, isBlocked: false, blockedAt: null, blockedByName: null, blockReason: null },
    registrations: [],
    teams: [],
    judges: [],
    roundCount: 0,
    matchesByStatus: {},
  });

  const renderDetail = () =>
    render(
      <MemoryRouter initialEntries={["/admin/competitions/5"]}>
        <Routes>
          <Route path="/admin/competitions/:id" element={<AdminCompetitionDetail />} />
        </Routes>
      </MemoryRouter>
    );

  it("the confirm button is disabled without a reason; then it calls blockTopic and the card updates", async () => {
    admin.getCompetition.mockResolvedValue(detail);
    comp.getTopics.mockResolvedValue(set([topic()]));
    admin.blockTopic.mockResolvedValue(ok(topic({ isBlockedByAdmin: true, isUsable: false, adminBlockReason: "Nhạy cảm" })));
    renderDetail();
    fireEvent.click(await screen.findByRole("tab", { name: "Đề thi" }));
    fireEvent.click(await screen.findByRole("button", { name: /Khóa đề AI/ }));
    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", { name: "Khóa đề" });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "Nhạy cảm" } });
    expect(within(dialog).getByTestId("reason-count")).toHaveTextContent("/500");
    await act(async () => {
      fireEvent.click(confirm);
    });
    expect(admin.blockTopic).toHaveBeenCalledWith("5", 1, "Nhạy cảm");
    expect(await screen.findByText("Bị quản trị viên khóa")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Mở khóa đề AI/ })).toBeInTheDocument();
  });

  it("Mở khóa calls unblockTopic", async () => {
    admin.getCompetition.mockResolvedValue(detail);
    comp.getTopics.mockResolvedValue(set([topic({ isBlockedByAdmin: true, isUsable: false, adminBlockReason: "x" })]));
    admin.unblockTopic.mockResolvedValue(ok(topic()));
    renderDetail();
    fireEvent.click(await screen.findByRole("tab", { name: "Đề thi" }));
    fireEvent.click(await screen.findByRole("button", { name: /Mở khóa đề AI/ }));
    const dialog = await screen.findByRole("dialog");
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Mở khóa" }));
    });
    expect(admin.unblockTopic).toHaveBeenCalledWith("5", 1);
  });
});
