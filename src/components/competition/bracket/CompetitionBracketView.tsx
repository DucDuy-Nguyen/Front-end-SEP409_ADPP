import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, GitBranch, Info, RefreshCw, Trophy } from "lucide-react";
import { useNavigate } from "react-router-dom";
import competitionApi from "../../../api/competitionApi";
import { useMyMatchEvents } from "../../../hooks/useCompetitionStarted";
import type { Bracket, BracketEntrant, BracketMatch, BracketRound, CompetitionJudge } from "../../../types";
import { formatLocalDateTime } from "../../../utils/competitionTime";
import BracketMatchCard, { EntrantAvatar, type MatchEmphasis } from "./BracketMatchCard";
import BracketMatchSheet from "./BracketMatchSheet";
import {
  LAYOUT,
  buildConnectors,
  columnX,
  entrantKey,
  indexOf,
  leafCount,
  matchHas,
  matchTop,
  roundLabel,
  sortRounds,
  unitHeight,
} from "./bracketUtils";

export interface CompetitionBracketViewProps {
  competitionId: number;
  /** For the "draw done" banner. */
  startDate?: string;
  judges?: CompetitionJudge[];
  /** Where "Xem trận" goes; defaults to the learner's debate room / result. */
  matchLink?: (match: BracketMatch) => string | null;
  /** Organizer controls under each card (judge menu, prepare). */
  renderMatchFooter?: (match: BracketMatch, bracket: Bracket) => React.ReactNode;
  /** Room kept under every card for the footer (px). */
  footerHeight?: number;
  /** Organizer actions above the bracket (draw, start). */
  renderActions?: (bracket: Bracket, reload: () => void) => React.ReactNode;
  /** Bump to reload from outside. */
  reloadKey?: number;
  /** The signed-in learner: their seat (or their team's) stays lit, with their path. */
  currentUserId?: number | null;
  /** A Completed match opens this page (the result) instead of the sheet. */
  resultLink?: (match: BracketMatch) => string | null;
  /** A judge's view: their matches lit ("Bạn chấm"), the others faded. */
  matchEmphasis?: (match: BracketMatch) => MatchEmphasis;
  /** Opening a match: return true when handled here, so the default sheet stays closed. */
  onOpenMatch?: (match: BracketMatch) => boolean;
}

const surface = "rounded-ap-xl bg-elevated shadow-ap-sm";
export const BRACKET_POLL_MS = 30_000;

/** The same bracket with one match changed (by id). */
export const patchBracketMatch = (b: Bracket, matchId: number, change: Partial<BracketMatch>): Bracket => ({
  ...b,
  rounds: b.rounds.map((r) => ({
    ...r,
    matches: r.matches.map((m) => (m.matchId === matchId ? { ...m, ...change } : m)),
  })),
});
const HEADER_H = 56;

const learnerLink = (m: BracketMatch) => {
  if (!m.debateSessionId) return null;
  if (m.status === "Ongoing") return `/debater/debate/${m.debateSessionId}?mode=competition`;
  // Evaluating/Completed: no AI result page for competition matches (the badge says where it stands)
  return null;
};

/** Grey blocks shaped like a small tree. */
const BracketSkeleton: React.FC = () => {
  const unit = 72;
  return (
    <div role="status" aria-label="Đang tải sơ đồ" className="flex gap-(--s-7) overflow-hidden" data-testid="bracket-skeleton">
      {[4, 2, 1].map((n, ri) => (
        <div key={n} className="relative w-56 shrink-0" style={{ height: 4 * unit }}>
          {Array.from({ length: n }).map((_, i) => (
            <div
              key={i}
              className="absolute inset-x-0 h-14 animate-pulse rounded-ap-lg bg-canvas-secondary motion-reduce:animate-none"
              style={{ top: matchTop(ri, i, unit) }}
            />
          ))}
        </div>
      ))}
    </div>
  );
};

const Banner: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div role="status" className="flex items-start gap-(--s-3) rounded-ap-lg bg-canvas-secondary p-(--s-4) text-(length:--text-callout)">
    <Info size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
    <div className="space-y-1">{children}</div>
  </div>
);

const EntrantsList: React.FC<{ entrants: BracketEntrant[]; isTeam: boolean; meKey: string | null }> = ({ entrants, isTeam, meKey }) => (
  <section aria-labelledby="entrants-title" className={`${surface} p-(--s-5)`}>
    <h3 id="entrants-title" className="mb-(--s-3) text-(length:--text-headline) font-semibold">
      Người tham gia <span className="font-normal text-label-secondary">({entrants.length})</span>
    </h3>
    {entrants.length === 0 ? (
      <p className="text-(length:--text-callout) text-label-secondary">Chưa có ai được duyệt.</p>
    ) : (
      <ul className="grid grid-cols-1 gap-(--s-2) sm:grid-cols-2 lg:grid-cols-3">
        {entrants.map((e) => (
          <li
            key={entrantKey(e) ?? e.displayName}
            className={`flex items-center gap-(--s-3) rounded-ap-md p-(--s-2) ${entrantKey(e) === meKey ? "bg-accent-soft shadow-[inset_3px_0_0_var(--accent)]" : ""}`}
          >
            <EntrantAvatar entrant={e} isTeam={isTeam} size={36} />
            <div className="min-w-0">
              <p className={`flex items-center gap-(--s-2) truncate font-medium ${entrantKey(e) === meKey ? "text-accent" : ""}`}>
                <span className="truncate">{e.displayName}</span>
                {entrantKey(e) === meKey && (
                  <span className="shrink-0 rounded-full bg-accent px-1.5 text-[11px] font-medium leading-[18px] text-accent-contrast">Bạn</span>
                )}
              </p>
              {isTeam && e.members?.length > 0 && (
                <p className="truncate text-(length:--text-caption) text-label-secondary">{e.members.map((m) => m.displayName).join(" · ")}</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    )}
  </section>
);

const ChampionBlock: React.FC<{ champion?: BracketEntrant | null; isTeam: boolean; celebrate: boolean; isMe?: boolean }> = ({
  champion,
  isTeam,
  celebrate,
  isMe,
}) => (
  <div
    data-testid="bracket-champion"
    className={`flex flex-col items-center gap-(--s-2) rounded-ap-xl p-(--s-5) text-center transition-shadow duration-(--t-slow) ease-ap ${
      champion
        ? `bg-elevated shadow-ap-md ${celebrate ? "shadow-[0_0_0_6px_color-mix(in_srgb,var(--accent)_14%,transparent),0_12px_32px_color-mix(in_srgb,var(--accent)_18%,transparent)] animate-fade-in motion-reduce:animate-none" : ""}`
        : "border border-dashed border-separator opacity-60"
    }`}
  >
    <Trophy size={28} className={champion ? "text-ap-warning" : "text-label-tertiary"} aria-hidden="true" />
    {champion ? (
      <>
        <EntrantAvatar entrant={champion} isTeam={isTeam} size={44} />
        <p className="font-semibold">{champion.displayName}</p>
        <p className="text-(length:--text-caption) text-accent">{isMe ? "Bạn là nhà vô địch" : "Vô địch"}</p>
      </>
    ) : (
      <p className="text-(length:--text-callout) text-label-tertiary">Chưa có nhà vô địch</p>
    )}
  </div>
);

/** Single-elimination bracket: columns of rounds, connectors, champion at the end. */
const CompetitionBracketView: React.FC<CompetitionBracketViewProps> = ({
  competitionId,
  startDate,
  judges,
  matchLink = learnerLink,
  renderMatchFooter,
  renderActions,
  reloadKey = 0,
  currentUserId = null,
  footerHeight,
  resultLink,
  matchEmphasis,
  onOpenMatch,
}) => {
  const navigate = useNavigate();
  const [bracket, setBracket] = useState<Bracket | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const [openMatch, setOpenMatch] = useState<{ match: BracketMatch; roundName: string } | null>(null);
  const [mobileRound, setMobileRound] = useState(0);

  // silent: a live refresh keeps the tree on screen (and a failed one keeps the last tree)
  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError("");
      }
      try {
        const res = await competitionApi.getBracket(competitionId, true);
        if (res?.success && res.data) setBracket(res.data);
        else if (!silent) setError(res?.message || "Không tải được sơ đồ thi đấu.");
      } catch (err) {
        if (!silent) setError((err as { message?: string })?.message || "Không tải được sơ đồ thi đấu.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [competitionId]
  );

  useEffect(() => {
    void load();
  }, [load, reloadKey]);

  // Live: a match of this competition changed state → its badge now, then the tree again (winner, next match)
  useMyMatchEvents({
    onStatusChanged: (e) => {
      if (Number(e.competitionId) !== Number(competitionId)) return;
      setBracket((b) => (b ? patchBracketMatch(b, e.matchId, { status: e.status, ...(e.evaluationStatus != null ? { evaluationStatus: e.evaluationStatus } : {}) }) : b));
      void load(true);
    },
  });

  // Viewers who get no events (not players or staff): read the tree again every 30 s while the competition runs
  const ongoing = bracket?.competitionStatus === "Ongoing";
  useEffect(() => {
    if (!ongoing) return;
    const t = setInterval(() => void load(true), BRACKET_POLL_MS);
    return () => clearInterval(t);
  }, [ongoing, load]);

  const rounds: BracketRound[] = useMemo(() => sortRounds(bracket?.rounds ?? []), [bracket]);
  const withFooter = Boolean(renderMatchFooter) && !bracket?.isPreview;
  const unit = unitHeight(withFooter ? (footerHeight ?? true) : false);
  const connectors = useMemo(() => buildConnectors(rounds, unit), [rounds, unit]);

  // Me, or the team I am in: found among entrants and in every slot
  const meKey = useMemo(() => {
    if (currentUserId == null || !bracket) return null;
    const me = Number(currentUserId);
    const all = [
      ...(bracket.entrants ?? []),
      ...rounds.flatMap((r) => r.matches.flatMap((m) => [m.pro.entrant, m.con.entrant])),
      bracket.champion,
    ].filter(Boolean) as BracketEntrant[];
    const found = all.find(
      (e) => (e.userId != null && Number(e.userId) === me) || e.members?.some((m) => m.userId != null && Number(m.userId) === me)
    );
    return entrantKey(found);
  }, [bracket, rounds, currentUserId]);
  // A hover shows that person's path; otherwise mine stays lit
  const pathKey = hoverKey ?? meKey;

  // On small screens, open on the latest round where I play (once per load)
  const pickedRound = useRef(false);
  useEffect(() => {
    pickedRound.current = false; // a new competition picks again
  }, [competitionId]);
  useEffect(() => {
    if (pickedRound.current || !meKey || rounds.length === 0) return;
    pickedRound.current = true;
    let latest = -1;
    rounds.forEach((r, ri) => {
      if (r.matches.some((m) => matchHas(m, meKey))) latest = ri;
    });
    if (latest >= 0) setMobileRound(latest);
  }, [meKey, rounds]);

  useEffect(() => {
    if (mobileRound >= rounds.length) setMobileRound(0);
  }, [rounds.length, mobileRound]);

  if (loading && !bracket) return <BracketSkeleton />;

  if (error && !bracket) {
    return (
      <div role="alert" className={`${surface} flex flex-col items-center gap-(--s-3) px-(--s-6) py-(--s-7) text-center`}>
        <AlertCircle size={24} className="text-ap-danger" aria-hidden="true" />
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

  if (!bracket) return null;

  const isTeam = bracket.competitionType === "TEAM";
  const status = String(bracket.competitionStatus);
  const celebrate = status === "Completed" && Boolean(bracket.champion);
  const actions = renderActions?.(bracket, () => void load());
  const roundNames = rounds.map(roundLabel);

  const card = (m: BracketMatch, ri: number) => (
    <BracketMatchCard
      match={m}
      isTeam={isTeam}
      hoverKey={hoverKey}
      meKey={meKey}
      onHover={setHoverKey}
      onOpen={(match) => {
        if (onOpenMatch?.(match)) return;
        const to = match.status === "Completed" ? resultLink?.(match) : null;
        if (to) navigate(to);
        else setOpenMatch({ match, roundName: roundNames[ri] });
      }}
      footer={withFooter && m.matchId > 0 ? renderMatchFooter?.(m, bracket) : null}
      competitionStatus={bracket?.competitionStatus}
      emphasis={m.matchId > 0 ? matchEmphasis?.(m) ?? null : null}
    />
  );

  const leaves = leafCount(rounds);
  const treeHeight = Math.max(LAYOUT.cardHeight, leaves * unit - LAYOUT.rowGap);
  const treeWidth = columnX(rounds.length) + LAYOUT.colWidth;
  const finalTop = rounds.length ? matchTop(rounds.length - 1, indexOf(rounds[rounds.length - 1].matches[0] ?? ({ bracketPosition: 1 } as BracketMatch), 0), unit) : 0;

  return (
    <div className="space-y-(--s-5)">
      {/* Banners */}
      {bracket.isPreview && (
        <Banner>
          <p>
            <span className="font-medium">Sơ đồ dự kiến</span> · {bracket.entrantCount} người tham gia · Vị trí sẽ được bốc thăm khi Ban tổ chức tạo sơ đồ
          </p>
          {bracket.entrantCount < 2 && <p className="text-label-secondary">Cần ít nhất 2 người để tạo sơ đồ</p>}
        </Banner>
      )}
      {!bracket.isPreview && status === "RegistrationClosed" && rounds.length > 0 && (
        <Banner>
          <p>
            <span className="font-medium">Đã bốc thăm</span>
            {startDate ? ` · Dự kiến bắt đầu ${formatLocalDateTime(startDate)}` : ""}
          </p>
        </Banner>
      )}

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

      {actions && <div className="flex flex-wrap gap-(--s-2)">{actions}</div>}

      {meKey && rounds.length > 0 && (
        <p className="flex items-center gap-(--s-2) text-(length:--text-callout) text-label-secondary">
          <span className="h-4 w-1 rounded-full bg-accent" aria-hidden="true" />
          Vị trí và đường đi của bạn được tô sáng.
        </p>
      )}

      {rounds.length === 0 ? (
        !bracket.isPreview && (
          <div className={`${surface} space-y-(--s-3) px-(--s-6) py-(--s-8) text-center`}>
            <GitBranch size={28} className="mx-auto text-label-tertiary" aria-hidden="true" />
            <p className="text-(length:--text-headline) font-semibold">Chưa có sơ đồ thi đấu</p>
            <p className="mx-auto max-w-md text-(length:--text-callout) text-label-secondary">Sơ đồ sẽ hiện ở đây khi Ban tổ chức bốc thăm.</p>
          </div>
        )
      ) : (
        <>
          {/* Wide screens: the tree, scrolled sideways with a stop at each round */}
          <div className="hidden md:block">
            <div className="snap-x snap-mandatory overflow-x-auto scroll-smooth pb-(--s-4) motion-reduce:scroll-auto" tabIndex={0} aria-label="Sơ đồ thi đấu">
              <div className="relative flex pt-3" style={{ gap: LAYOUT.colGap, width: treeWidth + LAYOUT.colGap + LAYOUT.colWidth }}>
                <svg
                  className="pointer-events-none absolute left-0"
                  style={{ top: HEADER_H + 12 }}
                  width={treeWidth + LAYOUT.colGap}
                  height={treeHeight}
                  aria-hidden="true"
                >
                  {connectors.map((c) => {
                    const lit = matchHas(c.fromMatch, pathKey) && matchHas(c.toMatch, pathKey);
                    return (
                      <path
                        key={c.id}
                        d={c.d}
                        fill="none"
                        stroke={lit ? "var(--accent)" : "var(--separator)"}
                        strokeWidth={lit ? 2.5 : 1.5}
                        className="transition-[stroke] duration-(--t-fast)"
                      />
                    );
                  })}
                  {/* Final to the champion */}
                  <path
                    d={`M ${columnX(rounds.length - 1) + LAYOUT.colWidth} ${finalTop + LAYOUT.cardHeight / 2} H ${columnX(rounds.length)}`}
                    fill="none"
                    stroke={bracket.champion && entrantKey(bracket.champion) === pathKey ? "var(--accent)" : "var(--separator)"}
                    strokeWidth={1.5}
                  />
                </svg>

                {rounds.map((round, ri) => (
                  <section key={round.roundNumber} aria-label={roundNames[ri]} className="shrink-0 snap-start" style={{ width: LAYOUT.colWidth }}>
                    <div style={{ height: HEADER_H }} className="px-1">
                      <h3 className="text-(length:--text-callout) font-semibold">{roundNames[ri]}</h3>
                      <p className="text-(length:--text-caption) text-label-secondary">{round.matches.length} trận</p>
                    </div>
                    <div className="relative" style={{ height: treeHeight }}>
                      {round.matches.map((m, i) => (
                        <div key={`${m.matchId}-${m.bracketPosition}`} className="absolute inset-x-0" style={{ top: matchTop(ri, indexOf(m, i), unit) }}>
                          {card(m, ri)}
                        </div>
                      ))}
                    </div>
                  </section>
                ))}

                <section aria-label="Vô địch" className="shrink-0 snap-start" style={{ width: LAYOUT.colWidth }}>
                  <div style={{ height: HEADER_H }} className="px-1">
                    <h3 className="text-(length:--text-callout) font-semibold">Vô địch</h3>
                  </div>
                  <div className="relative" style={{ height: treeHeight }}>
                    <div className="absolute inset-x-0" style={{ top: Math.max(0, finalTop + LAYOUT.cardHeight / 2 - 90) }}>
                      <ChampionBlock champion={bracket.champion} isTeam={isTeam} celebrate={celebrate} isMe={!!meKey && entrantKey(bracket.champion) === meKey} />
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </div>

          {/* Small screens: one round at a time */}
          <div className="space-y-(--s-4) md:hidden">
            <div role="group" aria-label="Chọn vòng" className="flex gap-1 overflow-x-auto rounded-ap-pill bg-canvas-secondary p-1">
              {roundNames.map((name, ri) => (
                <button
                  key={name + ri}
                  type="button"
                  aria-pressed={mobileRound === ri}
                  onClick={() => setMobileRound(ri)}
                  className={`min-h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                    mobileRound === ri ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary"
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
            {rounds[mobileRound] && (
              <ul className="space-y-(--s-5) pt-(--s-2)">
                {rounds[mobileRound].matches.map((m) => (
                  <li key={`${m.matchId}-${m.bracketPosition}`}>{card(m, mobileRound)}</li>
                ))}
              </ul>
            )}
            {mobileRound === rounds.length - 1 && <ChampionBlock champion={bracket.champion} isTeam={isTeam} celebrate={celebrate} isMe={!!meKey && entrantKey(bracket.champion) === meKey} />}
          </div>
        </>
      )}

      {bracket.isPreview && <EntrantsList entrants={bracket.entrants ?? []} isTeam={isTeam} meKey={meKey} />}

      {openMatch && (
        <BracketMatchSheet
          competitionId={competitionId}
          match={openMatch.match}
          roundName={openMatch.roundName}
          isTeam={isTeam}
          judges={judges}
          matchLink={matchLink}
          competitionStatus={bracket?.competitionStatus}
          onClose={() => setOpenMatch(null)}
        />
      )}
    </div>
  );
};

export default CompetitionBracketView;
