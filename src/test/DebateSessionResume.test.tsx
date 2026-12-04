import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { DebateHubService } from "../services/debateHub";
import * as signalR from "@microsoft/signalr";

describe("DebateHubService safe disconnect on unmount / refresh", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("disconnect() without leaveRoom does NOT invoke LeaveRoom RPC on server", async () => {
    const invoke = vi.fn().mockResolvedValue(undefined);
    const stop = vi.fn().mockResolvedValue(undefined);
    const svc = new DebateHubService() as unknown as {
      connection: { state: signalR.HubConnectionState; invoke: typeof invoke; stop: typeof stop } | null;
      currentSessionId: number | null;
      disconnect: (opts?: { leaveRoom?: boolean }) => Promise<void>;
    };

    svc.connection = {
      state: signalR.HubConnectionState.Connected,
      invoke,
      stop,
    };
    svc.currentSessionId = 110;

    const p = svc.disconnect();
    await vi.advanceTimersByTimeAsync(200);
    await p;

    expect(invoke).not.toHaveBeenCalledWith("LeaveRoom", 110);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("disconnect({ leaveRoom: true }) invokes LeaveRoom RPC before stopping", async () => {
    const invoke = vi.fn().mockResolvedValue(undefined);
    const stop = vi.fn().mockResolvedValue(undefined);
    const svc = new DebateHubService() as unknown as {
      connection: { state: signalR.HubConnectionState; invoke: typeof invoke; stop: typeof stop } | null;
      currentSessionId: number | null;
      disconnect: (opts?: { leaveRoom?: boolean }) => Promise<void>;
    };

    svc.connection = {
      state: signalR.HubConnectionState.Connected,
      invoke,
      stop,
    };
    svc.currentSessionId = 110;

    const p = svc.disconnect({ leaveRoom: true });
    await vi.advanceTimersByTimeAsync(200);
    await p;

    expect(invoke).toHaveBeenCalledWith("LeaveRoom", 110);
    expect(stop).toHaveBeenCalledTimes(1);
  });
});
