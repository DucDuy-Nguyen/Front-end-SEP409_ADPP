import { debateApi } from "../api";

/**
 * Recording of one competition turn (camera + microphone, or the microphone only), kept for the organizer's review.
 * A MediaRecorder of its own on clones of the room's tracks: the voice-to-text recorder is never touched, and
 * stopping the clones never stops the room's camera or microphone.
 */

export type RecordingKind = "video" | "audio";

/** The client refuses files above this (the server allows more). */
export const MAX_RECORDING_BYTES = 100 * 1024 * 1024;
/** Waits before retry 1, 2 and 3. */
export const UPLOAD_RETRY_DELAYS_MS = [2000, 5000, 10000];
/** Not worth retrying: the request itself is refused. */
const NO_RETRY_STATUSES = new Set([400, 403, 409]);

const VIDEO_MIME_TYPES = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
const AUDIO_MIME_TYPE = "audio/webm";

const isSupported = (type: string) =>
  typeof MediaRecorder !== "undefined" && typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(type);

/** vp9 → vp8 → plain webm for video; audio/webm without a camera ("" = the browser's default). */
export const pickRecordingMimeType = (kind: RecordingKind): string => {
  if (kind === "audio") return isSupported(AUDIO_MIME_TYPE) ? AUDIO_MIME_TYPE : "";
  return VIDEO_MIME_TYPES.find(isSupported) ?? "";
};

export interface FinishedRecording {
  blob: Blob;
  kind: RecordingKind;
  durationSeconds: number;
}

const liveTracks = (stream: MediaStream, kind: "audio" | "video") =>
  (kind === "audio" ? stream.getAudioTracks() : stream.getVideoTracks()).filter((t) => t.readyState === "live");

export class TurnRecorder {
  private recorder: MediaRecorder | null = null;
  private tracks: MediaStreamTrack[] = [];
  private chunks: Blob[] = [];
  private startedAt = 0;
  private kindValue: RecordingKind = "audio";

  /** Starts on clones of the stream's live tracks. False when there is nothing to record (no microphone). */
  start(stream: MediaStream | null): boolean {
    this.dispose();
    if (!stream || typeof MediaRecorder === "undefined") return false;
    const audio = liveTracks(stream, "audio");
    if (audio.length === 0) return false;
    const video = liveTracks(stream, "video");
    this.kindValue = video.length > 0 ? "video" : "audio";
    this.tracks = [...video, ...audio].map((t) => {
      const cloned = t.clone();
      // Ensure cloned audio/video track is unmuted even if the room stream was muted at the end of the previous round
      cloned.enabled = true;
      return cloned;
    });
    const mimeType = pickRecordingMimeType(this.kindValue);
    try {
      const recorder = new MediaRecorder(new MediaStream(this.tracks), mimeType ? { mimeType } : undefined);
      // This recorder's own list: the last chunk arrives after stop(), when this.chunks may already be another one
      const chunks: Blob[] = [];
      this.chunks = chunks;
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      recorder.start(1000);
      this.recorder = recorder;
      this.startedAt = Date.now();
      return true;
    } catch (err) {
      console.warn("Could not start the turn recording:", err);
      this.dispose();
      return false;
    }
  }

  get isRecording() {
    return this.recorder !== null;
  }

  get kind(): RecordingKind {
    return this.kindValue;
  }

  /** Stops and hands back the whole recording (null when nothing was recorded). The tracks are released. */
  stop(): Promise<FinishedRecording | null> {
    const recorder = this.recorder;
    if (!recorder) return Promise.resolve(null);
    const kind = this.kindValue;
    const durationSeconds = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));
    const chunks = this.chunks;
    this.recorder = null;
    this.chunks = [];

    return new Promise((resolve) => {
      const finish = () => {
        this.releaseTracks();
        const type = recorder.mimeType || (kind === "video" ? "video/webm" : AUDIO_MIME_TYPE);
        resolve(chunks.length ? { blob: new Blob(chunks, { type }), kind, durationSeconds } : null);
      };
      if (recorder.state === "inactive") {
        finish();
        return;
      }
      recorder.onstop = finish;
      try {
        recorder.stop();
      } catch {
        finish();
      }
    });
  }

  /** Drops the recording (leaving the page, the session ended, the turn passed without my speech). */
  dispose(): void {
    const recorder = this.recorder;
    this.recorder = null;
    this.chunks = [];
    if (recorder && recorder.state !== "inactive") {
      recorder.ondataavailable = null;
      try {
        recorder.stop();
      } catch {
        // already stopped
      }
    }
    this.releaseTracks();
  }

  private releaseTracks() {
    this.tracks.forEach((t) => t.stop());
    this.tracks = [];
  }
}

const statusOf = (err: unknown) => {
  const e = (err ?? {}) as { status?: number; statusCode?: number };
  return Number(e.status || e.statusCode || 0);
};

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export interface UploadTurnRecordingOptions {
  sessionId: number;
  argumentId: number;
  recording: FinishedRecording;
  /** For tests. */
  sleep?: (ms: number) => Promise<void>;
}

/**
 * POST the recording; up to 3 retries after 2 s, 5 s and 10 s. A 400/403/409 is final, as is a file over 100 MB.
 * Resolves true when stored.
 */
export const uploadTurnRecording = async ({ sessionId, argumentId, recording, sleep = wait }: UploadTurnRecordingOptions): Promise<boolean> => {
  if (recording.blob.size <= 0 || recording.blob.size > MAX_RECORDING_BYTES) return false;
  for (let attempt = 0; ; attempt += 1) {
    try {
      const res = await debateApi.uploadArgumentRecording(sessionId, argumentId, recording.blob, recording.kind, recording.durationSeconds);
      if (res?.success === false) return false;
      return true;
    } catch (err) {
      if (NO_RETRY_STATUSES.has(statusOf(err)) || attempt >= UPLOAD_RETRY_DELAYS_MS.length) return false;
      await sleep(UPLOAD_RETRY_DELAYS_MS[attempt]);
    }
  }
};

/** argumentId of my latest speech, from the transcript (POST /arguments answers with the session, not the argument). */
export const findMyLatestArgumentId = async (sessionId: number, userId: number | string | null | undefined): Promise<number | null> => {
  if (userId == null) return null;
  const res = await debateApi.getTranscript(sessionId);
  const mine = (res?.data?.arguments ?? []).filter((a) => !a.isAI && a.userId != null && Number(a.userId) === Number(userId));
  if (mine.length === 0) return null;
  return mine.reduce((max, a) => (a.argumentId > max ? a.argumentId : max), mine[0].argumentId);
};
