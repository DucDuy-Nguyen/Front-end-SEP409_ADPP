import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ChevronDown, GitBranch, Search, Trophy, X } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import { MyCompetition, MyCompetitionScope, MyMatch } from "../../../types";
import { statusLabel } from "../../organizer/shared/organizerUi";
import CompetitionTime from "../../../components/competition/common/CompetitionTime";
import CompetitionCover from "../../../components/competition/cover/CompetitionCover";
import MyMatchCard, { forfeitText } from "../../../components/competition/common/MyMatchCard";
import { MatchStatusBadge } from "../../../components/competition/bracket/BracketMatchCard";
import { hasOfficialResult } from "../../../components/competition/matchStatus";
import { eliminatedLabel, isEliminated, lastLossText, lastLostMatch, stillPlayingFirst } from "../../../utils/myCompetitionStanding";
import { parseApiDate } from "../../../utils/formatDate";

export interface MyCompetitionsState {
  items: MyCompetition[];
  loading: boolean;
  error: string;
  reload: () => void;
}

interface Props {
  /** Active list, loaded by the page (its count is the tab badge). */
  active: MyCompetitionsState;
  onViewCompetition: (competitionId: number) => void;
  /** "Xem nhánh đấu" of a competition I am out of (default: the competition page). */
  onViewBracket?: (competitionId: number) => void;
  onBrowse: () => void;
  /** Bump to reload the history (when a competition started). */
  refreshKey?: number;
}

const surface = "rounded-ap-xl bg-elevated shadow-ap-sm";
const fieldClass =
  "h-10 w-full rounded-ap-pill border border-transparent bg-canvas-secondary px-(--s-4) text-(length:--text-callout) text-label placeholder:text-label-tertiary outline-none transition-[box-shadow,border-color] duration-(--t-fast) ease-ap focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/25";
const badge = "inline-flex items-center gap-1 rounded-full px-(--s-3) py-0.5 text-(length:--text-caption) font-medium";
const pill =
  "inline-flex min-h-10 cursor-pointer items-center gap-(--s-2) rounded-full px-(--s-4) text-(length:--text-callout) font-medium transition-colors duration-(--t-fast) focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30";

const toMs = (iso?: string | null): number | null => {
  const t = parseApiDate(iso)?.getTime();
  return t != null && Number.isFinite(t) ? t : null;
};

const latestMatchMs = (matches?: MyMatch[] | null): number | null => {
  if (!matches || matches.length === 0) return null;
  let best: number | null = null;
  for (const m of matches) {
    const t = toMs(m.completedAt) ?? toMs(m.scheduledAt);
    if (t != null && (best == null || t > best)) best = t;
  }
  return best;
};

/** Prioritize the most recent/imminent match or competition at the top. */
const sortActiveNearestFirst = (list: MyCompetition[], nowMs: number): MyCompetition[] => {
  const rank = (c: MyCompetition): [number, number] => {
    const cm = c.currentMatch;
    if (cm) {
      if (String(cm.status) === "InProgress") return [0, 0];
      const matchTs = toMs(cm.scheduledAt);
      if (matchTs != null) return [1, Math.abs(matchTs - nowMs)];
      return [1, Number.MAX_SAFE_INTEGER];
    }
    const compTs = toMs(c.startedAt) ?? toMs(c.startDate) ?? toMs(c.joinedAt);
    return [2, compTs != null ? Math.abs(compTs - nowMs) : Number.MAX_SAFE_INTEGER];
  };
  const compare = (a: MyCompetition, b: MyCompetition) => {
    const [ta, da] = rank(a);
    const [tb, db] = rank(b);
    if (ta !== tb) return ta - tb;
    if (da !== db) return da - db;
    return b.competitionId - a.competitionId;
  };
  const grouped = stillPlayingFirst(list);
  const playing = grouped.filter((c) => !isEliminated(c)).sort(compare);
  const out = grouped.filter(isEliminated).sort(compare);
  return [...playing, ...out];
};

/**
 * History: prioritize actually played/finished competitions (most recent first),
 * while future-scheduled cancelled/no-match competitions follow sorted by nearest time.
 */
const sortHistoryRecentFirst = (list: MyCompetition[], nowMs: number): MyCompetition[] => {
  const meta = (c: MyCompetition) => {
    const actualTs = latestMatchMs(c.matches) ?? toMs(c.completedAt) ?? toMs(c.endDate) ?? toMs(c.startedAt);
    const fallbackTs = toMs(c.startDate) ?? toMs(c.joinedAt);
    const ts = actualTs ?? fallbackTs;
    const isPastOrPlayed = c.matchesPlayed > 0 || actualTs != null || (ts != null && ts <= nowMs);
    return { ts, isPastOrPlayed };
  };
  return [...list].sort((a, b) => {
    const ma = meta(a);
    const mb = meta(b);
    if (ma.isPastOrPlayed !== mb.isPastOrPlayed) return ma.isPastOrPlayed ? -1 : 1;
    if (ma.ts != null && mb.ts != null && ma.ts !== mb.ts) {
      // Past/played: most recent first (desc). Future cancelled: nearest to now first (asc).
      return ma.isPastOrPlayed ? mb.ts - ma.ts : ma.ts - mb.ts;
    }
    if (ma.ts != null) return -1;
    if (mb.ts != null) return 1;
    return b.competitionId - a.competitionId;
  });
};

const sortMatchesRecentFirst = (matches: MyMatch[]): MyMatch[] =>
  [...matches].sort((a, b) => {
    const ta = toMs(a.completedAt) ?? toMs(a.scheduledAt);
    const tb = toMs(b.completedAt) ?? toMs(b.scheduledAt);
    if (ta != null && tb != null && ta !== tb) return tb - ta;
    if (a.roundNumber !== b.roundNumber) return b.roundNumber - a.roundNumber;
    return b.matchId - a.matchId;
  });

const OUTCOME: Record<string, string> = { Won: "Thắng", Lost: "Thua", Bye: "Miễn đấu", Pending: "Chưa đấu" };

const resultBadge = (c: MyCompetition): { text: string; tone: string } => {
  switch (c.result) {
    case "Pending":
      return { text: "Chờ duyệt", tone: "bg-ap-warning/15 text-label" };
    case "Active":
      return { text: "Đang thi đấu", tone: "bg-accent-soft text-accent" };
    case "Champion":
      return { text: "🏆 Vô địch", tone: "bg-ap-warning/15 text-label" };
    case "Eliminated":
      return { text: `Dừng ở vòng ${c.reachedRound}/${c.totalRounds}`, tone: "bg-canvas-secondary text-label-secondary" };
    case "Completed":
      return { text: "Đã kết thúc", tone: "bg-canvas-secondary text-label-secondary" };
    case "Rejected":
      return { text: "Bị từ chối", tone: "bg-ap-danger/10 text-ap-danger" };
    case "Cancelled":
      return { text: "Đã hủy", tone: "bg-canvas-secondary text-label-secondary" };
    case "Withdrawn":
      return { text: "Đã rút", tone: "bg-canvas-secondary text-label-secondary" };
    default:
      return { text: String(c.result), tone: "bg-canvas-secondary text-label-secondary" };
  }
};

const score = (m: MyMatch) => (m.myScore != null || m.opponentScore != null ? `${m.myScore ?? "–"}–${m.opponentScore ?? "–"}` : null);

const Skeleton: React.FC = () => (
  <ul aria-busy="true" aria-label="Đang tải" data-testid="my-competitions-skeleton" className="space-y-(--s-3)">
    {[0, 1].map((i) => (
      <li key={i} className={`${surface} space-y-(--s-3) p-(--s-5)`}>
        <div className="h-5 w-1/2 animate-pulse rounded bg-canvas-secondary motion-reduce:animate-none" />
        <div className="h-4 w-1/3 animate-pulse rounded bg-canvas-secondary motion-reduce:animate-none" />
      </li>
    ))}
  </ul>
);

/** The debate is over (being scored or decided). */
const debateDone = (status: string) => status === "Evaluating" || status === "Completed";

/** The result is published: hasResult from the server (older servers: the match is Completed). */
export const resultPublished = (m: MyMatch) => m.hasResult ?? hasOfficialResult(String(m.status));

const MatchList: React.FC<{ matches: MyMatch[]; id: string; competitionId: number }> = ({ matches, id, competitionId }) =>
  matches.length === 0 ? (
    <p id={id} className="border-t border-separator pt-(--s-3) text-(length:--text-callout) text-label-secondary">
      Chưa có trận nào.
    </p>
  ) : (
    <ul id={id} className="divide-y divide-separator border-t border-separator">
      {matches.map((m) => {
        // Win/lose and the score only once the organizer published the result
        const published = resultPublished(m);
        const forfeit = forfeitText(m);
        const s = published && !forfeit ? score(m) : null;
        const waiting = !published && debateDone(String(m.status));
        return (
          <li key={m.matchId} className="flex flex-wrap items-center justify-between gap-(--s-2) py-(--s-2) text-(length:--text-callout)" data-testid={`my-match-${m.matchId}`}>
            <span>
              {m.roundName} · <span className={m.side === "PRO" ? "text-accent" : "text-ap-danger"}>{m.side}</span> vs{" "}
              {m.opponentName ?? "Chờ đối thủ"}
              {published && (
                <>
                  {" · "}
                  <span className={m.outcome === "Won" ? "font-semibold" : ""}>{forfeit ?? OUTCOME[m.outcome] ?? m.outcome}</span>
                </>
              )}
              {s && <span className="tabular-nums"> · {s}</span>}
              {waiting && <span className="text-label-secondary"> · Đang chờ công bố kết quả</span>}
            </span>
            <span className="flex items-center gap-(--s-2)">
              <MatchStatusBadge
                status={String(m.status)}
                evaluationStatus={m.evaluationStatus}
                decisionType={m.decisionType}
                context={{ bothSides: Boolean(m.opponentName) }}
              />
              {published && m.matchId > 0 && (
                <Link
                  to={`/debater/competitions/${competitionId}/matches/${m.matchId}/result`}
                  className="inline-flex min-h-10 items-center rounded-ap-pill bg-canvas-secondary px-(--s-4) font-medium text-accent transition-colors duration-(--t-fast) hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
                >
                  Xem kết quả
                </Link>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );

/** Out of a competition that still runs: where I stopped, the last loss, and the way to the bracket. No match actions. */
const EliminatedSummary: React.FC<{ c: MyCompetition; onViewBracket: () => void }> = ({ c, onViewBracket }) => {
  const loss = lastLossText(lastLostMatch(c));
  return (
    <div data-testid={`eliminated-${c.competitionId}`} className="flex flex-wrap items-center justify-between gap-(--s-3) rounded-ap-lg bg-canvas-secondary p-(--s-4)">
      <div className="min-w-0 space-y-0.5">
        <p className="text-(length:--text-callout) font-semibold text-label">{eliminatedLabel(c)}</p>
        {loss && <p className="text-(length:--text-callout) tabular-nums text-label-secondary">Trận gần nhất: {loss}</p>}
        <p className="text-(length:--text-caption) text-label-secondary">Giải vẫn đang diễn ra — bạn có thể theo dõi các trận còn lại.</p>
      </div>
      <button type="button" onClick={onViewBracket} className={`${pill} min-h-11 bg-elevated text-label shadow-ap-sm hover:text-accent`}>
        <GitBranch size={15} aria-hidden="true" /> Xem nhánh đấu
      </button>
    </div>
  );
};

const CompetitionCard: React.FC<{ c: MyCompetition; history: boolean; onView: () => void; onViewBracket?: () => void; onChanged?: () => void }> = ({
  c,
  history,
  onView,
  onViewBracket,
  onChanged,
}) => {
  const [open, setOpen] = useState(false);
  const out = !history && isEliminated(c);
  const rb = out ? { text: "Đã dừng bước", tone: "bg-canvas-secondary text-label-secondary" } : resultBadge(c);
  const cm = out ? null : c.currentMatch;
  const listId = `my-comp-matches-${c.competitionId}`;

  return (
    <li className={`${surface} space-y-(--s-3) p-(--s-5)`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={listId}
        className="flex w-full cursor-pointer items-start justify-between gap-(--s-3) rounded-ap-md text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
      >
        <CompetitionCover imageUrl={c.imageUrl} title={c.title} size="thumb" inline className="aspect-video w-20 shrink-0 rounded-ap-md sm:w-28" />
        <span className="min-w-0 flex-1 space-y-1">
          <span className="block text-(length:--text-headline) font-semibold leading-(--leading-snug)">{c.title}</span>
          <span className="flex flex-wrap items-center gap-(--s-2) text-(length:--text-callout) text-label-secondary">
            {history ? (
              <CompetitionTime times={c} withIcon={false} />
            ) : (
              <>
                <span>
                  {c.competitionType === "TEAM" ? `Đội${c.teamName ? ` ${c.teamName}` : ""}` : "Cá nhân"}
                  {c.isCaptain ? " · Đội trưởng" : ""}
                </span>
                <span>· {statusLabel(c.competitionStatus)}</span>
                <span className="basis-full">
                  <CompetitionTime times={c} withIcon={false} />
                </span>
              </>
            )}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-(--s-2)">
          <span className={`${badge} ${rb.tone}`}>{rb.text}</span>
          <ChevronDown size={18} className={`text-label-tertiary transition-transform duration-(--t-fast) ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </span>
      </button>

      {history && (
        <p className="text-(length:--text-callout) tabular-nums text-label-secondary">
          {c.matchesPlayed} trận · {c.wins} thắng · {c.losses} thua
        </p>
      )}

      {!history && cm && <MyMatchCard match={cm} competitionId={c.competitionId} onChanged={onChanged} />}

      {out && <EliminatedSummary c={c} onViewBracket={onViewBracket ?? onView} />}

      {!history && !out && (
        <div>
          <button type="button" onClick={onView} className={`${pill} bg-canvas-secondary text-label hover:text-accent`}>
            Xem giải
          </button>
        </div>
      )}

      {open && <MatchList matches={sortMatchesRecentFirst(c.matches ?? [])} id={listId} competitionId={c.competitionId} />}
    </li>
  );
};

const MyCompetitionsPanel: React.FC<Props> = ({ active, onViewCompetition, onViewBracket, onBrowse, refreshKey = 0 }) => {
  const [scope, setScope] = useState<MyCompetitionScope>("active");
  const [keyword, setKeyword] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "INDIVIDUAL" | "TEAM">("all");
  const [resultFilter, setResultFilter] = useState<string>("all");
  const [history, setHistory] = useState<MyCompetition[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historyLoaded, setHistoryLoaded] = useState(false);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const res = await competitionApi.getMyCompetitions("history");
      if (res?.success) {
        setHistory(Array.isArray(res.data) ? res.data : []);
        setHistoryLoaded(true);
      } else setHistoryError(res?.message || "Không tải được lịch sử thi đấu.");
    } catch (err) {
      setHistoryError((err as { message?: string })?.message || "Không tải được lịch sử thi đấu.");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (scope === "history" && !historyLoaded && !historyLoading && !historyError) void loadHistory();
  }, [scope, historyLoaded, historyLoading, historyError, loadHistory]);

  // Fresh data from outside: load the history again next time (now, if it is open)
  useEffect(() => {
    if (refreshKey > 0) setHistoryLoaded(false);
  }, [refreshKey]);

  const isHistory = scope === "history";
  const rawItems = isHistory ? history : active.items;
  const hasFilter = keyword.trim().length > 0 || typeFilter !== "all" || resultFilter !== "all";

  const items = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const filtered = rawItems.filter((c) => {
      if (q) {
        const matchTitle = c.title.toLowerCase().includes(q);
        const matchTeam = (c.teamName ?? "").toLowerCase().includes(q);
        if (!matchTitle && !matchTeam) return false;
      }
      if (typeFilter !== "all" && c.competitionType !== typeFilter) return false;
      if (resultFilter !== "all") {
        if (resultFilter === "Active" && (c.result !== "Active" || isEliminated(c))) return false;
        if (resultFilter !== "Active" && String(c.result) !== resultFilter) return false;
      }
      return true;
    });
    const nowMs = Date.now();
    return isHistory ? sortHistoryRecentFirst(filtered, nowMs) : sortActiveNearestFirst(filtered, nowMs);
  }, [rawItems, keyword, typeFilter, resultFilter, isHistory]);

  const loading = isHistory ? historyLoading || (!historyLoaded && !historyError) : active.loading;
  const error = isHistory ? historyError : active.error;
  const retry = isHistory ? () => void loadHistory() : active.reload;

  const clearFilters = () => {
    setKeyword("");
    setTypeFilter("all");
    setResultFilter("all");
  };

  return (
    <div className="space-y-(--s-5)">
      <div className="flex flex-col gap-(--s-3) lg:flex-row lg:items-center lg:justify-between">
        <div role="group" aria-label="Phạm vi" className="inline-flex w-fit gap-1 rounded-ap-pill bg-canvas-secondary p-1">
          {(
            [
              ["active", "Đang tham gia"],
              ["history", "Lịch sử"],
            ] as const
          ).map(([s, label]) => (
            <button
              key={s}
              type="button"
              aria-pressed={scope === s}
              onClick={() => {
                setScope(s);
                setResultFilter("all");
              }}
              className={`min-h-10 cursor-pointer rounded-ap-pill px-(--s-5) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                scope === s ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-1 flex-col gap-(--s-2) sm:flex-row sm:items-center lg:max-w-2xl">
          <div role="search" className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-(--s-4) top-1/2 -translate-y-1/2 text-label-tertiary" aria-hidden="true" />
            <input
              type="search"
              aria-label="Tìm kiếm cuộc thi của tôi"
              placeholder="Tìm theo tên giải, tên đội..."
              className={`${fieldClass} pl-10 [&::-webkit-search-cancel-button]:hidden`}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-(--s-2)">
            <select
              aria-label="Lọc cuộc thi của tôi theo hình thức"
              className={`${fieldClass} w-auto`}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as "all" | "INDIVIDUAL" | "TEAM")}
            >
              <option value="all">Tất cả hình thức</option>
              <option value="INDIVIDUAL">Cá nhân</option>
              <option value="TEAM">Đồng đội</option>
            </select>

            <select
              aria-label="Lọc cuộc thi của tôi theo trạng thái"
              className={`${fieldClass} w-auto`}
              value={resultFilter}
              onChange={(e) => setResultFilter(e.target.value)}
            >
              {isHistory ? (
                <>
                  <option value="all">Tất cả kết quả</option>
                  <option value="Champion">Vô địch</option>
                  <option value="Completed">Đã kết thúc</option>
                  <option value="Eliminated">Dừng bước</option>
                  <option value="Cancelled">Đã hủy</option>
                  <option value="Rejected">Bị từ chối</option>
                  <option value="Withdrawn">Đã rút</option>
                </>
              ) : (
                <>
                  <option value="all">Tất cả trạng thái</option>
                  <option value="Active">Còn thi đấu</option>
                  <option value="Pending">Chờ duyệt</option>
                  <option value="Eliminated">Dừng bước</option>
                </>
              )}
            </select>

            {hasFilter && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-ap-pill px-(--s-3) text-(length:--text-caption) font-medium text-accent transition-colors hover:bg-accent-soft"
              >
                <X size={14} aria-hidden="true" />
                Xóa lọc
              </button>
            )}
          </div>
        </div>
      </div>

      {error ? (
        <div role="alert" className="flex items-center justify-between gap-(--s-3) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <span className="flex items-center gap-(--s-2)">
            <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
            {error}
          </span>
          <button type="button" onClick={retry} className="min-h-10 cursor-pointer font-medium text-accent hover:underline">
            Thử lại
          </button>
        </div>
      ) : loading ? (
        <Skeleton />
      ) : items.length === 0 ? (
        <div className={`${surface} space-y-(--s-3) px-(--s-6) py-(--s-8) text-center`}>
          <Trophy size={28} className="mx-auto text-label-tertiary" aria-hidden="true" />
          <p className="text-(length:--text-headline) font-semibold">
            {hasFilter
              ? "Không tìm thấy cuộc thi phù hợp"
              : isHistory
                ? "Chưa có lịch sử thi đấu"
                : "Bạn chưa tham gia cuộc thi nào"}
          </p>
          {hasFilter ? (
            <button type="button" onClick={clearFilters} className={`${pill} bg-canvas-secondary text-accent hover:bg-accent-soft`}>
              Xóa bộ lọc
            </button>
          ) : (
            !isHistory && (
              <button type="button" onClick={onBrowse} className={`${pill} bg-accent text-accent-contrast hover:bg-accent-hover`}>
                Xem các cuộc thi đang mở
              </button>
            )
          )}
        </div>
      ) : (
        <ul className="space-y-(--s-3)">
          {items.map((c) => (
            <CompetitionCard
              key={`${scope}-${c.competitionId}`}
              c={c}
              history={isHistory}
              onView={() => onViewCompetition(c.competitionId)}
              onViewBracket={() => (onViewBracket ?? onViewCompetition)(c.competitionId)}
              onChanged={active.reload}
            />
          ))}
        </ul>
      )}
    </div>
  );
};

export default MyCompetitionsPanel;
