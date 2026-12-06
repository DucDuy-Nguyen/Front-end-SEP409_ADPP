import React, { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Video, VideoOff, Volume2, VolumeX } from "lucide-react";

export interface RoomVideoTile {
  userId: number;
  name: string;
  side: "PRO" | "CON" | null;
  stream: MediaStream | null;
  isMe?: boolean;
  isTeammate?: boolean;
  speaking?: boolean;
}

interface Props {
  /** "debater": my preview + the others; "viewer": only the debaters, no camera of my own. */
  mode: "debater" | "viewer";
  tiles: RoomVideoTile[];
  cameraOn?: boolean;
  micOn?: boolean;
  onToggleCamera?: () => void;
  onToggleMic?: () => void;
  /** Optional controlled mute state for remote audio (e.g. syncing main grid and floating PiP). */
  remoteMuted?: boolean;
  onToggleRemoteMuted?: () => void;
  /** Keep <video> elements muted even when remoteMuted is false (prevents duplicate audio in mirrored PiP). */
  suppressAudio?: boolean;
}

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "?";

/** A remote camera taken off (sender without a track) leaves the track muted: that is "camera off" too. */
const hasLiveVideo = (s: MediaStream | null) =>
  Boolean(s?.getVideoTracks?.().some((t) => t.readyState !== "ended" && t.enabled !== false && !t.muted));

const iconBtn =
  "flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition-[background-color,transform] duration-(--t-fast) ease-ap hover:bg-black/60 active:scale-[0.94] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/50";

/** One camera: video, or avatar + "Camera đang tắt"; name, side, red dot while speaking. */
const VideoTile: React.FC<{
  tile: RoomVideoTile;
  muted: boolean;
  cameraOff?: boolean;
  large?: boolean;
  controls?: React.ReactNode;
}> = ({ tile, muted, cameraOff, large, controls }) => {
  const ref = useRef<HTMLVideoElement>(null);
  // Re-read the camera when a remote track is muted/unmuted (camera switched off/on) or ends
  const [, setTrackTick] = useState(0);
  useEffect(() => {
    const tracks = tile.stream?.getVideoTracks?.() ?? [];
    const bump = () => setTrackTick((n) => n + 1);
    tracks.forEach((t) => ["mute", "unmute", "ended"].forEach((ev) => t.addEventListener?.(ev, bump)));
    return () => tracks.forEach((t) => ["mute", "unmute", "ended"].forEach((ev) => t.removeEventListener?.(ev, bump)));
  }, [tile.stream]);
  const showVideo = !cameraOff && hasLiveVideo(tile.stream);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== tile.stream) el.srcObject = tile.stream;
    if (tile.stream) void el.play?.()?.catch?.(() => {});
  }, [tile.stream, showVideo]);

  const label = `${tile.isMe ? "Bạn" : tile.name}${tile.side ? ` · ${tile.side}` : ""}`;
  return (
    <figure
      data-testid={`video-tile-${tile.userId}`}
      aria-label={`${label}${showVideo ? "" : ", camera đang tắt"}${tile.speaking ? ", đang nói" : ""}`}
      className={`relative m-0 overflow-hidden rounded-ap-lg bg-[#1c1c1e] shadow-ap-sm transition-[box-shadow] duration-(--t-base) ease-ap ${
        tile.speaking ? "ring-2 ring-emerald-400" : ""
      } aspect-[4/3]`}
    >
      {tile.speaking && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 rounded-ap-lg ring-2 ring-emerald-400 animate-pulse"
        />
      )}
      {showVideo ? (
        <video
          ref={ref}
          autoPlay
          playsInline
          muted={muted}
          className={`h-full w-full object-cover object-top ${tile.isMe ? "-scale-x-100" : ""}`}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-(--s-2) text-white/80">
          <span
            aria-hidden="true"
            className={`flex items-center justify-center rounded-full bg-white/15 font-semibold ${large ? "h-16 w-16 text-xl" : "h-11 w-11 text-sm"}`}
          >
            {initials(tile.name)}
          </span>
          <span className="text-(length:--text-caption)">Camera đang tắt</span>
          {/* Keep the audio of a remote debater whose camera is off */}
          {!tile.isMe && tile.stream && <video ref={ref} autoPlay playsInline muted={muted} className="hidden" />}
        </div>
      )}
      <figcaption className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-(--s-2) bg-gradient-to-t from-black/60 to-transparent px-(--s-3) pb-(--s-2) pt-(--s-5) text-white">
        <span className="flex min-w-0 items-center gap-1.5 text-(length:--text-caption) font-medium">
          {tile.speaking && (
            <span aria-hidden="true" className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-ap-danger motion-reduce:animate-none" />
          )}
          <span className="truncate">{tile.isMe ? "Bạn" : tile.name}</span>
          {tile.side && (
            <span
              className={`shrink-0 rounded-full px-1.5 py-px text-[10px] font-semibold ${tile.side === "PRO" ? "bg-accent/80" : "bg-ap-danger/80"}`}
            >
              {tile.side}
            </span>
          )}
          {tile.isTeammate && <span className="shrink-0 text-white/70">· Đồng đội</span>}
        </span>
        {controls}
      </figcaption>
    </figure>
  );
};

/**
 * Cameras of the room.
 * Debater: "Bạn" (preview + camera/mic switches) and the opponent large; 2v2: me, teammate and both opponents 2×2.
 * Viewer: every debater, nothing sent from this side. Remote sound starts muted (no echo into the microphone).
 */
const RoomVideoGrid: React.FC<Props> = ({
  mode,
  tiles,
  cameraOn = true,
  micOn = true,
  onToggleCamera,
  onToggleMic,
  remoteMuted: controlledRemoteMuted,
  onToggleRemoteMuted,
  suppressAudio = false,
}) => {
  const [internalRemoteMuted, setInternalRemoteMuted] = useState(true);
  const remoteMuted = controlledRemoteMuted ?? internalRemoteMuted;
  const toggleRemoteMuted = onToggleRemoteMuted ?? (() => setInternalRemoteMuted((m) => !m));
  const me = mode === "debater" ? tiles.find((t) => t.isMe) : undefined;
  const others = tiles.filter((t) => !t.isMe);
  if (tiles.length === 0) return null;

  const myControls = me && (
    <span className="flex shrink-0 gap-1">
      <button
        type="button"
        onClick={onToggleMic}
        aria-pressed={!micOn}
        aria-label={micOn ? "Tắt mic gửi đi" : "Bật mic gửi đi"}
        className={iconBtn}
      >
        {micOn ? <Mic size={15} aria-hidden="true" /> : <MicOff size={15} aria-hidden="true" />}
      </button>
      <button
        type="button"
        onClick={onToggleCamera}
        aria-pressed={!cameraOn}
        aria-label={cameraOn ? "Tắt camera" : "Bật camera"}
        className={iconBtn}
      >
        {cameraOn ? <Video size={15} aria-hidden="true" /> : <VideoOff size={15} aria-hidden="true" />}
      </button>
    </span>
  );

  const soundButton = others.some((t) => t.stream) && (
    <button
      type="button"
      onClick={toggleRemoteMuted}
      aria-pressed={!remoteMuted}
      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-ap-pill px-(--s-3) text-(length:--text-caption) font-medium text-accent transition-colors duration-(--t-fast) hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
    >
      {remoteMuted ? <VolumeX size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
      {remoteMuted ? "Bật tiếng" : "Tắt tiếng"}
    </button>
  );

  const tile = (t: RoomVideoTile, large = false) => (
    <VideoTile
      key={t.userId}
      tile={t}
      large={large}
      muted={t.isMe || suppressAudio ? true : remoteMuted}
      cameraOff={t.isMe ? !cameraOn : false}
      controls={t.isMe ? myControls : undefined}
    />
  );

  let body: React.ReactNode;
  if (mode === "viewer") {
    body = <div className={`grid gap-(--s-2) ${tiles.length > 2 ? "grid-cols-2" : "grid-cols-1 sm:grid-cols-2"}`}>{tiles.map((t) => tile(t))}</div>;
  } else if (tiles.length > 2) {
    // 2v2: me, teammate, then the opponents
    const ordered = [...tiles].sort((a, b) => Number(Boolean(b.isMe)) - Number(Boolean(a.isMe)) || Number(Boolean(b.isTeammate)) - Number(Boolean(a.isTeammate)));
    body = <div className="grid grid-cols-2 gap-(--s-2)">{ordered.map((t) => tile(t))}</div>;
  } else {
    body = (
      <div className="relative">
        {others[0] ? tile(others[0], true) : null}
        {me && <div className={others[0] ? "absolute right-(--s-2) top-(--s-2) w-[34%] min-w-28 max-w-48" : ""}>{tile(me)}</div>}
      </div>
    );
  }

  return (
    <section aria-label="Video phòng thi" data-testid="room-video-grid" className="space-y-(--s-2)">
      {body}
      {soundButton && <div className="flex justify-end">{soundButton}</div>}
    </section>
  );
};

export default RoomVideoGrid;
