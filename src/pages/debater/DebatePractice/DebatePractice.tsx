import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  History,
  Loader2,
  Mic,
  PenTool,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Swords,
} from "lucide-react";
import { debateApi, topicApi } from "../../../api";
import { emitGlobalToast } from "../../../components/common/GlobalAlertToaster";
import PracticeStartPanel, { type AIDifficultyLevel } from "../../../components/debate/practice/PracticeStartPanel";
import { AiDifficultyTag } from "../../../components/debate/AiDifficulty";
import { DEFAULT_SCORING_PRESET, isScoringPresetError, type ScoringPresetValue } from "../../../constants/scoringPreset";
import { DebateHistoryItemDto, Topic } from "../../../types";
import { readActiveDebateSession } from "../../../hooks/useDebateNavigationGuard";
import { TOPIC_CATEGORIES, normalizeTopicCategory } from "../../../constants/topicCategories";
import {
  findListedTopic,
  groupAiPracticeHistory,
  groupPracticedTopics,
  isAiPracticeType,
  PracticedTopic,
  PracticeHistoryFilter,
  PracticeHistoryStatusKey,
  resolveSessionLifecycleStatus,
  suggestTopics,
  topicIdOf,
  toPracticeSide,
} from "../../../utils/debateTopicHistory";
import DebateSessionDetailModal from "../../../components/debate/DebateSessionDetailModal";
import TopicCard from "../../../components/topic/TopicCard";
import { AdppMascot } from "../../../components/common";
import { useCredit } from "../../../hooks/useCredit";
import OutOfPassesDialog from "../../../components/debate/OutOfPassesDialog";
import { getInsufficientPasses, type InsufficientPassesInfo } from "../../../utils/debatePasses";
import { resolveTopicIllustration } from "../../../utils/topicIllustration";
import aiOpponent3D from "../../../assets/images/ai-opponent-3d.webp";

const HISTORY_PREVIEW = 5;
const SUGGESTION_PREVIEW = 6;
const TOPIC_PAGE_SIZE = 100;
const MAX_TOPIC_PAGES = 10;

const formatDate = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("vi-VN");
};

const BACKEND_DIFFICULTY: Record<AIDifficultyLevel, "Easy" | "Medium" | "Hard"> = {
  "Dễ": "Easy",
  "Trung bình": "Medium",
  "Khó": "Hard",
};

const QUICK_PROMPTS = [
  { topic: "Trí tuệ nhân tạo (AI) nên được kiểm soát chặt chẽ bởi luật pháp quốc tế.", category: "technology", categoryLabel: "Công nghệ" },
  { topic: "Nên cấm sử dụng điện thoại thông minh trong các trường phổ thông.", category: "education", categoryLabel: "Giáo dục" },
  { topic: "Năng lượng hạt nhân là giải pháp tất yếu để chống biến đổi khí hậu toàn cầu.", category: "technology", categoryLabel: "Công nghệ" },
  { topic: "Làm việc từ xa (Remote work) mang lại hiệu quả cao hơn làm việc truyền thống.", category: "society", categoryLabel: "Xã hội" },
] as const;

const CATEGORY_OPTIONS = [
  { code: "technology", label: "Công nghệ" },
  { code: "education", label: "Giáo dục" },
  { code: "society", label: "Xã hội" },
] as const;

const cardClass =
  "rounded-ap-xl bg-elevated p-(--s-6) shadow-ap-sm transition-shadow duration-(--t-base) ease-ap hover:shadow-ap-md";

const sectionTitle = "flex items-center gap-(--s-3) text-(length:--text-headline) font-semibold leading-(--leading-snug)";
const sectionIcon = "flex h-6 w-6 items-center justify-center text-label-tertiary";
const loadingBox =
  "flex items-center justify-center gap-2 py-10 text-sm text-slate-500 dark:text-slate-400";
const errorBox =
  "flex items-start gap-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 p-5 text-sm text-rose-800 dark:text-rose-200";
const emptyBox =
  "space-y-2 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-6 py-8 text-center";
const retryButton =
  "inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-white dark:bg-slate-800 px-4 text-xs sm:text-sm font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50";
const softPill =
  "inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-indigo-50 dark:bg-indigo-950/50 px-4 text-xs sm:text-sm font-semibold text-indigo-700 dark:text-cyan-300 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50";

const ShowAllButton: React.FC<{
  testId: string;
  expanded: boolean;
  total: number;
  onToggle: () => void;
}> = ({ testId, expanded, total, onToggle }) => (
  <button
    type="button"
    data-testid={testId}
    aria-expanded={expanded}
    onClick={onToggle}
    className="inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-slate-100 dark:bg-slate-800/80 px-4 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 transition hover:bg-indigo-50 hover:text-indigo-700 dark:hover:text-cyan-300"
  >
    {expanded ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
    <span>{expanded ? "Thu gọn" : `Xem toàn bộ (${total})`}</span>
  </button>
);

const DebatePractice: React.FC = () => {
  const navigate = useNavigate();
  const activeDebateSession = useMemo(() => readActiveDebateSession(), []);
  const { debatePasses, refreshEntitlements } = useCredit();
  // Creating the session answered INSUFFICIENT_DEBATE_PASSES: the dialog, the form stays as typed
  const [outOfPasses, setOutOfPasses] = useState<InsufficientPassesInfo | null>(null);
  const remainingPasses = debatePasses?.totalRemainingPasses ?? null;

  const [rawHistory, setRawHistory] = useState<DebateHistoryItemDto[]>([]);
  const [practiced, setPracticed] = useState<PracticedTopic[]>([]);
  const [historyFilter, setHistoryFilter] = useState<PracticeHistoryFilter>("all");
  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>({});
  const [detailModalTarget, setDetailModalTarget] = useState<{
    session: DebateHistoryItemDto;
    retryTo?: string | null;
    retryState?: Record<string, unknown>;
  } | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [listed, setListed] = useState<Topic[]>([]);
  const [topicsLoading, setTopicsLoading] = useState(true);
  const [topicsError, setTopicsError] = useState<string | null>(null);

  const [showAllHistory, setShowAllHistory] = useState(false);
  const [showAllSuggestions, setShowAllSuggestions] = useState(false);
  const [suggestionCategory, setSuggestionCategory] = useState<string>("all");

  // Custom motion: a topic typed by the user, started without a topic id
  const [customOpen, setCustomOpen] = useState(false);
  const [customMotion, setCustomMotion] = useState("");
  const [customCategory, setCustomCategory] = useState<string>("technology");
  const [customError, setCustomError] = useState<string | null>(null);
  // A refused scoring preset (400 "Kiểu tính điểm không hợp lệ..."): shown under the start panel
  const [startError, setStartError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Read synchronously: two quick clicks must not create two sessions
  const submittingRef = useRef(false);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res = await debateApi.getUserHistory();
      if (!res?.success || !Array.isArray(res.data)) throw new Error("Không thể tải lịch sử luyện tập.");
      setRawHistory(res.data);
      setPracticed(groupPracticedTopics(res.data));
    } catch (err: unknown) {
      const e = err as { message?: string };
      setHistoryError(e.message || "Không thể tải lịch sử luyện tập.");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const loadTopics = useCallback(async () => {
    setTopicsLoading(true);
    setTopicsError(null);
    try {
      const all: Topic[] = [];
      let totalPages = 1;
      for (let page = 1; page <= Math.min(totalPages, MAX_TOPIC_PAGES); page++) {
        const res = await topicApi.getAll({
          pageNumber: page,
          pageSize: TOPIC_PAGE_SIZE,
          isActive: true,
        });
        if (!res?.success || !res.data) throw new Error("Không thể tải danh sách chủ đề.");
        all.push(...(res.data.items || []));
        totalPages = res.data.totalPages || 1;
      }
      setListed(all);
    } catch (err: unknown) {
      const e = err as { message?: string };
      setTopicsError(e.message || "Không thể tải danh sách chủ đề.");
    } finally {
      setTopicsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
    void loadTopics();
  }, [loadHistory, loadTopics]);

  const suggestions = useMemo(() => suggestTopics(listed, practiced), [listed, practiced]);
  const visibleSuggestions = useMemo(() => {
    if (!showAllSuggestions) return suggestions.slice(0, SUGGESTION_PREVIEW);
    return suggestionCategory === "all"
      ? suggestions
      : suggestions.filter((t) => normalizeTopicCategory(t.category) === suggestionCategory);
  }, [suggestions, showAllSuggestions, suggestionCategory]);
  const aiHistorySessions = useMemo(
    () => rawHistory.filter((h) => isAiPracticeType(h.debateType)),
    [rawHistory]
  );
  const historyFilterCounts = useMemo(() => {
    const counts = { all: aiHistorySessions.length, active: 0, completed: 0, cancelled: 0 };
    for (const s of aiHistorySessions) {
      counts[resolveSessionLifecycleStatus(s).filterBucket] += 1;
    }
    return counts;
  }, [aiHistorySessions]);
  const filteredHistoryGroups = useMemo(
    () => groupAiPracticeHistory(rawHistory, historyFilter),
    [rawHistory, historyFilter]
  );
  const visibleHistory = showAllHistory
    ? filteredHistoryGroups
    : filteredHistoryGroups.slice(0, HISTORY_PREVIEW);

  const statusBadgeClass = (key: PracticeHistoryStatusKey) => {
    switch (key) {
      case "preparing":
        return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60";
      case "in_progress":
        return "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60";
      case "evaluating":
        return "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/60";
      case "completed":
        return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60";
      case "cancelled":
      case "expired":
        return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60";
    }
  };

  const topicPath = (topic: Topic) => `/debater/topics/${topicIdOf(topic)}`;

  /** Layer-1 fast client validation before calling BE + Groq semantic scope check. */
  const validateCustomMotionLocal = (text: string): string | null => {
    if (!text) return "Vui lòng nhập chủ đề / kiến nghị tranh biện.";
    if (text.length < 15) {
      return "Kiến nghị tranh biện phải có tối thiểu 15 ký tự (ví dụ: \"Nên cấm sử dụng điện thoại thông minh trong trường học\").";
    }
    if (text.length > 300) return "Chủ đề tranh biện không được vượt quá 300 ký tự.";
    if (/(.)\1{3,}/.test(text)) {
      return "Kiến nghị chứa ký tự lặp vô nghĩa. Vui lòng nhập một vấn đề tranh luận hợp lệ.";
    }
    const words = text.match(/[\p{L}]{2,}/gu)?.map((w) => w.toLowerCase()) ?? [];
    if (words.length < 4) {
      return "Kiến nghị tranh biện cần ít nhất 4 từ có nghĩa.";
    }
    if (new Set(words).size < 3) {
      return "Kiến nghị bị lặp từ quá nhiều và chưa rõ ý. Vui lòng diễn đạt một vấn đề hoàn chỉnh.";
    }
    const letters = (text.match(/\p{L}/gu) ?? []).map((c) => c.toLowerCase());
    if (letters.length < 10) return "Kiến nghị tranh biện chưa đủ nội dung chữ có nghĩa.";
    const freq = new Map<string, number>();
    let maxFreq = 0;
    for (const c of letters) {
      const next = (freq.get(c) ?? 0) + 1;
      freq.set(c, next);
      if (next > maxFreq) maxFreq = next;
    }
    if (freq.size < 5 || maxFreq / letters.length > 0.42) {
      return "Nội dung nhập chưa hợp lệ (ký tự lặp hoặc không có nghĩa). Vui lòng nhập một kiến nghị tranh biện thực tế.";
    }
    const vowelRegex = /[aeiouyăâêôơưáàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i;
    const vowelCount = letters.filter((c) => vowelRegex.test(c)).length;
    if (vowelCount === 0 || vowelCount / letters.length < 0.12) {
      return "Nội dung nhập không giống câu tiếng Việt hoặc tiếng Anh có nghĩa. Vui lòng nhập lại kiến nghị tranh biện.";
    }
    return null;
  };

  /** Custom session: started with the typed motion and the chosen category. */
  const startCustomSession = async (
    side: "PRO" | "CON",
    difficulty: AIDifficultyLevel,
    enableRag = true,
    scoringPreset: ScoringPresetValue = DEFAULT_SCORING_PRESET
  ) => {
    if (submittingRef.current) return;
    const trimmed = customMotion.trim();
    const localError = validateCustomMotionLocal(trimmed);
    if (localError) {
      setCustomError(localError);
      emitGlobalToast(localError, "error");
      return;
    }
    if (!customCategory) {
      const catError = "Vui lòng chọn danh mục cho chủ đề (Giáo dục, Công nghệ hoặc Xã hội).";
      setCustomError(catError);
      emitGlobalToast(catError, "error");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setCustomError(null);
    setStartError(null);
    try {
      const res = await debateApi.createAiPracticeSession({
        title: trimmed.slice(0, 100),
        topic: trimmed,
        category: customCategory,
        userSide: side === "PRO" ? 1 : 2,
        isAI: true,
        difficulty: BACKEND_DIFFICULTY[difficulty],
        enableRag,
        turnTimeLimitSeconds: 180,
        scoringPreset,
      });
      if (getInsufficientPasses(res)) throw res;
      const sessionId = res?.data?.sessionId;
      if (!sessionId) throw new Error("Không nhận được mã phiên tranh biện từ máy chủ.");
      navigate(`/debater/debate/${sessionId}?role=${side}&difficulty=${difficulty}&motion=${encodeURIComponent(trimmed)}`);
    } catch (err: unknown) {
      const passes = getInsufficientPasses(err);
      if (passes) {
        setOutOfPasses(passes);
        void refreshEntitlements();
        submittingRef.current = false;
        setSubmitting(false);
        return;
      }
      const e = err as { message?: string; response?: { data?: { message?: string } } };
      const apiMsg = e.response?.data?.message || e.message || "Lỗi khởi tạo phiên tranh biện với máy chủ.";
      // A refused scoring preset is about the choice in the panel: its message goes under the panel
      if (isScoringPresetError(apiMsg)) setStartError(apiMsg);
      else setCustomError(apiMsg);
      emitGlobalToast(apiMsg, "error");
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 pb-10 animate-fade-in motion-reduce:animate-none">
      {/* Compact Illustrated AI Practice Banner (~190px on desktop) */}
      <section className="relative overflow-hidden rounded-3xl border border-indigo-200/80 dark:border-indigo-800/50 bg-gradient-to-r from-[#172554] via-[#1E3A8A] to-[#0E7490] px-6 py-6 sm:px-8 text-white shadow-lg">
        <div className="relative z-10 grid grid-cols-1 items-center gap-6 md:grid-cols-12">
          <div className="space-y-3 md:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-cyan-200 backdrop-blur">
              <Mic className="h-3.5 w-3.5" />
              <span>AI Practice Arena • Voice &amp; Text</span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-[32px] font-semibold leading-tight tracking-tight">
              Tranh biện cùng AI
            </h1>
            <p className="max-w-xl text-sm sm:text-base text-slate-200">
              Chọn một chủ đề gợi ý hoặc học lại các chủ đề đã luyện để rèn phản xạ lập luận cùng trợ lý AI.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur">
                <Swords className="h-3.5 w-3.5 text-cyan-300" />
                1 lượt AI Debate / phiên
                {remainingPasses !== null ? ` • Còn ${remainingPasses} lượt` : ""}
              </span>
              <Link
                to="/debater/payments?tab=debater"
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[#172554] hover:bg-cyan-50 transition"
              >
                Mua gói / lượt
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="hidden md:flex md:col-span-5 items-center justify-end gap-3">
            <AdppMascot mood="speaking" size="sm" />
            <img
              src={aiOpponent3D}
              alt="Minh họa 3D luyện tập tranh biện cùng AI"
              className="h-40 w-auto object-contain drop-shadow-[0_16px_26px_rgba(0,0,0,0.35)]"
            />
          </div>
        </div>
      </section>

      {/* Active Debate Recovery Banner */}
      {activeDebateSession && (
        <div
          data-testid="active-debate-recovery-banner"
          className="flex flex-col gap-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-semibold text-indigo-700 dark:text-cyan-300">
              Bạn đang có một phiên tranh biện chưa kết thúc
            </p>
            <p className="truncate text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              &ldquo;{activeDebateSession.topicTitle}&rdquo;
            </p>
          </div>
          <button
            type="button"
            data-testid="resume-active-debate-btn"
            onClick={() => navigate(activeDebateSession.url)}
            className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#172554] dark:bg-indigo-600 px-5 text-xs sm:text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <span>Tiếp tục trận tranh biện</span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* ── Custom motion: type your own, or pick a quick prompt ── */}
      <section className="space-y-(--s-4)" aria-labelledby="custom-topic-title">
        <div className={cardClass}>
          <div className="flex flex-col justify-between gap-(--s-3) sm:flex-row sm:items-center">
            <div className="space-y-1">
              <h2 id="custom-topic-title" className={sectionTitle}>
                <span className={sectionIcon}>
                  <PenTool size={18} aria-hidden="true" />
                </span>
                <span>Tự nhập chủ đề &amp; kiến nghị riêng</span>
              </h2>
              <p className="text-(length:--text-callout) text-label-secondary">
                Nhập bất kỳ kiến nghị nào bạn muốn hoặc chọn gợi ý nhanh để bắt đầu luyện tập ngay.
              </p>
            </div>
            <button
              type="button"
              data-testid="toggle-custom-motion-btn"
              aria-expanded={customOpen}
              onClick={() => {
                setCustomOpen((v) => !v);
                setCustomError(null);
              }}
              className={softPill}
            >
              <span>{customOpen ? "Thu gọn" : "Soạn kiến nghị"}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>

          {customOpen && (
            <div className="mt-(--s-5) space-y-(--s-5) border-t border-separator pt-(--s-5)">
              <div className="space-y-(--s-2)">
                <div className="flex items-center justify-between">
                  <label htmlFor="custom-motion-textarea" className="text-(length:--text-callout) font-medium">
                    Nội dung kiến nghị / Chủ đề
                  </label>
                  <span className={`text-(length:--text-caption) tabular-nums ${customMotion.length > 300 ? "font-semibold text-ap-danger" : "text-label-secondary"}`}>
                    {customMotion.length} / 300 ký tự
                  </span>
                </div>
                <textarea
                  id="custom-motion-textarea"
                  rows={3}
                  value={customMotion}
                  onChange={(e) => {
                    setCustomMotion(e.target.value);
                    if (customError) setCustomError(null);
                  }}
                  maxLength={350}
                  aria-invalid={Boolean(customError)}
                  placeholder="Ví dụ: Chúng tôi tin rằng trí tuệ nhân tạo (AI) nên được quản lý chặt chẽ bởi luật pháp quốc tế..."
                  className="w-full resize-none rounded-ap-md border border-transparent bg-canvas-secondary p-(--s-4) text-(length:--text-callout) text-label outline-none placeholder:text-label-tertiary focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/25"
                />
              </div>

              <fieldset className="space-y-(--s-2)">
                <legend className="mb-(--s-2) text-(length:--text-callout) font-medium">
                  Danh mục chủ đề{" "}
                  <span className="font-normal text-label-secondary">(giúp AI nạp dữ liệu đối chiếu dẫn chứng)</span>
                </legend>
                <div role="group" className="inline-flex gap-1 rounded-ap-pill bg-canvas-secondary p-1">
                  {CATEGORY_OPTIONS.map((cat) => (
                    <button
                      key={cat.code}
                      type="button"
                      aria-pressed={customCategory === cat.code}
                      onClick={() => {
                        setCustomCategory(cat.code);
                        if (customError) setCustomError(null);
                      }}
                      className={`min-h-10 cursor-pointer rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                        customCategory === cat.code ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="space-y-(--s-2)">
                <span className="inline-flex items-center gap-(--s-2) text-(length:--text-callout) text-label-secondary">
                  <Sparkles size={14} aria-hidden="true" />
                  Gợi ý nhanh (nhấn để chọn)
                </span>
                <div className="flex flex-wrap gap-(--s-2)">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt.topic}
                      type="button"
                      onClick={() => {
                        setCustomMotion(prompt.topic);
                        setCustomCategory(prompt.category);
                        if (customError) setCustomError(null);
                      }}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-(--s-2) rounded-ap-md bg-canvas-secondary px-(--s-3) py-1 text-left text-(length:--text-callout) text-label-secondary transition-colors hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
                    >
                      <span className="shrink-0 text-(length:--text-caption) font-medium text-accent">{prompt.categoryLabel}</span>
                      <span>{prompt.topic}</span>
                    </button>
                  ))}
                </div>
              </div>

              {customError && (
                <div role="alert" className="flex items-center gap-(--s-3) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout) text-label">
                  <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
                  <span>{customError}</span>
                </div>
              )}

              <PracticeStartPanel
                idPrefix="custom"
                submitting={submitting}
                error={startError}
                onStart={(side, difficulty, enableRag, scoringPreset) =>
                  void startCustomSession(side, difficulty, enableRag, scoringPreset)
                }
              />
            </div>
          )}
        </div>
      </section>

      {/* ── Section B: Suggested Topics using shared TopicCard ── */}
      <section className="space-y-(--s-4)" aria-labelledby="practice-suggestions-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="practice-suggestions-title" className={sectionTitle}>
            <span className={sectionIcon}>
              <Sparkles size={16} aria-hidden="true" />
            </span>
            <span>Chủ đề gợi ý</span>
          </h2>
          <Link
            to="/debater/topics"
            className="inline-flex min-h-10 items-center text-(length:--text-callout) font-medium text-accent hover:underline focus-visible:outline-none focus-visible:underline"
          >
            Mở thư viện chủ đề →
          </Link>
        </div>

        {topicsLoading ? (
          <div className={loadingBox} data-testid="suggestions-loading" role="status">
            <Loader2 size={18} className="animate-spin" aria-hidden="true" />
            <span>Đang tải chủ đề...</span>
          </div>
        ) : topicsError ? (
          <div role="alert" className={errorBox}>
            <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div className="flex-1 space-y-2">
              <p>{topicsError}</p>
              <button
                type="button"
                data-testid="topics-retry-load"
                onClick={() => void loadTopics()}
                className={retryButton}
              >
                <RefreshCw size={14} aria-hidden="true" /> Thử lại
              </button>
            </div>
          </div>
        ) : suggestions.length === 0 ? (
          <div data-testid="suggestions-empty" className={emptyBox}>
            <BookOpen size={26} className="mx-auto text-slate-400" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {listed.length > 0 ? "Bạn đã luyện hết các chủ đề hiện có" : "Chưa có chủ đề nào để gợi ý"}
            </p>
          </div>
        ) : (
          <>
            {showAllSuggestions && (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc theo lĩnh vực">
                {[{ code: "all", label: "Tất cả" }, ...TOPIC_CATEGORIES].map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    data-testid={`suggestion-filter-${c.code}`}
                    aria-pressed={suggestionCategory === c.code}
                    onClick={() => setSuggestionCategory(c.code)}
                    className={`min-h-10 cursor-pointer rounded-full px-4 text-xs sm:text-sm font-medium transition ${
                      suggestionCategory === c.code
                        ? "bg-[#172554] text-white dark:bg-indigo-600"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            )}

            <ul
              className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
              data-testid="suggestion-list"
            >
              {visibleSuggestions.map((topic) => {
                const topicId = topicIdOf(topic);
                return (
                  <li key={String(topicId ?? topic.title)} data-testid="suggested-topic">
                    <TopicCard
                      topic={topic}
                      to={topicPath(topic)}
                      ctaLabel="Luyện tập"
                      ctaTestId="start-suggested-btn"
                    />
                  </li>
                );
              })}
            </ul>

            {visibleSuggestions.length === 0 && (
              <p className="py-4 text-center text-sm text-slate-500">
                Không còn chủ đề nào trong lĩnh vực này.
              </p>
            )}

            {suggestions.length > SUGGESTION_PREVIEW && (
              <ShowAllButton
                testId="suggestions-show-all"
                expanded={showAllSuggestions}
                total={suggestions.length}
                onToggle={() => {
                  setShowAllSuggestions((v) => !v);
                  setSuggestionCategory("all");
                }}
              />
            )}
          </>
        )}
      </section>

      {/* ── Section C: Recent Practice History ── */}
      <section className="space-y-4" aria-labelledby="practice-history-title">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 id="practice-history-title" className={sectionTitle}>
            <History size={18} className="text-indigo-600 dark:text-cyan-400" aria-hidden="true" />
            <span>Lịch sử luyện tập</span>
          </h2>
          {aiHistorySessions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Lọc lịch sử luyện tập">
              {(
                [
                  { id: "all", label: "Tất cả" },
                  { id: "active", label: "Đang diễn ra" },
                  { id: "completed", label: "Hoàn thành" },
                  { id: "cancelled", label: "Đã hủy" },
                ] as const
              ).map((tab) => {
                const active = historyFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`practice-history-filter-${tab.id}`}
                    onClick={() => {
                      setHistoryFilter(tab.id);
                      setShowAllHistory(false);
                    }}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "bg-[#172554] text-white dark:bg-indigo-600"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50"
                    }`}
                  >
                    {tab.label} ({historyFilterCounts[tab.id]})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {historyLoading ? (
          <div className={loadingBox} data-testid="practiced-loading" role="status">
            <Loader2 size={18} className="animate-spin" aria-hidden="true" />
            <span>Đang tải lịch sử luyện tập...</span>
          </div>
        ) : historyError ? (
          <div role="alert" className={errorBox}>
            <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div className="flex-1 space-y-2">
              <p>{historyError}</p>
              <button
                type="button"
                data-testid="history-retry-load"
                onClick={() => void loadHistory()}
                className={retryButton}
              >
                <RefreshCw size={14} aria-hidden="true" /> Thử lại
              </button>
            </div>
          </div>
        ) : aiHistorySessions.length === 0 ? (
          <div data-testid="practiced-empty" className={emptyBox}>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Bạn chưa luyện chủ đề nào với AI
            </p>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Chọn một chủ đề gợi ý ở trên để bắt đầu. Các phiên đang diễn ra, hoàn thành hoặc đã hủy sẽ xuất hiện ở đây.
            </p>
          </div>
        ) : filteredHistoryGroups.length === 0 ? (
          <div data-testid="practiced-filter-empty" className={emptyBox}>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Không có phiên luyện tập nào thuộc bộ lọc này.
            </p>
          </div>
        ) : (
          <>
            <ul className="space-y-3" data-testid="practiced-list">
              {visibleHistory.map((item) => {
                const source = findListedTopic(item, listed);
                const canRetry = Boolean(source);
                const thumb = resolveTopicIllustration(source ?? { title: item.title });
                const latestStatus = item.latestStatus;
                const isExpanded = Boolean(expandedTopics[item.key]);
                const retryState = source ? { topic: source, defaultSide: item.lastSide } : undefined;
                return (
                  <li
                    key={item.key}
                    data-testid="practiced-topic"
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs transition hover:shadow-md space-y-3"
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <img
                          src={thumb}
                          alt={item.title}
                          loading="lazy"
                          className="hidden sm:block h-14 w-24 shrink-0 rounded-xl object-cover"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                              {item.title}
                            </h3>
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(latestStatus.key)}`}
                            >
                              {latestStatus.label}
                            </span>
                          </div>
                          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            <span>Đã luyện {item.count} lần</span>
                            {formatDate(item.lastPracticedAt) && (
                              <span>Gần nhất: {formatDate(item.lastPracticedAt)}</span>
                            )}
                            {item.lastSide && (
                              <span>Lần trước: {item.lastSide === "PRO" ? "Ủng hộ" : "Phản đối"}</span>
                            )}
                            <AiDifficultyTag
                              difficulty={item.latestItem.sessionDifficulty}
                              data-testid={`practiced-difficulty-${item.lastSessionId}`}
                            />
                          </p>
                          {!canRetry && !topicsLoading && (
                            <p className="text-xs text-amber-600">
                              {topicsError
                                ? "Chưa tải được danh sách chủ đề nên chưa thể học lại."
                                : "Chủ đề này không còn trong danh sách nên chưa thể học lại."}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap shrink-0 items-center gap-2">
                        {(latestStatus.key === "preparing" || latestStatus.key === "in_progress") && (
                          <Link
                            to={`/debater/debate/${item.lastSessionId}`}
                            data-testid={`resume-session-btn-${item.lastSessionId}`}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#0B5ED7] hover:bg-[#0a4fb4] px-4 text-xs sm:text-sm font-semibold text-white transition"
                          >
                            <span>Tiếp tục</span>
                            <ArrowRight size={14} aria-hidden="true" />
                          </Link>
                        )}
                        {latestStatus.key === "evaluating" && (
                          <Link
                            to={`/debater/debate/${item.lastSessionId}/result`}
                            className="inline-flex min-h-10 items-center px-3 text-xs sm:text-sm font-medium text-indigo-600 dark:text-cyan-400 hover:underline"
                          >
                            Xem tiến trình
                          </Link>
                        )}
                        {latestStatus.key === "completed" && (
                          <Link
                            to={`/debater/debate/${item.lastSessionId}/result`}
                            className="inline-flex min-h-10 items-center px-3 text-xs sm:text-sm font-medium text-indigo-600 dark:text-cyan-400 hover:underline"
                          >
                            Xem kết quả
                          </Link>
                        )}
                        {(latestStatus.key === "cancelled" || latestStatus.key === "expired") && (
                          <button
                            type="button"
                            data-testid={`view-cancelled-detail-btn-${item.lastSessionId}`}
                            onClick={() =>
                              setDetailModalTarget({
                                session: item.latestItem,
                                retryTo: source ? topicPath(source) : null,
                                retryState,
                              })
                            }
                            className="inline-flex min-h-10 items-center px-3 text-xs sm:text-sm font-medium text-indigo-600 dark:text-cyan-400 hover:underline cursor-pointer"
                          >
                            Xem chi tiết
                          </button>
                        )}
                        {(latestStatus.key === "completed" ||
                          latestStatus.key === "cancelled" ||
                          latestStatus.key === "expired") &&
                          (source ? (
                            <Link
                              to={topicPath(source)}
                              state={retryState}
                              data-testid="retry-topic-btn"
                              className={softPill}
                            >
                              <RotateCcw size={14} aria-hidden="true" />
                              <span>Học lại</span>
                            </Link>
                          ) : (
                            <button type="button" data-testid="retry-topic-btn" disabled className={softPill}>
                              <RotateCcw size={14} aria-hidden="true" />
                              <span>Học lại</span>
                            </button>
                          ))}
                        {item.sessions.length > 1 && (
                          <button
                            type="button"
                            data-testid={`toggle-topic-sessions-${item.lastSessionId}`}
                            onClick={() =>
                              setExpandedTopics((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                            }
                            className="inline-flex min-h-9 items-center gap-1 rounded-full border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <span>{isExpanded ? "Thu gọn" : `Xem ${item.sessions.length} lần`}</span>
                            {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && item.sessions.length > 1 && (
                      <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
                        {item.sessions.map((s) => {
                          const sStatus = resolveSessionLifecycleStatus(s);
                          const sSide = toPracticeSide(s.userSide);
                          return (
                            <div
                              key={s.sessionId}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 px-3 py-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                                  #{s.sessionId}
                                </span>
                                <span
                                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(sStatus.key)}`}
                                >
                                  {sStatus.label}
                                </span>
                                {sSide && (
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {sSide === "PRO" ? "Ủng hộ (PRO)" : "Phản đối (CON)"}
                                  </span>
                                )}
                                {/* The AI's level only means something against the AI */}
                                {isAiPracticeType(s.debateType) && (
                                  <AiDifficultyTag
                                    difficulty={s.sessionDifficulty}
                                    data-testid={`session-difficulty-${s.sessionId}`}
                                    className="text-slate-500 dark:text-slate-400"
                                  />
                                )}
                                <span className="text-slate-400 font-mono">
                                  {formatDate(s.endedAt || s.startedAt || s.createdAt)}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                {(sStatus.key === "preparing" || sStatus.key === "in_progress") && (
                                  <Link
                                    to={`/debater/debate/${s.sessionId}`}
                                    className="font-semibold text-[#0B5ED7] hover:underline"
                                  >
                                    Tiếp tục
                                  </Link>
                                )}
                                {sStatus.key === "evaluating" && (
                                  <Link
                                    to={`/debater/debate/${s.sessionId}/result`}
                                    className="font-semibold text-indigo-600 dark:text-cyan-400 hover:underline"
                                  >
                                    Xem tiến trình
                                  </Link>
                                )}
                                {sStatus.key === "completed" && (
                                  <Link
                                    to={`/debater/debate/${s.sessionId}/result`}
                                    className="font-semibold text-indigo-600 dark:text-cyan-400 hover:underline"
                                  >
                                    Xem kết quả
                                  </Link>
                                )}
                                {(sStatus.key === "cancelled" || sStatus.key === "expired") && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDetailModalTarget({
                                        session: s,
                                        retryTo: source ? topicPath(source) : null,
                                        retryState,
                                      })
                                    }
                                    className="font-semibold text-indigo-600 dark:text-cyan-400 hover:underline cursor-pointer"
                                  >
                                    Xem chi tiết
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {filteredHistoryGroups.length > HISTORY_PREVIEW && (
              <ShowAllButton
                testId="history-show-all"
                expanded={showAllHistory}
                total={filteredHistoryGroups.length}
                onToggle={() => setShowAllHistory((v) => !v)}
              />
            )}
          </>
        )}
      </section>

      <DebateSessionDetailModal
        session={detailModalTarget?.session ?? null}
        retryTo={detailModalTarget?.retryTo}
        retryState={detailModalTarget?.retryState}
        onClose={() => setDetailModalTarget(null)}
      />

      <OutOfPassesDialog
        open={outOfPasses !== null}
        currentPasses={outOfPasses?.currentPasses ?? null}
        onClose={() => setOutOfPasses(null)}
      />
    </div>
  );
};

export default DebatePractice;
