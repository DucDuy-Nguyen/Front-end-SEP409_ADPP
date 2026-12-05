export type CameraIntegrityStatus =
  | "INITIALIZING"
  | "VALID"
  | "NO_FACE"
  | "MULTIPLE_FACES"
  | "CAMERA_DISABLED"
  | "CAMERA_DISCONNECTED"
  | "DETECTION_UNAVAILABLE";

export type CameraIntegrityEventType =
  | "NO_FACE"
  | "MULTIPLE_FACES"
  | "CAMERA_DISCONNECTED"
  | "CAMERA_DISABLED";

export interface CameraIntegrityConfig {
  /** Continuous 0 faces before showing warning (default 5s). */
  noFaceWarningMs: number;
  /** Continuous >=2 faces before showing warning (default 3s). */
  multiFaceWarningMs: number;
  /** Continuous >=2 faces before recording anomaly event (default 10s). */
  multiFaceAnomalyMs: number;
  /** Continuous camera disabled/disconnected before warning when required (default 5s). */
  cameraLossWarningMs: number;
  /** Continuous exactly 1 face required to clear an active warning (default 2s). */
  recoveryStableMs: number;
  /** Maximum per-sample delta counted toward monitored time (prevents background tab spikes). */
  maxSampleDeltaMs: number;
}

export const CAMERA_INTEGRITY_CONFIG: CameraIntegrityConfig = {
  noFaceWarningMs: 5_000,
  multiFaceWarningMs: 3_000,
  multiFaceAnomalyMs: 10_000,
  cameraLossWarningMs: 5_000,
  recoveryStableMs: 2_000,
  maxSampleDeltaMs: 2_500,
};

export const CAMERA_INTEGRITY_MESSAGES = {
  valid: "Khung hình hợp lệ.",
  noFace: "Không phát hiện khuôn mặt. Vui lòng di chuyển vào giữa khung hình.",
  multipleFaces: "Phát hiện nhiều khuôn mặt. Vui lòng đảm bảo chỉ có một người trước camera.",
  cameraDisconnected: "Camera đã bị ngắt kết nối.",
  cameraDisabled: "Chưa bật camera giám sát.",
  detectionUnavailable: "Không thể kiểm tra khung hình. Vui lòng kiểm tra camera.",
  recovered: "Khung hình đã trở lại bình thường.",
  insufficientData: "Chưa đủ dữ liệu giám sát",
} as const;

export interface CameraIntegrityEvent {
  eventId: string;
  roundNumber: number;
  eventType: CameraIntegrityEventType;
  maxDetectedFaceCount: number;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number;
}

export interface CameraIntegritySnapshot {
  status: CameraIntegrityStatus;
  detectedFaceCount: number;
  warningMessage: string | null;
  recoveryMessage: string | null;
  warningCount: number;
  anomalyDurationSeconds: number;
  totalMonitoredSeconds: number;
  singleFaceSeconds: number;
  singleFaceRatio: number | null;
  multipleFaceEventCount: number;
  noFaceEventCount: number;
  cameraInterruptedSeconds: number;
  events: CameraIntegrityEvent[];
}

export const CAMERA_INTEGRITY_STORAGE_PREFIX = "adpp_camera_integrity_";

export function saveCameraIntegritySummary(sessionId: string, snapshot: CameraIntegritySnapshot): void {
  try {
    sessionStorage.setItem(CAMERA_INTEGRITY_STORAGE_PREFIX + sessionId, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCameraIntegritySummary(sessionId: string): CameraIntegritySnapshot | null {
  try {
    const raw = sessionStorage.getItem(CAMERA_INTEGRITY_STORAGE_PREFIX + sessionId);
    if (!raw) return null;
    return JSON.parse(raw) as CameraIntegritySnapshot;
  } catch {
    return null;
  }
}

/**
 * Independent state machine for single-person camera integrity monitoring.
 * Uses debounce + hysteresis so brief glances or passersby (<3s) never trigger false alerts,
 * and each prolonged episode is recorded once until recovered to 1 face for 2s.
 */
export class CameraIntegrityTracker {
  private readonly cfg: CameraIntegrityConfig;
  private status: CameraIntegrityStatus = "INITIALIZING";
  private detectedFaceCount = 0;
  private warningCount = 0;
  private recoveryMessage: string | null = null;
  private recoveryBannerUntilMs = 0;

  private lastTickMs: number | null = null;
  private noFaceStreakStartMs: number | null = null;
  private multiFaceStreakStartMs: number | null = null;
  private multiFaceMaxCount = 0;
  private validStreakStartMs: number | null = null;
  private cameraLossStartMs: number | null = null;

  private totalMonitoredMs = 0;
  private singleFaceMs = 0;
  private cameraInterruptedMs = 0;

  private activeEvent: CameraIntegrityEvent | null = null;
  private activeEventStartMs: number | null = null;
  private events: CameraIntegrityEvent[] = [];
  private nextEventSeq = 1;

  constructor(config: Partial<CameraIntegrityConfig> = {}) {
    this.cfg = { ...CAMERA_INTEGRITY_CONFIG, ...config };
  }

  public reset(): void {
    this.status = "INITIALIZING";
    this.detectedFaceCount = 0;
    this.warningCount = 0;
    this.recoveryMessage = null;
    this.recoveryBannerUntilMs = 0;
    this.lastTickMs = null;
    this.noFaceStreakStartMs = null;
    this.multiFaceStreakStartMs = null;
    this.multiFaceMaxCount = 0;
    this.validStreakStartMs = null;
    this.cameraLossStartMs = null;
    this.totalMonitoredMs = 0;
    this.singleFaceMs = 0;
    this.cameraInterruptedMs = 0;
    this.activeEvent = null;
    this.activeEventStartMs = null;
    this.events = [];
    this.nextEventSeq = 1;
  }

  private computeDeltaMs(nowMs: number): number {
    if (this.lastTickMs === null) {
      this.lastTickMs = nowMs;
      return 0;
    }
    const delta = Math.max(0, Math.min(this.cfg.maxSampleDeltaMs, nowMs - this.lastTickMs));
    this.lastTickMs = nowMs;
    return delta;
  }

  private closeActiveEvent(nowMs: number): void {
    if (!this.activeEvent || this.activeEventStartMs === null) return;
    this.activeEvent.endedAt = new Date(nowMs).toISOString();
    this.activeEvent.durationSeconds = Math.max(1, Math.round((nowMs - this.activeEventStartMs) / 1000));
    this.activeEvent = null;
    this.activeEventStartMs = null;
  }

  private openEventIfNeeded(
    eventType: CameraIntegrityEventType,
    roundNumber: number,
    faceCount: number,
    startMs: number,
    nowMs: number
  ): void {
    if (this.activeEvent && this.activeEvent.eventType === eventType) {
      this.activeEvent.maxDetectedFaceCount = Math.max(this.activeEvent.maxDetectedFaceCount, faceCount);
      this.activeEvent.durationSeconds = Math.max(1, Math.round((nowMs - (this.activeEventStartMs ?? startMs)) / 1000));
      return;
    }
    this.closeActiveEvent(nowMs);
    const ev: CameraIntegrityEvent = {
      eventId: `integrity-${this.nextEventSeq++}`,
      roundNumber,
      eventType,
      maxDetectedFaceCount: faceCount,
      startedAt: new Date(startMs).toISOString(),
      endedAt: null,
      durationSeconds: Math.max(1, Math.round((nowMs - startMs) / 1000)),
    };
    this.activeEvent = ev;
    this.activeEventStartMs = startMs;
    this.events = [...this.events, ev];
  }

  /** Record a valid detector sample (0, 1, 2, ... faces). */
  public observeFaces(faceCount: number, roundNumber: number, nowMs = Date.now()): CameraIntegritySnapshot {
    const safeCount = Math.max(0, Math.floor(faceCount));
    const deltaMs = this.computeDeltaMs(nowMs);
    this.detectedFaceCount = safeCount;
    this.cameraLossStartMs = null;

    if (nowMs >= this.recoveryBannerUntilMs) {
      this.recoveryMessage = null;
    }

    // Valid monitored sample: add to totalMonitoredMs
    this.totalMonitoredMs += deltaMs;

    if (safeCount === 1) {
      this.singleFaceMs += deltaMs;
      this.noFaceStreakStartMs = null;
      this.multiFaceStreakStartMs = null;
      this.multiFaceMaxCount = 0;

      if (this.status === "INITIALIZING" || this.status === "CAMERA_DISABLED" || this.status === "CAMERA_DISCONNECTED" || this.status === "DETECTION_UNAVAILABLE") {
        this.status = "VALID";
        this.validStreakStartMs = nowMs;
      } else if (this.status === "NO_FACE" || this.status === "MULTIPLE_FACES") {
        if (this.validStreakStartMs === null) {
          this.validStreakStartMs = nowMs;
        }
        if (nowMs - this.validStreakStartMs >= this.cfg.recoveryStableMs) {
          this.closeActiveEvent(nowMs);
          this.status = "VALID";
          this.recoveryMessage = CAMERA_INTEGRITY_MESSAGES.recovered;
          this.recoveryBannerUntilMs = nowMs + 3500;
        }
      } else {
        this.status = "VALID";
      }
      return this.getSnapshot(nowMs);
    }

    if (safeCount === 0) {
      this.validStreakStartMs = null;
      this.multiFaceStreakStartMs = null;
      this.multiFaceMaxCount = 0;
      if (this.noFaceStreakStartMs === null) {
        this.noFaceStreakStartMs = nowMs;
      }
      const elapsed = nowMs - this.noFaceStreakStartMs;
      if (elapsed >= this.cfg.noFaceWarningMs) {
        if (this.status !== "NO_FACE") {
          this.warningCount += 1;
          this.status = "NO_FACE";
          this.recoveryMessage = null;
        }
        this.openEventIfNeeded("NO_FACE", roundNumber, 0, this.noFaceStreakStartMs, nowMs);
      }
      return this.getSnapshot(nowMs);
    }

    // safeCount >= 2 (Multiple faces)
    this.validStreakStartMs = null;
    this.noFaceStreakStartMs = null;
    if (this.multiFaceStreakStartMs === null) {
      this.multiFaceStreakStartMs = nowMs;
      this.multiFaceMaxCount = safeCount;
    } else {
      this.multiFaceMaxCount = Math.max(this.multiFaceMaxCount, safeCount);
    }

    const elapsed = nowMs - this.multiFaceStreakStartMs;
    if (elapsed >= this.cfg.multiFaceWarningMs) {
      if (this.status !== "MULTIPLE_FACES") {
        this.warningCount += 1;
        this.status = "MULTIPLE_FACES";
        this.recoveryMessage = null;
      }
    }
    if (elapsed >= this.cfg.multiFaceAnomalyMs) {
      this.openEventIfNeeded(
        "MULTIPLE_FACES",
        roundNumber,
        this.multiFaceMaxCount,
        this.multiFaceStreakStartMs,
        nowMs
      );
    }

    return this.getSnapshot(nowMs);
  }

  /** Record a technical detector failure (never conflated with NO_FACE or counted as valid time). */
  public observeDetectionUnavailable(nowMs = Date.now()): CameraIntegritySnapshot {
    this.computeDeltaMs(nowMs);
    this.noFaceStreakStartMs = null;
    this.multiFaceStreakStartMs = null;
    this.validStreakStartMs = null;
    this.closeActiveEvent(nowMs);
    this.status = "DETECTION_UNAVAILABLE";
    this.recoveryMessage = null;
    return this.getSnapshot(nowMs);
  }

  /** Record camera disabled or disconnected (never counted as valid monitored time). */
  public observeCameraUnavailable(
    kind: "CAMERA_DISABLED" | "CAMERA_DISCONNECTED",
    roundNumber: number,
    cameraRequired: boolean,
    nowMs = Date.now()
  ): CameraIntegritySnapshot {
    const deltaMs = this.computeDeltaMs(nowMs);
    this.detectedFaceCount = 0;
    this.noFaceStreakStartMs = null;
    this.multiFaceStreakStartMs = null;
    this.validStreakStartMs = null;
    this.cameraInterruptedMs += deltaMs;

    if (this.cameraLossStartMs === null) {
      this.cameraLossStartMs = nowMs;
    }
    this.status = kind;
    this.recoveryMessage = null;

    if (cameraRequired && nowMs - this.cameraLossStartMs >= this.cfg.cameraLossWarningMs) {
      this.openEventIfNeeded(kind, roundNumber, 0, this.cameraLossStartMs, nowMs);
    }
    return this.getSnapshot(nowMs);
  }

  public finalize(nowMs = Date.now()): CameraIntegritySnapshot {
    this.closeActiveEvent(nowMs);
    return this.getSnapshot(nowMs);
  }

  public getSnapshot(nowMs = Date.now()): CameraIntegritySnapshot {
    let warningMessage: string | null = null;
    let anomalyDurationSeconds = 0;

    if (this.status === "NO_FACE") {
      warningMessage = CAMERA_INTEGRITY_MESSAGES.noFace;
      if (this.noFaceStreakStartMs !== null) {
        anomalyDurationSeconds = Math.max(0, Math.floor((nowMs - this.noFaceStreakStartMs) / 1000));
      }
    } else if (this.status === "MULTIPLE_FACES") {
      warningMessage = CAMERA_INTEGRITY_MESSAGES.multipleFaces;
      if (this.multiFaceStreakStartMs !== null) {
        anomalyDurationSeconds = Math.max(0, Math.floor((nowMs - this.multiFaceStreakStartMs) / 1000));
      }
    } else if (this.status === "CAMERA_DISCONNECTED") {
      warningMessage = CAMERA_INTEGRITY_MESSAGES.cameraDisconnected;
    } else if (this.status === "DETECTION_UNAVAILABLE") {
      warningMessage = CAMERA_INTEGRITY_MESSAGES.detectionUnavailable;
    }

    const totalMonitoredSeconds = Math.round(this.totalMonitoredMs / 1000);
    const singleFaceSeconds = Math.round(this.singleFaceMs / 1000);
    const singleFaceRatio =
      totalMonitoredSeconds > 0
        ? Math.min(100, Math.round((this.singleFaceMs / this.totalMonitoredMs) * 1000) / 10)
        : null;

    return {
      status: this.status,
      detectedFaceCount: this.detectedFaceCount,
      warningMessage,
      recoveryMessage: nowMs < this.recoveryBannerUntilMs ? this.recoveryMessage : null,
      warningCount: this.warningCount,
      anomalyDurationSeconds,
      totalMonitoredSeconds,
      singleFaceSeconds,
      singleFaceRatio,
      multipleFaceEventCount: this.events.filter((e) => e.eventType === "MULTIPLE_FACES").length,
      noFaceEventCount: this.events.filter((e) => e.eventType === "NO_FACE").length,
      cameraInterruptedSeconds: Math.round(this.cameraInterruptedMs / 1000),
      events: this.events.map((e) => ({ ...e })),
    };
  }
}
