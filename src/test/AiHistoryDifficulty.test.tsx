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

describe("AI level in the debate history", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mockGetAllTopics.mockResolvedValue({ success: true, data: { items: [] } });
  });

  it("AI practice page: the topic row shows the level of the latest session, and each session its own", async () => {
    mockGetUserHistory.mockResolvedValue({
      success: true,
      data: [
        item({ sessionId: 101, difficulty: "Easy" }),
        item({ sessionId: 102, difficulty: "Hard", createdAt: "2026-11-12T08:00:00Z", endedAt: "2026-11-12T08:30:00Z" }),
        item({ sessionId: 103, difficulty: null, createdAt: "2026-11-10T08:00:00Z", endedAt: "2026-11-10T08:30:00Z" }),
      ],
    });
    render(
      <MemoryRouter>
        <DebatePractice />
      </MemoryRouter>
    );

    expect(await screen.findByTestId("practiced-difficulty-102")).toHaveTextContent("Độ khó: Khó");

    fireEvent.click(screen.getByTestId("toggle-topic-sessions-102"));
    expect(screen.getByTestId("session-difficulty-102")).toHaveTextContent("Độ khó: Khó");
    expect(screen.getByTestId("session-difficulty-101")).toHaveTextContent("Độ khó: Dễ");
    // An old session without a level shows nothing rather than a guess
    expect(screen.queryByTestId("session-difficulty-103")).not.toBeInTheDocument();
  });

  it("history page: the level shows under 'Luyện tập với AI' only, not for debates between learners", async () => {
    mockGetUserHistory.mockResolvedValue({
      success: true,
      data: [
        item({ sessionId: 201, difficulty: "Medium" }),
        item({ sessionId: 202, debateType: 2, difficulty: "Hard" }),
      ],
    });
    render(
      <MemoryRouter>
        <DebateHistory />
      </MemoryRouter>
    );

    expect(await screen.findByTestId("history-difficulty-201")).toHaveTextContent("Độ khó: Trung bình");
    expect(screen.queryByTestId("history-difficulty-202")).not.toBeInTheDocument();
  });

  it("history page: old AI sessions without a level (or with an unknown one) and debates between learners show no level at all", async () => {
    const noLevel = item({ sessionId: 301 });
    delete (noLevel as Partial<DebateHistoryItemDto>).difficulty; // an old session: the field is not sent
    mockGetUserHistory.mockResolvedValue({
      success: true,
      data: [
        noLevel,
        item({ sessionId: 302, difficulty: null }),
        item({ sessionId: 303, difficulty: "" }),
        item({ sessionId: 304, difficulty: "Extreme" }),
        item({ sessionId: 305, debateType: "Online1v1", difficulty: "Hard" }),
        item({ sessionId: 306, debateType: 2 }),
      ],
    });
    const { container } = render(
      <MemoryRouter>
        <DebateHistory />
      </MemoryRouter>
    );

    // Every row is there (the mode label of the AI rows shows), none with a level
    expect(await screen.findAllByText("Luyện tập với AI")).toHaveLength(4);
    for (const id of [301, 302, 303, 304, 305, 306]) {
      expect(screen.queryByTestId(`history-difficulty-${id}`)).not.toBeInTheDocument();
    }
    expect(container).not.toHaveTextContent("Độ khó");
    expect(container).not.toHaveTextContent(/undefined|null|NaN/);
  });

  it("AI practice page: a topic whose latest session has no level shows no level, and nothing like 'undefined'", async () => {
    mockGetUserHistory.mockResolvedValue({
      success: true,
      data: [
        item({ sessionId: 401, difficulty: "Hard", createdAt: "2026-11-10T08:00:00Z", endedAt: "2026-11-10T08:30:00Z" }),
        item({ sessionId: 402, difficulty: undefined, createdAt: "2026-11-12T08:00:00Z", endedAt: "2026-11-12T08:30:00Z" }),
      ],
    });
    const { container } = render(
      <MemoryRouter>
        <DebatePractice />
      </MemoryRouter>
    );

    expect(await screen.findByTestId("toggle-topic-sessions-402")).toBeInTheDocument();
    expect(screen.queryByTestId("practiced-difficulty-402")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("toggle-topic-sessions-402"));
    expect(screen.queryByTestId("session-difficulty-402")).not.toBeInTheDocument();
    expect(screen.getByTestId("session-difficulty-401")).toHaveTextContent("Độ khó: Khó");
    expect(container).not.toHaveTextContent(/undefined|NaN/);
  });
});
