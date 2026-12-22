import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import DebateRoom from "../pages/debater/DebatePractice/DebateRoom";
import type { RealtimeSttCallbacks } from "../services/realtimeStt";
import {
  joinTranscriptSegments,
  mergeMultimodalSegments,
  MULTIMODAL_METRICS_AUTO_TIMEOUT_MS,
  MULTIMODAL_METRICS_TIMEOUT_MS,
  resolveAnalyzeTurnTimeoutMs,
  WHISPER_AUTO_SUBMIT_TIMEOUT_MS,
  WHISPER_STT_FALLBACK_TIMEOUT_MS,
} from "../utils/voiceRecordingSegments";
import type { MultimodalTurnResult } from "../types";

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
const mockStreamOpponentTurn = vi.fn();
const mockEvaluateSpeechArgument = vi.fn();
const mockAnalyzeTurn = vi.fn();
const mockSubmitArgument = vi.fn();

vi.mock("../api", () => ({
  aiApi: {
    createOpponentSession: (...a: unknown[]) => mockCreateOpponentSession(...a),
    getOpponentCasePlan: (...a: unknown[]) => mockGetOpponentCasePlan(...a),
    streamOpponentTurn: (...a: unknown[]) => mockStreamOpponentTurn(...a),
    generateOpponentTurn: (...a: unknown[]) => mockStreamOpponentTurn(...a),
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
    submitArgument: (...a: unknown[]) => mockSubmitArgument(...a),
  },
}));

class FakeMediaRecorder {
  static isTypeSupported = () => true;
  static instances: FakeMediaRecorder[] = [];
  mimeType = "audio/webm";
  state = "inactive";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor() {
    FakeMediaRecorder.instances.push(this);
  }
  start() {
    this.state = "recording";
    this.ondataavailable?.({ data: new Blob(["audio-chunk"], { type: "audio/webm" }) });
  }
  stop() {
    this.state = "inactive";
    this.onstop?.();
  }
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  state: "running" | "suspended" | "closed" = "running";
  sampleRate = 48000;
  resumeCalls = 0;
  suspendCalls = 0;
  destination = {};
  constructor() {
    FakeAudioContext.instances.push(this);
  }
  resume = vi.fn(async () => {
    this.resumeCalls += 1;
    if (this.state === "suspended") this.state = "running";
  });
  suspend = vi.fn(async () => {
    this.suspendCalls += 1;
    if (this.state === "running") this.state = "suspended";
  });
  close = vi.fn(async () => {
    this.state = "closed";
  });
  createMediaStreamSource = vi.fn(() => ({ connect: vi.fn() }));
  createAnalyser = vi.fn(() => ({
    fftSize: 256,
    frequencyBinCount: 128,
    getByteTimeDomainData: (arr: Uint8Array) => arr.fill(135),
  }));
  createGain = vi.fn(() => ({ gain: { value: 0 }, connect: vi.fn() }));
  createScriptProcessor = vi.fn(() => ({
    onaudioprocess: null as ((ev: unknown) => void) | null,
    connect: vi.fn(),
    disconnect: vi.fn(),
  }));
}

describe("voiceRecordingSegments helpers", () => {
  it("selects dedicated 90s/45s timeout for Whisper fallback and 15s/7s for metrics-only without touching global Axios", () => {
    expect(resolveAnalyzeTurnTimeoutMs(true, false, false)).toBe(WHISPER_STT_FALLBACK_TIMEOUT_MS);
    expect(resolveAnalyzeTurnTimeoutMs(true, false, true)).toBe(90_000);
    expect(resolveAnalyzeTurnTimeoutMs(true, true, false)).toBe(WHISPER_AUTO_SUBMIT_TIMEOUT_MS);
    expect(resolveAnalyzeTurnTimeoutMs(false, false, false)).toBe(MULTIMODAL_METRICS_TIMEOUT_MS);
    expect(resolveAnalyzeTurnTimeoutMs(false, true, false)).toBe(MULTIMODAL_METRICS_AUTO_TIMEOUT_MS);
  });

  it("joins edited transcript prefix and new segment cleanly without double spaces", () => {
    expect(
      joinTranscriptSegments(
        "Điện thoại thông minh khiến học sinh mất tập trung.",
        "Ngoài ra, điện thoại còn ảnh hưởng đến việc giao tiếp trực tiếp."
      )
    ).toBe(
      "Điện thoại thông minh khiến học sinh mất tập trung. Ngoài ra, điện thoại còn ảnh hưởng đến việc giao tiếp trực tiếp."
    );
    expect(joinTranscriptSegments("", "Đoạn đầu")).toBe("Đoạn đầu");
    expect(joinTranscriptSegments("Chỉ có đoạn 1", "")).toBe("Chỉ có đoạn 1");
  });

  it("merges multimodal analytics across multiple segments without dropping earlier segments", () => {
    const makeAnalysis = (duration: number, words: number, fillers: number, frames: number): MultimodalTurnResult => ({
      overall_demeanor_score: 80,
      voice: {
        transcript_text: "seg",
        duration_seconds: duration,
        word_count: words,
        wpm: Math.round((words / duration) * 60),
        pace_evaluation: "Tốt",
        pace_score: 85,
        filler_count: fillers,
        filler_words_found: fillers > 0 ? { "ừm": fillers } : {},
        fluency_score: 85,
      },
      facial: {
        total_frames_analyzed: frames,
        face_detected_frames: frames,
        eye_contact_rate: 0.85,
        dominant_emotion: "neutral",
        composure_score: 80,
        emotion_counts: { neutral: frames },
        emotion_pct: { neutral: 100 },
      },
      delivery_analytics: {} as MultimodalTurnResult["delivery_analytics"],
    });

    const merged = mergeMultimodalSegments(
      [
        {
          segmentIndex: 1,
          durationSeconds: 10,
          spokenText: "Đoạn 1.",
          emotionTimeline: [{ time: 1, dominant: "neutral", scores: {}, face_detected: true }],
          totalFramesCaptured: 15,
          analysis: makeAnalysis(10, 20, 1, 15),
        },
        {
          segmentIndex: 2,
          durationSeconds: 20,
          spokenText: "Đoạn 2.",
          emotionTimeline: [{ time: 12, dominant: "happy", scores: {}, face_detected: true }],
          totalFramesCaptured: 30,
          analysis: makeAnalysis(20, 40, 2, 30),
        },
      ],
      "Đoạn 1 đã sửa. Đoạn 2."
    );

    expect(merged).not.toBeNull();
    expect(merged!.voice.duration_seconds).toBe(30);
    expect(merged!.voice.word_count).toBe(60);
    expect(merged!.voice.wpm).toBe(120);
    expect(merged!.voice.filler_count).toBe(3);
    expect(merged!.voice.transcript_text).toBe("Đoạn 1 đã sửa. Đoạn 2.");
    expect(merged!.facial.total_frames_analyzed).toBe(45);
    expect(merged!.facial.face_detected_frames).toBe(45);
  });
});

describe("DebateRoom multi-segment continuous recording & Round 2 mic recovery", () => {
  let track: { id: string; kind: string; label: string; readyState: string; enabled: boolean; stop: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    sessionStorage.clear();
    sttInstances.length = 0;
    FakeMediaRecorder.instances.length = 0;
    FakeAudioContext.instances.length = 0;
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
    vi.stubGlobal("AudioContext", FakeAudioContext);
    vi.stubGlobal(
      "MediaStream",
      class {
        constructor(public tracks: unknown[]) {}
        getAudioTracks() {
          return this.tracks;
        }
      }
    );

    track = { id: "mic-track-1", kind: "audio", label: "USB Mic", readyState: "live", enabled: true, stop: vi.fn() };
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

    mockCreateOpponentSession.mockResolvedValue({ opponent_session_id: "opp-121", status: "ready" });
    mockGetOpponentCasePlan.mockResolvedValue(null);
    mockStreamOpponentTurn.mockResolvedValue({
      turn_index: 2,
      round_type: "opening",
      mode: "reply",
      speech_text: "Phản biện từ AI vòng 1.",
    });
    mockEvaluateSpeechArgument.mockResolvedValue({ overall_score: 8.5, criteria: [] });
    mockAnalyzeTurn.mockResolvedValue({
      overall_delivery_score: 82,
      delivery_strengths: [],
      delivery_suggestions: [],
      voice: {
        transcript_text: "Whisper fallback",
        duration_seconds: 5,
        word_count: 10,
        speaking_rate_wpm: 120,
        filler_word_count: 0,
        filler_words: [],
        speech_fluency_score: 85,
        pause_ratio: 0.1,
        average_volume_db: -20,
      },
      visual: {
        total_frames_captured: 0,
        face_detection_rate: 0,
        eye_contact_ratio: 0,
        confidence_score: 80,
        dominant_emotion: "neutral",
        emotion_distribution: {},
        emotion_timeline: [],
      },
    });
    mockSubmitArgument.mockResolvedValue({ success: true, data: {} });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const renderRoom = () =>
    render(
      <MemoryRouter initialEntries={["/debater/debate/local-121?role=PRO&difficulty=hard&motion=Cam%20dien%20thoai"]}>
        <Routes>
          <Route path="/debater/debate/:sessionId" element={<DebateRoom />} />
        </Routes>
      </MemoryRouter>
    );

  it("preserves edited Segment 1, resumes suspended AudioContext + muted track on 'Tiếp tục ghi âm', and appends Segment 2 & Segment 3", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderRoom();

    const startBtn = await screen.findByTestId("start-recording-btn");
    const textarea = screen.getByLabelText("Lập luận của bạn") as HTMLTextAreaElement;

    // --- Segment 1 ---
    await act(async () => {
      fireEvent.click(startBtn);
    });
    await waitFor(() => expect(screen.getByTestId("ai-camera-record-btn")).toHaveTextContent("Dừng nói"));
    expect(track.enabled).toBe(true);
    expect(FakeAudioContext.instances[0].state).toBe("running");

    await act(async () => {
      sttInstances[0].callbacks.onTranscript?.({
        transcript: "Điện thoại khiến học sinh mất tập trung.",
        isFinal: true,
        speechFinal: true,
        fromFinalize: false,
      });
    });
    expect(textarea.value).toBe("Điện thoại khiến học sinh mất tập trung.");

    // Stop Segment 1 -> track disabled & AudioContext cleanly closed (no Chrome suspend stall!)
    await act(async () => {
      fireEvent.click(screen.getByTestId("ai-camera-record-btn"));
    });
    await waitFor(() => expect(screen.getByTestId("continue-recording-btn")).toBeTruthy());
    expect(track.enabled).toBe(false);
    expect(FakeAudioContext.instances[0].state).toBe("closed");

    // User edits Segment 1
    fireEvent.change(textarea, {
      target: { value: "Điện thoại thông minh khiến học sinh mất tập trung." },
    });

    // Late stale callback from Segment 1 MUST be ignored
    await act(async () => {
      sttInstances[0].callbacks.onTranscript?.({
        transcript: "Nội dung nói ngoài sau khi dừng",
        isFinal: true,
        speechFinal: true,
        fromFinalize: false,
      });
    });
    expect(textarea.value).toBe("Điện thoại thông minh khiến học sinh mất tập trung.");

    // --- Segment 2 via "Tiếp tục ghi âm" (NO confirm dialog, NO wiping edited text!) ---
    await act(async () => {
      fireEvent.click(screen.getByTestId("continue-recording-btn"));
    });
    await waitFor(() => expect(screen.getByTestId("ai-camera-record-btn")).toHaveTextContent("Dừng nói"));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(track.enabled).toBe(true);
    expect(FakeAudioContext.instances.length).toBeGreaterThanOrEqual(2);
    expect(FakeAudioContext.instances[FakeAudioContext.instances.length - 1].state).toBe("running");
    expect(sttInstances).toHaveLength(2);
    expect(textarea.value).toBe("Điện thoại thông minh khiến học sinh mất tập trung.");

    await act(async () => {
      sttInstances[1].callbacks.onTranscript?.({
        transcript: "Ngoài ra, điện thoại còn ảnh hưởng đến việc giao tiếp trực tiếp.",
        isFinal: true,
        speechFinal: true,
        fromFinalize: false,
      });
    });
    expect(textarea.value).toBe(
      "Điện thoại thông minh khiến học sinh mất tập trung. Ngoài ra, điện thoại còn ảnh hưởng đến việc giao tiếp trực tiếp."
    );

    // Stop Segment 2
    await act(async () => {
      fireEvent.click(screen.getByTestId("ai-camera-record-btn"));
    });
    await waitFor(() => expect(screen.getByTestId("continue-recording-btn")).toBeTruthy());

    // --- Segment 3 (3rd segment in same turn) ---
    await act(async () => {
      fireEvent.click(screen.getByTestId("continue-recording-btn"));
    });
    await waitFor(() => expect(screen.getByTestId("ai-camera-record-btn")).toHaveTextContent("Dừng nói"));
    expect(sttInstances).toHaveLength(3);
    expect(track.enabled).toBe(true);
    expect(FakeAudioContext.instances[FakeAudioContext.instances.length - 1].state).toBe("running");

    await act(async () => {
      sttInstances[2].callbacks.onTranscript?.({
        transcript: "Vì vậy cần có quy định rõ ràng.",
        isFinal: true,
        speechFinal: true,
        fromFinalize: false,
      });
    });
    expect(textarea.value).toBe(
      "Điện thoại thông minh khiến học sinh mất tập trung. Ngoài ra, điện thoại còn ảnh hưởng đến việc giao tiếp trực tiếp. Vì vậy cần có quy định rõ ràng."
    );
  });

  it("re-enables mic track, recreates closed AudioContext, and captures Round 2 transcript after Round 1 submission", async () => {
    renderRoom();

    const startBtn = await screen.findByTestId("start-recording-btn");
    const textarea = screen.getByLabelText("Lập luận của bạn") as HTMLTextAreaElement;

    // Round 1: record -> speak -> stop -> submit
    await act(async () => {
      fireEvent.click(startBtn);
    });
    await waitFor(() => expect(screen.getByTestId("ai-camera-record-btn")).toHaveTextContent("Dừng nói"));
    await act(async () => {
      sttInstances[0].callbacks.onTranscript?.({
        transcript: "Lập luận mở đầu vòng một.",
        isFinal: true,
        speechFinal: true,
        fromFinalize: false,
      });
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId("ai-camera-record-btn"));
    });
    await waitFor(() => expect(screen.getByTestId("continue-recording-btn")).toBeTruthy());

    // Submit Round 1
    const sendBtn = screen.getByRole("button", { name: /gửi lập luận/i });
    await act(async () => {
      fireEvent.click(sendBtn);
    });

    // Wait for AI Opponent to finish Round 1 and Round 2 to become ready
    await waitFor(() => expect(screen.getByTestId("start-recording-btn")).toBeTruthy(), { timeout: 5000 });
    expect(textarea.value).toBe("");

    // Simulate AudioContext being closed between rounds (TC16)
    await FakeAudioContext.instances[0].close();
    expect(FakeAudioContext.instances[0].state).toBe("closed");

    // Round 2: click Start Recording -> must recreate AudioContext, re-enable track, open fresh STT
    await act(async () => {
      fireEvent.click(screen.getByTestId("start-recording-btn"));
    });
    await waitFor(() => expect(screen.getByTestId("ai-camera-record-btn")).toHaveTextContent("Dừng nói"));

    expect(track.enabled).toBe(true);
    expect(FakeAudioContext.instances.length).toBeGreaterThanOrEqual(2);
    expect(FakeAudioContext.instances[FakeAudioContext.instances.length - 1].state).toBe("running");
    expect(sttInstances).toHaveLength(2);

    await act(async () => {
      sttInstances[1].callbacks.onTranscript?.({
        transcript: "Lập luận phản biện vòng hai hoạt động bình thường.",
        isFinal: true,
        speechFinal: true,
        fromFinalize: false,
      });
    });
    expect(textarea.value).toBe("Lập luận phản biện vòng hai hoạt động bình thường.");
  });

  it("preserves recorded audio on Whisper timeout (90s) and recovers transcript via 'Thử lại nhận diện' without re-speaking", async () => {
    mockAnalyzeTurn
      .mockRejectedValueOnce(new Error("timeout of 90000ms exceeded"))
      .mockRejectedValueOnce(new Error("timeout of 90000ms exceeded"))
      .mockResolvedValueOnce({
        overall_demeanor_score: 84,
        voice: {
          transcript_text: "Nội dung đã được Whisper khôi phục khi thử lại.",
          duration_seconds: 6,
          word_count: 10,
          wpm: 100,
          pace_evaluation: "Tốt",
          pace_score: 85,
          filler_count: 0,
          filler_words_found: {},
          fluency_score: 85,
        },
        facial: {
          total_frames_analyzed: 0,
          face_detected_frames: 0,
          eye_contact_rate: 0,
          dominant_emotion: "neutral",
          composure_score: 80,
          emotion_counts: {},
          emotion_pct: {},
        },
        delivery_analytics: {} as MultimodalTurnResult["delivery_analytics"],
      });

    renderRoom();
    const startBtn = await screen.findByTestId("start-recording-btn");
    const textarea = screen.getByLabelText("Lập luận của bạn") as HTMLTextAreaElement;

    await act(async () => {
      fireEvent.click(startBtn);
    });
    await waitFor(() => expect(screen.getByTestId("ai-camera-record-btn")).toHaveTextContent("Dừng nói"));

    // Simulate Deepgram 401/403 auth error -> triggers Whisper fallback on Stop
    await act(async () => {
      sttInstances[0].callbacks.onStatusChange?.("error");
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId("ai-camera-record-btn"));
    });

    // Verify 90s timeout was passed to analyzeTurn, no empty auto-submit, and Retry button appears
    const retryBtn = await screen.findByTestId("retry-whisper-btn");
    expect(mockAnalyzeTurn).toHaveBeenCalledWith(expect.objectContaining({ audio_base64: expect.any(String) }), 90_000);
    expect(mockSubmitArgument).not.toHaveBeenCalled();

    // Click "Thử lại nhận diện" -> reuses preserved audio blob without starting mic again
    const recorderCountBeforeRetry = FakeMediaRecorder.instances.length;
    await act(async () => {
      fireEvent.click(retryBtn);
    });

    await waitFor(() =>
      expect(textarea.value).toBe("Nội dung đã được Whisper khôi phục khi thử lại.")
    );
    expect(FakeMediaRecorder.instances.length).toBe(recorderCountBeforeRetry);
  });
});
