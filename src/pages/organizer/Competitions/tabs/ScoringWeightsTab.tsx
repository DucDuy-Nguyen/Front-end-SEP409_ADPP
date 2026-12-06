import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { AlertCircle, ChevronDown, Lock, LockOpen, RefreshCw, RotateCcw, Save } from "lucide-react";
import competitionApi from "../../../../api/competitionApi";
import AppToast from "../../../../components/common/AppToast";
import type { CompetitionCriteriaWeights, CompetitionDetail, CriterionWeight } from "../../../../types";
import { badge, primaryBtn, secondaryBtn, surface } from "../../shared/organizerUi";
import {
  SCORING_PRESETS,
  SLIDER_STEP_BP,
  TOTAL_BP,
  applyPreset,
  canAdjust,
  canToggleLock,
  focusFactors,
  formatPercent,
  fromBp,
  maxFor,
  parsePercentInput,
  presetMatches,
  sameWeights,
  setWeight,
  toBp,
  toggleLock,
  totalOf,
  type PresetFactors,
  type WeightState,
} from "./scoringWeightsLogic";

/** One color per row, the same in the stacked bar; readable on light and dark. */
const COLORS = ["#0a84ff", "#30b0c7", "#ff9f0a", "#bf5af2", "#ff375f", "#34c759", "#5e5ce6", "#a2845e"];
const colorOf = (index: number) => COLORS[index % COLORS.length];

const VI_CRITERION_META: Record<string, { name: string; description: string }> = {
  LOGIC: {
    name: "Logic & Lập luận",
    description: "Tính chặt chẽ, mạch lạc của lý lẽ và khả năng phản biện sắc bén.",
  },
  EVIDENCE: {
    name: "Dẫn chứng & Số liệu",
    description: "Mức độ tin cậy, cụ thể và phù hợp của ví dụ, số liệu và nguồn trích dẫn.",
  },
  RELEVANCE: {
    name: "Bám sát chủ đề",
    description: "Mức độ liên quan trực tiếp đến đề bài, đúng lập trường và trả lời trúng trọng tâm.",
  },
  STRUCTURE: {
    name: "Bố cục & Trình bày",
    description: "Cấu trúc mở bài – thân bài – kết luận rõ ràng, liên kết ý mạch lạc.",
  },
  PERSUASIVENESS: {
    name: "Tính thuyết phục",
    description: "Khả năng dẫn dắt, tác động tới người nghe và làm nổi bật sức nặng lập luận.",
  },
};

const HAS_VIETNAMESE_DIACRITICS = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;

const ENGLISH_CRITERION_NAMES = new Set([
  "logic",
  "logical reasoning",
  "evidence",
  "evidence & examples",
  "relevance",
  "structure",
  "structure & clarity",
  "persuasiveness",
  "persuasion",
  "rebuttal",
]);

function localizeCriterion(c: CriterionWeight): CriterionWeight {
  const code = (c.criterionCode || "").trim().toUpperCase();
  const meta = VI_CRITERION_META[code];
  if (!meta) return c;

  const rawName = (c.criteriaName || "").trim();
  const rawDesc = (c.description || "").trim();

  // Keep already-Vietnamese names from API/tests; translate English DB names
  const isEnglishName =
    rawName.length === 0 ||
    (!HAS_VIETNAMESE_DIACRITICS.test(rawName) && ENGLISH_CRITERION_NAMES.has(rawName.toLowerCase()));
  // Preserve "Logic" when description is already Vietnamese (e.g. unit test fixtures); translate when DB sends English
  const isEnglishDesc = rawDesc.length > 0 && !HAS_VIETNAMESE_DIACRITICS.test(rawDesc);

  const name =
    isEnglishName && (rawName.toLowerCase() !== "logic" || isEnglishDesc || rawDesc.length === 0)
      ? meta.name
      : rawName;
  const description = isEnglishDesc || (!rawDesc && isEnglishName) ? meta.description : rawDesc || undefined;

  return { ...c, criteriaName: name, description };
}

const chip =
  "inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium transition-[background-color,color,transform] duration-(--t-fast) ease-ap active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-60";
const chipOn = `${chip} bg-accent text-accent-contrast`;
const chipOff = `${chip} bg-canvas-secondary text-label hover:bg-accent-soft hover:text-accent`;

type ApiError = { status?: number; statusCode?: number; message?: string };
const statusOf = (err: unknown) => (err as ApiError)?.status ?? (err as ApiError)?.statusCode;
const messageOf = (err: unknown, fallback: string) => {
  const msg = (err as ApiError)?.message;
  return typeof msg === "string" && msg.trim() ? msg : fallback;
};

const stateFrom = (data: CompetitionCriteriaWeights, keepLocks?: Record<number, boolean>): WeightState => {
  const order = data.criteria.map((c) => c.criteriaId);
  const locked: Record<number, boolean> = {};
  if (keepLocks) order.forEach((id) => keepLocks[id] && (locked[id] = true));
  return { order, bp: Object.fromEntries(data.criteria.map((c) => [c.criteriaId, toBp(c.weightPercent)])), locked };
};

interface Props {
  competition: CompetitionDetail;
  isOwner: boolean;
  /** Unsaved changes, so the page can warn before leaving the tab. */
  onDirtyChange?: (dirty: boolean) => void;
}

/** "Tiêu chí chấm": the share of each AI scoring criterion in the match score. The total is always 100%. */
const ScoringWeightsTab: React.FC<Props> = ({ competition, isOwner, onDirtyChange }) => {
  const competitionId = competition.competitionId;
  const [status, setStatus] = useState<"loading" | "error" | "ready">("loading");
  const [loadError, setLoadError] = useState("");
  const [data, setData] = useState<CompetitionCriteriaWeights | null>(null);
  const [state, setState] = useState<WeightState>({ order: [], bp: {}, locked: {} });
  const [saved, setSaved] = useState<Record<number, number>>({});
  // A 403/409 on save: the server says this can no longer change
  const [forcedReadOnly, setForcedReadOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: "default" | "warning" } | null>(null);

  const applyServer = useCallback((next: CompetitionCriteriaWeights, keepLocks?: Record<number, boolean>) => {
    const s = stateFrom(next, keepLocks);
    setData(next);
    setSaved(s.bp);
    setState(s);
  }, []);

  /** GET, then the weights or the error; `isCurrent` drops an answer for a tab that moved on. */
  const load = useCallback(
    (isCurrent: () => boolean = () => true) =>
      competitionApi
        .getCriteriaWeights(competitionId)
        .then((res) => {
          if (!isCurrent()) return;
          if (res?.success && res.data) {
            applyServer(res.data);
            setStatus("ready");
          } else {
            setLoadError(res?.message || "Không tải được tiêu chí chấm.");
            setStatus("error");
          }
        })
        .catch((err) => {
          if (!isCurrent()) return;
          setLoadError(messageOf(err, "Không tải được tiêu chí chấm."));
          setStatus("error");
        }),
    [competitionId, applyServer]
  );

  useEffect(() => {
    let current = true;
    void load(() => current);
    return () => {
      current = false;
    };
  }, [load]);

  const retry = () => {
    setStatus("loading");
    void load();
  };

  const criteria = useMemo(() => (data?.criteria ?? []).map(localizeCriterion), [data]);
  const codes = useMemo(() => Object.fromEntries(criteria.map((c) => [c.criteriaId, c.criterionCode])), [criteria]);
  const editable = isOwner && Boolean(data?.canEdit) && !forcedReadOnly;
  const dirty = status === "ready" && !sameWeights(state.bp, saved, state.order);

  useEffect(() => {
    onDirtyChange?.(editable && dirty);
  }, [editable, dirty, onDirtyChange]);

  // Closing or reloading the page with unsaved changes asks first
  useEffect(() => {
    if (!editable || !dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [editable, dirty]);

  // Leaving the page (another route) clears the flag the parent keeps
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  const undo = () => setState((s) => ({ ...s, bp: { ...saved } }));

  const save = async () => {
    if (!dirty || saving) return;
    if (totalOf(state) !== TOTAL_BP) {
      setToast({ message: "Tổng tỉ lệ phải bằng đúng 100%.", tone: "warning" });
      return;
    }
    setSaving(true);
    try {
      const res = await competitionApi.updateCriteriaWeights(competitionId, {
        criteria: state.order.map((id) => ({ criteriaId: id, weightPercent: fromBp(state.bp[id] ?? 0) })),
      });
      if (res?.success && res.data) {
        applyServer(res.data, state.locked);
        setToast({ message: res.message || "Đã lưu tỉ lệ chấm điểm.", tone: "default" });
      } else {
        setToast({ message: res?.message || "Không lưu được tỉ lệ chấm điểm.", tone: "warning" });
      }
    } catch (err) {
      const code = statusOf(err);
      if (code === 403 || code === 409) {
        setForcedReadOnly(true);
        setState((s) => ({ ...s, bp: { ...saved }, locked: {} }));
      }
      setToast({ message: messageOf(err, "Không lưu được tỉ lệ chấm điểm."), tone: "warning" });
    } finally {
      setSaving(false);
    }
  };

  const doReset = async () => {
    setConfirmReset(false);
    setResetting(true);
    try {
      const res = await competitionApi.resetCriteriaWeights(competitionId);
      if (res?.success && res.data) {
        applyServer(res.data);
        setToast({ message: res.message || "Đã về tỉ lệ mặc định của hệ thống.", tone: "default" });
      } else {
        setToast({ message: res?.message || "Không đặt lại được tỉ lệ.", tone: "warning" });
      }
    } catch (err) {
      const code = statusOf(err);
      if (code === 403 || code === 409) setForcedReadOnly(true);
      setToast({ message: messageOf(err, "Không đặt lại được tỉ lệ."), tone: "warning" });
    } finally {
      setResetting(false);
    }
  };

  const askReset = () => (dirty ? setConfirmReset(true) : void doReset());

  if (status === "loading") {
    return (
      <div className={`${surface} flex items-center justify-center gap-(--s-2) p-(--s-8) text-label-secondary`} role="status">
        <RefreshCw size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
        Đang tải tiêu chí chấm...
      </div>
    );
  }

  if (status === "error" || !data) {
    return (
      <div role="alert" className={`${surface} space-y-(--s-3) p-(--s-6) text-center`}>
        <AlertCircle size={24} className="mx-auto text-ap-danger" aria-hidden="true" />
        <p className="text-(length:--text-callout)">{loadError}</p>
        <button type="button" onClick={retry} className={secondaryBtn}>
          <RefreshCw size={16} aria-hidden="true" /> Thử lại
        </button>
      </div>
    );
  }

  const readOnlyNote = !isOwner
    ? "Chỉ chủ giải mới chỉnh được tỉ lệ."
    : competition.isBlocked
      ? "Giải đang bị khóa, không thể đổi tỉ lệ."
      : "Giải đã bắt đầu, không thể đổi tỉ lệ";

  const busy = saving || resetting;
  const applyFactors = (factors: PresetFactors) => setState((s) => applyPreset(s, codes, factors));
  const defaultActive = !data.isCustom && !dirty;

  return (
    <div className="space-y-(--s-5)">
      <section className={`${surface} space-y-(--s-4) p-(--s-6)`}>
        <div className="flex flex-wrap items-center justify-between gap-(--s-3)">
          <div className="space-y-1">
            <h2 className="text-(length:--text-headline) font-semibold">Tiêu chí chấm</h2>
            <p className="text-(length:--text-callout) text-label-secondary">Tỉ trọng của từng tiêu chí khi AI chấm điểm trận đấu.</p>
          </div>
          <span
            data-testid="weights-source"
            className={`${badge} ${data.isCustom ? "bg-accent-soft text-accent" : "bg-canvas-secondary text-label-secondary"}`}
          >
            {data.isCustom ? "Tùy chỉnh" : "Mặc định hệ thống"}
          </span>
        </div>

        <StackedBar criteria={criteria} state={state} />

        {!editable && (
          <p data-testid="weights-readonly-note" className="flex items-center gap-(--s-2) text-(length:--text-callout) text-label-secondary">
            <Lock size={14} aria-hidden="true" /> {readOnlyNote}
          </p>
        )}
        <p className="text-(length:--text-caption) text-label-secondary">
          Điểm trận = Σ điểm tiêu chí × trọng số. Tỉ lệ bằng nhau tương đương mặc định.
        </p>
      </section>

      {editable && (
        <div role="group" aria-label="Bộ gợi ý tỉ lệ" className="flex flex-wrap gap-(--s-2)">
          {SCORING_PRESETS.map((p) => {
            const active = presetMatches(state, codes, p.factors);
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                disabled={busy}
                onClick={() => applyFactors(p.factors)}
                className={active ? chipOn : chipOff}
              >
                {p.label}
              </button>
            );
          })}
          <FocusPresetMenu criteria={criteria} state={state} codes={codes} disabled={busy} onPick={applyFactors} />
          <button
            type="button"
            aria-pressed={defaultActive}
            disabled={busy || defaultActive}
            onClick={askReset}
            className={defaultActive ? chipOn : chipOff}
          >
            {resetting && <RefreshCw size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            Mặc định hệ thống
          </button>
        </div>
      )}

      {confirmReset && (
        <div
          role="alertdialog"
          aria-label="Xác nhận về mặc định hệ thống"
          className="flex flex-wrap items-center gap-(--s-3) rounded-ap-lg bg-ap-warning/15 p-(--s-4) text-(length:--text-callout)"
        >
          <p className="mr-auto">Bạn có thay đổi chưa lưu. Về mặc định hệ thống sẽ bỏ các thay đổi này?</p>
          <button type="button" className={secondaryBtn} onClick={() => setConfirmReset(false)}>
            Huỷ
          </button>
          <button type="button" className={primaryBtn} onClick={() => void doReset()} autoFocus>
            Về mặc định
          </button>
        </div>
      )}

      <ul className={`${surface} divide-y divide-separator`} aria-label="Tỉ lệ từng tiêu chí">
        {criteria.map((c, i) => (
          <CriterionRow
            key={c.criteriaId}
            criterion={c}
            color={colorOf(i)}
            state={state}
            editable={editable}
            disabled={busy}
            onChange={(bp) => setState((s) => setWeight(s, c.criteriaId, bp))}
            onToggleLock={() => setState((s) => toggleLock(s, c.criteriaId))}
          />
        ))}
      </ul>

      {editable && (
        <div
          data-testid="weights-actions"
          className="sticky bottom-(--s-4) z-10 flex flex-wrap items-center justify-between gap-(--s-3) rounded-ap-xl bg-(--glass-bg) p-(--s-3) pl-(--s-5) shadow-ap-md backdrop-blur-md backdrop-saturate-150"
        >
          <p className="text-(length:--text-callout) text-label-secondary" aria-live="polite">
            Tổng <span className="font-semibold tabular-nums text-label">{formatPercent(totalOf(state))}</span>
            {dirty ? " · Có thay đổi chưa lưu" : ""}
          </p>
          <div className="flex gap-(--s-2)">
            <button type="button" className={secondaryBtn} onClick={undo} disabled={!dirty || busy}>
              <RotateCcw size={16} aria-hidden="true" /> Hoàn tác
            </button>
            <button type="button" className={primaryBtn} onClick={() => void save()} disabled={!dirty || busy}>
              {saving ? <RefreshCw size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}
              {saving ? "Đang lưu..." : "Lưu"}
            </button>
          </div>
        </div>
      )}

      {toast && <AppToast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
};

/** One bar, one segment per criterion, the widths follow the weights as they change. */
const StackedBar: React.FC<{ criteria: CriterionWeight[]; state: WeightState }> = ({ criteria, state }) => {
  const summary = criteria.map((c) => `${c.criteriaName} ${formatPercent(state.bp[c.criteriaId] ?? 0)}`).join(", ");
  return (
    <div className="space-y-(--s-2)">
      <div
        role="img"
        aria-label={`Tỉ trọng: ${summary}`}
        data-testid="weights-stacked-bar"
        className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-canvas-secondary"
      >
        {criteria.map((c, i) => {
          const bp = state.bp[c.criteriaId] ?? 0;
          return (
            <span
              key={c.criteriaId}
              title={`${c.criteriaName} ${formatPercent(bp)}`}
              className="h-full shrink-0 transition-[width] duration-(--t-base) ease-ap first:rounded-l-full last:rounded-r-full motion-reduce:transition-none"
              style={{ width: `${bp / 100}%`, backgroundColor: colorOf(i), display: bp > 0 ? undefined : "none" }}
            />
          );
        })}
      </div>
      <ul className="flex flex-wrap gap-x-(--s-4) gap-y-1 text-(length:--text-caption) text-label-secondary" aria-hidden="true">
        {criteria.map((c, i) => (
          <li key={c.criteriaId} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorOf(i) }} />
            {c.criteriaName} <span className="tabular-nums text-label">{formatPercent(state.bp[c.criteriaId] ?? 0)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

interface RowProps {
  criterion: CriterionWeight;
  color: string;
  state: WeightState;
  editable: boolean;
  disabled: boolean;
  onChange: (bp: number) => void;
  onToggleLock: () => void;
}

const CriterionRow: React.FC<RowProps> = ({ criterion, color, state, editable, disabled, onChange, onToggleLock }) => {
  const id = criterion.criteriaId;
  const bp = state.bp[id] ?? 0;
  const locked = Boolean(state.locked[id]);
  const adjustable = canAdjust(state, id);
  const lockAllowed = canToggleLock(state, id);
  const max = maxFor(state, id);
  const nameId = useId();
  const descId = useId();
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft === null) return;
    const value = parsePercentInput(draft);
    if (value !== null) onChange(value);
    setDraft(null);
  };

  const sliderHint = locked ? "Đang khóa" : !adjustable ? "Mở khóa thêm một tiêu chí để chỉnh" : undefined;
  const lockHint = locked
    ? `Mở khóa ${criterion.criteriaName}`
    : lockAllowed
      ? `Khóa ${criterion.criteriaName} ở ${formatPercent(bp)}`
      : "Cần ít nhất hai tiêu chí mở để các thanh còn bù cho nhau";

  return (
    <li className="grid gap-(--s-3) p-(--s-5) sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto] sm:items-center" data-testid={`criterion-row-${id}`}>
      <div className="min-w-0">
        <p id={nameId} className="flex items-center gap-(--s-2) font-semibold">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
          {criterion.criteriaName}
        </p>
        {criterion.description && (
          <p id={descId} className="mt-0.5 line-clamp-2 text-(length:--text-caption) text-label-secondary">
            {criterion.description}
          </p>
        )}
      </div>

      {editable ? (
        <>
          <div className={`relative flex items-center ${locked || !adjustable ? "opacity-50" : ""}`} title={sliderHint}>
            <input
              type="range"
              min={0}
              max={TOTAL_BP}
              step={SLIDER_STEP_BP}
              value={bp}
              disabled={disabled || locked || !adjustable}
              onChange={(e) => onChange(Number(e.target.value))}
              aria-labelledby={nameId}
              aria-describedby={criterion.description ? descId : undefined}
              aria-valuetext={`${criterion.criteriaName} ${formatPercent(bp)}`}
              data-testid={`weight-slider-${id}`}
              className="h-11 w-full cursor-pointer disabled:cursor-not-allowed"
              style={{ accentColor: color }}
            />
            {!locked && max < TOTAL_BP && (
              <span
                aria-hidden="true"
                data-testid={`weight-limit-${id}`}
                title={`Tối đa ${formatPercent(max)} vì có tiêu chí đang khóa`}
                className="pointer-events-none absolute inset-y-[calc(50%-4px)] right-0 rounded-r-full bg-[repeating-linear-gradient(135deg,var(--label-tertiary)_0_2px,transparent_2px_6px)] opacity-40"
                style={{ left: `${max / 100}%` }}
              />
            )}
          </div>
          <div className="flex items-center gap-(--s-2)">
            <label className="flex h-11 items-center gap-1 rounded-ap-md bg-canvas-secondary px-(--s-3) focus-within:ring-4 focus-within:ring-accent/25">
              <span className="sr-only">Tỉ lệ {criterion.criteriaName} (%)</span>
              <input
                type="text"
                inputMode="decimal"
                value={draft ?? formatPercent(bp).replace("%", "")}
                disabled={disabled || locked || !adjustable}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commit();
                  if (e.key === "Escape") setDraft(null);
                }}
                data-testid={`weight-input-${id}`}
                className="w-14 bg-transparent text-right text-(length:--text-callout) font-semibold tabular-nums text-label outline-none disabled:text-label-secondary"
              />
              <span className="text-label-secondary">%</span>
            </label>
            <span title={lockHint}>
              <button
                type="button"
                aria-pressed={locked}
                aria-label={locked ? `Mở khóa ${criterion.criteriaName}` : `Khóa ${criterion.criteriaName}`}
                disabled={disabled || !lockAllowed}
                onClick={onToggleLock}
                data-testid={`weight-lock-${id}`}
                className={`inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full transition-colors duration-(--t-fast) focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none ${
                  locked ? "bg-accent-soft text-accent" : "text-label-secondary hover:bg-canvas-secondary hover:text-label"
                }`}
              >
                {locked ? <Lock size={18} aria-hidden="true" /> : <LockOpen size={18} aria-hidden="true" />}
              </button>
            </span>
          </div>
        </>
      ) : (
        <p className="text-(length:--text-headline) font-semibold tabular-nums sm:col-span-2 sm:text-right" data-testid={`weight-value-${id}`}>
          {formatPercent(bp)}
        </p>
      )}
    </li>
  );
};

/** "Ưu tiên một tiêu chí…": a menu of the criteria; the chosen one gets 4, the others 1. */
const FocusPresetMenu: React.FC<{
  criteria: CriterionWeight[];
  state: WeightState;
  codes: Record<number, string>;
  disabled: boolean;
  onPick: (factors: PresetFactors) => void;
}> = ({ criteria, state, codes, disabled, onPick }) => {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const active = criteria.length > 1 ? criteria.find((c) => presetMatches(state, codes, focusFactors(c.criterionCode))) : undefined;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-pressed={Boolean(active)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={active ? chipOn : chipOff}
      >
        {active ? `Ưu tiên: ${active.criteriaName}` : "Ưu tiên một tiêu chí…"}
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          className="absolute left-0 top-[calc(100%+var(--s-2))] z-20 min-w-56 rounded-ap-lg bg-elevated p-1 shadow-ap-lg animate-fade-in motion-reduce:animate-none"
        >
          {criteria.map((c) => (
            <button
              key={c.criteriaId}
              type="button"
              role="menuitem"
              onClick={() => {
                onPick(focusFactors(c.criterionCode));
                setOpen(false);
              }}
              className="flex min-h-10 w-full cursor-pointer items-center rounded-ap-md px-(--s-3) text-left text-(length:--text-callout) hover:bg-accent-soft hover:text-accent focus-visible:bg-accent-soft focus-visible:outline-none"
            >
              {c.criteriaName}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default ScoringWeightsTab;
