import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { AlertCircle, ChevronRight, Gavel, RefreshCw, Trophy } from "lucide-react";
import organizerApi from "../../../api/organizerApi";
import type { OrganizerCompetitionItem, OrganizerMatchItem } from "../../../types";
import { badge, errorMessage, fieldClass, primaryBtn, surface } from "../shared/organizerUi";
import { reviewPath, useFromHere } from "../shared/organizerNav";
import { DECISION_LABEL } from "../Review/reviewLogic";
import { MatchStatusBadge } from "../../../components/competition/bracket/BracketMatchCard";
import { useCompetitionUpdated, useMyMatchEvents } from "../../../hooks/useCompetitionStarted";
import { useNotificationCreated } from "../../../hooks/useNotificationCreated";
import { formatMatchTime } from "../../../utils/competitionTime";
import { parseApiDate } from "../../../utils/formatDate";
import AppToast from "../../../components/common/AppToast";
import { AuthContext } from "../../../context/AuthContext";
import { isJudgeOnly } from "../../../utils/judgeOnly";
import { isAssignedTo } from "../shared/matchAccess";

/**
 * Only the matches assigned to me: the owner never reviews or finalizes. Without assignedJudgeUserId in the answer
 * (older BE), my role on the match decides.
 */
const assignedToMe = (m: OrganizerMatchItem, userId: number | string | null | undefined) =>
  m.assignedJudgeUserId !== undefined ? isAssignedTo(m.assignedJudgeUserId, userId) : m.myRole === "Judge";

type View = "pending" | "done";

const VIEWS: { id: View; label: string }[] = [
  { id: "pending", label: "Chờ chấm" },
  { id: "done", label: "Đã chấm" },
];

const score = (n?: number | null) => (n == null ? null : Number(n).toLocaleString("vi-VN", { maximumFractionDigits: 1 }));
const timeOf = (iso?: string | null) => parseApiDate(iso ?? null)?.getTime() ?? 0;

/** Names of a match, the winner (when known) in bold with a trophy. */
const MatchNames: React.FC<{ m: OrganizerMatchItem }> = ({ m }) => {
  const name = (side: "PRO" | "CON") => {
    const won = m.winnerSide === side;
    return (
      <span className={`inline-flex items-center gap-1 ${side === "PRO" ? "text-accent" : "text-ap-danger"} ${won ? "font-semibold" : ""}`} data-winner={won || undefined}>
        {won && <Trophy size={13} className="text-ap-warning" aria-label="Thắng" />}
        {(side === "PRO" ? m.proName : m.conName) || "?"}
      </span>
    );
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1">
      {name("PRO")}
      <span className="text-label-tertiary">vs</span>
      {name("CON")}
    </span>
  );
};

/**
 * /organizer/judging ("Chấm điểm", "Trận được phân công" for a judge-only account): the matches assigned to me.
 * - Chờ chấm: debates over, waiting for the decision (AI grading, AI done, AI failed).
 * - Đã chấm: the history of decided matches: winner, scores, how it was decided; each opens its grading page.
 * Starting matches, check-in and forfeits are run from the competition ("Phiên thi đấu" tab), not here.
 */
const JudgingQueue: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const fromHere = useFromHere();
  const user = useContext(AuthContext)?.user ?? null;
  const myId = user?.userId ?? null;
  const view: View = searchParams.get("view") === "done" ? "done" : "pending";
  const competitionId = searchParams.get("competitionId") ?? "";

  const [pending, setPending] = useState<OrganizerMatchItem[] | null>(null);
  const [done, setDone] = useState<OrganizerMatchItem[] | null>(null);
  const [competitions, setCompetitions] = useState<OrganizerCompetitionItem[]>([]);
  const [error, setError] = useState("");
  // Just finalized on the grading page (it comes back here with the match id)
  const [toast, setToast] = useState(() =>
    (location.state as { finalizedMatchId?: number } | null)?.finalizedMatchId ? "Đã chốt kết quả trận" : ""
  );

  const setParam = (key: "view" | "competitionId", value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  // Both lists at once: the "Chờ chấm" count shows on its tab while the history is open
  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setPending(null);
        setDone(null);
      }
      setError("");
      const cid = competitionId ? Number(competitionId) : undefined;
      try {
        const [p, d] = await Promise.all([
          organizerApi.getMatches({ competitionId: cid, status: "Evaluating" }),
          organizerApi.getMatches({ competitionId: cid, status: "Completed" }),
        ]);
        if (!p?.success || !d?.success) setError(p?.message || d?.message || "Không tải được danh sách trận.");
        setPending(p?.success && Array.isArray(p.data) ? p.data : []);
        setDone(d?.success && Array.isArray(d.data) ? d.data : []);
      } catch (err) {
        setError(errorMessage(err, "Không tải được danh sách trận."));
        setPending((v) => v ?? []);
        setDone((v) => v ?? []);
      }
    },
    [competitionId]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    organizerApi
      .getMyCompetitions()
      .then((res) => setCompetitions(res?.success && Array.isArray(res.data) ? res.data : []))
      .catch(() => setCompetitions([]));
  }, []);

  // A debate ended (now to grade) or a match was decided (now in the history)
  useMyMatchEvents({
    onStatusChanged: (e) => {
      if (e.status === "Evaluating" || e.status === "Completed") void load(true);
      else if (e.evaluationStatus) {
        setPending((prev) => prev?.map((m) => (m.matchId === e.matchId ? { ...m, evaluationStatus: e.evaluationStatus } : m)) ?? prev);
      }
    },
    onForfeited: () => void load(true),
  });

  useCompetitionUpdated((e) => {
    if (e.kind === "judges" || e.kind === "cancelled" || e.kind === "status") {
      void load(true);
      organizerApi
        .getMyCompetitions()
        .then((res) => setCompetitions(res?.success && Array.isArray(res.data) ? res.data : []))
        .catch(() => {});
    }
  });

  // Realtime SignalR when invited as Tier-2 judge, assigned a match, or AI finishes grading
  useNotificationCreated((n) => {
    if (
      n.type === "COMPETITION_JUDGE_ADDED" ||
      n.type === "COMPETITION_MATCH_JUDGE_ASSIGNED" ||
      n.type === "COMPETITION_MATCH_AI_REVIEW_READY"
    ) {
      void load(true);
      organizerApi
        .getMyCompetitions()
        .then((res) => setCompetitions(res?.success && Array.isArray(res.data) ? res.data : []))
        .catch(() => {});
    }
  });

  // Waiting longest first; history newest first
  const pendingSorted = useMemo(
    () => (pending ?? []).filter((m) => assignedToMe(m, myId)).sort((a, b) => timeOf(a.scheduledAt) - timeOf(b.scheduledAt)),
    [pending, myId]
  );
  const doneSorted = useMemo(
    () => (done ?? []).filter((m) => assignedToMe(m, myId)).sort((a, b) => timeOf(b.completedAt) - timeOf(a.completedAt)),
    [done, myId]
  );
  const list = view === "pending" ? pendingSorted : doneSorted;
  const loading = (view === "pending" ? pending : done) === null;
  const toGrade = pendingSorted.filter((m) => m.canFinalize).length;
  const judgeOnly = isJudgeOnly(user);

  return (
    <div className="mx-auto max-w-5xl space-y-(--s-6) pb-(--s-8)">
      <section className="space-y-(--s-2) pt-(--s-4)">
        <h1 className="text-(length:--text-hero) font-bold leading-(--leading-tight) tracking-(--tracking-display)">
          {judgeOnly ? "Trận được phân công" : "Chấm điểm"}
        </h1>
        <p className="text-(length:--text-body) text-label-secondary">Các trận bạn được phân công chấm và chốt kết quả.</p>
      </section>

      <div className="flex flex-col gap-(--s-3) sm:flex-row sm:items-end sm:justify-between">
        <div role="tablist" aria-label="Danh sách" className="inline-flex gap-1 self-start rounded-ap-pill bg-canvas-secondary p-1">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={view === v.id}
              onClick={() => setParam("view", v.id === "pending" ? "" : v.id)}
              className={`inline-flex min-h-10 cursor-pointer items-center gap-(--s-2) rounded-ap-pill px-(--s-5) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                view === v.id ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
              }`}
            >
              {v.label}
              {v.id === "pending" && toGrade > 0 && (
                <span className="min-w-5 rounded-full bg-ap-danger px-1.5 text-(length:--text-caption) font-semibold leading-5 text-white" aria-label={`${toGrade} trận cần bạn chấm`}>
                  {toGrade}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="space-y-1 sm:w-72">
          <label htmlFor="filter-competition" className="text-(length:--text-caption) text-label-secondary">
            Giải đấu
          </label>
          <select id="filter-competition" value={competitionId} onChange={(e) => setParam("competitionId", e.target.value)} className={`${fieldClass} cursor-pointer`}>
            <option value="">Tất cả giải</option>
            {competitions.map((c) => (
              <option key={c.competitionId} value={c.competitionId}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-(--s-3) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <span className="flex items-center gap-(--s-2)">
            <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
            {error}
          </span>
          <button type="button" onClick={() => void load()} className="min-h-10 cursor-pointer font-medium text-accent hover:underline">
            Thử lại
          </button>
        </div>
      )}

      <section className={`${surface} overflow-hidden`} aria-live="polite">
        {loading ? (
          <div role="status" className="flex items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary">
            <RefreshCw size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Đang tải...
          </div>
        ) : list.length === 0 ? (
          <div className="flex flex-col items-center gap-(--s-2) px-(--s-6) py-(--s-8) text-center">
            <Gavel size={26} className="text-label-tertiary" aria-hidden="true" />
            <p className="text-(length:--text-headline) font-semibold">{view === "pending" ? "Không có trận nào chờ chấm" : "Chưa có trận nào đã chấm"}</p>
            {view === "pending" && <p className="text-(length:--text-callout) text-label-secondary">Trận đấu xong sẽ hiện ở đây để bạn chốt kết quả.</p>}
          </div>
        ) : (
          <ul className="divide-y divide-separator" data-testid={`judging-${view}`}>
            {list.map((m) => (
              <li key={m.matchId} data-testid={`judging-row-${m.matchId}`} className="flex flex-wrap items-center gap-x-(--s-5) gap-y-(--s-2) px-(--s-5) py-(--s-4)">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-(length:--text-body)">
                    <MatchNames m={m} />
                  </p>
                  <p className="text-(length:--text-caption) text-label-secondary">
                    {[m.competitionTitle, m.roundName, view === "done" ? (m.completedAt ? `Chốt ${formatMatchTime(m.completedAt)}` : null) : m.scheduledAt ? formatMatchTime(m.scheduledAt) : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>

                {view === "pending" ? (
                  <MatchStatusBadge status={m.status} evaluationStatus={m.evaluationStatus} decisionType={m.decisionType} />
                ) : (
                  <div className="flex items-center gap-(--s-3)">
                    {m.proScore != null && m.conScore != null && (
                      <span className="text-(length:--text-headline) font-semibold tabular-nums" aria-label={`Điểm ${score(m.proScore)} – ${score(m.conScore)}`}>
                        {score(m.proScore)}
                        <span className="px-1 text-label-tertiary">–</span>
                        {score(m.conScore)}
                      </span>
                    )}
                    {m.decisionType && (
                      <span className={`${badge} bg-canvas-secondary text-label-secondary`}>{DECISION_LABEL[m.decisionType] ?? m.decisionType}</span>
                    )}
                  </div>
                )}

                <div className="flex w-full items-center justify-between gap-(--s-3) sm:w-auto sm:justify-end">
                  <Link
                    to={`/organizer/competitions/${m.competitionId}/bracket`}
                    className="text-(length:--text-caption) font-medium text-label-secondary hover:text-accent hover:underline"
                  >
                    Mở giải
                  </Link>
                  {view === "pending" && m.canFinalize ? (
                    <Link to={reviewPath(m.competitionId, m.matchId)} state={fromHere} className={`${primaryBtn} min-h-10`}>
                      Chấm
                    </Link>
                  ) : (
                    <Link
                      to={reviewPath(m.competitionId, m.matchId)}
                      state={fromHere}
                      className="inline-flex min-h-10 items-center gap-1 rounded-ap-pill px-(--s-3) text-(length:--text-callout) font-medium text-accent transition-colors duration-(--t-fast) hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
                    >
                      Xem <ChevronRight size={15} aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {toast && <AppToast message={toast} onClose={() => setToast("")} />}
    </div>
  );
};

export default JudgingQueue;
