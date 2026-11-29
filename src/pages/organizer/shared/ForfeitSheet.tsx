import React, { useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import type { ForfeitSide } from "../../../types";
import DialogError from "./DialogError";
import { dangerBtn, errorMessage, secondaryBtn } from "./organizerUi";

interface Props {
  competitionId: number;
  matchId: number;
  proName: string;
  conName: string;
  onDone: (message: string) => void;
  onClose: () => void;
}

/** The judge declares one side absent; a reason is required. */
const ForfeitSheet: React.FC<Props> = ({ competitionId, matchId, proName, conName, onDone, onClose }) => {
  const [side, setSide] = useState<ForfeitSide | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = () => {
    if (!busy) onClose();
  };

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    panelRef.current?.querySelector<HTMLElement>("input")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, []);

  const submit = async () => {
    if (!side) return setError("Chọn bên bị xử thua.");
    if (!reason.trim()) return setError("Nhập lý do xử thua.");
    setBusy(true);
    setError("");
    try {
      await competitionApi.forfeitMatch(competitionId, matchId, { forfeitSide: side, reason: reason.trim() });
      onDone(`Đã xử thua ${side === "PRO" ? proName : conName}`);
    } catch (err) {
      setError(errorMessage(err, "Không xử thua được."));
      setBusy(false);
    }
  };

  const option = (value: ForfeitSide, name: string) => (
    <label
      className={`flex min-h-11 cursor-pointer items-center gap-(--s-3) rounded-ap-md border px-(--s-3) text-(length:--text-callout) transition-colors duration-(--t-fast) has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-accent/30 ${
        side === value ? "border-ap-danger bg-ap-danger/10" : "border-separator"
      }`}
    >
      <input type="radio" name="forfeit-side" value={value} checked={side === value} onChange={() => setSide(value)} className="accent-ap-danger" />
      <span className={`w-9 text-[11px] font-semibold ${value === "PRO" ? "text-accent" : "text-ap-danger"}`}>{value}</span>
      <span className="truncate">{name}</span>
    </label>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="forfeit-title"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-(--scrim) p-4 backdrop-blur-sm animate-fade-in motion-reduce:animate-none sm:items-center"
      onClick={(e) => e.target === e.currentTarget && close.current()}
    >
      <div ref={panelRef} className="w-full max-w-sm space-y-(--s-4) rounded-ap-xl bg-elevated p-(--s-6) shadow-ap-lg">
        <div className="flex items-start justify-between gap-(--s-3)">
          <h2 id="forfeit-title" className="text-(length:--text-headline) font-semibold">
            Xử thua
          </h2>
          <button
            type="button"
            aria-label="Đóng"
            onClick={() => close.current()}
            disabled={busy}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-label-secondary hover:bg-canvas-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <fieldset className="space-y-(--s-2)">
          <legend className="mb-(--s-2) text-(length:--text-callout) text-label-secondary">Bên vắng mặt (bị xử thua)</legend>
          {option("PRO", proName)}
          {option("CON", conName)}
        </fieldset>

        <div className="space-y-(--s-2)">
          <label htmlFor="forfeit-reason" className="block text-(length:--text-callout) text-label-secondary">
            Lý do (bắt buộc)
          </label>
          <textarea
            id="forfeit-reason"
            rows={3}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError("");
            }}
            className="w-full resize-none rounded-ap-md border border-transparent bg-canvas-secondary p-(--s-3) text-(length:--text-callout) outline-none focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/25"
          />
        </div>

        <DialogError message={error} />

        <div className="flex flex-col-reverse gap-(--s-2) sm:flex-row sm:justify-end">
          <button type="button" onClick={() => close.current()} disabled={busy} className={secondaryBtn}>
            Hủy
          </button>
          <button type="button" onClick={() => void submit()} disabled={busy || !side || !reason.trim()} className={dangerBtn}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            Xử thua
          </button>
        </div>
      </div>
    </div>
  );
};

export default ForfeitSheet;
