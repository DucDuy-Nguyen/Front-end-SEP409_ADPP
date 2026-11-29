import React, { useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import organizerApi from "../../../api/organizerApi";
import { fromLocalInputValue, toLocalInputValue } from "../../../utils/competitionTime";
import DialogError from "./DialogError";
import { errorMessage, fieldClass, primaryBtn, secondaryBtn } from "./organizerUi";

interface Props {
  competitionId: number;
  matchId: number;
  /** "Tứ kết · Trận 2 · An vs Bình" */
  label: string;
  scheduledAt?: string | null;
  /** Ongoing or Evaluating: still editable, with a note. */
  inProgress?: boolean;
  onSaved: (message: string) => void;
  onClose: () => void;
}

/** Pick a local date and time; it is sent as UTC. "Xóa lịch" clears it. */
const ScheduleSheet: React.FC<Props> = ({ competitionId, matchId, label, scheduledAt, inProgress, onSaved, onClose }) => {
  const [value, setValue] = useState(() => toLocalInputValue(scheduledAt));
  const [busy, setBusy] = useState<"save" | "clear" | null>(null);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const close = useRef(onClose);
  close.current = () => {
    if (!busy) onClose();
  };

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, []);

  const save = async (clear: boolean) => {
    const iso = clear ? null : fromLocalInputValue(value);
    if (!clear && !iso) return setError("Chọn ngày và giờ đấu.");
    setBusy(clear ? "clear" : "save");
    setError("");
    try {
      await organizerApi.scheduleMatch(competitionId, matchId, iso);
      onSaved(clear ? "Đã xóa lịch trận" : "Đã đặt lịch trận");
    } catch (err) {
      setError(errorMessage(err, "Không đặt được lịch."));
      setBusy(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-title"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-(--scrim) p-4 backdrop-blur-sm animate-fade-in motion-reduce:animate-none sm:items-center"
      onClick={(e) => e.target === e.currentTarget && close.current()}
    >
      <div className="w-full max-w-sm space-y-(--s-4) rounded-ap-xl bg-elevated p-(--s-6) shadow-ap-lg">
        <div className="flex items-start justify-between gap-(--s-3)">
          <div className="space-y-1">
            <h2 id="schedule-title" className="text-(length:--text-headline) font-semibold">
              {scheduledAt ? "Đổi lịch trận" : "Đặt lịch trận"}
            </h2>
            <p className="text-(length:--text-callout) text-label-secondary">{label}</p>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={() => close.current()}
            disabled={busy !== null}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-label-secondary hover:bg-canvas-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {inProgress && <p className="rounded-ap-md bg-ap-warning/15 p-(--s-3) text-(length:--text-callout)">Trận đang diễn ra</p>}

        <div className="space-y-(--s-2)">
          <label htmlFor="schedule-input" className="block text-(length:--text-callout) text-label-secondary">
            Ngày giờ đấu (giờ của bạn)
          </label>
          <input
            ref={inputRef}
            id="schedule-input"
            type="datetime-local"
            min={toLocalInputValue(new Date().toISOString())}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError("");
            }}
            className={fieldClass}
          />
        </div>

        <DialogError message={error} />

        <div className="flex flex-col-reverse gap-(--s-2) sm:flex-row sm:items-center">
          {scheduledAt && (
            <button type="button" onClick={() => void save(true)} disabled={busy !== null} className={`${secondaryBtn} sm:mr-auto`}>
              {busy === "clear" && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              Xóa lịch
            </button>
          )}
          <button type="button" onClick={() => close.current()} disabled={busy !== null} className={`${secondaryBtn} ${scheduledAt ? "" : "sm:ml-auto"}`}>
            Hủy
          </button>
          <button type="button" onClick={() => void save(false)} disabled={busy !== null || !value} className={primaryBtn}>
            {busy === "save" && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            Lưu lịch
          </button>
        </div>
      </div>
    </div>
  );
};

export default ScheduleSheet;
