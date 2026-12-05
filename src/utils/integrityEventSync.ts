import debateApi from "../api/debateApi";
import type {
  DebateIntegrityEventType,
  RecordIntegrityEventRequest,
} from "../types/debate.types";
import type {
  CameraIntegrityEvent,
  CameraIntegritySnapshot,
} from "./cameraIntegrityMonitor";

const RETRY_QUEUE_PREFIX = "adpp_integrity_sync_queue_v1_";

interface PendingSyncItem {
  signature: string;
  payload: RecordIntegrityEventRequest;
}

function getQueueKey(sessionId: number): string {
  return `${RETRY_QUEUE_PREFIX}${sessionId}`;
}

function readQueue(sessionId: number): PendingSyncItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(getQueueKey(sessionId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(sessionId: number, items: PendingSyncItem[]): void {
  if (typeof window === "undefined") return;
  try {
    if (items.length === 0) {
      window.sessionStorage.removeItem(getQueueKey(sessionId));
    } else {
      window.sessionStorage.setItem(getQueueKey(sessionId), JSON.stringify(items.slice(-50)));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function mapEventToRequest(
  sessionId: number,
  ev: CameraIntegrityEvent
): RecordIntegrityEventRequest {
  return {
    clientEventKey: `${sessionId}-${ev.eventId}`,
    roundId: ev.roundNumber || 1,
    eventType: ev.eventType as DebateIntegrityEventType,
    detectedFaceCount: ev.maxDetectedFaceCount,
    startedAt: ev.startedAt,
    endedAt: ev.endedAt ?? null,
    durationSeconds: Math.max(0, Math.round(ev.durationSeconds)),
  };
}

function computeSignature(req: RecordIntegrityEventRequest): string {
  return `${req.clientEventKey}|${req.endedAt ?? "open"}|${req.durationSeconds}`;
}

/**
 * Manages idempotent, event-only synchronization of confirmed camera integrity anomalies
 * to the Backend DB (`POST /api/debate/{sessionId}/integrity-events`).
 *
 * - Never sends per-frame requests.
 * - Only sends when an anomaly event is created or when its end time / duration updates.
 * - Queues failed requests in sessionStorage and retries automatically without duplicates.
 */
export class IntegrityEventSynchronizer {
  private readonly sessionId: number;
  private readonly syncedSignatures = new Map<string, string>();
  private readonly inFlightKeys = new Set<string>();

  constructor(sessionId: number) {
    this.sessionId = sessionId;
  }

  async syncSnapshot(snapshot: CameraIntegritySnapshot): Promise<void> {
    if (!Number.isFinite(this.sessionId) || this.sessionId <= 0) return;

    const toSend = new Map<string, PendingSyncItem>();

    // Include any previously failed items from retry queue
    for (const queued of readQueue(this.sessionId)) {
      toSend.set(queued.payload.clientEventKey, queued);
    }

    // Add newly created or updated confirmed events from the tracker
    for (const ev of snapshot.events) {
      const payload = mapEventToRequest(this.sessionId, ev);
      const signature = computeSignature(payload);
      if (this.syncedSignatures.get(payload.clientEventKey) === signature) {
        continue;
      }
      toSend.set(payload.clientEventKey, { signature, payload });
    }

    if (toSend.size === 0) return;

    const remaining: PendingSyncItem[] = [];

    for (const [key, item] of toSend.entries()) {
      if (this.inFlightKeys.has(key)) {
        remaining.push(item);
        continue;
      }
      this.inFlightKeys.add(key);
      try {
        const res = await debateApi.recordIntegrityEvent(this.sessionId, item.payload);
        if (res?.success) {
          this.syncedSignatures.set(key, item.signature);
        } else {
          remaining.push(item);
        }
      } catch {
        remaining.push(item);
      } finally {
        this.inFlightKeys.delete(key);
      }
    }

    writeQueue(this.sessionId, remaining);
  }
}
