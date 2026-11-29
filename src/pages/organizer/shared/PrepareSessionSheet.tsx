import React, { useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import topicApi from "../../../api/topicApi";
import type { Topic } from "../../../types";
import DialogError from "./DialogError";
import { errorMessage, fieldClass, primaryBtn, secondaryBtn } from "./organizerUi";

const topicIdOf = (t: Topic) => Number(t.topicId ?? t.id);

interface Props {
  matchId: number;
  title: string;
  onDone: (message: string) => void;
  onClose: () => void;
}

/** Pick a topic, then POST /api/competitions/matches/{matchId}/prepare-debate. Errors stay in the sheet. */
const PrepareSessionSheet: React.FC<Props> = ({ matchId, title, onDone, onClose }) => {
  const [topics, setTopics] = useState<Topic[] | null>(null);
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = () => {
    if (!busy) onClose();
  };

  useEffect(() => {
    let cancelled = false;
    topicApi
      .getAll({ pageSize: 100, isActive: true })
      .then((res) => !cancelled && setTopics(res?.success && res.data?.items ? res.data.items : []))
      .catch(() => {
        if (cancelled) return;
        setTopics([]);
        setError("Không tải được danh sách chủ đề. Đóng hộp thoại và mở lại để thử lại.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    panelRef.current?.querySelector<HTMLElement>("select")?.focus();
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
      <div ref={panelRef} className="w-full max-w-md space-y-(--s-4) rounded-ap-xl bg-elevated p-(--s-6) shadow-ap-lg">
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
        <label htmlFor="prepare-session-topic" className="block text-(length:--text-callout) text-label-secondary">
          Chủ đề cho trận
        </label>
        <select id="prepare-session-topic" value={choice} onChange={(e) => setChoice(e.target.value)} className={`${fieldClass} cursor-pointer`}>
          <option value="">{topics === null ? "Đang tải chủ đề..." : "Chọn chủ đề"}</option>
          {(topics ?? []).map((t) => (
            <option key={topicIdOf(t)} value={topicIdOf(t)}>
              {t.title}
            </option>
          ))}
        </select>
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
