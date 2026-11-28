import React, { useCallback, useEffect, useMemo, useState } from "react";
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
  RefreshCw,
  RotateCcw,
  Sparkles,
  Swords,
} from "lucide-react";
import { debateApi, topicApi } from "../../../api";
import { Topic } from "../../../types";
import { readActiveDebateSession } from "../../../hooks/useDebateNavigationGuard";
import { TOPIC_CATEGORIES, normalizeTopicCategory } from "../../../constants/topicCategories";
import {
  findListedTopic,
  groupPracticedTopics,
  PracticedTopic,
  suggestTopics,
  topicIdOf,
} from "../../../utils/debateTopicHistory";
import TopicCard from "../../../components/topic/TopicCard";
import { AdppMascot } from "../../../components/common";
import { useCredit } from "../../../hooks/useCredit";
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

const sectionTitle = "flex items-center gap-2.5 text-lg font-semibold text-slate-900 dark:text-white";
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
  const { debatePasses } = useCredit();
  const remainingPasses = debatePasses?.totalRemainingPasses ?? null;

  const [practiced, setPracticed] = useState<PracticedTopic[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [listed, setListed] = useState<Topic[]>([]);
  const [topicsLoading, setTopicsLoading] = useState(true);
  const [topicsError, setTopicsError] = useState<string | null>(null);

  const [showAllHistory, setShowAllHistory] = useState(false);
  const [showAllSuggestions, setShowAllSuggestions] = useState(false);
  const [suggestionCategory, setSuggestionCategory] = useState<string>("all");

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res = await debateApi.getUserHistory();
      if (!res?.success || !Array.isArray(res.data)) throw new Error("Không thể tải lịch sử luyện tập.");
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
  const visibleHistory = showAllHistory ? practiced : practiced.slice(0, HISTORY_PREVIEW);

  const topicPath = (topic: Topic) => `/debater/topics/${topicIdOf(topic)}`;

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

      {/* ── Section B: Suggested Topics using shared TopicCard ── */}
      <section className="space-y-4" aria-labelledby="practice-suggestions-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="practice-suggestions-title" className={sectionTitle}>
            <Sparkles size={18} className="text-indigo-600 dark:text-cyan-400" aria-hidden="true" />
            <span>Chủ đề gợi ý</span>
          </h2>
          <Link
            to="/debater/topics"
            className="text-xs sm:text-sm font-semibold text-indigo-600 dark:text-cyan-400 hover:underline"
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
        <h2 id="practice-history-title" className={sectionTitle}>
          <History size={18} className="text-indigo-600 dark:text-cyan-400" aria-hidden="true" />
          <span>Lịch sử luyện tập</span>
        </h2>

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
        ) : practiced.length === 0 ? (
          <div data-testid="practiced-empty" className={emptyBox}>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Bạn chưa luyện chủ đề nào với AI
            </p>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Chọn một chủ đề gợi ý ở trên để bắt đầu. Chủ đề đã hoàn thành sẽ xuất hiện ở đây để bạn học lại.
            </p>
          </div>
        ) : (
          <>
            <ul className="space-y-3" data-testid="practiced-list">
              {visibleHistory.map((item) => {
                const source = findListedTopic(item, listed);
                const canRetry = Boolean(source);
                const thumb = resolveTopicIllustration(source ?? { title: item.title });
                return (
                  <li
                    key={item.key}
                    data-testid="practiced-topic"
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs transition hover:shadow-md"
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
                          <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                            {item.title}
                          </h3>
                          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            <span>Đã luyện {item.count} lần</span>
                            {formatDate(item.lastPracticedAt) && (
                              <span>Gần nhất: {formatDate(item.lastPracticedAt)}</span>
                            )}
                            {item.lastSide && (
                              <span>Lần trước: {item.lastSide === "PRO" ? "Ủng hộ" : "Phản đối"}</span>
                            )}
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
                      <div className="flex shrink-0 items-center gap-2">
                        <Link
                          to={`/debater/debate/${item.lastSessionId}/result`}
                          className="inline-flex min-h-10 items-center px-3 text-xs sm:text-sm font-medium text-indigo-600 dark:text-cyan-400 hover:underline"
                        >
                          Xem kết quả
                        </Link>
                        {source ? (
                          <Link
                            to={topicPath(source)}
                            state={{ topic: source, defaultSide: item.lastSide }}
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
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            {practiced.length > HISTORY_PREVIEW && (
              <ShowAllButton
                testId="history-show-all"
                expanded={showAllHistory}
                total={practiced.length}
                onToggle={() => setShowAllHistory((v) => !v)}
              />
            )}
          </>
        )}
      </section>
    </div>
  );
};

export default DebatePractice;
