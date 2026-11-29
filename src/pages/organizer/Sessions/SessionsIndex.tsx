import React, { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { AlertCircle, ChevronRight, RefreshCw } from "lucide-react";
import organizerApi from "../../../api/organizerApi";
import type { OrganizerCompetitionItem } from "../../../types";
import { badge, errorMessage, roleLabel, statusLabel, surface } from "../shared/organizerUi";

/** /organizer/sessions (sidebar): pick a running competition; with only one, go straight to it. */
const SessionsIndex: React.FC = () => {
  const [items, setItems] = useState<OrganizerCompetitionItem[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    organizerApi
      .getMyCompetitions()
      .then((res) => {
        if (cancelled) return;
        if (res?.success) setItems((Array.isArray(res.data) ? res.data : []).filter((c) => c.status === "Ongoing"));
        else {
          setItems([]);
          setError(res?.message || "Không tải được danh sách giải.");
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setItems([]);
        setError(errorMessage(err, "Không tải được danh sách giải."));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (items?.length === 1 && !error) return <Navigate to={`/organizer/competitions/${items[0].competitionId}/sessions`} replace />;

  return (
    <div className="mx-auto max-w-3xl space-y-(--s-6) pb-(--s-8) pt-(--s-4)">
      <div className="space-y-(--s-2)">
        <h1 className="text-(length:--text-title) font-bold leading-(--leading-tight) tracking-(--tracking-display)">Phiên thi đấu</h1>
        <p className="text-(length:--text-body) text-label-secondary">Chọn giải đang diễn ra để theo dõi các trận.</p>
      </div>
      {error && (
        <div role="alert" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          {error}
        </div>
      )}
      {items === null ? (
        <div role="status" className={`${surface} flex items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary`}>
          <RefreshCw size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
          Đang tải...
        </div>
      ) : items.length === 0 ? (
        !error && (
          <p className={`${surface} p-(--s-6) text-center text-(length:--text-callout) text-label-secondary`}>
            Chưa có giải nào đang diễn ra.{" "}
            <Link to="/organizer/competitions" className="font-medium text-accent hover:underline">
              Xem tất cả giải
            </Link>
          </p>
        )
      ) : (
        <ul className={`${surface} divide-y divide-separator overflow-hidden`}>
          {items.map((c) => (
            <li key={c.competitionId}>
              <Link
                to={`/organizer/competitions/${c.competitionId}/sessions`}
                className="flex min-h-14 items-center justify-between gap-(--s-3) px-(--s-5) py-(--s-3) transition-colors duration-(--t-fast) hover:bg-canvas-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-accent/30"
              >
                <span className="min-w-0">
                  <span className="block truncate text-(length:--text-body) font-medium">{c.title}</span>
                  <span className="mt-0.5 flex gap-(--s-2)">
                    <span className={`${badge} bg-canvas-secondary text-label-secondary`}>{statusLabel(c.status)}</span>
                    {c.myRole && <span className={`${badge} bg-accent-soft text-accent`}>{roleLabel(c.myRole)}</span>}
                  </span>
                </span>
                <ChevronRight size={18} className="shrink-0 text-label-tertiary" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default SessionsIndex;
