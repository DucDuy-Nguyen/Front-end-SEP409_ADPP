import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CalendarDays, Gavel, RefreshCw } from "lucide-react";
import organizerApi from "../../api/organizerApi";
import CompetitionCover from "../../components/competition/cover/CompetitionCover";
import type { OrganizerCompetitionItem } from "../../types";
import { badge, errorMessage, statusLabel, surface } from "../organizer/shared/organizerUi";
import { dateRangeLabel, judgeCompetitionPath } from "./judgeLogic";

export const COMPETITION_STATUS_TONE: Record<string, string> = {
  OpenRegistration: "bg-accent-soft text-accent",
  RegistrationClosed: "bg-ap-warning/15 text-label",
  Ongoing: "bg-ap-success/15 text-label",
  Cancelled: "bg-ap-danger/10 text-ap-danger",
};

/**
 * /judge/competitions: the competitions this account judges, as cards (cover, name, status, dates, matches waiting
 * for a grade). Read-only: no organizer action; a card opens the judge's page of that competition.
 */
const JudgeCompetitions: React.FC = () => {
  const [items, setItems] = useState<OrganizerCompetitionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await organizerApi.getMyCompetitions();
      if (!res?.success) {
        setError(res?.message || "Không tải được danh sách giải.");
        return;
      }
      setItems((Array.isArray(res.data) ? res.data : []).filter((c) => c.myRole === "Judge"));
    } catch (err) {
      setError(errorMessage(err, "Không tải được danh sách giải."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mx-auto max-w-6xl space-y-(--s-6) pt-(--s-6) pb-(--s-8)">
      <header className="space-y-1">
        <h1 className="text-(length:--text-title) font-bold leading-(--leading-tight) tracking-(--tracking-display)">Giải đấu</h1>
        <p className="text-(length:--text-callout) text-label-secondary">Các giải bạn làm giám khảo.</p>
      </header>

      {loading ? (
        <div role="status" className="flex items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary">
          <RefreshCw size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
          Đang tải...
        </div>
      ) : error ? (
        <div role="alert" className="flex flex-wrap items-center gap-(--s-3) rounded-ap-md bg-ap-danger/10 p-(--s-4) text-(length:--text-callout)">
          <AlertCircle size={18} className="shrink-0 text-ap-danger" aria-hidden="true" />
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => void load()} className="min-h-11 cursor-pointer font-medium text-accent hover:underline">
            Thử lại
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className={`${surface} flex flex-col items-center gap-(--s-3) p-(--s-8) text-center`}>
          <Gavel size={28} className="text-label-tertiary" aria-hidden="true" />
          <p className="text-label-secondary">Bạn chưa được mời chấm giải nào.</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-(--s-4) md:grid-cols-2 lg:grid-cols-3">
          {items.map((c) => {
            const awaiting = c.matchesAwaitingReview ?? 0;
            const range = dateRangeLabel(c.startDate, c.endDate);
            return (
              <li key={c.competitionId}>
                <Link
                  to={judgeCompetitionPath(c.competitionId)}
                  data-testid={`judge-competition-${c.competitionId}`}
                  className={`${surface} flex h-full flex-col gap-(--s-4) overflow-hidden p-(--s-5) transition-shadow duration-(--t-base) hover:shadow-ap-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 motion-reduce:transition-none`}
                >
                  <CompetitionCover imageUrl={c.imageUrl} title={c.title} className="-mx-(--s-5) -mt-(--s-5) aspect-video" />
                  <div className="flex flex-wrap items-center gap-(--s-2)">
                    <span data-testid="competition-status-badge" className={`${badge} ${COMPETITION_STATUS_TONE[String(c.status)] ?? "bg-canvas-secondary text-label-secondary"}`}>
                      {statusLabel(c.status)}
                    </span>
                    {awaiting > 0 && (
                      <span data-testid="awaiting-badge" className={`${badge} bg-ap-danger text-white`} aria-label={`${awaiting} trận chờ chấm`}>
                        {awaiting} chờ chấm
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-(length:--text-headline) font-semibold leading-(--leading-snug)">{c.title}</h2>
                    {range && (
                      <p className="flex items-center gap-1.5 text-(length:--text-callout) tabular-nums text-label-secondary">
                        <CalendarDays size={14} className="shrink-0" aria-hidden="true" />
                        {range}
                      </p>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default JudgeCompetitions;
