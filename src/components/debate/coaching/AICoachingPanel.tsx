import React from "react";
import { BookOpenCheck, Lightbulb, Target, AlertTriangle, Zap, RefreshCw, Sparkles } from "lucide-react";
import type { SuggestedEvidenceItem } from "../../../utils/aiHintFormatter";
import type { PriorityFocus } from "../../../utils/priorityCoaching";
import { PriorityHintBlock } from "./PriorityCoaching";

export interface CoachingAdvice {
  type: "weakness" | "strategy" | "evidence" | "logic_error";
  label: string;
  content: string | unknown;
  suggestedEvidence?: SuggestedEvidenceItem[];
  /** The criterion the learner chose to prioritise, with its detail (null/absent: nothing extra). */
  priorityFocus?: PriorityFocus | null;
}

export class AICoachingErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("AICoachingPanel error caught by boundary:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/20 text-rose-700 dark:text-rose-300 space-y-2">
          <div className="flex items-center gap-2 font-bold text-[14px]">
            <AlertTriangle size={16} />
            <span>Không thể hiển thị gợi ý AI</span>
          </div>
          <p className="text-[13px] leading-relaxed">
            Đã có sự cố khi kết xuất nội dung gợi ý. Vui lòng thử yêu cầu lại hoặc tiếp tục tranh biện.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, error: null })}
            className="px-3 py-1 bg-white dark:bg-slate-800 rounded-md text-xs font-semibold border border-rose-300 hover:bg-rose-100 dark:hover:bg-slate-700 transition-colors"
          >
            Thử lại
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}


const TYPE_CONFIG = {
  weakness: {
    icon: Target,
    color: "text-rose-600 dark:text-[#FB7185]",
    bg: "bg-rose-50/70 dark:bg-[rgba(239,68,68,0.08)] border-rose-200/80 dark:border-[rgba(239,68,68,0.30)]",
    textColor: "text-slate-700 dark:text-[#F1D5D8]",
  },
  strategy: {
    icon: Zap,
    color: "text-[#0B5ED7] dark:text-[#60A5FA]",
    bg: "bg-[#EAF2FF]/60 dark:bg-[rgba(59,130,246,0.08)] border-[#0B5ED7]/20 dark:border-[rgba(59,130,246,0.25)]",
    textColor: "text-slate-700 dark:text-[#DDE7F5]",
  },
  evidence: {
    icon: Lightbulb,
    color: "text-amber-600 dark:text-amber-400",
    bg: "bg-amber-50/70 dark:bg-amber-950/20 border-amber-200/80 dark:border-amber-800/40",
    textColor: "text-slate-700 dark:text-amber-100",
  },
  logic_error: {
    icon: AlertTriangle,
    color: "text-violet-600 dark:text-violet-400",
    bg: "bg-violet-50/70 dark:bg-violet-950/20 border-violet-200/80 dark:border-violet-800/40",
    textColor: "text-slate-700 dark:text-violet-100",
  },
};

/** The free Rebuttal hint while it is not on screen yet: being written, retried, or failed. */
export interface FreeHintState {
  status: "loading" | "retrying" | "failed";
  onRetry: () => void;
}

export const FREE_HINT_LABEL = "Gợi ý phản biện AI (Miễn phí)";

/** "Gợi ý phản biện (AI Hint — Miễn phí)" before its content: a soft skeleton, or the error with "Thử lại". */
export const FreeHintStatusCard: React.FC<{ state: FreeHintState }> = ({ state }) => {
  const cfg = TYPE_CONFIG.strategy;
  return (
    <div data-testid="free-hint-status" data-status={state.status} className={`p-4 rounded-xl border ${cfg.bg} space-y-2.5`}>
      <div className="flex items-center gap-2">
        <Zap size={14} className={cfg.color} aria-hidden="true" />
        <span className={`text-[14px] font-bold ${cfg.color}`}>{FREE_HINT_LABEL}</span>
      </div>
      <div aria-live="polite" className="space-y-2.5">
        {state.status === "failed" ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[14px] text-slate-600 dark:text-[#CBD5E1]">Chưa tạo được gợi ý.</p>
            <button
              type="button"
              onClick={state.onRetry}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#0B5ED7]/30 bg-white px-3.5 text-[13px] font-semibold text-[#0B5ED7] transition-colors hover:bg-[#EAF2FF] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0B5ED7]/30 dark:border-[#60A5FA]/40 dark:bg-transparent dark:text-[#60A5FA] dark:hover:bg-[rgba(59,130,246,0.12)]"
            >
              <RefreshCw size={13} aria-hidden="true" /> Thử lại
            </button>
          </div>
        ) : (
          <>
            <p className="text-[13px] text-slate-500 dark:text-[#94A3B8]">
              {state.status === "retrying" ? "Đang tạo gợi ý…" : "AI đang soạn gợi ý…"}
            </p>
            <div aria-hidden="true" className="space-y-2">
              {["w-full", "w-11/12", "w-2/3"].map((w) => (
                <div key={w} className={`h-3 ${w} rounded-full bg-slate-200/80 dark:bg-slate-700/60 animate-pulse motion-reduce:animate-none`} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

interface AICoachingPanelProps {
  currentRound?: number;
  isCompetition?: boolean;
  advice?: CoachingAdvice[];
  /** The free Rebuttal hint is loading or failed (shown in place of its card). */
  freeHint?: FreeHintState | null;
}

const AICoachingPanel: React.FC<AICoachingPanelProps> = ({
  currentRound = 1,
  isCompetition = false,
  advice,
  freeHint = null,
}) => {
  const hasAdvice = Boolean(advice && advice.length > 0);

  return (
    <div className="bg-white debate-panel-secondary rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 flex items-center gap-3 border-b border-slate-100 dark:border-slate-800/60">
        <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/40 shrink-0">
          <Sparkles size={18} className="text-[#0B5ED7] dark:text-[#60A5FA]" />
        </div>
        <div className="text-left min-w-0">
          <p className="text-[15px] font-bold text-slate-900 dark:text-[#F8FAFC]">Gợi ý phản biện AI</p>
          <p className="text-[13px] text-slate-500 dark:text-[#94A3B8]">
            {isCompetition
              ? "Không khả dụng trong chế độ giải đấu"
              : "Tự động gợi ý ở Vòng 2 (Phản biện)"}
          </p>
        </div>
      </div>

      {/* Content */}
      <div className="p-3 space-y-3">
        {isCompetition ? (
          <div className="py-5 text-center space-y-1.5">
            <Lightbulb size={26} className="mx-auto text-slate-300 dark:text-slate-600" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Không bật gợi ý trong giải đấu
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Trận đấu thuộc giải đấu yêu cầu thí sinh tự xây dựng lập luận và phản biện độc lập.
            </p>
          </div>
        ) : (
          <>
            {freeHint && <FreeHintStatusCard state={freeHint} />}

            {!hasAdvice && freeHint ? null : !hasAdvice ? (
              <div className="py-5 text-center space-y-2" data-testid="ai-hint-round-notice">
                <div className="w-11 h-11 mx-auto rounded-2xl bg-[#EAF2FF] dark:bg-blue-950/40 border border-[#0B5ED7]/20 flex items-center justify-center">
                  <Lightbulb size={22} className="text-[#0B5ED7] dark:text-[#60A5FA]" />
                </div>
                {currentRound <= 1 ? (
                  <>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      Gợi ý phản biện sẽ mở ở Vòng 2
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Hãy tập trung trình bày lập luận Mở đầu của bạn. Khi bước sang Vòng 2 (Phản biện), hệ thống sẽ tự động gợi ý hướng phản biện phù hợp cho bạn.
                    </p>
                  </>
                ) : currentRound >= 3 ? (
                  <>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      Chưa có gợi ý từ Vòng 2
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Gợi ý phản biện chỉ được tạo ở Vòng 2 (Phản biện) và giữ lại để bạn tham khảo khi Kết luận.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      Đang chuẩn bị gợi ý phản biện
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Hệ thống sẽ tự động gợi ý hướng phản biện cho bạn trong Vòng 2.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {currentRound >= 3 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Đang giữ lại gợi ý từ Vòng 2 (Phản biện) để bạn tham khảo ở Vòng 3.
                  </p>
                )}
                {/* Hint cards */}
                {advice!.map((item, i) => {
                  const cfg = TYPE_CONFIG[item.type];
                  const Icon = cfg.icon;
                  return (
                    <div key={i} className={`p-3 rounded-xl border ${cfg.bg} space-y-2.5 min-w-0`}>
                      <div className="flex items-center gap-2">
                        <Icon size={14} className={cfg.color} />
                        <span className={`text-[14px] font-bold ${cfg.color}`}>{item.label}</span>
                      </div>
                      {item.priorityFocus && <PriorityHintBlock priority={item.priorityFocus} />}
                      {Boolean(item.content) && (
                        <p className={`text-[14px] leading-[1.65] whitespace-pre-line ${cfg.textColor}`}>
                          {typeof item.content === "string" ? item.content : JSON.stringify(item.content, null, 2)}
                        </p>
                      )}
                      {item.suggestedEvidence && item.suggestedEvidence.length > 0 && (
                        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60 space-y-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                            <BookOpenCheck size={13} />
                            <span>Dẫn chứng xác thực từ Kho tri thức</span>
                          </div>
                          <div className="space-y-2">
                            {item.suggestedEvidence.map((ev, evIdx) => (
                              <div
                                key={ev.factId || evIdx}
                                className="p-2.5 rounded-lg bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/50 space-y-1.5 min-w-0 overflow-hidden"
                              >
                                <p className="text-xs sm:text-[13px] text-slate-800 dark:text-emerald-50 leading-relaxed break-words">
                                  {ev.content}
                                </p>
                                {ev.citation && (
                                  <span className="block max-w-full px-2.5 py-1.5 rounded-lg bg-white/90 dark:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-700/60 text-[11px] leading-snug font-semibold text-emerald-800 dark:text-emerald-200 break-words [overflow-wrap:anywhere]">
                                    Nguồn: {ev.citation}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

const SafeAICoachingPanel: React.FC<AICoachingPanelProps> = (props) => (
  <AICoachingErrorBoundary>
    <AICoachingPanel {...props} />
  </AICoachingErrorBoundary>
);

export default SafeAICoachingPanel;
