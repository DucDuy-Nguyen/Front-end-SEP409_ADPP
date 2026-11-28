import React, { useState, useMemo, useEffect } from "react";
import {
  BookOpen,
  Cpu,
  LayoutGrid,
  List,
  Search,
  Sparkles,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import Pagination from "../../../components/common/Pagination";
import TopicCard from "../../../components/topic/TopicCard";
import { AdppMascot, EmptyState } from "../../../components/common";
import { Topic } from "../../../types";
import { difficultyOf } from "../../../utils/topicDifficulty";
import { useDebounce } from "../../../hooks/useDebounce";
import topicApi from "../../../api/topicApi";
import { TOPIC_CATEGORIES, normalizeTopicCategory } from "../../../constants/topicCategories";
import criticalThinking3D from "../../../assets/images/critical-thinking-3d.webp";

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  education: BookOpen,
  technology: Cpu,
  society: Users,
};

const DIFFICULTIES = ["Tất cả", "Dễ", "Trung bình", "Khó"] as const;

const Topics: React.FC = () => {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Tất cả");
  const [selectedDifficulty, setSelectedDifficulty] = useState<(typeof DIFFICULTIES)[number]>("Tất cả");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 9;

  const debouncedSearch = useDebounce(searchTerm, 300);
  const categories = ["Tất cả", ...TOPIC_CATEGORIES.map((c) => c.label)];

  const fetchTopics = async () => {
    setLoading(true);
    try {
      const res = await topicApi.getAll({
        pageNumber: 1,
        pageSize: 100,
        isActive: true,
      });

      if (res && res.success && res.data) {
        setTopics(res.data.items || []);
      }
    } catch {
      setTopics([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTopics();
  }, []);

  const filteredTopics = useMemo(() => {
    return topics.filter((topic) => {
      const title = topic.title || "";
      const motion = topic.motion || topic.description || "";
      const matchSearch =
        title.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
        motion.toLowerCase().includes(debouncedSearch.toLowerCase());

      const matchCategory =
        selectedCategory === "Tất cả" ||
        normalizeTopicCategory(topic.category) === normalizeTopicCategory(selectedCategory);

      const matchDifficulty =
        selectedDifficulty === "Tất cả" ||
        difficultyOf(topic.difficulty).label === selectedDifficulty;

      return matchSearch && matchCategory && matchDifficulty;
    });
  }, [topics, debouncedSearch, selectedCategory, selectedDifficulty]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { "Tất cả": topics.length };
    for (const c of TOPIC_CATEGORIES) {
      counts[c.label] = topics.filter((t) => normalizeTopicCategory(t.category) === c.code).length;
    }
    return counts;
  }, [topics]);

  const hasFilter =
    searchTerm.trim() !== "" || selectedCategory !== "Tất cả" || selectedDifficulty !== "Tất cả";

  const clearFilters = () => {
    setSearchTerm("");
    setSelectedCategory("Tất cả");
    setSelectedDifficulty("Tất cả");
    setCurrentPage(1);
  };

  const totalPages = Math.ceil(filteredTopics.length / pageSize) || 1;
  const paginatedTopics = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredTopics.slice(start, start + pageSize);
  }, [filteredTopics, currentPage, pageSize]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10 animate-fade-in motion-reduce:animate-none">
      {/* Compact Illustrated Banner (~180-210px on desktop) */}
      <section className="relative overflow-hidden rounded-3xl border border-indigo-200/80 dark:border-indigo-800/50 bg-gradient-to-r from-indigo-50 via-sky-50/90 to-cyan-50/80 dark:from-indigo-950/60 dark:via-slate-900 dark:to-cyan-950/40 px-6 py-6 sm:px-8">
        <div className="relative z-10 grid grid-cols-1 items-center gap-6 md:grid-cols-12">
          <div className="space-y-2 md:col-span-8">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 dark:bg-slate-900/90 px-3 py-1 text-[11px] font-semibold text-indigo-700 dark:text-cyan-300 shadow-xs">
              <Sparkles className="h-3.5 w-3.5" />
              Thư viện chủ đề ADPP
            </span>
            <h1 className="text-2xl sm:text-3xl lg:text-[32px] font-semibold leading-tight tracking-tight text-slate-900 dark:text-white">
              Khám phá chủ đề tranh biện
            </h1>
            <p className="max-w-xl text-sm sm:text-base text-slate-600 dark:text-slate-300">
              Lựa chọn kiến nghị theo lĩnh vực yêu thích và bắt đầu luyện tập phản biện ngay.
            </p>
            {!loading && (
              <div className="pt-1 flex flex-wrap items-center gap-3 text-xs font-semibold text-indigo-700 dark:text-cyan-300">
                <span className="rounded-full bg-white/85 dark:bg-slate-900/80 px-3 py-1 shadow-xs" aria-live="polite">
                  {filteredTopics.length} chủ đề
                </span>
              </div>
            )}
          </div>

          <div className="hidden md:flex md:col-span-4 items-center justify-end gap-3">
            <AdppMascot mood="welcome" size="sm" />
            <img
              src={criticalThinking3D}
              alt="Minh họa 3D thư viện chủ đề tranh biện"
              className="h-36 w-auto object-contain drop-shadow-[0_14px_20px_rgba(79,70,229,0.18)]"
            />
          </div>
        </div>
      </section>

      {/* Search & Filters */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div role="search" className="relative flex-1">
            <Search
              size={18}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Tìm kiếm chủ đề"
              placeholder="Tìm kiếm chủ đề, kiến nghị..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="h-11 w-full rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-11 pr-11 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 [&::-webkit-search-cancel-button]:hidden"
            />
            {searchTerm && (
              <button
                type="button"
                aria-label="Xoá từ khoá"
                onClick={() => {
                  setSearchTerm("");
                  setCurrentPage(1);
                }}
                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Difficulty Filter + Grid/List Toggle */}
          <div className="flex items-center gap-2">
            <select
              aria-label="Lọc theo độ khó"
              value={selectedDifficulty}
              onChange={(e) => {
                setSelectedDifficulty(e.target.value as (typeof DIFFICULTIES)[number]);
                setCurrentPage(1);
              }}
              className="h-11 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 outline-none focus:border-indigo-500"
            >
              {DIFFICULTIES.map((diff) => (
                <option key={diff} value={diff}>
                  {diff === "Tất cả" ? "Mọi độ khó" : `Độ khó: ${diff}`}
                </option>
              ))}
            </select>

            <div className="hidden sm:inline-flex rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label="Hiển thị dạng lưới"
                className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                  viewMode === "grid"
                    ? "bg-[#172554] text-white dark:bg-indigo-600"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                }`}
              >
                <LayoutGrid size={15} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                aria-label="Hiển thị dạng danh sách"
                className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                  viewMode === "list"
                    ? "bg-[#172554] text-white dark:bg-indigo-600"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                }`}
              >
                <List size={15} />
              </button>
            </div>
          </div>
        </div>

        {/* Category Filter Chips with Icons */}
        <div className="flex gap-2 overflow-x-auto pb-1 sidebar-scroll" role="group" aria-label="Lọc theo danh mục">
          {categories.map((cat) => {
            const isActive = selectedCategory === cat;
            const catCode = normalizeTopicCategory(cat) ?? "";
            const CatIcon = CATEGORY_ICONS[catCode];
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={isActive}
                onClick={() => {
                  setSelectedCategory(cat);
                  setCurrentPage(1);
                }}
                className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-xs sm:text-sm font-medium transition-all active:scale-[0.97] ${
                  isActive
                    ? "bg-[#172554] text-white shadow-sm dark:bg-indigo-600"
                    : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-indigo-300 hover:text-slate-900"
                }`}
              >
                {CatIcon && <CatIcon size={14} aria-hidden="true" />}
                <span>{cat}</span>
                {!loading && (
                  <span className={`text-xs ${isActive ? "opacity-80" : "text-slate-400"}`}>
                    {categoryCounts[cat] ?? 0}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading Skeleton with 16:9 Cover Area */}
      {loading ? (
        <div
          role="status"
          aria-label="Đang tải danh sách chủ đề tranh biện từ máy chủ..."
          className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
        >
          {Array.from({ length: 6 }, (_, i) => (
            <div
              key={i}
              className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs"
            >
              <div className="aspect-video w-full animate-pulse bg-slate-200/80 dark:bg-slate-800" />
              <div className="space-y-3 p-5">
                <div className="h-5 w-4/5 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
                <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
              </div>
            </div>
          ))}
          <span className="sr-only">Đang tải danh sách chủ đề tranh biện từ máy chủ...</span>
        </div>
      ) : paginatedTopics.length === 0 ? (
        <EmptyState
          variant="mascot"
          title="Chưa có chủ đề tranh biện nào phù hợp."
          description="Hãy thử tìm kiếm với từ khóa khác hoặc chuyển sang danh mục Tất cả."
          action={
            hasFilter ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-10 cursor-pointer items-center rounded-full bg-[#172554] px-5 text-xs sm:text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Xoá bộ lọc
              </button>
            ) : undefined
          }
        />
      ) : (
        <div
          className={
            viewMode === "list"
              ? "grid grid-cols-1 gap-4"
              : "grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
          }
        >
          {paginatedTopics.map((topic) => {
            const topicId = topic.topicId ?? topic.id;
            return (
              <TopicCard
                key={String(topicId)}
                topic={topic}
                to={`/debater/topics/${topicId}`}
                ctaLabel="Chi tiết"
                layout={viewMode}
              />
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {!loading && totalPages > 1 && (
        <div className="flex justify-center pt-4">
          <Pagination
            appearance="apple"
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
          />
        </div>
      )}
    </div>
  );
};

export default Topics;
