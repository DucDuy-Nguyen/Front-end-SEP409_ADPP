import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Debate1v1 from "../pages/debater/Debate1v1/Debate1v1";
import Debate2v2Lobby from "../pages/debater/Debate2v2/Debate2v2Lobby";
import { debateApi } from "../api";
import {
  classifyHistoryMode,
  filterP2pHistoryByMode,
  resolveHistoryStatusMeta,
} from "../utils/p2pHistoryFilter";
import type { DebateHistoryItemDto } from "../types";

vi.mock("../api", () => ({
  debateApi: {
    getReceivedChallenges: vi.fn(),
    getSentChallenges: vi.fn(),
    getUserHistory: vi.fn(),
    getEvaluation: vi.fn().mockResolvedValue({ success: false, data: null }),
  },
  topicApi: {
    getTopics: vi.fn().mockResolvedValue({ success: true, data: [] }),
  },
}));

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    user: { userId: 18, fullName: "Debater A", email: "a@test.com" },
  }),
}));

vi.mock("../components/topic/TopicSelectCombobox", () => ({
  default: ({ selectedTopicId }: { selectedTopicId: number | null }) => (
    <div data-testid="mock-topic-box">topicId={selectedTopicId ?? "none"}</div>
  ),
}));

const mixedHistory: DebateHistoryItemDto[] = [
  {
    sessionId: 135,
    roomCode: "TM2V2A",
    topicId: 50,
    title: "Học trực tuyến thay lớp học truyền thống",
    topic: "Học trực tuyến thay lớp học truyền thống",
    formatId: 3,
    formatName: "2 vs 2",
    debateType: 2,
    status: 4, // Cancelled before starting (only 2/4 players joined)
    userSide: 1,
    maxParticipants: 4,
    participantCount: 2,
    isTeamDebate: true,
    isCompetition: false,
    teammateNames: ["Nguyễn Văn B"],
    opponentNames: [],
    argumentCount: 0,
    createdAt: "2026-12-05T15:00:00Z",
  },
  {
    sessionId: 134,
    topicId: 42,
    title: "Cấm công nghệ deepfake",
    topic: "Cấm công nghệ deepfake",
    formatId: 2,
    formatName: "1 vs 1",
    debateType: 3,
    status: 3, // Completed
    userSide: 1,
    maxParticipants: 2,
    participantCount: 2,
    isTeamDebate: false,
    isCompetition: false,
    opponentNames: ["Trần Văn C"],
    opponentUserCode: "q5wu3",
    hasEvaluation: true,
    argumentCount: 6,
    createdAt: "2026-12-05T14:00:00Z",
  },
  {
    sessionId: 130,
    topicId: 10,
    title: "Phiên luyện tập AI Debate",
    topic: "AI Debate",
    formatId: 1,
    formatName: "AI Practice",
    debateType: 1, // AiPractice -> must be excluded from BOTH 1v1 and 2v2
    status: 3,
    userSide: 1,
    maxParticipants: 2,
    participantCount: 2,
    isTeamDebate: false,
    isCompetition: false,
    createdAt: "2026-12-05T13:00:00Z",
  },
  {
    sessionId: 129,
    topicId: 12,
    title: "Trận tứ kết giải đấu",
    topic: "Competition Match",
    formatId: 3,
    formatName: "2 vs 2",
    debateType: 2,
    status: 3,
    userSide: 2,
    maxParticipants: 4,
    participantCount: 4,
    isTeamDebate: true,
    isCompetition: true, // Competition -> must be excluded from BOTH 1v1 and 2v2 P2P history
    createdAt: "2026-12-05T12:00:00Z",
  },
];

describe("Separate 1v1 and 2v2 Match History", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(debateApi.getReceivedChallenges).mockResolvedValue({ success: true, data: [] } as never);
    vi.mocked(debateApi.getSentChallenges).mockResolvedValue({ success: true, data: [] } as never);
    vi.mocked(debateApi.getUserHistory).mockResolvedValue({ success: true, data: mixedHistory } as never);
  });

  it("classifies 2v2 with only 2 joined players as 2v2, excludes AI and Competition", () => {
    expect(classifyHistoryMode(mixedHistory[0])).toBe("2v2");
    expect(classifyHistoryMode(mixedHistory[1])).toBe("1v1");
    expect(classifyHistoryMode(mixedHistory[2])).toBe("ai");
    expect(classifyHistoryMode(mixedHistory[3])).toBe("competition");

    expect(filterP2pHistoryByMode(mixedHistory, "1v1").map((x) => x.sessionId)).toEqual([134]);
    expect(filterP2pHistoryByMode(mixedHistory, "2v2").map((x) => x.sessionId)).toEqual([135]);
  });

  it("marks pre-start cancelled room as 'Đã hủy' (never falsely 'Bỏ trận')", () => {
    expect(resolveHistoryStatusMeta(mixedHistory[0]).label).toBe("Đã hủy");
    expect(resolveHistoryStatusMeta({ ...mixedHistory[0], argumentCount: 2 }).label).toBe("Bỏ trận");
  });

  it("Debate1v1 shows ONLY 1v1 match #134 and excludes 2v2 #135, AI #130, Competition #129", async () => {
    render(
      <MemoryRouter>
        <Debate1v1 />
      </MemoryRouter>
    );

    const histTab = await screen.findByRole("tab", { name: /Lịch sử đối kháng 1v1/i });
    await waitFor(() => expect(histTab).toHaveTextContent("1"));
    fireEvent.click(histTab);

    await waitFor(() => {
      expect(screen.getByTestId("history-row-1v1-134")).toBeInTheDocument();
      expect(screen.queryByTestId("history-row-1v1-135")).not.toBeInTheDocument();
      expect(screen.queryByTestId("history-row-1v1-130")).not.toBeInTheDocument();
      expect(screen.queryByTestId("history-row-1v1-129")).not.toBeInTheDocument();
    });
  });

  it("Debate2v2Lobby shows ONLY 2v2 match #135, supports filter + recreate room", async () => {
    render(
      <MemoryRouter>
        <Debate2v2Lobby />
      </MemoryRouter>
    );

    const histTab = await screen.findByRole("tab", { name: /Lịch sử đối kháng 2v2/i });
    await waitFor(() => expect(histTab).toHaveTextContent("1"));
    fireEvent.click(histTab);

    await waitFor(() => {
      expect(screen.getByTestId("history-row-2v2-135")).toBeInTheDocument();
      expect(screen.queryByTestId("history-row-2v2-134")).not.toBeInTheDocument();
      expect(screen.getByTestId("history-status-135")).toHaveTextContent("Đã hủy");
    });

    // Click "Tạo lại phòng" -> switches back to Create tab with topicId=50 prefilled
    fireEvent.click(screen.getByTestId("history-recreate-2v2-135"));
    await waitFor(() => {
      expect(screen.getByTestId("mock-topic-box")).toHaveTextContent("topicId=50");
    });
  });

  it("renders 2v2 empty states, 1-of-2 opponent slot, 4-player completed match with avatars, and detail modal", async () => {
    const detailed2v2History: DebateHistoryItemDto[] = [
      // Case A: Cancelled with only creator (0 teammates, 0 opponents)
      {
        sessionId: 201,
        title: "Phòng chỉ có người tạo",
        topic: "Chủ đề A",
        debateType: 2,
        status: 4,
        userSide: 1,
        maxParticipants: 4,
        participantCount: 1,
        isTeamDebate: true,
        isCompetition: false,
        teammates: [],
        opponents: [],
        proTeam: [{ userId: 18, displayName: "Debater A", teamSide: "PRO", isCurrentUser: true }],
        conTeam: [],
        cancelReason: "Phòng đã bị hủy trước khi bắt đầu tranh biện.",
        createdAt: "2026-12-05T15:30:00Z",
      },
      // Case B: Completed 4-player 2v2 where current user is CON, 1 player has no avatar
      {
        sessionId: 202,
        title: "Trận 2v2 đủ 4 thành viên",
        topic: "Chủ đề B",
        debateType: 2,
        status: 3,
        userSide: 2, // CON
        maxParticipants: 4,
        participantCount: 4,
        isTeamDebate: true,
        isCompetition: false,
        teammates: [{ userId: 19, displayName: "Lê Minh D", avatarUrl: null, teamSide: "CON" }],
        opponents: [
          { userId: 20, displayName: "Phạm Thị E", avatarUrl: "https://example.com/e.webp", teamSide: "PRO" },
          { userId: 21, displayName: "Hoàng Văn F", avatarUrl: null, teamSide: "PRO" },
        ],
        proTeam: [
          { userId: 20, displayName: "Phạm Thị E", avatarUrl: "https://example.com/e.webp", teamSide: "PRO" },
          { userId: 21, displayName: "Hoàng Văn F", avatarUrl: null, teamSide: "PRO" },
        ],
        conTeam: [
          { userId: 18, displayName: "Debater A", teamSide: "CON", isCurrentUser: true },
          { userId: 19, displayName: "Lê Minh D", avatarUrl: null, teamSide: "CON" },
        ],
        winnerSide: "CON",
        proScore: 78,
        conScore: 86,
        aiSummary: "Đội CON phản biện sắc bén và dẫn chứng thuyết phục.",
        hasEvaluation: true,
        createdAt: "2026-12-05T15:20:00Z",
      },
      // Case C: 1 opponent only -> shows "Vị trí còn thiếu (1/2)"
      {
        sessionId: 203,
        title: "Phòng mới có 1 đối thủ",
        topic: "Chủ đề C",
        debateType: 2,
        status: 4,
        userSide: 1,
        maxParticipants: 4,
        participantCount: 2,
        isTeamDebate: true,
        isCompetition: false,
        teammates: [],
        opponents: [{ userId: 22, displayName: "Đỗ Văn G", teamSide: "CON" }],
        createdAt: "2026-12-05T15:10:00Z",
      },
    ];

    vi.mocked(debateApi.getUserHistory).mockResolvedValue({ success: true, data: detailed2v2History } as never);

    render(
      <MemoryRouter>
        <Debate2v2Lobby />
      </MemoryRouter>
    );

    const histTab = await screen.findByRole("tab", { name: /Lịch sử đối kháng 2v2/i });
    await waitFor(() => expect(histTab).toHaveTextContent("3"));
    fireEvent.click(histTab);

    await waitFor(() => {
      expect(screen.getByTestId("history-teammate-201")).toHaveTextContent("Chưa có đồng đội");
      expect(screen.getByTestId("history-opponents-201")).toHaveTextContent("Chưa có đối thủ");
      expect(screen.getByTestId("history-teammate-202")).toHaveTextContent("Lê Minh D");
      expect(screen.getByTestId("history-opponents-202")).toHaveTextContent("Phạm Thị E");
      expect(screen.getByTestId("history-opponents-202")).toHaveTextContent("Hoàng Văn F");
      expect(screen.getByTestId("history-opponents-203")).toHaveTextContent("Đỗ Văn G");
      expect(screen.getByTestId("history-opponents-203")).toHaveTextContent("Vị trí còn thiếu (1/2)");
    });

    // Open detail modal for completed 4-player match #202
    fireEvent.click(screen.getByTestId("history-detail-btn-202"));
    await waitFor(() => {
      const modal = screen.getByTestId("match-detail-history-modal");
      expect(modal).toHaveTextContent("Ủng hộ (PRO)");
      expect(modal).toHaveTextContent("Phản đối (CON)");
      expect(modal).toHaveTextContent("Phạm Thị E");
      expect(modal).toHaveTextContent("Hoàng Văn F");
      expect(modal).toHaveTextContent("Lê Minh D");
      expect(modal).toHaveTextContent("86");
      expect(modal).toHaveTextContent("Đội CON phản biện sắc bén");
    });
  });
});
