import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Loader2, Play, Video, Mic } from "lucide-react";
import debateApi from "../../../api/debateApi";
import type { ArgumentDetailDto, DebateRecording } from "../../../types";
import { surface } from "../shared/organizerUi";
import { sideOf, stageLabel } from "./reviewLogic";

export const NO_RECORDING_TEXT = "Chưa có bản ghi cho lượt này";
export const PLAYBACK_RATES = [1, 1.25, 1.5] as const;
type Rate = (typeof PLAYBACK_RATES)[number];

const STAGES = ["opening", "rebuttal", "closing"];

/** Round number of a transcript speech (stage 1/2/3 or "Opening"...). */
const roundOfStage = (stage: unknown): number => {
  const n = Number(stage);
  if (Number.isInteger(n) && n >= 1) return n;
  const i = STAGES.indexOf(String(stage ?? "").toLowerCase());
  return i >= 0 ? i + 1 : 1;
};

export interface RecordingTurn {
  argumentId: number;
  roundNumber: number;
  side: string;
  speakerName: string;
  recording?: DebateRecording;
}

export interface RecordingRound {
  roundNumber: number;
  label: string;
  turns: RecordingTurn[];
}

/**
 * Every speech of the transcript (in order) with its recording, matched by argumentId; recordings of speeches the
 * transcript does not have yet are added. Grouped by round: Mở đầu / Phản biện / Kết luận.
 */
export const buildRecordingRounds = (args: ArgumentDetailDto[], recordings: DebateRecording[]): RecordingRound[] => {
  const byArg = new Map(recordings.map((r) => [r.argumentId, r]));
  const turns: RecordingTurn[] = args
    .filter((a) => !a.isAI)
    .map((a) => ({
      argumentId: a.argumentId,
      roundNumber: byArg.get(a.argumentId)?.roundNumber ?? roundOfStage(a.stage),
      side: sideOf(a.side),
      speakerName: a.speakerName,
      recording: byArg.get(a.argumentId),
    }));
  const known = new Set(turns.map((t) => t.argumentId));
  for (const r of recordings) {
    if (!known.has(r.argumentId)) turns.push({ argumentId: r.argumentId, roundNumber: r.roundNumber, side: r.side, speakerName: r.speakerName, recording: r });
  }
  const rounds = new Map<number, RecordingRound>();
  for (const t of turns) {
    let round = rounds.get(t.roundNumber);
    if (!round) {
      const stage = t.recording?.stage ?? STAGES[t.roundNumber - 1];
      round = { roundNumber: t.roundNumber, label: stageLabel(stage, t.roundNumber), turns: [] };
      rounds.set(t.roundNumber, round);
    }
    round.turns.push(t);
  }
  return [...rounds.values()].sort((a, b) => a.roundNumber - b.roundNumber);
};

const duration = (s?: number | null) => {
  if (s == null) return null;
  const sec = Math.max(0, Math.round(s));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
};

export const recordingCardId = (argumentId: number) => `recording-arg-${argumentId}`;

const pillBtn =
  "inline-flex min-h-11 cursor-pointer items-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-5) text-(length:--text-callout) font-medium text-accent-contrast transition-[background-color,transform] duration-(--t-fast) ease-ap hover:bg-accent-hover active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-60";

/** One turn: who, side, length and the player. The file is fetched (with the token) only on "Phát". */
const RecordingCard: React.FC<{ turn: RecordingTurn; rate: Rate; playNonce: number; highlighted: boolean }> = ({ turn, rate, playNonce, highlighted }) => {
  const rec = turn.recording;
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const mediaRef = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const urlRef = useRef<string | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    // Set again on every mount: StrictMode mounts, unmounts and mounts again
    alive.current = true;
    return () => {
      alive.current = false;
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mediaRef.current) mediaRef.current.playbackRate = rate;
  }, [rate, url]);

  const play = async () => {
    if (!rec) return;
    if (url) {
      void mediaRef.current?.play?.()?.catch?.(() => {});
      return;
    }
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const blob = await debateApi.getRecordingBlob(rec.contentUrl);
      if (!alive.current) return;
      const objectUrl = URL.createObjectURL(blob);
      urlRef.current = objectUrl;
      setUrl(objectUrl);
    } catch {
      if (alive.current) setError("Không tải được bản ghi.");
    } finally {
      if (alive.current) setLoading(false);
    }
  };

  // "Phát" from the transcript
  useEffect(() => {
    if (playNonce > 0) void play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playNonce]);

  const isAudio = String(rec?.kind) === "audio";
  const len = duration(rec?.durationSeconds);

  return (
    <li
      id={recordingCardId(turn.argumentId)}
      data-testid={recordingCardId(turn.argumentId)}
      className={`space-y-(--s-3) rounded-ap-lg bg-canvas-secondary p-(--s-4) transition-shadow duration-(--t-base) ease-ap ${
        highlighted ? "ring-2 ring-accent" : ""
      }`}
    >
      <p className="flex flex-wrap items-center gap-(--s-2) text-(length:--text-callout)">
        <span className={`text-(length:--text-caption) font-semibold tracking-wide ${turn.side === "PRO" ? "text-accent" : "text-ap-danger"}`}>{turn.side}</span>
        <span className="font-medium">{turn.speakerName}</span>
        {rec && (
          <span className="ml-auto inline-flex items-center gap-1 text-label-secondary tabular-nums">
            {isAudio ? <Mic size={14} aria-hidden="true" /> : <Video size={14} aria-hidden="true" />}
            {len ?? "—"}
          </span>
        )}
      </p>
      {!rec ? (
        <p className="text-(length:--text-callout) text-label-secondary">{NO_RECORDING_TEXT}</p>
      ) : url ? (
        isAudio ? (
          <audio ref={mediaRef} src={url} controls autoPlay className="w-full" data-testid="recording-player" />
        ) : (
          <video ref={mediaRef} src={url} controls autoPlay playsInline className="aspect-video w-full rounded-ap-md bg-black" data-testid="recording-player" />
        )
      ) : (
        <div className="flex flex-wrap items-center gap-(--s-3)">
          <button type="button" onClick={() => void play()} disabled={loading} className={pillBtn} aria-label={`Phát bản ghi của ${turn.speakerName}`}>
            {loading ? <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            Phát
          </button>
          {error && (
            <span role="alert" className="inline-flex items-center gap-1 text-(length:--text-callout) text-ap-danger">
              <AlertCircle size={15} aria-hidden="true" /> {error}
            </span>
          )}
        </div>
      )}
    </li>
  );
};

interface Props {
  sessionId: number;
  /** Transcript speeches (each one gets a card, with or without a recording). */
  arguments: ArgumentDetailDto[];
  /** Set by a click in the transcript: scroll to this turn and play it. */
  playRequest?: { argumentId: number; nonce: number } | null;
}

/** "Bản ghi trận đấu": the camera/voice recording of every speech, by round, for the organizer. */
const MatchRecordings: React.FC<Props> = ({ sessionId, arguments: args, playRequest }) => {
  const [recordings, setRecordings] = useState<DebateRecording[] | null>(null);
  const [error, setError] = useState("");
  const [rate, setRate] = useState<Rate>(1);

  useEffect(() => {
    let cancelled = false;
    setRecordings(null);
    setError("");
    Promise.resolve()
      .then(() => debateApi.getRecordings(sessionId))
      .then((res) => {
        if (!cancelled) setRecordings(res?.success && Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {
        if (!cancelled) {
          setRecordings([]);
          setError("Không tải được danh sách bản ghi.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const rounds = useMemo(() => buildRecordingRounds(args, recordings ?? []), [args, recordings]);

  // Transcript click: bring the card into view (it plays itself through playNonce)
  useEffect(() => {
    if (!playRequest) return;
    document.getElementById(recordingCardId(playRequest.argumentId))?.scrollIntoView?.({ behavior: "smooth", block: "center" });
  }, [playRequest]);

  return (
    <section aria-labelledby="recordings-title" className={`${surface} space-y-(--s-4) p-(--s-5)`} data-testid="match-recordings">
      <div className="flex flex-wrap items-center justify-between gap-(--s-3)">
        <h2 id="recordings-title" className="text-(length:--text-headline) font-semibold">
          Bản ghi trận đấu
        </h2>
        <div role="group" aria-label="Tốc độ phát" className="inline-flex gap-1 rounded-ap-pill bg-canvas-secondary p-1">
          {PLAYBACK_RATES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={rate === r}
              onClick={() => setRate(r)}
              className={`min-h-9 min-w-12 cursor-pointer rounded-ap-pill px-(--s-3) text-(length:--text-callout) font-medium tabular-nums transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                rate === r ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
              }`}
            >
              {r}x
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p role="alert" className="flex items-center gap-(--s-2) text-(length:--text-callout) text-ap-danger">
          <AlertCircle size={16} aria-hidden="true" /> {error}
        </p>
      )}

      {recordings === null ? (
        <p className="text-(length:--text-callout) text-label-secondary">Đang tải bản ghi...</p>
      ) : rounds.length === 0 ? (
        <p className="text-(length:--text-callout) text-label-secondary">Chưa có lượt nói nào.</p>
      ) : (
        rounds.map((round) => (
          <div key={round.roundNumber} className="space-y-(--s-2)" data-testid={`recording-round-${round.roundNumber}`}>
            <h3 className="text-(length:--text-callout) font-semibold">
              Vòng {round.roundNumber} · {round.label}
            </h3>
            <ul className="grid gap-(--s-3) sm:grid-cols-2">
              {round.turns.map((t) => (
                <RecordingCard
                  key={t.argumentId}
                  turn={t}
                  rate={rate}
                  playNonce={playRequest?.argumentId === t.argumentId ? playRequest.nonce : 0}
                  highlighted={playRequest?.argumentId === t.argumentId}
                />
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
};

export default MatchRecordings;
