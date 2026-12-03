import React, { useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import CompetitionTopicPicker from "../../../components/competition/match/CompetitionTopicPicker";
import MatchTimingSection from "../../../components/competition/match/MatchTimingSection";
import DialogError from "./DialogError";
import { errorMessage, primaryBtn, secondaryBtn } from "./organizerUi";

interface Props {
  /** Whose topics to pick from */
  competitionId: number | string;
  /** The round of the match: its topics come first */
  roundNumber?: number | null;
  matchId: number;
  title: string;
  /** The competition's default times (seconds), shown by "Thời gian trận". */
  defaultPrepSeconds?: number | null;
  defaultTurnSeconds?: number | null;
  defaultTurnPrepSeconds?: number | null;
  onDone: (message: string) => void;
  onClose: () => void;
}

/** Pick a topic, then POST /api/competitions/matches/{matchId}/prepare-debate. Errors stay in the sheet. */
const PrepareSessionSheet: React.FC<Props> = ({ competitionId, roundNumber, matchId, title, defaultPrepSeconds, defaultTurnSeconds, defaultTurnPrepSeconds, onDone, onClose }) => {
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = () => {
    if (!busy) onClose();
  };

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    // The select is disabled while it loads: focus the first thing that can take it
    panelRef.current?.querySelector<HTMLElement>("select:not(:disabled), button:not(:disabled)")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, []);

  const submit = async () => {
    if (!choice) return;
    setBusy(true);
    setError("");
    try {
      await competitionApi.prepareDebate(matchId, { topicId: Number(choice) });
      onDone(`Đã chuẩn bị phiên cho ${title}.`);
    } catch (err) {
      setError(errorMessage(err, "Không chuẩn bị được phiên."));
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="prepare-session-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-(--scrim) p-4 backdrop-blur-sm sm:items-center"
      onClick={(e) => e.target === e.currentTarget && close.current()}
    >
      <div ref={panelRef} className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-(--s-4) overflow-y-auto rounded-ap-xl bg-elevated p-(--s-6) shadow-ap-lg">
        <div className="flex items-start justify-between gap-(--s-3)">
          <h2 id="prepare-session-title" className="text-(length:--text-headline) font-semibold">
            Chuẩn bị phiên · {title}
          </h2>
          <button
            type="button"
            aria-label="Đóng"
            onClick={() => close.current()}
            disabled={busy}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-label-secondary hover:bg-canvas-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <CompetitionTopicPicker
          id="prepare-session-topic"
          competitionId={competitionId}
          roundNumber={roundNumber}
          value={choice}
          onChange={setChoice}
          onError={setError}
          disabled={busy}
        />
        <MatchTimingSection
          competitionId={competitionId}
          matchId={matchId}
          defaultPrepSeconds={defaultPrepSeconds}
          defaultTurnSeconds={defaultTurnSeconds}
          defaultTurnPrepSeconds={defaultTurnPrepSeconds}
        />
        <DialogError message={error} />
        <div className="flex justify-end gap-(--s-2)">
          <button type="button" onClick={() => close.current()} disabled={busy} className={secondaryBtn}>
            Hủy
          </button>
          <button type="button" onClick={() => void submit()} disabled={!choice || busy} className={primaryBtn}>
            {busy && <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            Tạo phiên
          </button>
        </div>
      </div>
    </div>
  );
};

export default PrepareSessionSheet;
