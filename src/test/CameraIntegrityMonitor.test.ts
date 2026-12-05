import { describe, it, expect } from "vitest";
import {
  CAMERA_INTEGRITY_MESSAGES,
  CameraIntegrityTracker,
} from "../utils/cameraIntegrityMonitor";

describe("CameraIntegrityTracker state machine (debounce, hysteresis, single-person rules)", () => {
  it("stays VALID with 1 face and ignores a brief passerby under 3 seconds", () => {
    const tracker = new CameraIntegrityTracker();
    let t = 10_000;

    let snap = tracker.observeFaces(1, 1, t);
    expect(snap.status).toBe("VALID");
    expect(snap.warningCount).toBe(0);

    // Passerby appears for 2.5s (< 3s threshold)
    t += 500;
    snap = tracker.observeFaces(2, 1, t);
    expect(snap.status).toBe("VALID");
    t += 2000;
    snap = tracker.observeFaces(2, 1, t);
    expect(snap.status).toBe("VALID");
    expect(snap.warningCount).toBe(0);

    // Back to 1 face -> zero warnings, zero events
    t += 500;
    snap = tracker.observeFaces(1, 1, t);
    expect(snap.status).toBe("VALID");
    expect(snap.warningCount).toBe(0);
    expect(snap.multipleFaceEventCount).toBe(0);
  });

  it("warns after 3s of multiple faces, records exactly 1 anomaly after 10s, and auto-recovers after 2s of 1 face", () => {
    const tracker = new CameraIntegrityTracker();
    let t = 20_000;
    tracker.observeFaces(1, 1, t);

    // 2 faces for 3s -> warning triggers
    t += 500;
    tracker.observeFaces(2, 1, t); // start of multi-face streak (20_500)
    t += 3000; // 23_500 -> elapsed 3000ms
    let snap = tracker.observeFaces(2, 1, t);
    expect(snap.status).toBe("MULTIPLE_FACES");
    expect(snap.warningMessage).toBe(CAMERA_INTEGRITY_MESSAGES.multipleFaces);
    expect(snap.warningCount).toBe(1);
    expect(snap.multipleFaceEventCount).toBe(0); // Not yet 10s

    // Escalates to 3 faces and continues past 10s -> recorded ONCE (not per frame!)
    for (let i = 0; i < 8; i += 1) {
      t += 1000;
      snap = tracker.observeFaces(3, 1, t);
    }
    expect(snap.status).toBe("MULTIPLE_FACES");
    expect(snap.warningCount).toBe(1);
    expect(snap.multipleFaceEventCount).toBe(1);
    expect(snap.events[0].maxDetectedFaceCount).toBe(3);
    expect(snap.events[0].roundNumber).toBe(1);

    // Returns to 1 face for 1s (< 2s hysteresis) -> still MULTIPLE_FACES
    t += 1000;
    snap = tracker.observeFaces(1, 1, t);
    expect(snap.status).toBe("MULTIPLE_FACES");

    // Stays at 1 face for 2s -> recovers automatically & shows recovery message
    t += 2000;
    snap = tracker.observeFaces(1, 1, t);
    expect(snap.status).toBe("VALID");
    expect(snap.warningMessage).toBeNull();
    expect(snap.recoveryMessage).toBe(CAMERA_INTEGRITY_MESSAGES.recovered);
    expect(snap.events[0].endedAt).not.toBeNull();
  });

  it("warns after 5s of NO_FACE and never conflates detector error with NO_FACE", () => {
    const tracker = new CameraIntegrityTracker();
    let t = 50_000;
    tracker.observeFaces(1, 2, t);

    // 0 faces for 4s (< 5s) -> still VALID
    t += 500;
    tracker.observeFaces(0, 2, t);
    t += 4000;
    let snap = tracker.observeFaces(0, 2, t);
    expect(snap.status).toBe("VALID");

    // 5s continuous -> NO_FACE warning + 1 event in Round 2
    t += 1000;
    snap = tracker.observeFaces(0, 2, t);
    expect(snap.status).toBe("NO_FACE");
    expect(snap.warningMessage).toBe(CAMERA_INTEGRITY_MESSAGES.noFace);
    expect(snap.noFaceEventCount).toBe(1);
    expect(snap.events[0].roundNumber).toBe(2);

    // Detector failure -> DETECTION_UNAVAILABLE, distinct from NO_FACE
    t += 1000;
    snap = tracker.observeDetectionUnavailable(t);
    expect(snap.status).toBe("DETECTION_UNAVAILABLE");
    expect(snap.warningMessage).toBe(CAMERA_INTEGRITY_MESSAGES.detectionUnavailable);
  });

  it("never counts disabled/disconnected camera as valid time and returns null ratio when unmonitored", () => {
    const tracker = new CameraIntegrityTracker();
    let t = 100_000;

    let snap = tracker.observeCameraUnavailable("CAMERA_DISABLED", 1, false, t);
    t += 2000;
    snap = tracker.observeCameraUnavailable("CAMERA_DISABLED", 1, false, t);
    expect(snap.status).toBe("CAMERA_DISABLED");
    expect(snap.totalMonitoredSeconds).toBe(0);
    expect(snap.singleFaceRatio).toBeNull();

    // Camera disconnect when required (Competition) for 5s -> records event
    t += 500;
    tracker.observeCameraUnavailable("CAMERA_DISCONNECTED", 3, true, t);
    t += 5000;
    snap = tracker.observeCameraUnavailable("CAMERA_DISCONNECTED", 3, true, t);
    expect(snap.status).toBe("CAMERA_DISCONNECTED");
    expect(snap.warningMessage).toBe(CAMERA_INTEGRITY_MESSAGES.cameraDisconnected);
    expect(snap.events.some((e) => e.eventType === "CAMERA_DISCONNECTED" && e.roundNumber === 3)).toBe(true);
  });
});
