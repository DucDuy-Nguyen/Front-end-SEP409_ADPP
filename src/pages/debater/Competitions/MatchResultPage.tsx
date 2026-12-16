import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertCircle, ChevronDown, ChevronLeft, Clock, FileText, Lightbulb, RefreshCw, ThumbsDown, ThumbsUp, Trophy } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import type { MatchResult, MatchResultAnalysis, MatchResultRound, MatchResultSide } from "../../../types";
import { formatLocalDateTime } from "../../../utils/competitionTime";
import { criterionLabel } from "../../../utils/debateScoring";

// ── Helpers ───────────────────────────────────────────────────

export const STAGE_LABEL: Record<string, string> = { opening: "Mở đầu", rebuttal: "Phản biện", closing: "Kết luận" };
export const stageLabel = (stage?: string | null) => STAGE_LABEL[String(stage ?? "").toLowerCase()] ?? String(stage ?? "");

const TREND_LABEL: Record<string, string> = {
  improving: "Tiến bộ qua các vòng",
  declining: "Giảm dần qua các vòng",
  stable: "Ổn định qua các vòng",
};
const trendLabel = (t?: string | null) => (t ? TREND_LABEL[t.toLowerCase()] ?? t : null);

export const PUBLISH_PENDING_TEXT = "Kết quả sẽ được công bố sau khi Ban tổ chức xác nhận";

const num = (n?: number | null) => (n == null ? "–" : Number(n).toLocaleString("vi-VN", { maximumFractionDigits: 1 }));
const pct = (score: number, max: number) => (max > 0 ? Math.max(0, Math.min(100, (score / max) * 100)) : 0);

/** My side first, then PRO before CON. */
export const orderSides = (r: Pick<MatchResult, "pro" | "con">): MatchResultSide[] => {
  const sides = [r.pro, r.con].filter(Boolean) as MatchResultSide[];
  return sides.sort((a, b) => Number(b.isMe) - Number(a.isMe));
};

const isForfeit = (r: MatchResult) => String(r.decisionType ?? "").toUpperCase() === "FORFEIT" || r.scoreSource === "NONE";

const sideName = (s?: MatchResultSide | null) => s?.displayName || s?.side || "—";

// ── Styles ────────────────────────────────────────────────────

const surface = "rounded-ap-xl bg-elevated shadow-ap-sm";
const sectionTitle = "text-(length:--text-headline) font-semibold leading-(--leading-snug)";
const caption = "text-(length:--text-caption) font-medium uppercase tracking-wider text-label-secondary";
const sideTone = (side: string) => (side === "PRO" ? "text-accent" : "text-ap-danger");
const barTone = (side: string) => (side === "PRO" ? "bg-accent" : "bg-ap-danger");
const pillButton =
  "inline-flex min-h-11 cursor-pointer items-center gap-(--s-2) rounded-ap-pill bg-canvas-secondary px-(--s-5) text-(length:--text-callout) font-medium text-label transition-colors duration-(--t-fast) hover:text-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30";

const MeTag: React.FC = () => (
  <span className="rounded-full bg-accent px-2 py-0.5 text-(length:--text-caption) font-medium leading-none text-accent-contrast" data-testid="me-tag">
    Bạn
  </span>
);

const WinTag: React.FC = () => (
  <span className="inline-flex items-center gap-1 rounded-full bg-ap-warning/15 px-2 py-0.5 text-(length:--text-caption) font-medium leading-none text-label" data-testid="win-tag">
    <Trophy size={12} aria-hidden="true" /> Thắng
  </span>
);

// ── Header ────────────────────────────────────────────────────

const SideHeader: React.FC<{ s: MatchResultSide; showScore: boolean; align: "start" | "end" }> = ({ s, showScore, align }) => (
  <div
    data-testid={`side-${s.side}`}
    data-me={s.isMe || undefined}
    className={`flex min-w-0 flex-col gap-(--s-2) rounded-ap-lg p-(--s-4) ${align === "end" ? "sm:items-end sm:text-right" : ""} ${
      s.isMe ? "bg-accent-soft/60 ring-1 ring-accent/40" : "bg-canvas-secondary"
    }`}
  >
    <span className="flex flex-wrap items-center gap-(--s-2)">
      <span className={`text-(length:--text-caption) font-semibold tracking-wide ${sideTone(s.side)}`}>{s.side}</span>
      {s.isMe && <MeTag />}
      {s.isWinner && <WinTag />}
    </span>
    <span className="truncate text-(length:--text-headline) font-semibold">{sideName(s)}</span>
    {s.members?.length > 0 && (
      <span className="text-(length:--text-callout) text-label-secondary">{s.members.map((m) => m.displayName).join(" · ")}</span>
    )}
    {showScore && (
      <span className="text-[44px] font-bold leading-none tracking-(--tracking-display) tabular-nums" data-testid={`score-${s.side}`}>
        {num(s.finalScore)}
      </span>
    )}
  </div>
);

const SourceLine: React.FC<{ r: MatchResult }> = ({ r }) => {
  if (isForfeit(r)) {
    return (
      <p className="text-(length:--text-callout) font-medium" data-testid="score-source">
        Thắng do đối thủ vắng mặt
        {r.decisionReason && <span className="font-normal text-label-secondary"> · {r.decisionReason}</span>}
      </p>
    );
  }
  if (r.scoreSource === "JUDGE") {
    return (
      <div className="space-y-1" data-testid="score-source">
        <p className="text-(length:--text-callout) font-medium">Điểm do giám khảo chấm</p>
        {r.decisionReason && <p className="text-(length:--text-callout) text-label-secondary">“{r.decisionReason}”</p>}
      </div>
    );
  }
  return (
    <p className="text-(length:--text-callout) font-medium" data-testid="score-source">
      Điểm do AI chấm, BTC xác nhận
    </p>
  );
};

// ── Criteria comparison ───────────────────────────────────────

const Bar: React.FC<{ side: string; score: number; max: number; label: string }> = ({ side, score, max, label }) => (
  <div className="flex items-center gap-(--s-3)">
    <span className={`w-9 shrink-0 text-(length:--text-caption) font-semibold ${sideTone(side)}`}>{side}</span>
    <div
      className="h-2 flex-1 overflow-hidden rounded-full bg-canvas-secondary"
      role="meter"
      aria-label={`${label} – ${side}`}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={score}
    >
      <div className={`h-full rounded-full ${barTone(side)} transition-[width] duration-(--t-slow) ease-ap`} style={{ width: `${pct(score, max)}%` }} />
    </div>
    <span className="w-20 shrink-0 text-right text-(length:--text-callout) tabular-nums">
      {num(score)}
      <span className="text-label-secondary">/{num(max)}</span>
    </span>
  </div>
);

const CriteriaComparison: React.FC<{ r: MatchResult }> = ({ r }) => {
  const rows = useMemo(() => {
    const key = (c: { criterionCode?: string | null; name: string }) => c.criterionCode || c.name;
    const names = new Map<string, { name: string; weight: number }>();
    for (const c of r.criteria ?? []) names.set(key(c), { name: c.name, weight: c.weight });
    for (const s of [r.pro, r.con]) for (const t of s?.criteriaTotals ?? []) if (!names.has(key(t))) names.set(key(t), { name: t.name, weight: t.weight });
    return [...names.entries()].map(([k, v]) => ({
      key: k,
      ...v,
      pro: r.pro?.criteriaTotals?.find((t) => key(t) === k),
      con: r.con?.criteriaTotals?.find((t) => key(t) === k),
    }));
  }, [r]);
  if (rows.length === 0 || !rows.some((x) => x.pro || x.con)) return null;

  return (
    <section className={`${surface} space-y-(--s-5) p-(--s-6)`} aria-labelledby="criteria-title" data-testid="criteria-comparison">
      <h2 id="criteria-title" className={sectionTitle}>
        So sánh theo tiêu chí
      </h2>
      <ul className="space-y-(--s-5)">
        {rows.map((row) => (
          <li key={row.key} className="space-y-(--s-2)">
            <p className="flex items-baseline justify-between gap-(--s-3) text-(length:--text-callout)">
              <span className="font-medium">{row.name}</span>
              <span className="text-(length:--text-caption) text-label-secondary">Trọng số ×{num(row.weight)}</span>
            </p>
            {row.pro && <Bar side="PRO" score={row.pro.score} max={row.pro.maxScore} label={row.name} />}
            {row.con && <Bar side="CON" score={row.con.score} max={row.con.maxScore} label={row.name} />}
          </li>
        ))}
      </ul>
    </section>
  );
};

// ── Rounds ────────────────────────────────────────────────────

const NoteList: React.FC<{ title: string; items?: string[]; icon: React.ReactNode }> = ({ title, items, icon }) =>
  items && items.length > 0 ? (
    <div className="space-y-(--s-2) overflow-hidden rounded-ap-md bg-canvas-secondary p-(--s-4)">
      <p className="flex items-center gap-(--s-2) text-(length:--text-callout) font-semibold">
        {icon}
        {title}
      </p>
      <ul className="list-disc space-y-1.5 pl-5 text-(length:--text-callout) leading-(--leading-body) text-label">
        {items.map((t, i) => (
          <li key={i} className="break-words">
            {t}
          </li>
        ))}
      </ul>
    </div>
  ) : null;

const Notes: React.FC<{ strengths?: string[]; weaknesses?: string[]; suggestions?: string[] }> = ({ strengths, weaknesses, suggestions }) => (
  <div className="space-y-(--s-3)">
    <NoteList title="Điểm mạnh" items={strengths} icon={<ThumbsUp size={15} className="text-ap-success" aria-hidden="true" />} />
    <NoteList title="Điểm yếu" items={weaknesses} icon={<ThumbsDown size={15} className="text-ap-danger" aria-hidden="true" />} />
    <NoteList title="Gợi ý" items={suggestions} icon={<Lightbulb size={15} className="text-ap-warning" aria-hidden="true" />} />
  </div>
);

const CriterionRow: React.FC<{ c: MatchResultRound["criteria"][number]; side: string }> = ({ c, side }) => {
  const [open, setOpen] = useState(false);
  const has = Boolean(c.feedback);
  const head = (
    <>
      <span className="min-w-0 flex-1 truncate">{criterionLabel(c.name)}</span>
      <span className="w-24 shrink-0">
        <span className="block h-1.5 overflow-hidden rounded-full bg-canvas-secondary">
          <span className={`block h-full rounded-full ${barTone(side)}`} style={{ width: `${pct(c.score, c.maxScore)}%` }} />
        </span>
      </span>
      <span className="w-14 shrink-0 text-right tabular-nums">
        {num(c.score)}
        <span className="text-label-secondary">/{num(c.maxScore)}</span>
      </span>
      {has && (
        <ChevronDown
          size={16}
          className={`shrink-0 text-label-tertiary transition-transform duration-(--t-fast) motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      )}
    </>
  );
  return (
    <li className="py-(--s-2)">
      {has ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-h-11 w-full cursor-pointer items-center gap-(--s-3) rounded-ap-sm text-left text-(length:--text-callout) focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
        >
          {head}
        </button>
      ) : (
        <div className="flex min-h-11 items-center gap-(--s-3) text-(length:--text-callout)">{head}</div>
      )}
      {has && open && <p className="pb-(--s-2) pt-1 text-(length:--text-callout) leading-(--leading-body) text-label-secondary">{c.feedback}</p>}
    </li>
  );
};

const SideRound: React.FC<{ s: MatchResultSide; round?: MatchResultRound }> = ({ s, round }) => (
  <div className="space-y-(--s-4) rounded-ap-lg bg-canvas p-(--s-5) ring-1 ring-separator" data-testid={`round-side-${s.side}`}>
    <p className="flex flex-wrap items-center gap-(--s-2)">
      <span className={`text-(length:--text-caption) font-semibold tracking-wide ${sideTone(s.side)}`}>{s.side}</span>
      <span className="font-semibold">{sideName(s)}</span>
      {s.isMe && <MeTag />}
      {round && <span className="ml-auto text-(length:--text-callout) tabular-nums text-label-secondary">{num(round.weightedScore)} điểm</span>}
    </p>
    {!round ? (
      <p className="text-(length:--text-callout) text-label-secondary">Không có điểm vòng này.</p>
    ) : (
      <>
        <ul className="divide-y divide-separator">
          {round.criteria.map((c) => (
            <CriterionRow key={c.criterionCode || c.name} c={c} side={s.side} />
          ))}
        </ul>
        {round.consistencyNote && <p className="text-(length:--text-callout) italic text-label-secondary">{round.consistencyNote}</p>}
        <Notes strengths={round.strengths} weaknesses={round.weaknesses} suggestions={round.suggestions} />
      </>
    )}
  </div>
);

const RoundTabs: React.FC<{ r: MatchResult; sides: MatchResultSide[] }> = ({ r, sides }) => {
  const stages = useMemo(() => {
    const byNum = new Map<number, string>();
    for (const s of [r.pro, r.con]) for (const x of s?.rounds ?? []) if (!byNum.has(x.roundNumber)) byNum.set(x.roundNumber, x.stage);
    return [...byNum.entries()].sort((a, b) => a[0] - b[0]).map(([n, stage]) => ({ n, stage }));
  }, [r]);
  const [active, setActive] = useState(0);
  if (stages.length === 0) return null;
  const cur = stages[Math.min(active, stages.length - 1)];

  const onKey = (e: React.KeyboardEvent, i: number) => {
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % stages.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + stages.length) % stages.length;
    if (next >= 0) {
      e.preventDefault();
      setActive(next);
      document.getElementById(`round-tab-${stages[next].n}`)?.focus();
    }
  };

  return (
    <section className={`${surface} space-y-(--s-5) p-(--s-6)`} aria-labelledby="rounds-title">
      <div className="flex flex-wrap items-center justify-between gap-(--s-3)">
        <h2 id="rounds-title" className={sectionTitle}>
          Theo từng vòng
        </h2>
        <div role="tablist" aria-label="Vòng" className="inline-flex gap-1 rounded-ap-pill bg-canvas-secondary p-1">
          {stages.map((s, i) => (
            <button
              key={s.n}
              id={`round-tab-${s.n}`}
              type="button"
              role="tab"
              aria-selected={cur.n === s.n}
              aria-controls="round-panel"
              tabIndex={cur.n === s.n ? 0 : -1}
              onClick={() => setActive(i)}
              onKeyDown={(e) => onKey(e, i)}
              className={`min-h-10 cursor-pointer rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                cur.n === s.n ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
              }`}
            >
              {stageLabel(s.stage) || `Vòng ${s.n}`}
            </button>
          ))}
        </div>
      </div>
      <div id="round-panel" role="tabpanel" aria-labelledby={`round-tab-${cur.n}`} className="grid gap-(--s-4) lg:grid-cols-2">
        {sides.map((s) => (
          <SideRound key={s.side} s={s} round={s.rounds?.find((x) => x.roundNumber === cur.n)} />
        ))}
      </div>
    </section>
  );
};

// ── Overall analysis ──────────────────────────────────────────

const SideAnalysis: React.FC<{ s: MatchResultSide; a: MatchResultAnalysis }> = ({ s, a }) => {
  const trend = trendLabel(a.progressTrend);
  const skipped = (a.skippedStages ?? []).map(stageLabel).filter(Boolean);
  return (
    <div className="space-y-(--s-4) rounded-ap-lg bg-canvas p-(--s-5) ring-1 ring-separator" data-testid={`analysis-${s.side}`}>
      <div className="flex flex-wrap items-end justify-between gap-(--s-3)">
        <p className="flex flex-wrap items-center gap-(--s-2)">
          <span className={`text-(length:--text-caption) font-semibold tracking-wide ${sideTone(s.side)}`}>{s.side}</span>
          <span className="font-semibold">{sideName(s)}</span>
          {s.isMe && <MeTag />}
        </p>
        <p className="tabular-nums">
          <span className="text-[34px] font-bold leading-none tracking-(--tracking-display)">{num(a.overallScore)}</span>
          <span className="text-(length:--text-callout) text-label-secondary">/10</span>
        </p>
      </div>
      {(trend || skipped.length > 0) && (
        <p className="text-(length:--text-callout) text-label-secondary">
          {trend}
          {trend && skipped.length > 0 && " · "}
          {skipped.length > 0 && `Bỏ lượt: ${skipped.join(", ")}`}
        </p>
      )}
      <Notes strengths={a.strengths} weaknesses={a.weaknesses} suggestions={a.suggestions} />
    </div>
  );
};

const Analysis: React.FC<{ r: MatchResult; sides: MatchResultSide[] }> = ({ r, sides }) => {
  const withAi = sides.filter((s) => s.aiAnalysis);
  if (withAi.length === 0 && !r.aiSummary && !r.aiOverallFeedback) return null;
  const advisory = r.scoreSource === "JUDGE";
  return (
    <section className={`${surface} space-y-(--s-5) p-(--s-6)`} aria-labelledby="analysis-title" data-testid="analysis">
      <div className="flex flex-wrap items-center gap-(--s-3)">
        <h2 id="analysis-title" className={sectionTitle}>
          Phân tích tổng thể
        </h2>
        {advisory && (
          <span className="rounded-full bg-canvas-secondary px-(--s-3) py-0.5 text-(length:--text-caption) font-medium text-label-secondary" data-testid="advisory-tag">
            Phân tích của AI (tham khảo)
          </span>
        )}
      </div>
      {(r.aiSummary || r.aiOverallFeedback) && (
        <div className="max-w-[680px] space-y-(--s-2) text-(length:--text-body) leading-(--leading-body)">
          {r.aiSummary && <p>{r.aiSummary}</p>}
          {r.aiOverallFeedback && <p className="text-label-secondary">{r.aiOverallFeedback}</p>}
        </div>
      )}
      {withAi.length > 0 && (
        <div className="grid gap-(--s-4) lg:grid-cols-2">
          {withAi.map((s) => (
            <SideAnalysis key={s.side} s={s} a={s.aiAnalysis as MatchResultAnalysis} />
          ))}
        </div>
      )}
    </section>
  );
};

// ── Page ──────────────────────────────────────────────────────

type LoadState = { kind: "loading" } | { kind: "pending" } | { kind: "error"; message: string } | { kind: "ok"; data: MatchResult };

/** /debater/competitions/:id/matches/:matchId/result: the published result of one match, for players. */
const MatchResultPage: React.FC = () => {
  const { id = "", matchId = "" } = useParams<{ id: string; matchId: string }>();
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const res = await competitionApi.getMatchResult(id, matchId);
      if (res?.success && res.data) setState({ kind: "ok", data: res.data });
      else setState({ kind: "error", message: res?.message || "Không tải được kết quả trận." });
    } catch (err) {
      const e = (err ?? {}) as { status?: number; statusCode?: number; message?: string };
      if ((e.status || e.statusCode) === 409) setState({ kind: "pending" });
      else setState({ kind: "error", message: e.message || "Không tải được kết quả trận." });
    }
  }, [id, matchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const back = (
    <Link
      to={`/debater/competitions/${id}?tab=bracket`}
      className="inline-flex min-h-9 items-center gap-1 text-(length:--text-callout) text-accent hover:underline focus-visible:outline-none focus-visible:underline"
    >
      <ChevronLeft size={16} aria-hidden="true" /> Giải đấu
    </Link>
  );

  const shell = (children: React.ReactNode) => (
    <div className="mx-auto max-w-5xl space-y-(--s-6) pb-(--s-8) animate-fade-in motion-reduce:animate-none">
      <div className="pt-(--s-4)">{back}</div>
      {children}
    </div>
  );

  if (state.kind === "loading") {
    return shell(
      <div aria-busy="true" aria-label="Đang tải kết quả" className="space-y-(--s-4)">
        {[0, 1, 2].map((i) => (
          <div key={i} className={`${surface} h-40 animate-pulse motion-reduce:animate-none`} />
        ))}
      </div>
    );
  }

  if (state.kind === "pending") {
    return shell(
      <div className={`${surface} flex flex-col items-center gap-(--s-3) px-(--s-6) py-(--s-8) text-center`} data-testid="result-pending">
        <Clock size={28} className="text-label-tertiary" aria-hidden="true" />
        <p className="text-(length:--text-headline) font-semibold">{PUBLISH_PENDING_TEXT}</p>
        <button type="button" onClick={() => void load()} className={pillButton}>
          <RefreshCw size={16} aria-hidden="true" /> Tải lại
        </button>
      </div>
    );
  }

  if (state.kind === "error") {
    return shell(
      <div role="alert" className={`${surface} flex flex-col items-center gap-(--s-3) px-(--s-6) py-(--s-7) text-center`}>
        <AlertCircle size={24} className="text-ap-danger" aria-hidden="true" />
        <p className="text-(length:--text-callout)">{state.message}</p>
        <button type="button" onClick={() => void load()} className={pillButton}>
          <RefreshCw size={16} aria-hidden="true" /> Thử lại
        </button>
      </div>
    );
  }

  const r = state.data;
  const forfeit = isForfeit(r);
  const sides = orderSides(r);

  return shell(
    <>
      {/* Header: round, topic, the two sides */}
      <header className={`${surface} space-y-(--s-5) p-(--s-6)`}>
        <div className="space-y-(--s-2)">
          <p className={caption}>{r.roundName || `Vòng ${r.roundNumber}`}</p>
          <h1 className="text-(length:--text-title) font-semibold leading-(--leading-tight) tracking-(--tracking-display)">
            {r.topic?.title || "Kết quả trận đấu"}
          </h1>
          {r.completedAt && <p className="text-(length:--text-callout) text-label-secondary">Kết thúc {formatLocalDateTime(r.completedAt)}</p>}
        </div>
        <div className="grid items-center gap-(--s-3) sm:grid-cols-[1fr_auto_1fr]">
          {r.pro ? <SideHeader s={r.pro} showScore={!forfeit} align="start" /> : <div />}
          <span className="text-center text-(length:--text-callout) font-medium text-label-tertiary" aria-hidden="true">
            vs
          </span>
          {r.con ? <SideHeader s={r.con} showScore={!forfeit} align="end" /> : <div />}
        </div>
        <div className="flex flex-wrap items-end justify-between gap-(--s-3) border-t border-separator pt-(--s-4)">
          <SourceLine r={r} />
          {r.debateSessionId != null && (
            <Link
              to={`/debater/debate/${r.debateSessionId}`}
              className="inline-flex min-h-11 items-center gap-(--s-2) text-(length:--text-callout) font-medium text-accent hover:underline focus-visible:outline-none focus-visible:underline"
            >
              <FileText size={16} aria-hidden="true" /> Bản ghi trận đấu ›
            </Link>
          )}
        </div>
      </header>

      {!forfeit && (
        <>
          <CriteriaComparison r={r} />
          <RoundTabs r={r} sides={sides} />
          <Analysis r={r} sides={sides} />
        </>
      )}
    </>
  );
};

export default MatchResultPage;
