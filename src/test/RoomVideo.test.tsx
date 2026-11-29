import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import * as signalR from "@microsoft/signalr";
import { RoomVideoMesh, peerKey } from "../services/roomVideo";
import { debateHubService, type RoomVideoSignalEvent } from "../services/debateHub";
import RoomVideoGrid from "../components/debate/room/RoomVideoGrid";
import DebateResult from "../pages/debater/DebatePractice/DebateResult";

vi.mock("../hooks/useAuth", () => ({ useAuth: () => ({ user: { userId: 1, fullName: "An" }, isAuthenticated: true }) }));
const mockGetCompetitionMatch = vi.fn();
const mockGetEvaluation = vi.fn();
const mockGetSessionDetails = vi.fn();
vi.mock("../api", () => ({
  debateApi: {
    getCompetitionMatch: (...a: unknown[]) => mockGetCompetitionMatch(...a),
    getEvaluation: (...a: unknown[]) => mockGetEvaluation(...a),
    getSessionDetails: (...a: unknown[]) => mockGetSessionDetails(...a),
  },
}));

// ---------------------------------------------------------------- fakes

class FakePc {
  static all: FakePc[] = [];
  tracks: unknown[] = [];
  remoteDescription: unknown = null;
  localDescription: unknown = null;
  connectionState = "new";
  closed = false;
  added: unknown[] = [];
  onicecandidate: ((e: { candidate: unknown }) => void) | null = null;
  ontrack: ((e: { streams: unknown[]; track: unknown }) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  constructor(public config: RTCConfiguration) {
    FakePc.all.push(this);
  }
  senders: { track: unknown; replaceTrack: ReturnType<typeof vi.fn> }[] = [];
  addTrack(track: unknown) {
    this.tracks.push(track);
    const sender = { track, replaceTrack: vi.fn().mockResolvedValue(undefined) };
    this.senders.push(sender);
    return sender;
  }
  async createOffer() {
    return { type: "offer", sdp: "offer-sdp" };
  }
  async createAnswer() {
    return { type: "answer", sdp: "answer-sdp" };
  }
  async setLocalDescription(d: unknown) {
    this.localDescription = d;
  }
  async setRemoteDescription(d: unknown) {
    this.remoteDescription = d;
  }
  async addIceCandidate(c: unknown) {
    this.added.push(c);
  }
  close() {
    this.closed = true;
  }
}

const track = (kind: "audio" | "video") => {
  const t = { kind, enabled: true, readyState: "live", stop: vi.fn(), clone: () => ({ ...t, stop: vi.fn() }) };
  return t;
};
const stream = () => {
  const tracks = [track("video"), track("audio")];
  return { getTracks: () => tracks, getVideoTracks: () => tracks.filter((t) => t.kind === "video") } as unknown as MediaStream;
};

const signal = (over: Partial<RoomVideoSignalEvent>): RoomVideoSignalEvent => ({
  sessionId: 900,
  fromUserId: 2,
  fromIsDebater: true,
  type: "request",
  payload: "{}",
  ...over,
});

const flush = () => new Promise((r) => setTimeout(r, 0));

const mesh = (over: Partial<ConstructorParameters<typeof RoomVideoMesh>[0]> = {}) => {
  const send = vi.fn().mockResolvedValue({ ok: true, code: null });
  const onRemoteStream = vi.fn();
  const m = new RoomVideoMesh({
    sessionId: 900,
    myUserId: 1,
    isDebater: true,
    debaterIds: [1, 2],
    getIceServers: async () => [{ urls: "stun:x" }],
    send,
    onRemoteStream,
    createPeerConnection: (c) => new FakePc(c) as unknown as RTCPeerConnection,
    ...over,
  });
  return { m, send, onRemoteStream };
};

beforeEach(() => {
  FakePc.all = [];
  vi.clearAllMocks();
});

describe("hub: RoomVideoSignal", () => {
  it("invokes RoomVideoSignal with sessionId, toUserId, type and payload", async () => {
    const invoke = vi.fn().mockResolvedValue({ ok: true, code: null });
    const hub = debateHubService as unknown as { connection: unknown; currentSessionId: number | null };
    const before = { connection: hub.connection, currentSessionId: hub.currentSessionId };
    hub.connection = { state: signalR.HubConnectionState.Connected, invoke };
    hub.currentSessionId = 900;
    try {
      const res = await debateHubService.sendRoomVideoSignal(2, "offer", '{"sdp":"x"}');
      expect(invoke).toHaveBeenCalledWith("RoomVideoSignal", 900, 2, "offer", '{"sdp":"x"}');
      expect(res).toEqual({ ok: true, code: null });
    } finally {
      hub.connection = before.connection;
      hub.currentSessionId = before.currentSessionId;
    }
  });
});

describe("room video mesh", () => {
  it("start asks every other debater (not me) for their camera", () => {
    const { m, send } = mesh({ debaterIds: [1, 2, 3] });
    m.start();
    expect(send).toHaveBeenCalledWith(2, "request", "{}");
    expect(send).toHaveBeenCalledWith(3, "request", "{}");
    expect(send).not.toHaveBeenCalledWith(1, "request", "{}");
  });

  it("a debater receiving a request sends an offer with camera + mic", async () => {
    const { m, send } = mesh();
    m.setLocalStream(stream());
    m.handleSignal(signal({ type: "request", fromUserId: 7, fromIsDebater: false }));
    await waitFor(() => expect(send).toHaveBeenCalledWith(7, "offer", JSON.stringify({ type: "offer", sdp: "offer-sdp" })));
    expect(FakePc.all[0].tracks).toHaveLength(2);
    expect(FakePc.all[0].config.iceServers).toEqual([{ urls: "stun:x" }]);
    expect(m.peerKeys).toEqual([peerKey(1, 7)]);
  });

  it("camera off takes the video track off the sender (the viewer then shows 'Camera đang tắt')", async () => {
    const { m, send } = mesh();
    m.setLocalStream(stream());
    m.handleSignal(signal({ type: "request", fromUserId: 7 }));
    await waitFor(() => expect(send).toHaveBeenCalledWith(7, "offer", expect.any(String)));
    const video = FakePc.all[0].senders.find((x) => (x.track as { kind: string }).kind === "video")!;
    m.setCameraEnabled(false);
    expect(video.replaceTrack).toHaveBeenLastCalledWith(null);
    m.setCameraEnabled(true);
    expect(video.replaceTrack).toHaveBeenLastCalledWith(video.track);
  });

  it("receiving an offer sends an answer", async () => {
    const { m, send } = mesh({ isDebater: false });
    m.handleSignal(signal({ type: "offer", payload: JSON.stringify({ type: "offer", sdp: "remote" }) }));
    await waitFor(() => expect(send).toHaveBeenCalledWith(2, "answer", JSON.stringify({ type: "answer", sdp: "answer-sdp" })));
    expect(FakePc.all[0].remoteDescription).toEqual({ type: "offer", sdp: "remote" });
    expect(m.peerKeys).toEqual([peerKey(2, 1)]);
  });

  it("ICE goes to the connection named by publisherId; signals of another session are ignored", async () => {
    const { m } = mesh();
    m.setLocalStream(stream());
    m.handleSignal(signal({ type: "request" })); // 1 → 2
    m.handleSignal(signal({ type: "offer", payload: JSON.stringify({ type: "offer", sdp: "r" }) })); // 2 → 1
    await waitFor(() => expect(FakePc.all).toHaveLength(2));
    await flush();
    m.handleSignal(signal({ type: "ice", payload: JSON.stringify({ candidate: "c1", publisherId: 2 }) }));
    m.handleSignal(signal({ sessionId: 901, type: "ice", payload: JSON.stringify({ candidate: "c2", publisherId: 2 }) }));
    await flush();
    const receiving = FakePc.all[1];
    expect(receiving.added).toEqual([{ candidate: "c1" }]);
    expect(FakePc.all[0].added).toEqual([]);
  });

  it("a viewer (spectator) never publishes: no camera, no offer", async () => {
    const { m, send } = mesh({ isDebater: false, myUserId: 50 });
    m.setLocalStream(stream());
    m.handleSignal(signal({ type: "request", fromUserId: 2 }));
    await flush();
    expect(FakePc.all).toHaveLength(0);
    expect(send).not.toHaveBeenCalledWith(expect.anything(), "offer", expect.anything());
  });

  it("UserLeftRoom closes the connection and drops the stream", async () => {
    const { m, onRemoteStream } = mesh({ isDebater: false });
    m.handleSignal(signal({ type: "offer", payload: JSON.stringify({ type: "offer", sdp: "r" }) }));
    await waitFor(() => expect(m.peerKeys).toHaveLength(1));
    m.onUserLeft(2);
    expect(FakePc.all[0].closed).toBe(true);
    expect(m.peerKeys).toHaveLength(0);
    expect(onRemoteStream).toHaveBeenLastCalledWith(2, null);
  });

  it("NOT_PARTICIPANT waits for UserJoinedRoom, then asks again", async () => {
    const { m, send } = mesh();
    send.mockResolvedValueOnce({ ok: false, code: "NOT_PARTICIPANT" });
    m.start();
    await flush();
    expect(send).toHaveBeenCalledTimes(1);
    m.onUserJoined(2);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenLastCalledWith(2, "request", "{}");
  });

  it("stop sends hangup to the other side and closes everything", async () => {
    const { m, send } = mesh({ isDebater: false });
    m.handleSignal(signal({ type: "offer", payload: JSON.stringify({ type: "offer", sdp: "r" }) }));
    await waitFor(() => expect(m.peerKeys).toHaveLength(1));
    m.stop();
    expect(send).toHaveBeenCalledWith(2, "hangup", "{}");
    expect(FakePc.all[0].closed).toBe(true);
  });
});

describe("video grid", () => {
  it("viewer mode has no camera or mic switch; no picture shows the avatar and 'Camera đang tắt'", () => {
    render(
      <RoomVideoGrid
        mode="viewer"
        tiles={[
          { userId: 2, name: "Bình An", side: "PRO", stream: null },
          { userId: 3, name: "Chi", side: "CON", stream: null, speaking: true },
        ]}
      />
    );
    expect(screen.queryByRole("button", { name: /camera/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /mic/i })).not.toBeInTheDocument();
    expect(screen.getAllByText("Camera đang tắt")).toHaveLength(2);
    expect(screen.getByTestId("video-tile-3")).toHaveAttribute("aria-label", expect.stringContaining("đang nói"));
  });

  it("debater mode: my tile has the camera and mic switches", () => {
    render(
      <RoomVideoGrid
        mode="debater"
        tiles={[
          { userId: 1, name: "An", side: "PRO", stream: null, isMe: true },
          { userId: 2, name: "Bình", side: "CON", stream: null },
        ]}
        cameraOn
        micOn
        onToggleCamera={vi.fn()}
        onToggleMic={vi.fn()}
      />
    );
    expect(screen.getByRole("button", { name: "Tắt camera" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tắt mic gửi đi" })).toBeInTheDocument();
  });
});

describe("competition room result", () => {
  it("fails closed: when the competition check fails, no score is shown", async () => {
    mockGetCompetitionMatch.mockRejectedValue(new Error("network"));
    render(
      <MemoryRouter initialEntries={["/debater/debate/42/result"]}>
        <Routes>
          <Route path="/debater/debate/:sessionId/result" element={<DebateResult />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByTestId("result-load-error")).toBeInTheDocument();
    expect(screen.queryByTestId("result-overall-score")).not.toBeInTheDocument();
    expect(mockGetEvaluation).not.toHaveBeenCalled();
  });

  it("a debater of a competition match only gets the 'match over' screen, no AI score", async () => {
    mockGetCompetitionMatch.mockResolvedValue({ success: true, data: { competitionId: 5, matchId: 101, mySide: "PRO", status: "Evaluating" } });
    render(
      <MemoryRouter initialEntries={["/debater/debate/42/result"]}>
        <Routes>
          <Route path="/debater/debate/:sessionId/result" element={<DebateResult />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText("Trận đấu đã kết thúc")).toBeInTheDocument();
    expect(screen.getByText("Ban tổ chức đang chấm, kết quả sẽ được công bố sớm")).toBeInTheDocument();
    expect(screen.queryByTestId("result-overall-score")).not.toBeInTheDocument();
    expect(mockGetEvaluation).not.toHaveBeenCalled();
  });
});
