import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import IntegritySummaryCard from "./IntegritySummaryCard";
import IntegrityReviewPanel from "./IntegrityReviewPanel";
import { IntegrityEventSynchronizer } from "../../../utils/integrityEventSync";
import debateApi from "../../../api/debateApi";
import type { CameraIntegritySnapshot } from "../../../utils/cameraIntegrityMonitor";
import type { DebateIntegrityEventDto, DebateIntegritySummaryDto } from "../../../types/debate.types";

vi.mock("../../../api/debateApi", () => ({
  default: {
    recordIntegrityEvent: vi.fn(),
    reviewIntegrityEvent: vi.fn(),
  },
}));

const sampleEvent: DebateIntegrityEventDto = {
  eventId: 42,
  debateSessionId: 500,
  participantId: 1,
  userId: 10,
  participantName: "Nguyễn Văn A",
  participantSide: "PRO",
  roundId: 2,
  clientEventKey: "500-evt-1",
  eventType: "MULTIPLE_FACES",
  detectedFaceCount: 2,
  startedAt: "2026-12-05T14:00:00Z",
  endedAt: "2026-12-05T14:00:12Z",
  durationSeconds: 12,
  reviewStatus: "PENDING",
  createdAt: "2026-12-05T14:00:12Z",
};

describe("Debate Integrity Phase 2 & 3", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it("IntegrityEventSynchronizer sends only on new/changed events and retries failed requests without duplicates", async () => {
    const sync = new IntegrityEventSynchronizer(500);
    const snapshot: CameraIntegritySnapshot = {
      status: "MULTIPLE_FACES",
      detectedFaceCount: 2,
      warningMessage: "Phát hiện nhiều khuôn mặt.",
      recoveryMessage: null,
      warningCount: 1,
      anomalyDurationSeconds: 10,
      totalMonitoredSeconds: 30,
      singleFaceSeconds: 20,
      singleFaceRatio: 66.7,
      multipleFaceEventCount: 1,
      noFaceEventCount: 0,
      cameraInterruptedSeconds: 0,
      events: [
        {
          eventId: "evt-1",
          roundNumber: 1,
          eventType: "MULTIPLE_FACES",
          maxDetectedFaceCount: 2,
          startedAt: "2026-12-05T14:00:00Z",
          endedAt: null,
          durationSeconds: 10,
        },
      ],
    };

    // First attempt fails (network blip) -> queued in sessionStorage
    vi.mocked(debateApi.recordIntegrityEvent).mockRejectedValueOnce(new Error("offline"));
    await sync.syncSnapshot(snapshot);
    expect(debateApi.recordIntegrityEvent).toHaveBeenCalledTimes(1);

    // Second attempt succeeds -> synced and cleared from queue
    vi.mocked(debateApi.recordIntegrityEvent).mockResolvedValueOnce({
      success: true,
      data: sampleEvent,
    } as never);
    await sync.syncSnapshot(snapshot);
    expect(debateApi.recordIntegrityEvent).toHaveBeenCalledTimes(2);
    expect(debateApi.recordIntegrityEvent).toHaveBeenLastCalledWith(
      500,
      expect.objectContaining({
        clientEventKey: "500-evt-1",
        eventType: "MULTIPLE_FACES",
        detectedFaceCount: 2,
        durationSeconds: 10,
      })
    );

    // Third call with identical snapshot -> no redundant POST (never per-frame)
    await sync.syncSnapshot(snapshot);
    expect(debateApi.recordIntegrityEvent).toHaveBeenCalledTimes(2);
  });

  it("IntegritySummaryCard displays insufficient data instead of fake 100% when singleFaceRatio is null", () => {
    const emptySummary: DebateIntegritySummaryDto = {
      debateSessionId: 500,
      totalMonitoredSeconds: 0,
      singleFaceSeconds: 0,
      singleFaceRatio: null,
      multipleFaceEventCount: 0,
      noFaceEventCount: 0,
      totalAnomalySeconds: 0,
      cameraUnavailableSeconds: 0,
      canReview: false,
      events: [],
    };

    render(<IntegritySummaryCard summary={emptySummary} />);
    expect(screen.getByTestId("integrity-insufficient-badge")).toHaveTextContent(
      "Chưa đủ dữ liệu giám sát"
    );
    expect(screen.queryByText("100.0%")).not.toBeInTheDocument();
  });

  it("IntegritySummaryCard displays metrics, round breakdown, and non-punitive disclaimer", () => {
    const populated: DebateIntegritySummaryDto = {
      debateSessionId: 500,
      totalMonitoredSeconds: 120,
      singleFaceSeconds: 108,
      singleFaceRatio: 90.0,
      multipleFaceEventCount: 1,
      noFaceEventCount: 0,
      totalAnomalySeconds: 12,
      cameraUnavailableSeconds: 0,
      canReview: false,
      events: [sampleEvent],
    };

    render(<IntegritySummaryCard summary={populated} />);
    expect(screen.getByTestId("integrity-single-face-ratio")).toHaveTextContent("90.0%");
    expect(screen.getByTestId("integrity-multi-face-count")).toHaveTextContent("1 lần");
    expect(screen.getByText(/không ảnh hưởng/i)).toBeInTheDocument();
  });

  it("IntegrityReviewPanel allows authorized Judge to confirm with review note and hides when unauthorized", async () => {
    const { rerender } = render(
      <IntegrityReviewPanel sessionId={500} events={[sampleEvent]} canReview={false} />
    );
    expect(screen.queryByTestId("integrity-review-panel")).not.toBeInTheDocument();

    const onUpdated = vi.fn();
    vi.mocked(debateApi.reviewIntegrityEvent).mockResolvedValueOnce({
      success: true,
      data: { ...sampleEvent, reviewStatus: "CONFIRMED", reviewNote: "Có người đứng sau" },
    } as never);

    rerender(
      <IntegrityReviewPanel
        sessionId={500}
        events={[sampleEvent]}
        canReview={true}
        onEventUpdated={onUpdated}
      />
    );

    const noteInput = screen.getByTestId("integrity-review-note-42");
    fireEvent.change(noteInput, { target: { value: "Có người đứng sau" } });
    fireEvent.click(screen.getByTestId("integrity-confirm-btn-42"));

    await waitFor(() => {
      expect(debateApi.reviewIntegrityEvent).toHaveBeenCalledWith(500, 42, {
        reviewStatus: "CONFIRMED",
        reviewNote: "Có người đứng sau",
      });
      expect(onUpdated).toHaveBeenCalledWith(
        expect.objectContaining({ reviewStatus: "CONFIRMED", reviewNote: "Có người đứng sau" })
      );
    });
  });
});
