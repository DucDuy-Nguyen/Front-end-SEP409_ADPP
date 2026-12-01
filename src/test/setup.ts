import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// Default SignalR mock for unit tests running in jsdom without a live SignalR server.
// Individual tests that assert on SignalR hub methods can still override with vi.mock("../services/debateHub").
vi.mock("@microsoft/signalr", () => {
    const HubConnectionState = {
        Disconnected: "Disconnected",
        Connecting: "Connecting",
        Connected: "Connected",
        Disconnecting: "Disconnecting",
        Reconnecting: "Reconnecting",
    };
    const HttpTransportType = { None: 0, WebSockets: 1, ServerSentEvents: 2, LongPolling: 4 };
    const LogLevel = { Trace: 0, Debug: 1, Information: 2, Warning: 3, Error: 4, Critical: 5, None: 6 };

    class MockHubConnection {
        state = HubConnectionState.Disconnected;
        on() {}
        off() {}
        onreconnecting() {}
        onreconnected() {}
        onclose() {}
        async start() {
            this.state = HubConnectionState.Connected;
        }
        async stop() {
            this.state = HubConnectionState.Disconnected;
        }
        async invoke() {
            return undefined;
        }
    }

    class MockHubConnectionBuilder {
        withUrl() { return this; }
        withAutomaticReconnect() { return this; }
        configureLogging() { return this; }
        build() { return new MockHubConnection(); }
    }

    return {
        HubConnectionBuilder: MockHubConnectionBuilder,
        HubConnectionState,
        HttpTransportType,
        LogLevel,
    };
});

// The pre-match briefing gates the room (an AI session starts only once it is read): room tests treat it as read.
// MatchBriefing.test.tsx unmocks it to test the briefing itself.
vi.mock("../utils/matchBriefing", () => ({
    MATCH_BRIEFING_PREFIX: "adpp_match_briefing_",
    hasSeenMatchBriefing: () => true,
    markMatchBriefingSeen: () => {},
}));

// Room tests mock aiApi.generateOpponentTurn (POST .../turns); the streamed path has its own tests
vi.stubEnv("VITE_AI_TURN_STREAM", "false");

// Rooms open the microphone on entry before they start a session; jsdom has no devices, so give it a working one.
// Tests that exercise device behaviour redefine navigator.mediaDevices themselves.
Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    writable: true,
    value: {
        getUserMedia: async () => {
            const track = { kind: "audio", label: "Mic", readyState: "live", stop() {} };
            return { getAudioTracks: () => [track], getVideoTracks: () => [], getTracks: () => [track] };
        },
    },
});

afterEach(() => {
    cleanup();
});