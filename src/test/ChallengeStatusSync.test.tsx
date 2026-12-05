import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Debate1v1, { resolveChallengeLifecycle } from "../pages/debater/Debate1v1/Debate1v1";
import { debateApi } from "../api";
import { creditHub } from "../services/creditHub";
import type { ChallengeResponse } from "../types";

vi.mock("../api", () => ({
  debateApi: {
    getReceivedChallenges: vi.fn(),
    getSentChallenges: vi.fn(),
    getUserHistory: vi.fn(),
    createChallenge: vi.fn(),
  },
  topicApi: {
    getTopics: vi.fn().mockResolvedValue({ success: true, data: [] }),
  },
}));

vi.mock("../components/topic/TopicSelectCombobox", () => ({
  default: ({ selectedTopicId }: { selectedTopicId: number | null }) => (
    <div data-testid="mock-topic-combobox">topicId={selectedTopicId ?? "none"}</div>
  ),
}));

const baseChallenge: ChallengeResponse = {
  challengeId: 99,
  challenger: { userId: 1, userCode: "AAAA1", fullName: "Debater A", email: "a@test.com" },
  challenged: { userId: 2, userCode: "BBBB2", fullName: "Debater B", email: "b@test.com" },
  topicId: 10,
  topic: "Cấm công nghệ deepfake",
  challengerPreferredSide: 1,
  turnTimeLimitSeconds: 180,
  status: 2,
  debateSessionId: 119,
  sessionStatus: 2,
  effectiveStatus: "InProgress",
  canEnterRoom: true,
  canRematch: false,
  createdAt: "2026-12-05T14:00:00Z",
};

describe("P2P Challenge Status Synchronization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it("resolveChallengeLifecycle blocks entering room for legacy Accepted + Cancelled session", () => {
    const legacy: ChallengeResponse = {
      ...baseChallenge,
      status: 2, // Accepted
      sessionStatus: 4, // Cancelled
      effectiveStatus: undefined,
      canEnterRoom: undefined,
      canRematch: undefined,
    };
    const lc = resolveChallengeLifecycle(legacy);
    expect(lc.effectiveStatus).toBe("Cancelled");
    expect(lc.canEnterRoom).toBe(false);
    expect(lc.canRematch).toBe(true);
    expect(lc.isActive).toBe(false);
  });

  it("resolveChallengeLifecycle maps Completed session to View Result (no Enter Room)", () => {
    const completed: ChallengeResponse = {
      ...baseChallenge,
      status: 2,
      sessionStatus: 3,
      effectiveStatus: "Completed",
      canEnterRoom: false,
      canRematch: false,
    };
    const lc = resolveChallengeLifecycle(completed);
    expect(lc.effectiveStatus).toBe("Completed");
    expect(lc.canEnterRoom).toBe(false);
    expect(lc.canViewResult).toBe(true);
    expect(lc.isActive).toBe(false);
  });

  it("updates Sent tab in real time via SignalR ChallengeUpdated without F5 and prefills Rematch modal", async () => {
    const cancelledChallenge: ChallengeResponse = {
      ...baseChallenge,
      status: 4,
      sessionStatus: 4,
      effectiveStatus: "Cancelled",
      canEnterRoom: false,
      canRematch: true,
    };

    vi.mocked(debateApi.getReceivedChallenges).mockResolvedValue({ success: true, data: [] } as never);
    vi.mocked(debateApi.getSentChallenges)
      .mockResolvedValueOnce({ success: true, data: [baseChallenge] } as never)
      .mockResolvedValue({ success: true, data: [cancelledChallenge] } as never);
    vi.mocked(debateApi.getUserHistory).mockResolvedValue({ success: true, data: [] } as never);

    render(
      <MemoryRouter>
        <Debate1v1 />
      </MemoryRouter>
    );

    // Switch to "Thách đấu đã gửi" tab
    fireEvent.click(screen.getByRole("tab", { name: /Thách đấu đã gửi/i }));

    // Initially active -> "Vào lại phòng" button is shown
    await waitFor(() => {
      expect(screen.getByTestId("challenge-enter-room-99")).toBeInTheDocument();
    });

    // Opponent cancels session -> SignalR ChallengeUpdated arrives
    await act(async () => {
      creditHub.emitChallengeUpdated({
        action: "SessionCancelled",
        challenge: cancelledChallenge,
      });
    });

    // Without F5: "Vào phòng đấu" disappears, status becomes "Đã hủy", "Thách đấu lại" appears
    await waitFor(() => {
      expect(screen.queryByTestId("challenge-enter-room-99")).not.toBeInTheDocument();
      expect(screen.getByTestId("challenge-rematch-99")).toBeInTheDocument();
      expect(screen.getByText("Đã hủy")).toBeInTheDocument();
    });

    // Click "Thách đấu lại" -> modal opens prefilled with opponent userCode BBBB2 & topicId 10
    fireEvent.click(screen.getByTestId("challenge-rematch-99"));
    await waitFor(() => {
      expect(screen.getByText("Thách đấu lại 1 vs 1")).toBeInTheDocument();
      expect(screen.getByDisplayValue(/bbbb2/i)).toBeInTheDocument();
      expect(screen.getByTestId("mock-topic-combobox")).toHaveTextContent("topicId=10");
    });
  });
});
