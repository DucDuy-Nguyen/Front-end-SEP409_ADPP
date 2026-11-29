import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, CalendarClock, RefreshCw } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import type { Bracket, BracketEntrant, BracketMatch } from "../../../types";
import { formatClock, localDay } from "../../../utils/competitionTime";
import { parseApiDate } from "../../../utils/formatDate";
import ScheduleSheet from "../../../pages/organizer/shared/ScheduleSheet";
import AppToast from "../../common/AppToast";
import { bracketMatchStatus, MatchStatusBadge, slotText } from "./BracketMatchCard";
import { entrantKey, matchHas, roundLabel, sortRounds } from "./bracketUtils";

interface Props {
  competitionId: number;
  /** The viewer's own matches are lit. */
  currentUserId?: number | null;
  /** The owner: "Đặt lịch" on each row. */
  canSchedule?: boolean;
  reloadKey?: number;
}

interface Row {
  match: BracketMatch;
  round: string;
  time: number | null;
}

const surface = "rounded-ap-xl bg-elevated shadow-ap-sm";

/** Matches grouped by local day; the last group is "Chưa xếp lịch". */
const MatchScheduleList: React.FC<Props> = ({ competitionId, currentUserId = null, canSchedule = false, reloadKey = 0 }) => {
  const [bracket, setBracket] = useState<Bracket | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Row | null>(null);
  const [toast, setToast] = useState("");
  const [localReload, setLocalReload] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await competitionApi.getBracket(competitionId);
      setBracket(res?.success && res.data ? res.data : null);
    } catch (err) {
      setError((err as { message?: string })?.message || "Không tải được lịch thi đấu.");
    } finally {
      setLoading(false);
    }
  }, [competitionId]);

  useEffect(() => {
    void load();
  }, [load, reloadKey, localReload]);

  const meKey = useMemo(() => {
    if (currentUserId == null || !bracket) return null;
    const me = Number(currentUserId);
    const found = (bracket.entrants ?? []).concat(
      bracket.rounds.flatMap((r) => r.matches.flatMap((m) => [m.pro.entrant, m.con.entrant])).filter(Boolean) as BracketEntrant[]
    ).find((e) => (e.userId != null && Number(e.userId) === me) || e.members?.some((m) => m.userId != null && Number(m.userId) === me));
    return entrantKey(found);
  }, [bracket, currentUserId]);

  const groups = useMemo(() => {
    if (!bracket || bracket.isPreview) return [];
    const rows: Row[] = sortRounds(bracket.rounds).flatMap((r) =>
      r.matches
        .filter((m) => m.matchId > 0 && !["Bye", "Cancelled"].includes(String(m.status)))
        .map((m) => ({ match: m, round: roundLabel(r), time: parseApiDate(m.scheduledAt ?? null)?.getTime() ?? null }))
    );
    const byDay = new Map<string, { label: string; rows: Row[] }>();
    rows
      .filter((r) => r.time != null)
      .sort((a, b) => (a.time as number) - (b.time as number))
      .forEach((r) => {
        const day = localDay(r.match.scheduledAt)!;
        if (!byDay.has(day.key)) byDay.set(day.key, { label: day.label, rows: [] });
        byDay.get(day.key)!.rows.push(r);
      });
    const out = [...byDay.entries()].map(([key, g]) => ({ key, ...g }));
    const unscheduled = rows.filter((r) => r.time == null);
    if (unscheduled.length) out.push({ key: "none", label: "Chưa xếp lịch", rows: unscheduled });
    return out;
  }, [bracket]);

  if (loading && !bracket) {
    return (
      <div role="status" aria-label="Đang tải lịch" className="space-y-(--s-3)">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-14 animate-pulse rounded-ap-lg bg-canvas-secondary motion-reduce:animate-none" />
        ))}
      </div>
    );
  }

  if (error && !bracket) {
    return (
      <div role="alert" className={`${surface} flex flex-col items-center gap-(--s-3) px-(--s-6) py-(--s-7) text-center`}>
        <AlertCircle size={22} className="text-ap-danger" aria-hidden="true" />
        <p className="text-(length:--text-callout)">{error}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-11 cursor-pointer items-center gap-(--s-2) rounded-ap-pill bg-canvas-secondary px-(--s-5) text-(length:--text-callout) font-medium hover:text-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
        >
          <RefreshCw size={16} aria-hidden="true" /> Thử lại
        </button>
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div className={`${surface} space-y-(--s-3) px-(--s-6) py-(--s-8) text-center`}>
        <CalendarClock size={28} className="mx-auto text-label-tertiary" aria-hidden="true" />
        <p className="text-(length:--text-headline) font-semibold">Chưa có lịch thi đấu</p>
        <p className="text-(length:--text-callout) text-label-secondary">Lịch sẽ hiện khi Ban tổ chức tạo sơ đồ và xếp giờ cho các trận.</p>
      </div>
    );
  }

  return (
    <div className="space-y-(--s-6)">
      {groups.map((g) => (
        <section key={g.key} aria-labelledby={`day-${g.key}`} className="space-y-(--s-2)">
          <h3 id={`day-${g.key}`} className="px-1 text-(length:--text-callout) font-semibold text-label-secondary">
            {g.label}
          </h3>
          <ul className={`${surface} divide-y divide-separator overflow-hidden`}>
            {g.rows.map((r) => {
              const mine = matchHas(r.match, meKey);
              const done = r.match.status === "Completed";
              return (
                <li
                  key={r.match.matchId}
                  data-testid={`schedule-row-${r.match.matchId}`}
                  data-mine={mine || undefined}
                  className={`flex flex-wrap items-center gap-x-(--s-4) gap-y-(--s-2) px-(--s-5) py-(--s-3) ${
                    mine ? "bg-accent-soft/70 shadow-[inset_3px_0_0_var(--accent)]" : ""
                  }`}
                >
                  <span className="w-12 shrink-0 text-(length:--text-callout) font-semibold tabular-nums">{r.time != null ? formatClock(r.match.scheduledAt) : "—"}</span>
                  <span className="w-20 shrink-0 text-(length:--text-caption) text-label-secondary">{r.round}</span>
                  <span className="min-w-0 flex-1 text-(length:--text-callout)">
                    <span className={r.match.pro.isWinner ? "font-semibold" : ""}>{slotText(r.match.pro)}</span>
                    <span className="px-1.5 text-label-tertiary">vs</span>
                    <span className={r.match.con.isWinner ? "font-semibold" : ""}>{slotText(r.match.con)}</span>
                    {mine && <span className="ml-(--s-2) rounded-full bg-accent px-1.5 text-[11px] font-medium leading-[18px] text-accent-contrast">Bạn</span>}
                  </span>
                  <MatchStatusBadge info={bracketMatchStatus(r.match, bracket?.competitionStatus)} />
                  {canSchedule && !done && (
                    <button
                      type="button"
                      onClick={() => setEditing(r)}
                      className="min-h-9 shrink-0 cursor-pointer rounded-ap-pill bg-canvas-secondary px-(--s-4) text-(length:--text-caption) font-medium text-accent hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
                    >
                      {r.match.scheduledAt ? "Đổi lịch" : "Đặt lịch"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {editing && (
        <ScheduleSheet
          competitionId={competitionId}
          matchId={editing.match.matchId}
          label={`${editing.round} · ${slotText(editing.match.pro)} vs ${slotText(editing.match.con)}`}
          scheduledAt={editing.match.scheduledAt}
          inProgress={editing.match.status === "Ongoing" || editing.match.status === "Evaluating"}
          onSaved={(message) => {
            setEditing(null);
            setToast(message);
            setLocalReload((k) => k + 1);
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {toast && <AppToast message={toast} onClose={() => setToast("")} />}
    </div>
  );
};

export default MatchScheduleList;
