import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import DebateRoom from "../pages/debater/DebatePractice/DebateRoom";
import type { RealtimeSttCallbacks } from "../services/realtimeStt";

window.HTMLElement.prototype.scrollIntoView = vi.fn();

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    user: { userId: 1, id: 1, fullName: "Debater Test", role: "Debater" },
    isAuthenticated: true,
  }),
}));

vi.mock("../services/debateHub", () => ({
  debateHubService: {
    connect: vi.fn(async () => {}),
    disconnect: vi.fn(async () => {}),
    sendSpeakingStatus: vi.fn(),
    sendLiveTranscript: vi.fn(),
  },
}));

const sttInstances: Array<{
  callbacks: RealtimeSttCallbacks;
  connect: ReturnType<typeof vi.fn>;
  sendAudioChunk: ReturnType<typeof vi.fn>;
  stopAndFinalize: ReturnType<typeof vi.fn>;
  disconnectImmediate: ReturnType<typeof vi.fn>;
}> = [];

vi.mock("../services/realtimeStt", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/realtimeStt")>();
  class FakeStt {
    callbacks: RealtimeSttCallbacks;
    connect = vi.fn();
    sendAudioChunk = vi.fn();
    stopAndFinalize = vi.fn(async () => {});
    disconnectImmediate = vi.fn();
    constructor(callbacks: RealtimeSttCallbacks) {
      this.callbacks = callbacks;
      sttInstances.push(this);
    }
  }
  return { ...actual, RealtimeSttClient: FakeStt };
});

const mockCreateOpponentSession = vi.fn();
const mockGetOpponentCasePlan = vi.fn();
const mockGenerateOpponentTurn = vi.fn();
const mockEvaluateSpeechArgument = vi.fn();
const mockAnalyzeTurn = vi.fn();

vi.mock("../api", () => ({
  aiApi: {
    createOpponentSession: (...a: unknown[]) => mockCreateOpponentSession(...a),
    getOpponentCasePlan: (...a: unknown[]) => mockGetOpponentCasePlan(...a),
    generateOpponentTurn: (...a: unknown[]) => mockGenerateOpponentTurn(...a),
    evaluateSpeechArgument: (...a: unknown[]) => mockEvaluateSpeechArgument(...a),
    analyzeTurn: (...a: unknown[]) => mockAnalyzeTurn(...a),
    evaluateSpeechMultimodal: vi.fn(async () => ({ content_evaluation: null })),
    evaluateDebateRound: vi.fn(),
    evaluateDebateSession: vi.fn(),
  },
  debateApi: {
    getSessionDetails: vi.fn(),
    getTranscript: vi.fn().mockResolvedValue({ success: true, data: { arguments: [] } }),
    getPendingSwapRequests: vi.fn().mockResolvedValue({ success: true, data: [] }),
    startDebateSession: vi.fn().mockResolvedValue({ success: true }),
    submitArgument: vi.fn(),
  },
}));

class FakeMediaRecorder {
  static isTypeSupported = () => true;
  mimeType = "audio/webm";
  state = "inactive";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start() {
    this.state = "recording";
    this.ondataavailable?.({ data: new Blob(["audio"], { type: "audio/webm" }) });
  }
  stop() {
    this.state = "inactive";
    this.onstop?.();
  }
}

describe("Voice recording flow: Stop mic, lock composer, ignore post-stop speech, review & manual submit", () => {
  let track: { kind: string; label: string; readyState: string; enabled: boolean; stop: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    sessionStorage.clear();
    sttInstances.length = 0;
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
    vi.stubGlobal(
      "MediaStream",
      class {
        constructor(public tracks: unknown[]) {}
        getAudioTracks() {
          return this.tracks;
        }
      }
    );

    track = { kind: "audio", label: "Test Mic", readyState: "live", enabled: true, stop: vi.fn() };
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      writable: true,
      value: {
        getUserMedia: vi.fn(async () => ({
          getAudioTracks: () => [track],
          getVideoTracks: () => [],
          getTracks: () => [track],
        })),
      },
    });

    mockCreateOpponentSession.mockResolvedValue({ opponent_session_id: "opp-voice-1", status: "ready" });
    mockGetOpponentCasePlan.mockResolvedValue(null);
    mockGenerateOpponentTurn.mockResolvedValue({
      turn_index: 2,
      round_type: "opening",
      mode: "reply",
      speech_text: "Phản hồi từ AI.",
    });
    mockEvaluateSpeechArgument.mockResolvedValue({
      overall_score: 8,
      overall_reasoning: "",
      criteria: [],
      strengths: [],
      weaknesses: [],
      suggestions: [],
    });
    mockAnalyzeTurn.mockResolvedValue({
      voice: { transcript_text: "Đây là nội dung lập luận của tôi", wpm: 125, duration_seconds: 6 },
      facial: {},
      overall_demeanor_score: 80,
      delivery_analytics: null,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const renderRoom = () =>
    render(
      <MemoryRouter initialEntries={["/debater/debate/voice-flow-1?role=PRO"]}>
        <Routes>
          <Route path="/debater/debate/:sessionId" element={<DebateRoom />} />
        </Routes>
      </MemoryRouter>
    );

  it("locks composer during recording, mutes mic on Stop, ignores post-stop STT, allows edit, and submits edited text only on manual Send", async () => {
    renderRoom();
    await act(async () => {});

    // 1. Click "Bắt đầu ghi âm"
    const startBtn = await screen.findByTestId("start-recording-btn");
    await act(async () => {
      fireEvent.click(startBtn);
      await new Promise((r) => setTimeout(r, 10));
    });

    // 2. Verify Stop button is visible, REC badge shown, textarea is readOnly, Send is disabled
    await waitFor(() => expect(screen.getByTestId("ai-camera-record-btn")).toHaveTextContent("Dừng nói"));
    const stopBtn = screen.getByTestId("ai-camera-record-btn");
    expect(stopBtn).toHaveTextContent("Dừng nói");
    expect(screen.getByTestId("composer-recording-lock-notice")).toBeInTheDocument();

    const textarea = screen.getByLabelText("Lập luận của bạn") as HTMLTextAreaElement;
    expect(textarea).toHaveAttribute("readonly");
    expect(screen.getByLabelText("Gửi lập luận")).toBeDisabled();

    // 3. Emit realtime final STT transcript while recording
    const activeStt = sttInstances[0];
    act(() => {
      activeStt.callbacks.onTranscript?.({
        transcript: "Đây là nội dung lập lận của tôi",
        isFinal: true,
        speechFinal: true,
        fromFinalize: false,
      });
    });
    expect(textarea.value).toBe("Đây là nội dung lập lận của tôi");

    // 4. Attempting to type or paste while recording is blocked
    fireEvent.change(textarea, { target: { value: "Cố tình dán văn bản" } });
    expect(textarea.value).toBe("Đây là nội dung lập lận của tôi");

    // 5. Click "Dừng ghi âm"
    await act(async () => {
      fireEvent.click(stopBtn);
      await new Promise((r) => setTimeout(r, 120));
    });

    // 6. Verify mic track is physically muted, STT finalized, and NO auto-submit happened!
    await waitFor(() => expect(activeStt.stopAndFinalize).toHaveBeenCalledTimes(1));
    expect(track.enabled).toBe(false);
    expect(mockGenerateOpponentTurn).not.toHaveBeenCalled();

    // 7. Emit a LATE post-stop STT transcript ("câu nói bên ngoài") -> MUST be completely ignored!
    act(() => {
      activeStt.callbacks.onTranscript?.({
        transcript: "Đây là câu nói bên ngoài, không được ghi nhận",
        isFinal: true,
        speechFinal: true,
        fromFinalize: false,
      });
    });
    expect(textarea.value).toBe("Đây là nội dung lập lận của tôi");
    expect(textarea.value).not.toContain("câu nói bên ngoài");

    // 8. Textarea is now UNLOCKED in REVIEWING state; user fixes spelling error ("lập lận" -> "lập luận")
    await waitFor(() => expect(textarea).not.toHaveAttribute("readonly"));
    expect(screen.getByTestId("composer-review-notice")).toBeInTheDocument();

    fireEvent.change(textarea, { target: { value: "Đây là nội dung lập luận của tôi" } });
    expect(textarea.value).toBe("Đây là nội dung lập luận của tôi");

    // Still NOT auto-submitted
    expect(mockGenerateOpponentTurn).not.toHaveBeenCalled();

    // 9. User manually clicks "Gửi lập luận" -> AI Opponent receives the exact EDITED text
    const sendBtn = screen.getByLabelText("Gửi lập luận");
    expect(sendBtn).not.toBeDisabled();
    await act(async () => {
      fireEvent.click(sendBtn);
    });

    await waitFor(() => expect(mockGenerateOpponentTurn).toHaveBeenCalledTimes(1));
    const callBody = mockGenerateOpponentTurn.mock.calls[0][1];
    expect(JSON.stringify(callBody)).toContain("Đây là nội dung lập luận của tôi");
    expect(JSON.stringify(callBody)).not.toContain("lập lận");
    expect(JSON.stringify(callBody)).not.toContain("câu nói bên ngoài");
  });
});
