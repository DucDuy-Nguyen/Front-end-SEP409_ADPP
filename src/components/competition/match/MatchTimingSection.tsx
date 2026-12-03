import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Check, Loader2, Lock, Timer } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import { useMyMatchEvents } from "../../../hooks/useCompetitionStarted";
import { MATCH_PREP_RANGE, MATCH_TURN_RANGE, type MatchTimingResponse } from "../../../types";
import { DEFAULT_TURN_PREP_SECONDS, timingSummaryText, turnPrepChoices, turnPrepOptionLabel } from "../../../utils/matchTiming";

/** BE defaults of a competition when it sends none. */
export const DEFAULT_PREP_SECONDS = 300;
export const DEFAULT_TURN_SECONDS = 180;

/** 300 → "5:00". */
export const secondsToClock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** "5:00" / "5" (minutes) / "4:30" → seconds; null when it cannot be read. */
export const clockToSeconds = (text: string): number | null => {
  const t = text.trim();
  const mmss = /^(\d{1,2}):([0-5]\d)$/.exec(t);
  if (mmss) return Number(mmss[1]) * 60 + Number(mmss[2]);
  if (/^\d{1,2}$/.test(t)) return Number(t) * 60;
  return null;
};

/** The error of one field, or "" when it is in range. */
export const timingFieldError = (text: string, range: { min: number; max: number }) => {
  const s = clockToSeconds(text);
  const span = `${secondsToClock(range.min)}–${secondsToClock(range.max)}`;
  if (s == null) return `Nhập dạng phút:giây, ví dụ ${secondsToClock(range.min * 3)}.`;
  if (s < range.min || s > range.max) return `Chọn trong khoảng ${span}.`;
  return "";
};

const statusOf = (err: unknown) => {
  const e = (err ?? {}) as { status?: number; statusCode?: number };
  return e.status ?? e.statusCode;
};

interface Props {
  competitionId: number | string;
  matchId: number;
  /** Already known (from GET match detail); otherwise read here. */
  initial?: MatchTimingResponse | null;
  /** The competition's defaults, shown while the match follows them. */
  defaultPrepSeconds?: number | null;
  defaultTurnSeconds?: number | null;
  /** The competition's preparation before each turn (seconds). */
  defaultTurnPrepSeconds?: number | null;
  className?: string;
}

/**
 * "Thời gian trận": the match's own preparation and turn time (PUT .../timing), or the competition default.
 * Locked once the topic is revealed (409).
 */
const MatchTimingSection: React.FC<Props> = ({
  competitionId,
  matchId,
  initial,
  defaultPrepSeconds,
  defaultTurnSeconds,
  defaultTurnPrepSeconds,
  className = "",
}) => {
  const uid = useId();
  const [timing, setTiming] = useState<MatchTimingResponse | null>(initial ?? null);
  const [useDefault, setUseDefault] = useState(true);
  const [prep, setPrep] = useState("");
  const [turn, setTurn] = useState("");
  // The match's own preparation before each turn ("" = the competition's)
  const [turnPrep, setTurnPrep] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  // The competition default: from the props, else what applies to a match that follows it
  const defPrep =
    defaultPrepSeconds ?? (timing && timing.prepSeconds == null ? timing.effectivePrepSeconds : null) ?? DEFAULT_PREP_SECONDS;
  const defTurn =
    defaultTurnSeconds ?? (timing && timing.turnSeconds == null ? timing.effectiveTurnSeconds : null) ?? DEFAULT_TURN_SECONDS;
  const defTurnPrep =
    defaultTurnPrepSeconds ??
    (timing && timing.turnPrepSeconds == null ? timing.effectiveTurnPrepSeconds : null) ??
    DEFAULT_TURN_PREP_SECONDS;

  /** Puts the fields back to what the server says. */
  const apply = useCallback(
    (t: MatchTimingResponse | null) => {
      setTiming(t);
      const own = t != null && (t.prepSeconds != null || t.turnSeconds != null);
      setUseDefault(!own);
      setPrep(secondsToClock(t?.prepSeconds ?? t?.effectivePrepSeconds ?? defaultPrepSeconds ?? DEFAULT_PREP_SECONDS));
      setTurn(secondsToClock(t?.turnSeconds ?? t?.effectiveTurnSeconds ?? defaultTurnSeconds ?? DEFAULT_TURN_SECONDS));
      setTurnPrep(t?.turnPrepSeconds != null ? String(t.turnPrepSeconds) : "");
      setTouched(false);
    },
    [defaultPrepSeconds, defaultTurnSeconds]
  );

  const latest = useRef(0);
  const load = useCallback(async () => {
    const n = ++latest.current;
    try {
      const res = await competitionApi.getMatchDetail(competitionId, matchId);
      if (n !== latest.current) return;
      if (res?.success && res.data?.timing) apply(res.data.timing);
    } catch {
      // keeps the defaults on screen; saving still works
    }
  }, [competitionId, matchId, apply]);

  useEffect(() => {
    if (initial) apply(initial);
    else {
      apply(null);
      void load();
    }
    // Only when the match changes: a later `initial` object must not wipe what is being typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [competitionId, matchId]);

  useMyMatchEvents({
    onTimingChanged: (e) => {
      if (Number(e.matchId) === Number(matchId) && !busy) void load();
    },
    onTopicRevealed: (e) => {
      if (Number(e.matchId) !== Number(matchId)) return;
      setTiming((t) =>
        t
          ? { ...t, locked: true, ...(e.turnPrepSeconds != null ? { effectiveTurnPrepSeconds: e.turnPrepSeconds } : {}) }
          : {
              matchId,
              prepSeconds: null,
              turnSeconds: null,
              turnPrepSeconds: null,
              effectivePrepSeconds: e.prepSeconds,
              effectiveTurnSeconds: e.turnSeconds,
              effectiveTurnPrepSeconds: e.turnPrepSeconds ?? undefined,
              locked: true,
            }
      );
    },
  });

  const locked = Boolean(timing?.locked);
  const prepError = useDefault ? "" : timingFieldError(prep, MATCH_PREP_RANGE);
  const turnError = useDefault ? "" : timingFieldError(turn, MATCH_TURN_RANGE);
  const invalid = Boolean(prepError || turnError);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (invalid || locked || busy) return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      // PUT replaces all three: always send them (null = the competition default)
      const body = {
        ...(useDefault
          ? { prepSeconds: null, turnSeconds: null }
          : { prepSeconds: clockToSeconds(prep), turnSeconds: clockToSeconds(turn) }),
        turnPrepSeconds: turnPrep === "" ? null : Number(turnPrep),
      };
      const res = await competitionApi.setMatchTiming(competitionId, matchId, body);
      if (res?.success && res.data) apply(res.data);
      setSaved(true);
    } catch (err) {
      const status = statusOf(err);
      if (status === 409) {
        setTiming((t) => (t ? { ...t, locked: true } : t));
        setError("Đã khóa vì đề đã công bố.");
        void load();
      } else if (status === 403) setError("Bạn không có quyền đổi thời gian trận này.");
      else setError((err as { message?: string })?.message || "Không lưu được thời gian trận.");
    } finally {
      setBusy(false);
    }
  };

  const field =
    "min-h-11 w-full rounded-ap-md bg-canvas-secondary px-(--s-3) font-mono text-(length:--text-body) tabular-nums text-label outline-none transition-shadow duration-(--t-fast) placeholder:text-label-tertiary focus-visible:ring-4 focus-visible:ring-accent/30 disabled:cursor-not-allowed disabled:text-label-secondary";
  const fieldRow = (
    key: "prep" | "turn",
    label: string,
    value: string,
    setValue: (v: string) => void,
    err: string,
    range: { min: number; max: number }
  ) => {
    const inputId = `${uid}-${key}`;
    const show = touched && Boolean(err);
    return (
      <div className="space-y-1">
        <label htmlFor={inputId} className="block text-(length:--text-caption) font-medium text-label-secondary">
          {label}
        </label>
        <input
          id={inputId}
          inputMode="numeric"
          autoComplete="off"
          placeholder="mm:ss"
          value={useDefault ? secondsToClock(key === "prep" ? defPrep : defTurn) : value}
          onChange={(ev) => {
            setValue(ev.target.value);
            setSaved(false);
          }}
          onBlur={() => setTouched(true)}
          disabled={useDefault || locked || busy}
          aria-invalid={show || undefined}
          aria-describedby={`${inputId}-hint`}
          className={`${field} ${show ? "ring-2 ring-ap-danger/60" : ""}`}
        />
        <p id={`${inputId}-hint`} className={`text-(length:--text-caption) ${show ? "text-ap-danger" : "text-label-tertiary"}`}>
          {show ? err : `${secondsToClock(range.min)}–${secondsToClock(range.max)}`}
        </p>
      </div>
    );
  };

  return (
    <form
      onSubmit={(e) => void save(e)}
      noValidate
      aria-labelledby={`${uid}-title`}
      data-testid="match-timing"
      className={`space-y-(--s-3) rounded-ap-lg bg-canvas-secondary/60 p-(--s-4) ${className}`}
    >
      <div className="flex items-center justify-between gap-(--s-2)">
        <h3 id={`${uid}-title`} className="inline-flex items-center gap-1.5 text-(length:--text-callout) font-semibold text-label">
          <Timer size={15} aria-hidden="true" /> Thời gian trận
        </h3>
        {locked && (
          <span className="inline-flex items-center gap-1 text-(length:--text-caption) font-medium text-label-secondary">
            <Lock size={12} aria-hidden="true" /> Đã khóa
          </span>
        )}
      </div>

      <fieldset disabled={locked || busy} className="space-y-(--s-3)">
        <label className="flex min-h-11 cursor-pointer items-center gap-(--s-3) text-(length:--text-callout) text-label has-[:disabled]:cursor-not-allowed">
          <input
            type="checkbox"
            checked={useDefault}
            onChange={(e) => {
              setUseDefault(e.target.checked);
              setSaved(false);
            }}
            className="h-5 w-5 shrink-0 cursor-pointer accent-(--accent) disabled:cursor-not-allowed"
          />
          <span>
            Theo mặc định giải
            <span className="block text-(length:--text-caption) text-label-secondary">
              Chuẩn bị {secondsToClock(defPrep)} · mỗi lượt {secondsToClock(defTurn)}
            </span>
          </span>
        </label>

        <div className="grid grid-cols-2 gap-(--s-3)">
          {fieldRow("prep", "Chuẩn bị", prep, setPrep, prepError, MATCH_PREP_RANGE)}
          {fieldRow("turn", "Mỗi lượt", turn, setTurn, turnError, MATCH_TURN_RANGE)}
        </div>

        <div className="space-y-1">
          <label htmlFor={`${uid}-turnprep`} className="block text-(length:--text-caption) font-medium text-label-secondary">
            Chuẩn bị mỗi lượt
          </label>
          <select
            id={`${uid}-turnprep`}
            value={turnPrep}
            onChange={(ev) => {
              setTurnPrep(ev.target.value);
              setSaved(false);
            }}
            disabled={locked || busy}
            aria-describedby={`${uid}-turnprep-hint`}
            className={`${field} font-sans`}
          >
            <option value="">Theo giải ({defTurnPrep} giây)</option>
            {turnPrepChoices(timing?.turnPrepSeconds ?? null).map((s) => (
              <option key={s} value={String(s)}>
                {turnPrepOptionLabel(s)}
              </option>
            ))}
          </select>
          <p id={`${uid}-turnprep-hint`} className="text-(length:--text-caption) text-label-tertiary">
            Trước mỗi lượt nói và khi sang vòng mới
          </p>
        </div>
      </fieldset>

      {timing && (
        <p data-testid="match-timing-summary" className="text-(length:--text-caption) tabular-nums text-label-secondary">
          Đang áp dụng:{" "}
          {timingSummaryText({
            prep: timing.effectivePrepSeconds ?? defPrep,
            turn: timing.effectiveTurnSeconds ?? defTurn,
            turnPrep: timing.turnPrepSeconds ?? timing.effectiveTurnPrepSeconds ?? defTurnPrep,
          })}
        </p>
      )}

      {locked ? (
        <p data-testid="timing-locked-note" className="text-(length:--text-caption) text-label-secondary">
          Đã khóa vì đề đã công bố.
        </p>
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-(--s-3)">
          {saved && (
            <span role="status" className="inline-flex items-center gap-1 text-(length:--text-caption) font-medium text-ap-success">
              <Check size={13} aria-hidden="true" /> Đã lưu
            </span>
          )}
          <button
            type="submit"
            disabled={busy || (touched && invalid)}
            className="inline-flex min-h-11 cursor-pointer items-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-5) text-(length:--text-callout) font-medium text-accent-contrast transition-[background-color,transform] duration-(--t-fast) hover:bg-accent-hover active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy && <Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            Lưu thời gian
          </button>
        </div>
      )}
      {error && !locked && (
        <p role="alert" className="text-(length:--text-caption) text-ap-danger">
          {error}
        </p>
      )}
    </form>
  );
};

export default MatchTimingSection;
