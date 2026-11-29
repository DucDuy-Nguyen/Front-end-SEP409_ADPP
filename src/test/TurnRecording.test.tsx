import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import {
  MAX_RECORDING_BYTES,
  TurnRecorder,
  UPLOAD_RETRY_DELAYS_MS,
  pickRecordingMimeType,
  uploadTurnRecording,
  type FinishedRecording,
} from "../services/turnRecording";
import MatchRecordings, { NO_RECORDING_TEXT, buildRecordingRounds } from "../pages/organizer/Review/MatchRecordings";
import DebateRoom from "../pages/debater/DebatePractice/DebateRoom";
import type { ArgumentDetailDto, DebateRecording } from "../types";

window.HTMLElement.prototype.scrollIntoView = vi.fn();

// ── Fakes: tracks, MediaStream, MediaRecorder ─────────────────
interface FakeTrack {
  kind: "audio" | "video";
  readyState: "live" | "ended";
  stop: ReturnType<typeof vi.fn>;
  clone: () => FakeTrack;
  clones: FakeTrack[];
}
const track = (kind: "audio" | "video"): FakeTrack => {
  const t: FakeTrack = {
    kind,
    readyState: "live",
    stop: vi.fn(),
    clones: [],
    clone: () => {
      const c = track(kind);
      t.clones.push(c);
      return c;
    },
  };
  return t;
};

class FakeMediaStream {
  constructor(public tracks: FakeTrack[] = []) {}
  getTracks() {
    return this.tracks;
  }
  getAudioTracks() {
    return this.tracks.filter((t) => t.kind === "audio");
  }
  getVideoTracks() {
    return this.tracks.filter((t) => t.kind === "video");
  }
}

let supported: string[] = [];
const recorders: FakeMediaRecorder[] = [];
class FakeMediaRecorder {
  static isTypeSupported = (t: string) => supported.includes(t);
  state: "inactive" | "recording" = "inactive";
  mimeType: string;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(public stream: FakeMediaStream, opts?: { mimeType?: string }) {
    this.mimeType = opts?.mimeType ?? "";
    recorders.push(this);
  }
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["chunk"], { type: this.mimeType || "video/webm" }) });
    this.onstop?.();
  }
}

const streamOf = (...kinds: ("audio" | "video")[]) => new FakeMediaStream(kinds.map(track)) as unknown as MediaStream;

// ── API mocks (DebateRoom imports { debateApi } from "../api"; others the module itself) ──
const api = vi.hoisted(() => ({
  getSessionDetails: vi.fn(),
  getTranscript: vi.fn(),
  getPendingSwapRequests: vi.fn(),
  submitArgument: vi.fn(),
  startDebateSession: vi.fn(),
  leaveSession: vi.fn(),
  getCompetitionMatch: vi.fn(),
  uploadArgumentRecording: vi.fn(),
  getRecordings: vi.fn(),
  getRecordingBlob: vi.fn(),
}));
vi.mock("../api", () => ({
  aiApi: {
    createOpponentSession: vi.fn().mockResolvedValue({ opponent_session_id: "opp-1", status: "ready" }),
    getOpponentCasePlan: vi.fn().mockResolvedValue(null),
    generateOpponentTurn: vi.fn(),
    evaluateSpeechArgument: vi.fn().mockResolvedValue(null),
    evaluateDebateRound: vi.fn(),
    evaluateDebateSession: vi.fn(),
  },
  debateApi: api,
}));
vi.mock("../api/debateApi", () => ({ default: api }));
vi.mock("../api/competitionApi", () => ({ default: { checkInMatch: vi.fn() } }));
vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 1, id: 1, fullName: "An", role: "Debater" }, role: "Debater", isAuthenticated: true }),
}));

// The room's shared camera + microphone
const device = vi.hoisted(() => ({ stream: null as MediaStream | null, hasVideo: true }));
vi.mock("../pages/debater/DebatePractice/useSharedDeviceStream", () => ({
  DEVICE_SOFT_TIMEOUT_MS: 10_000,
  useSharedDeviceStream: () => ({
    phase: "ready",
    devicesReady: true,
    stream: device.stream,
    hasVideo: device.hasVideo,
    micError: null,
    cameraError: null,
    softTimedOut: false,
    deviceLost: false,
    retry: () => {},
    skip: () => {},
    acquire: async () => ({ stream: device.stream, hasVideo: device.hasVideo, reopened: false }),
    release: () => {},
  }),
}));

const ok = <T,>(data: T) => ({ success: true, message: "", data });

beforeEach(() => {
  vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
  vi.stubGlobal("MediaStream", FakeMediaStream);
  supported = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "audio/webm"];
  recorders.length = 0;
  Object.values(api).forEach((f) => f.mockReset());
});
afterEach(() => vi.unstubAllGlobals());

// ── Recorder ──────────────────────────────────────────────────
describe("TurnRecorder", () => {
  it("camera + microphone: video/webm vp9,opus on clones of the tracks; stopping gives one Blob and frees only the clones", async () => {
    const stream = streamOf("video", "audio");
    const r = new TurnRecorder();
    expect(r.start(stream)).toBe(true);
    expect(r.kind).toBe("video");
    expect(recorders[0].mimeType).toBe("video/webm;codecs=vp9,opus");

    const done = await r.stop();
    expect(done?.kind).toBe("video");
    expect(done?.blob.size).toBeGreaterThan(0);
    const original = stream.getTracks() as unknown as FakeTrack[];
    original.forEach((t) => {
      expect(t.stop).not.toHaveBeenCalled();
      expect(t.clones[0].stop).toHaveBeenCalled();
    });
  });

  it("falls back vp9 → vp8 → plain webm", () => {
    supported = ["video/webm;codecs=vp8,opus", "video/webm"];
    expect(pickRecordingMimeType("video")).toBe("video/webm;codecs=vp8,opus");
    supported = ["video/webm"];
    expect(pickRecordingMimeType("video")).toBe("video/webm");
  });

  it("no camera: records the microphone only, audio/webm", async () => {
    const r = new TurnRecorder();
    expect(r.start(streamOf("audio"))).toBe(true);
    expect(r.kind).toBe("audio");
    expect(recorders[0].mimeType).toBe("audio/webm");
    expect(recorders[0].stream.getVideoTracks()).toHaveLength(0);
    expect((await r.stop())?.kind).toBe("audio");
  });

  it("dispose (leaving, end of the session) stops the recorder and frees the tracks", () => {
    const stream = streamOf("video", "audio");
    const r = new TurnRecorder();
    r.start(stream);
    r.dispose();
    expect(recorders[0].state).toBe("inactive");
    (stream.getTracks() as unknown as FakeTrack[]).forEach((t) => expect(t.clones[0].stop).toHaveBeenCalled());
    expect(r.isRecording).toBe(false);
  });
});

// ── Upload with retry ─────────────────────────────────────────
describe("uploadTurnRecording", () => {
  const recording: FinishedRecording = { blob: new Blob(["x"], { type: "video/webm" }), kind: "video", durationSeconds: 5 };
  const sleep = vi.fn(async () => {});
  beforeEach(() => sleep.mockClear());

  it("posts the file for the right argument and kind", async () => {
    api.uploadArgumentRecording.mockResolvedValue(ok({}));
    await expect(uploadTurnRecording({ sessionId: 42, argumentId: 77, recording, sleep })).resolves.toBe(true);
    expect(api.uploadArgumentRecording).toHaveBeenCalledWith(42, 77, recording.blob, "video", 5);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("retries a failure up to 3 times after 2 s, 5 s and 10 s", async () => {
    api.uploadArgumentRecording.mockRejectedValue({ status: 500 });
    await expect(uploadTurnRecording({ sessionId: 42, argumentId: 77, recording, sleep })).resolves.toBe(false);
    expect(api.uploadArgumentRecording).toHaveBeenCalledTimes(4);
    expect(sleep.mock.calls.map((c) => (c as unknown[])[0])).toEqual(UPLOAD_RETRY_DELAYS_MS);
    expect(UPLOAD_RETRY_DELAYS_MS).toEqual([2000, 5000, 10000]);
  });

  it("stops retrying once it works", async () => {
    api.uploadArgumentRecording.mockRejectedValueOnce({ status: 0 }).mockResolvedValue(ok({}));
    await expect(uploadTurnRecording({ sessionId: 42, argumentId: 77, recording, sleep })).resolves.toBe(true);
    expect(api.uploadArgumentRecording).toHaveBeenCalledTimes(2);
  });

  it.each([400, 403, 409])("does not retry a %s", async (status) => {
    api.uploadArgumentRecording.mockRejectedValue({ status });
    await expect(uploadTurnRecording({ sessionId: 42, argumentId: 77, recording, sleep })).resolves.toBe(false);
    expect(api.uploadArgumentRecording).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("does not send a file over 100 MB", async () => {
    const big = { ...recording, blob: { size: MAX_RECORDING_BYTES + 1, type: "video/webm" } as Blob };
    await expect(uploadTurnRecording({ sessionId: 42, argumentId: 77, recording: big, sleep })).resolves.toBe(false);
    expect(api.uploadArgumentRecording).not.toHaveBeenCalled();
  });
});

// ── In the competition room ───────────────────────────────────
describe("DebateRoom: my competition turn is recorded and uploaded", () => {
  const session = {
    sessionId: 42,
    title: "[Giải đấu] Tứ kết",
    topic: "AI có nên thay giáo viên?",
    debateType: 4,
    currentStage: 1,
    currentTurnSide: 1,
    status: 2,
    isPreparing: false,
    createdByUserId: 9,
    createdAt: "2026-11-29T00:00:00Z",
    currentTurn: { turnId: 501, stage: 1, side: 1, turnOrder: 1, roundLabel: "Mở đầu", timeLimitSeconds: 180, status: 1 },
    participants: [
      { participantId: 1, userId: 1, speakerName: "An", isAI: false, side: 1 },
      { participantId: 2, userId: 2, speakerName: "Bình", isAI: false, side: 2 },
    ],
  };
  const myArgument = { argumentId: 77, turnOrder: 1, stage: 1, side: 1, userId: 1, speakerName: "An", isAI: false, content: "Lập luận.", submittedAt: "" };

  const renderRoom = async () => {
    render(
      <MemoryRouter initialEntries={["/debater/debate/42?mode=competition"]}>
        <Routes>
          <Route path="/debater/debate/:sessionId" element={<DebateRoom />} />
        </Routes>
      </MemoryRouter>
    );
    await act(async () => {});
    await act(async () => {});
  };

  const submit = async () => {
    fireEvent.change(screen.getByLabelText("Lập luận của bạn"), { target: { value: "Lập luận mở đầu của tôi." } });
    await act(async () => {
      fireEvent.click(screen.getByLabelText("Gửi lập luận"));
    });
    await act(async () => {});
    await act(async () => {});
  };

  beforeEach(() => {
    api.getSessionDetails.mockResolvedValue(ok(session));
    api.getPendingSwapRequests.mockResolvedValue(ok([]));
    api.getCompetitionMatch.mockResolvedValue(ok({ competitionId: 5, matchId: 101, mySide: "PRO", status: "Ongoing" }));
    api.submitArgument.mockResolvedValue(ok({ ...session, currentTurnSide: 2 }));
    api.uploadArgumentRecording.mockResolvedValue(ok({}));
  });

  it("camera + mic: records from the start of my turn, uploads it as video for my argument after the submit", async () => {
    device.stream = streamOf("video", "audio");
    device.hasVideo = true;
    api.getTranscript.mockResolvedValue(ok({ sessionId: 42, arguments: [] }));
    await renderRoom();
    expect(recorders.some((r) => r.state === "recording")).toBe(true);

    api.getTranscript.mockResolvedValue(ok({ sessionId: 42, arguments: [myArgument] }));
    await submit();

    expect(api.submitArgument).toHaveBeenCalled();
    expect(api.uploadArgumentRecording).toHaveBeenCalledTimes(1);
    const [sessionId, argumentId, blob, kind] = api.uploadArgumentRecording.mock.calls[0];
    expect([sessionId, argumentId, kind]).toEqual([42, 77, "video"]);
    expect(blob).toBeInstanceOf(Blob);
  });

  it("no camera: the turn is uploaded as audio", async () => {
    device.stream = streamOf("audio");
    device.hasVideo = false;
    api.getTranscript.mockResolvedValue(ok({ sessionId: 42, arguments: [] }));
    await renderRoom();

    api.getTranscript.mockResolvedValue(ok({ sessionId: 42, arguments: [myArgument] }));
    await submit();

    expect(api.uploadArgumentRecording).toHaveBeenCalledWith(42, 77, expect.any(Blob), "audio", expect.any(Number));
  });

  it("a refused upload shows the small notice", async () => {
    device.stream = streamOf("video", "audio");
    api.getTranscript.mockResolvedValue(ok({ sessionId: 42, arguments: [myArgument] }));
    api.uploadArgumentRecording.mockRejectedValue({ status: 403 });
    await renderRoom();
    await submit();
    expect(await screen.findByText("Không lưu được bản ghi lượt này")).toBeInTheDocument();
  });
});

// ── Organizer review ──────────────────────────────────────────
describe("MatchRecordings (organizer review)", () => {
  const arg = (id: number, stage: number, side: number, name: string): ArgumentDetailDto => ({
    argumentId: id,
    turnOrder: id,
    stage,
    side,
    userId: side,
    speakerName: name,
    isAI: false,
    content: `Lượt ${id}`,
    submittedAt: "",
  });
  const rec = (argumentId: number, roundNumber: number, stage: string, kind = "video"): DebateRecording => ({
    recordingId: argumentId * 10,
    argumentId,
    roundNumber,
    stage,
    side: argumentId % 2 ? "PRO" : "CON",
    userId: 1,
    speakerName: argumentId % 2 ? "An" : "Bình",
    kind,
    contentType: kind === "video" ? "video/webm" : "audio/webm",
    sizeBytes: 1000,
    durationSeconds: 95,
    createdAt: "",
    contentUrl: `/api/debate/recordings/${argumentId * 10}/content`,
  });
  const args = [arg(1, 1, 1, "An"), arg(2, 1, 2, "Bình"), arg(3, 2, 1, "An"), arg(4, 3, 2, "Bình")];

  beforeEach(() => {
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:rec"), revokeObjectURL: vi.fn() }));
  });

  it("groups turns by round and matches recordings by argumentId", () => {
    const rounds = buildRecordingRounds(args, [rec(1, 1, "opening"), rec(4, 3, "closing", "audio")]);
    expect(rounds.map((r) => r.label)).toEqual(["Mở đầu", "Phản biện", "Kết luận"]);
    expect(rounds[0].turns.map((t) => [t.argumentId, Boolean(t.recording)])).toEqual([
      [1, true],
      [2, false],
    ]);
  });

  it("downloads the file only on 'Phát', plays it, and frees the URL on unmount", async () => {
    api.getRecordings.mockResolvedValue(ok([rec(1, 1, "opening"), rec(4, 3, "closing", "audio")]));
    api.getRecordingBlob.mockResolvedValue(new Blob(["v"], { type: "video/webm" }));
    const { unmount } = render(<MatchRecordings sessionId={42} arguments={args} />);

    const card = await screen.findByTestId("recording-arg-1");
    expect(card).toHaveTextContent("An");
    expect(card).toHaveTextContent("PRO");
    expect(card).toHaveTextContent("1:35");
    expect(within(screen.getByTestId("recording-arg-2")).getByText(NO_RECORDING_TEXT)).toBeInTheDocument();
    expect(api.getRecordingBlob).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(within(card).getByRole("button", { name: /Phát/ }));
    });
    expect(api.getRecordingBlob).toHaveBeenCalledWith("/api/debate/recordings/10/content");
    expect(api.getRecordingBlob).toHaveBeenCalledTimes(1);
    const player = within(card).getByTestId("recording-player");
    expect(player.tagName).toBe("VIDEO");
    expect(player).toHaveAttribute("src", "blob:rec");

    // Audio recordings play in <audio>
    await act(async () => {
      fireEvent.click(within(screen.getByTestId("recording-arg-4")).getByRole("button", { name: /Phát/ }));
    });
    expect(within(screen.getByTestId("recording-arg-4")).getByTestId("recording-player").tagName).toBe("AUDIO");

    // Speed 1x / 1.25x / 1.5x
    fireEvent.click(screen.getByRole("button", { name: "1.5x" }));
    expect((player as HTMLVideoElement).playbackRate).toBe(1.5);

    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:rec");
  });

  it("a transcript click scrolls to that turn and plays it", async () => {
    api.getRecordings.mockResolvedValue(ok([rec(3, 2, "rebuttal")]));
    api.getRecordingBlob.mockResolvedValue(new Blob(["v"]));
    const { rerender } = render(<MatchRecordings sessionId={42} arguments={args} />);
    await screen.findByTestId("recording-arg-3");

    await act(async () => {
      rerender(<MatchRecordings sessionId={42} arguments={args} playRequest={{ argumentId: 3, nonce: 1 }} />);
    });
    expect(window.HTMLElement.prototype.scrollIntoView).toHaveBeenCalled();
    expect(api.getRecordingBlob).toHaveBeenCalledWith("/api/debate/recordings/30/content");
    expect(within(screen.getByTestId("recording-arg-3")).getByTestId("recording-player")).toBeInTheDocument();
  });
});
