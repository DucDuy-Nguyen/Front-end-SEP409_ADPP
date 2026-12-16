import React, { useId, useState } from "react";
import { ChevronDown, Dumbbell, ListChecks, PenLine, Target } from "lucide-react";
import type { CoachingCriterionView, PriorityDetail, PriorityFocus } from "../../../utils/priorityCoaching";
import { criterionLabel } from "../../../utils/debateScoring";

const sectionTitle = "text-[12px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400";
const bodyText = "text-[14px] leading-[1.6] text-slate-700 dark:text-slate-200";

/** "Ưu tiên": the criterion the learner chose to be scored on first. */
export const PriorityBadge: React.FC = () => (
  <span
    data-testid="priority-badge"
    className="inline-flex items-center rounded-full bg-[#0B5ED7] px-2 py-0.5 text-[11px] font-semibold text-white dark:bg-[#2997FF]"
  >
    Ưu tiên
  </span>
);

/** Diagnosis, methods and application of one criterion. */
export const CriterionAdvice: React.FC<{ criterion: CoachingCriterionView }> = ({ criterion }) => (
  <div className="space-y-2.5">
    {criterion.diagnosis && <p className={bodyText}>{criterion.diagnosis}</p>}
    {criterion.methods.length > 0 && (
      <div className="space-y-1">
        <p className={sectionTitle}>Phương pháp</p>
        <ul className="space-y-1">
          {criterion.methods.map((m, i) => (
            <li key={`${i}-${m}`} className={`flex gap-2 ${bodyText}`}>
              <span aria-hidden="true" className="mt-[0.6em] h-1 w-1 shrink-0 rounded-full bg-slate-400" />
              <span>{m}</span>
            </li>
          ))}
        </ul>
      </div>
    )}
    {criterion.application && (
      <div className="space-y-1">
        <p className={sectionTitle}>Áp dụng vào bài</p>
        <p className={bodyText}>{criterion.application}</p>
      </div>
    )}
  </div>
);

/** "Chỗ cần sửa", "Bài tập cho lần sau", "Tự kiểm tra trước khi nói" (a checklist to look at, not to fill in). */
export const PriorityDetailSections: React.FC<{ detail: PriorityDetail }> = ({ detail }) => {
  const idPrefix = useId();
  return (
    <div data-testid="priority-detail" className="space-y-3">
      {detail.where_to_fix && (
        <div className="space-y-1">
          <p className={`flex items-center gap-1.5 ${sectionTitle}`}>
            <PenLine size={13} aria-hidden="true" /> Chỗ cần sửa
          </p>
          <p className={bodyText}>{detail.where_to_fix}</p>
        </div>
      )}
      {detail.drill && (
        <div className="space-y-1">
          <p className={`flex items-center gap-1.5 ${sectionTitle}`}>
            <Dumbbell size={13} aria-hidden="true" /> Bài tập cho lần sau
          </p>
          <p className={bodyText}>{detail.drill}</p>
        </div>
      )}
      {detail.checklist.length > 0 && (
        <div className="space-y-1.5">
          <p className={`flex items-center gap-1.5 ${sectionTitle}`}>
            <ListChecks size={13} aria-hidden="true" /> Tự kiểm tra trước khi nói
          </p>
          <ul className="space-y-1.5">
            {detail.checklist.map((item, i) => (
              <li key={`${i}-${item}`} className="flex items-start gap-2.5">
                <input
                  id={`${idPrefix}-check-${i}`}
                  type="checkbox"
                  disabled
                  readOnly
                  checked={false}
                  className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#0B5ED7]"
                />
                <label htmlFor={`${idPrefix}-check-${i}`} className={bodyText}>
                  {item}
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

/** One of the other criteria, folded: its name, opens to its advice. */
const OtherCriterion: React.FC<{ criterion: CoachingCriterionView }> = ({ criterion }) => {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <li className="rounded-2xl bg-slate-50 dark:bg-slate-900/60">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 text-left text-[14px] font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0B5ED7]/30 dark:text-slate-100 dark:hover:bg-slate-800/70"
      >
        <span>{criterionLabel(criterion.name) || "Tiêu chí khác"}</span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`shrink-0 text-slate-400 transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div id={panelId} className="px-4 pb-4">
          <CriterionAdvice criterion={criterion} />
        </div>
      )}
    </li>
  );
};

/** Result page: "Cách cải thiện {tiêu chí}" under the learner's total score. No new score is shown. */
export const PriorityCoachingCard: React.FC<{ priority: PriorityFocus }> = ({ priority }) => (
  <section
    data-testid="priority-coaching-card"
    aria-labelledby="priority-coaching-title"
    className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#0C1627]"
  >
    <header className="flex items-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#0B5ED7] dark:bg-[rgba(59,130,246,0.15)] dark:text-[#60A5FA]">
        <Target size={18} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <h2 id="priority-coaching-title" className="text-[19px] font-semibold tracking-tight text-slate-900 dark:text-[#F8FAFC]">
          Cách cải thiện {priority.label}
        </h2>
        <p className="text-[13px] text-slate-500 dark:text-slate-400">Tiêu chí bạn chọn ưu tiên khi tạo phiên</p>
      </div>
    </header>

    <CriterionAdvice criterion={priority.focus} />
    <div className="border-t border-slate-200/80 pt-4 dark:border-slate-800">
      <PriorityDetailSections detail={priority.detail} />
    </div>

    {priority.others.length > 0 && (
      <div className="space-y-2 border-t border-slate-200/80 pt-4 dark:border-slate-800">
        <p className={sectionTitle}>Các tiêu chí khác</p>
        <ul data-testid="priority-other-criteria" className="space-y-2">
          {priority.others.map((c, i) => (
            <OtherCriterion key={`${c.name}-${i}`} criterion={c} />
          ))}
        </ul>
      </div>
    )}
  </section>
);

/** AI Hint card: the priority criterion with its badge, its advice and the 3 extra parts. */
export const PriorityHintBlock: React.FC<{ priority: PriorityFocus }> = ({ priority }) => (
  <div
    data-testid="hint-priority-criterion"
    className="space-y-3 rounded-xl border border-[#0B5ED7]/25 bg-white/80 p-3.5 dark:border-[#60A5FA]/30 dark:bg-slate-900/50"
  >
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[14px] font-semibold text-slate-900 dark:text-slate-100">
        {priority.label}
      </span>
      <PriorityBadge />
    </div>
    <CriterionAdvice criterion={priority.focus} />
    <PriorityDetailSections detail={priority.detail} />
  </div>
);
