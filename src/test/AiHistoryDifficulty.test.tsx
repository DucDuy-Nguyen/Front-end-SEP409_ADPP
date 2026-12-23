import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import DebatePractice from "../pages/debater/DebatePractice/DebatePractice";
import DebateHistory from "../pages/debater/DebateHistory/DebateHistory";
import type { DebateHistoryItemDto } from "../types";

const mockGetUserHistory = vi.fn();
const mockGetAllTopics = vi.fn();

vi.mock("../api", () => ({
  debateApi: {
    getUserHistory: (...a: unknown[]) => mockGetUserHistory(...a),
    createAiPracticeSession: vi.fn(),
  },
  topicApi: { getAll: (...a: unknown[]) => mockGetAllTopics(...a) },
}));
vi.mock("../components/debate/AiVoicePicker", () => ({ default: () => null }));

const item = (over: Partial<DebateHistoryItemDto> = {}): DebateHistoryItemDto => ({
  sessionId: 101,
  title: "Chủ đề 1",
  topic: "Kiến nghị số 1",
  debateType: 1,
  status: 3,
  userSide: 1,
  createdAt: "2026-11-11T08:00:00Z",
  endedAt: "2026-11-11T08:30:00Z",
  ...over,
});

const renderHistory = () =>
  render(
    <MemoryRouter>
      <DebateHistory />
    </MemoryRouter>
  );

const renderPractice = () =>
  render(
    <MemoryRouter>
      <DebatePractice />
    </MemoryRouter>
  );

// `difficulty` is the TOPIC's (Topic.Difficulty); the AI level is `sessionDifficulty` only, with no fallback
describe("AI level in the debate history", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mockGetAllTopics.mockResolvedValue({ success: true, data: { items: [] } });
  });

  it("history page: shows the session's AI level, not the topic's difficulty", async () => {
    mockGetUserHistory.mockResolvedValue({
      success: true,
      data: [item({ sessionId: 501, sessionDifficulty: "Easy", difficulty: "Hard" })],
    });
    renderHistory();

    expect(await screen.findByTestId("history-difficulty-501")).toHaveTextContent("Độ khó: Dễ");
    expect(screen.getByTestId("history-difficulty-501")).not.toHaveTextContent("Khó");
  });

  it("AI practice page: the topic row and each session show the session's AI level, not the topic's difficulty", async () => {
    mockGetUserHistory.mockResolvedValue({
      success: true,
      data: [
        item({ sessionId: 101, sessionDifficulty: "Medium", difficulty: "Hard" }),
        item({ sessionId: 102, sessionDifficulty: "Easy", difficulty: "Hard", createdAt: "2026-11-12T08:00:00Z", endedAt: "2026-11-12T08:30:00Z" }),
      ],
    });
    renderPractice();

    expect(await screen.findByTestId("practiced-difficulty-102")).toHaveTextContent("Độ khó: Dễ");
    fireEvent.click(screen.getByTestId("toggle-topic-sessions-102"));
    expect(screen.getByTestId("session-difficulty-102")).toHaveTextContent("Độ khó: Dễ");
    expect(screen.getByTestId("session-difficulty-101")).toHaveTextContent("Độ khó: Trung bình");
  });

  it("history page: the level shows under 'Luyện tập với AI' only, not for debates between learners", async () => {
    mockGetUserHistory.mockResolvedValue({
      success: true,
      data: [
        item({ sessionId: 201, sessionDifficulty: "Medium" }),
        item({ sessionId: 202, debateType: 2, sessionDifficulty: "Hard" }),
      ],
    });
    renderHistory();

    expect(await screen.findByTestId("history-difficulty-201")).toHaveTextContent("Độ khó: Trung bình");
    expect(screen.queryByTestId("history-difficulty-202")).not.toBeInTheDocument();
  });

  it("history page: without sessionDifficulty (not sent by the Backend yet, or an old session) nothing shows, even with a topic difficulty", async () => {
    mockGetUserHistory.mockResolvedValue({
      success: true,
      data: [
        item({ sessionId: 301, difficulty: "Hard" }), // the Backend today: the topic's difficulty only
        item({ sessionId: 302, sessionDifficulty: null, difficulty: "Easy" }),
        item({ sessionId: 303, sessionDifficulty: "" }),
        item({ sessionId: 304, sessionDifficulty: "Extreme" }),
        item({ sessionId: 305, debateType: "Online1v1", sessionDifficulty: "Hard" }),
        item({ sessionId: 306, debateType: 2, difficulty: "Hard" }),
      ],
    });
    const { container } = renderHistory();

    // Every row is there (the mode label of the AI rows shows), none with a level
    expect(await screen.findAllByText("Luyện tập với AI")).toHaveLength(4);
    for (const id of [301, 302, 303, 304, 305, 306]) {
      expect(screen.queryByTestId(`history-difficulty-${id}`)).not.toBeInTheDocument();
    }
    expect(container).not.toHaveTextContent("Độ khó");
    expect(container).not.toHaveTextContent(/undefined|null|NaN/);
  });

  it("AI practice page: without sessionDifficulty nothing shows, even with a topic difficulty, and nothing like 'undefined'", async () => {
    mockGetUserHistory.mockResolvedValue({
      success: true,
      data: [
        item({ sessionId: 401, sessionDifficulty: "Hard", createdAt: "2026-11-10T08:00:00Z", endedAt: "2026-11-10T08:30:00Z" }),
        item({ sessionId: 402, difficulty: "Hard", createdAt: "2026-11-12T08:00:00Z", endedAt: "2026-11-12T08:30:00Z" }),
      ],
    });
    const { container } = renderPractice();

    expect(await screen.findByTestId("toggle-topic-sessions-402")).toBeInTheDocument();
    expect(screen.queryByTestId("practiced-difficulty-402")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("toggle-topic-sessions-402"));
    expect(screen.queryByTestId("session-difficulty-402")).not.toBeInTheDocument();
    expect(screen.getByTestId("session-difficulty-401")).toHaveTextContent("Độ khó: Khó");
    expect(container).not.toHaveTextContent(/undefined|NaN/);
  });
});
