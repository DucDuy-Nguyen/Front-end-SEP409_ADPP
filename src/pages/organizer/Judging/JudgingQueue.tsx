import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, ChevronLeft, RefreshCw } from "lucide-react";
import organizerApi from "../../../api/organizerApi";
import { OrganizerCompetitionItem, OrganizerMatchItem } from "../../../types";
import { badge, errorMessage, fieldClass, primaryBtn, roleLabel, secondaryBtn, statusLabel, surface } from "../shared/organizerUi";
import StartMatchSheet, { type StartMatchTarget } from "../shared/StartMatchSheet";
import ForfeitSheet from "../shared/ForfeitSheet";
import CheckInStatus from "../../../components/competition/common/CheckInStatus";
import { useMyMatchEvents } from "../../../hooks/useCompetitionStarted";
import { MatchStatusBadge } from "../../../components/competition/bracket/BracketMatchCard";
import { matchStatusInfo } from "../../../components/competition/matchStatus";
import { isBefore } from "../../../utils/competitionTime";
import AppToast from "../../../components/common/AppToast";
import { formatMatchTime, localDay } from "../../../utils/competitionTime";
import { parseApiDate } from "../../../utils/formatDate";

const WHEN = [
  { id: "today", label: "Hôm nay" },
  { id: "upcoming", label: "Sắp tới" },
  { id: "all", label: "Tất cả" },
] as const;
type When = (typeof WHEN)[number]["id"];

const MATCH_STATUSES = ["", "Scheduled", "Ready", "Ongoing", "Evaluating", "Completed"];

/** /organizer/judging: matches waiting for me to finalize. */
const JudgingQueue: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const competitionId = searchParams.get("competitionId") ?? "";
  const status = searchParams.get("status") ?? "";
  const [matches, setMatches] = useState<OrganizerMatchItem[]>([]);
  const [competitions, setCompetitions] = useState<OrganizerCompetitionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [when, setWhen] = useState<When>("all");
  const [starting, setStarting] = useState<StartMatchTarget | null>(null);
  const [forfeiting, setForfeiting] = useState<OrganizerMatchItem | null>(null);
  const [toast, setToast] = useState("");

  const setFilter = (key: "competitionId" | "status", value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  // silent: a live refresh keeps the table on screen
  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const res = await organizerApi.getMatches({
        competitionId: competitionId ? Number(competitionId) : undefined,
        status: status || undefined,
      });
      if (res?.success) setMatches(Array.isArray(res.data) ? res.data : []);
      else setError(res?.message || "Không tải được hàng chờ chấm.");
    } catch (err) {
      setError(errorMessage(err, "Không tải được hàng chờ chấm."));
    } finally {
      setLoading(false);
    }
  }, [competitionId, status]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    organizerApi
      .getMyCompetitions()
      .then((res) => setCompetitions(res?.success && Array.isArray(res.data) ? res.data : []))
      .catch(() => setCompetitions([]));
  }, []);

  // Live: check-in marks update at once; a forfeit reloads the list
  useMyMatchEvents({
    onCheckIn: (e) => {
      setMatches((prev) =>
        prev.map((m) =>
          m.matchId === e.matchId
            ? {
                ...m,
                checkIn: { ...(m.checkIn ?? { proReady: false, conReady: false }), proReady: e.proReady, conReady: e.conReady },
                canStart: e.proReady && e.conReady ? m.canStart : false,
              }
            : m
        )
      );
      // Both here: the server decides canStart
      if (e.proReady && e.conReady) void load();
    },
    onForfeited: () => void load(true),
    // A match changed state: the badge changes now, then the list is read again (winner, next match)
    onStatusChanged: (e) => {
      setMatches((prev) =>
        prev.map((m) => (m.matchId === e.matchId ? { ...m, status: e.status, evaluationStatus: e.evaluationStatus ?? m.evaluationStatus } : m))
      );
      void load(true);
    },
  });

  // Time filter is local: "today" = same local day, "upcoming" = from now on
  const shown = useMemo(() => {
    if (when === "all") return matches;
    const now = Date.now();
    const today = localDay(new Date().toISOString())?.key;
    return matches.filter((m) => {
      const t = parseApiDate(m.scheduledAt ?? null)?.getTime();
      if (t == null) return false;
      return when === "today" ? localDay(m.scheduledAt)?.key === today : t >= now;
    });
  }, [matches, when]);

  return (
    <div className="mx-auto max-w-6xl space-y-(--s-6) pb-(--s-8)">
      <section className="space-y-(--s-2) pt-(--s-4)">
        <Link to="/organizer" className="inline-flex min-h-9 items-center gap-1 text-(length:--text-callout) text-accent hover:underline">
          <ChevronLeft size={16} aria-hidden="true" /> Ban tổ chức
        </Link>
        <h1 className="text-(length:--text-hero) font-bold leading-(--leading-tight) tracking-(--tracking-display)">Hàng chờ chấm</h1>
        <p className="text-(length:--text-body) text-label-secondary">Các trận bạn được giao chấm hoặc thuộc giải bạn làm chủ.</p>
      </section>

      <div role="group" aria-label="Thời gian" className="inline-flex gap-1 rounded-ap-pill bg-canvas-secondary p-1">
        {WHEN.map((w) => (
          <button
            key={w.id}
            type="button"
            aria-pressed={when === w.id}
            onClick={() => setWhen(w.id)}
            className={`min-h-10 cursor-pointer rounded-ap-pill px-(--s-5) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
              when === w.id ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
            }`}
          >
            {w.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-(--s-3) sm:flex-row">
        <div className="flex-1 space-y-1">
          <label htmlFor="filter-competition" className="text-(length:--text-caption) text-label-secondary">
            Giải đấu
          </label>
          <select id="filter-competition" value={competitionId} onChange={(e) => setFilter("competitionId", e.target.value)} className={`${fieldClass} cursor-pointer`}>
            <option value="">Tất cả giải</option>
            {competitions.map((c) => (
              <option key={c.competitionId} value={c.competitionId}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1 sm:w-56">
          <label htmlFor="filter-status" className="text-(length:--text-caption) text-label-secondary">
            Trạng thái trận
          </label>
          <select id="filter-status" value={status} onChange={(e) => setFilter("status", e.target.value)} className={`${fieldClass} cursor-pointer`}>
            {MATCH_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s ? matchStatusInfo(s).label : "Tất cả"}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          {error}
        </div>
      )}

      <div className={`${surface} overflow-hidden`}>
        {loading ? (
          <div role="status" className="flex items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary">
            <RefreshCw size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Đang tải...
          </div>
        ) : shown.length === 0 ? (
          <p className="py-(--s-8) text-center text-label-secondary">Không có trận nào.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-(length:--text-callout)">
              <thead>
                <tr className="border-b border-separator text-(length:--text-caption) uppercase tracking-wider text-label-secondary">
                  <th className="px-(--s-4) py-(--s-3) font-medium">Giờ đấu</th>
                  <th className="px-(--s-4) py-(--s-3) font-medium">Giải / Vòng</th>
                  <th className="px-(--s-4) py-(--s-3) font-medium">Trận</th>
                  <th className="px-(--s-4) py-(--s-3) font-medium">Trạng thái</th>
                  <th className="px-(--s-4) py-(--s-3) font-medium">AI chấm</th>
                  <th className="px-(--s-4) py-(--s-3) font-medium">Giám khảo</th>
                  <th className="px-(--s-4) py-(--s-3) font-medium">
                    <span className="sr-only">Thao tác</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-separator">
                {shown.map((m) => (
                  <tr key={m.matchId}>
                    <td className="whitespace-nowrap px-(--s-4) py-(--s-3) tabular-nums">
                      {m.scheduledAt ? formatMatchTime(m.scheduledAt) : <span className="text-label-tertiary">Chưa xếp lịch</span>}
                    </td>
                    <td className="px-(--s-4) py-(--s-3)">
                      <p className="font-medium">{m.competitionTitle}</p>
                      <p className="text-(length:--text-caption) text-label-secondary">{m.roundName}</p>
                    </td>
                    <td className="px-(--s-4) py-(--s-3)">
                      <span className="text-accent">{m.proName || "?"}</span>
                      <span className="px-1 text-label-tertiary">vs</span>
                      <span className="text-ap-danger">{m.conName || "?"}</span>
                      {m.status === "Ready" && m.checkIn && (
                        <div className="mt-1" data-testid={`queue-check-in-${m.matchId}`}>
                          {!m.checkIn.proReady && !m.checkIn.conReady && m.checkIn.deadline && !isBefore(m.checkIn.deadline) ? (
                            <span role="status" className="rounded-ap-sm bg-ap-warning/15 px-(--s-2) py-0.5 text-(length:--text-caption) font-medium">
                              Cả hai bên vắng mặt – giám khảo quyết định
                            </span>
                          ) : (
                            <CheckInStatus checkIn={m.checkIn} compact />
                          )}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-(--s-4) py-(--s-3)">
                      <MatchStatusBadge
                        status={m.status}
                        evaluationStatus={m.evaluationStatus}
                        decisionType={m.decisionType}
                        context={{ bothSides: Boolean(m.proName && m.conName) }}
                      />
                    </td>
                    <td className="whitespace-nowrap px-(--s-4) py-(--s-3)">{statusLabel(m.evaluationStatus)}</td>
                    <td className="px-(--s-4) py-(--s-3)">
                      <p>{m.assignedJudgeName || "Chủ giải"}</p>
                      {m.myRole && <span className={`${badge} mt-1 bg-canvas-secondary text-label-secondary`}>{roleLabel(m.myRole)}</span>}
                    </td>
                    <td className="space-x-(--s-2) whitespace-nowrap px-(--s-4) py-(--s-3) text-right">
                      {m.status === "Ready" && m.debateSessionId && (m.debateSessionStatus == null || m.debateSessionStatus === "Waiting") && (
                        <button
                          type="button"
                          disabled={!m.canStart}
                          title={m.canStart ? undefined : "Chờ cả hai bên có mặt"}
                          aria-describedby={m.canStart ? undefined : `queue-start-note-${m.matchId}`}
                          onClick={() =>
                            setStarting({
                              debateSessionId: m.debateSessionId as number,
                              scheduledAt: m.scheduledAt,
                              proName: m.proName || "PRO",
                              conName: m.conName || "CON",
                            })
                          }
                          className={`${secondaryBtn} min-h-10`}
                        >
                          Bắt đầu
                        </button>
                      )}
                      {m.status === "Ready" && m.debateSessionId && !m.canStart && (
                        <span id={`queue-start-note-${m.matchId}`} className="text-(length:--text-caption) text-label-secondary">
                          Chờ cả hai bên có mặt
                        </span>
                      )}
                      {m.canForfeit && (
                        <button
                          type="button"
                          onClick={() => setForfeiting(m)}
                          className="min-h-10 cursor-pointer rounded-ap-pill px-(--s-3) text-(length:--text-callout) font-medium text-ap-danger hover:bg-ap-danger/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ap-danger/30"
                        >
                          Xử thua…
                        </button>
                      )}
                      {m.canFinalize && (
                        <Link to={`/organizer/competitions/${m.competitionId}/matches/${m.matchId}/review`} className={`${primaryBtn} min-h-10`}>
                          Chấm
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {forfeiting && (
        <ForfeitSheet
          competitionId={forfeiting.competitionId}
          matchId={forfeiting.matchId}
          proName={forfeiting.proName || "PRO"}
          conName={forfeiting.conName || "CON"}
          onDone={(message) => {
            setForfeiting(null);
            setToast(message);
            void load();
          }}
          onClose={() => setForfeiting(null)}
        />
      )}
      {starting && (
        <StartMatchSheet
          target={starting}
          onStarted={() => {
            setStarting(null);
            setToast("Đã bắt đầu trận");
            void load();
          }}
          onCancel={() => setStarting(null)}
        />
      )}
      {toast && <AppToast message={toast} onClose={() => setToast("")} />}
    </div>
  );
};

export default JudgingQueue;
