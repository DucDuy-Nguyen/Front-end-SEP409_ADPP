import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Library, Loader2, RefreshCw, Search, SearchX, X } from "lucide-react";
import evidenceBankApi from "../../../api/evidenceBankApi";
import AppToast from "../../../components/common/AppToast";
import EvidenceCard, { EvidenceCardSkeleton } from "../../../components/evidence/EvidenceCard";
import type { EvidenceFact, EvidenceFactPage, EvidenceSearchMode, EvidenceBankTopic } from "../../../types";
import {
  EVIDENCE_PAGE_SIZE,
  EVIDENCE_SEARCH_DEBOUNCE_MS,
  EVIDENCE_UNAVAILABLE_MESSAGE,
  isEvidenceUnavailable,
  isSameArticleAsPrevious,
  saveErrorMessage,
} from "../../../utils/evidenceBank";

type ListTab = "all" | "saved";

const MODES: { id: EvidenceSearchMode; label: string }[] = [
  { id: "keyword", label: "Từ khoá" },
  { id: "semantic", label: "Theo ý nghĩa" },
];

const EMPTY_TEXT = "Không tìm thấy dẫn chứng phù hợp. Thử 'Theo ý nghĩa' hoặc từ khoá khác.";

const pill = (active: boolean) =>
  `inline-flex min-h-11 cursor-pointer items-center gap-(--s-2) whitespace-nowrap rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium transition-colors duration-(--t-fast) focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
    active ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
  }`;

/** "Ngân hàng dẫn chứng": search the facts, filter by topic, save the useful ones. */
const EvidenceBank: React.FC = () => {
  const [topics, setTopics] = useState<EvidenceBankTopic[]>([]);
  const [topic, setTopic] = useState("");
  const [mode, setMode] = useState<EvidenceSearchMode>("keyword");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [tab, setTab] = useState<ListTab>("all");

  const [items, setItems] = useState<EvidenceFact[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [resultMode, setResultMode] = useState<EvidenceFactPage["mode"]>("keyword");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const requestId = useRef(0);
  const pending = useRef(new Set<number>());

  const q = debouncedQuery.trim();
  // "Theo ý nghĩa" needs words: without them the keyword list is shown
  const effectiveMode: EvidenceSearchMode = mode === "semantic" && q ? "semantic" : "keyword";

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query), EVIDENCE_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    evidenceBankApi
      .getTopics()
      .then((res) => setTopics(res?.success && Array.isArray(res.data) ? res.data : []))
      .catch(() => setTopics([]));
    evidenceBankApi
      .getSaved({ page: 1, pageSize: 1 })
      .then((res) => setSavedCount(res?.success && res.data ? res.data.total ?? null : null))
      .catch(() => setSavedCount(null));
  }, []);

  const load = useCallback(
    async (pageNumber: number) => {
      const id = ++requestId.current;
      const append = pageNumber > 1;
      if (append) setLoadingMore(true);
      else {
        setLoading(true);
        setError(null);
      }
      try {
        const res =
          tab === "saved"
            ? await evidenceBankApi.getSaved({ topic, page: pageNumber, pageSize: EVIDENCE_PAGE_SIZE })
            : await evidenceBankApi.getFacts({
                topic,
                q: q || undefined,
                mode: effectiveMode,
                page: pageNumber,
                pageSize: EVIDENCE_PAGE_SIZE,
              });
        if (id !== requestId.current) return;
        if (!res?.success || !res.data) throw res;
        const data = res.data;
        setItems((prev) => (append ? [...prev, ...data.items] : data.items));
        setPage(data.page ?? pageNumber);
        setHasMore(Boolean(data.hasMore));
        setTotal(data.total ?? null);
        setResultMode(data.mode);
        if (tab === "saved" && data.total !== null && data.total !== undefined && !topic) setSavedCount(data.total);
      } catch (err) {
        if (id !== requestId.current) return;
        const message = isEvidenceUnavailable(err)
          ? EVIDENCE_UNAVAILABLE_MESSAGE
          : (err as { message?: string })?.message || "Không tải được dẫn chứng. Vui lòng thử lại.";
        if (append) setToast(message);
        else {
          setItems([]);
          setHasMore(false);
          setError(message);
        }
      } finally {
        if (id === requestId.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [tab, topic, q, effectiveMode]
  );

  useEffect(() => {
    void load(1);
  }, [load]);

  const toggleSave = async (fact: EvidenceFact) => {
    if (pending.current.has(fact.factId)) return;
    pending.current.add(fact.factId);
    const saving = !fact.isSaved;
    const removedAt = items.findIndex((f) => f.factId === fact.factId);

    // Optimistic: flip it now (and drop it from "Đã lưu" when unsaving there)
    setItems((prev) =>
      tab === "saved" && !saving
        ? prev.filter((f) => f.factId !== fact.factId)
        : prev.map((f) => (f.factId === fact.factId ? { ...f, isSaved: saving } : f))
    );
    setSavedCount((c) => (c === null ? c : Math.max(0, c + (saving ? 1 : -1))));
    if (tab === "saved" && !saving) setTotal((t) => (t === null ? t : Math.max(0, t - 1)));

    try {
      const res = saving ? await evidenceBankApi.save(fact.factId) : await evidenceBankApi.unsave(fact.factId);
      if (!res?.success) throw res;
      setToast(saving ? "Đã lưu dẫn chứng" : "Đã bỏ lưu dẫn chứng");
    } catch (err) {
      // Roll back this card only (other saves may be in flight)
      setItems((prev) => {
        if (tab === "saved" && !saving) {
          if (prev.some((f) => f.factId === fact.factId)) return prev;
          const next = [...prev];
          next.splice(Math.max(0, Math.min(removedAt, next.length)), 0, fact);
          return next;
        }
        return prev.map((f) => (f.factId === fact.factId ? { ...f, isSaved: fact.isSaved } : f));
      });
      setSavedCount((c) => (c === null ? c : Math.max(0, c + (saving ? -1 : 1))));
      if (tab === "saved" && !saving) setTotal((t) => (t === null ? t : t + 1));
      setToast(saveErrorMessage(err, saving));
    } finally {
      pending.current.delete(fact.factId);
    }
  };

  const visibleTopics = topics.filter((t) => t.count > 0);
  const showSearch = tab === "all";

  return (
    <div className="mx-auto max-w-4xl space-y-(--s-6) pb-(--s-8) animate-fade-in motion-reduce:animate-none">
      <header className="space-y-(--s-2)">
        <p className="inline-flex items-center gap-(--s-2) text-(length:--text-callout) font-medium text-accent">
          <Library size={16} aria-hidden="true" />
          Dẫn chứng có nguồn
        </p>
        <h1 className="text-(length:--text-title) font-semibold leading-tight tracking-tight text-label">Ngân hàng dẫn chứng</h1>
        <p className="max-w-2xl text-(length:--text-body) leading-(--leading-body) text-label-secondary">
          Số liệu và sự kiện kèm nguồn để bạn dùng trong lập luận. Lưu lại những dẫn chứng hữu ích để mở lại nhanh.
        </p>
      </header>

      {/* Tất cả | Đã lưu */}
      <div role="tablist" aria-label="Danh sách dẫn chứng" className="inline-flex gap-1 rounded-ap-pill bg-canvas-secondary p-1">
        {(["all", "saved"] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`evidence-tab-${id}`}
            aria-selected={tab === id}
            aria-controls="evidence-panel"
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                e.preventDefault();
                const next = id === "all" ? "saved" : "all";
                setTab(next);
                document.getElementById(`evidence-tab-${next}`)?.focus();
              }
            }}
            className={pill(tab === id)}
          >
            {id === "all" ? "Tất cả" : `Đã lưu${savedCount !== null ? ` (${savedCount})` : ""}`}
          </button>
        ))}
      </div>

      {showSearch && (
        <div className="flex flex-col gap-(--s-3) sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-(--s-4) top-1/2 -translate-y-1/2 text-label-tertiary" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={mode === "semantic" ? "Mô tả ý bạn cần, ví dụ: tác hại của mạng xã hội với giấc ngủ" : "Tìm theo từ khoá, nguồn…"}
              aria-label="Tìm dẫn chứng"
              className="h-11 w-full rounded-ap-md bg-canvas-secondary pl-11 pr-11 text-(length:--text-body) text-label placeholder:text-label-tertiary focus:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Xoá nội dung tìm kiếm"
                className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-label-tertiary hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
              >
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>

          <div role="radiogroup" aria-label="Cách tìm" className="inline-flex shrink-0 gap-1 self-start rounded-ap-pill bg-canvas-secondary p-1 sm:self-auto">
            {MODES.map((m, index) => (
              <button
                key={m.id}
                id={`evidence-mode-${m.id}`}
                type="button"
                role="radio"
                aria-checked={mode === m.id}
                tabIndex={mode === m.id ? 0 : -1}
                onClick={() => setMode(m.id)}
                onKeyDown={(e) => {
                  if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)) return;
                  e.preventDefault();
                  const next = MODES[(index + 1) % MODES.length].id;
                  setMode(next);
                  document.getElementById(`evidence-mode-${next}`)?.focus();
                }}
                className={pill(mode === m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {showSearch && mode === "semantic" && !q && (
        <p className="-mt-(--s-3) text-(length:--text-callout) text-label-secondary">
          Nhập nội dung để tìm theo ý nghĩa. Trong lúc chờ, danh sách hiện theo từ khoá.
        </p>
      )}

      {visibleTopics.length > 0 && (
        <div role="group" aria-label="Lọc theo chủ đề" className="-mx-4 flex gap-(--s-2) overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {[{ code: "", label: "Tất cả chủ đề", count: null as number | null }, ...visibleTopics].map((t) => {
            const active = topic === t.code;
            return (
              <button
                key={t.code || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => setTopic(t.code)}
                className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-(--s-2) rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium transition-colors duration-(--t-fast) focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                  active ? "bg-accent text-accent-contrast" : "bg-canvas-secondary text-label-secondary hover:text-label"
                }`}
              >
                <span>{t.label}</span>
                {t.count !== null && (
                  <span className={`text-(length:--text-caption) ${active ? "text-accent-contrast/80" : "text-label-tertiary"}`}>{t.count}</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <section id="evidence-panel" role="tabpanel" aria-labelledby={`evidence-tab-${tab}`} aria-busy={loading} className="space-y-(--s-4)">
        {!loading && !error && items.length > 0 && resultMode === "keyword" && total !== null && (
          <p data-testid="evidence-total" className="text-(length:--text-callout) text-label-secondary">
            {total.toLocaleString("vi-VN")} kết quả
          </p>
        )}

        {loading ? (
          <div className="space-y-(--s-4)" aria-label="Đang tải dẫn chứng">
            {[0, 1, 2].map((i) => (
              <EvidenceCardSkeleton key={i} />
            ))}
          </div>
        ) : error ? (
          <div role="alert" className="flex flex-col items-center gap-(--s-3) rounded-ap-xl bg-canvas-secondary px-(--s-5) py-(--s-8) text-center">
            <AlertCircle size={28} className="text-ap-warning" aria-hidden="true" />
            <p className="max-w-md text-(length:--text-body) text-label">{error}</p>
            <button
              type="button"
              onClick={() => void load(1)}
              className="inline-flex min-h-11 cursor-pointer items-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-5) text-(length:--text-callout) font-medium text-accent-contrast transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40"
            >
              <RefreshCw size={16} aria-hidden="true" />
              Thử lại
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-(--s-3) rounded-ap-xl bg-canvas-secondary px-(--s-5) py-(--s-8) text-center">
            <SearchX size={28} className="text-label-tertiary" aria-hidden="true" />
            <p data-testid="evidence-empty" className="max-w-md text-(length:--text-body) text-label-secondary">
              {tab === "saved" ? "Bạn chưa lưu dẫn chứng nào. Bấm biểu tượng dấu trang trên một dẫn chứng để lưu." : EMPTY_TEXT}
            </p>
          </div>
        ) : (
          <>
            <ul className="space-y-(--s-4)">
              {items.map((fact, index) => (
                <li key={fact.factId}>
                  <EvidenceCard
                    fact={fact}
                    sameArticle={isSameArticleAsPrevious(items, index)}
                    onToggleSave={(f) => void toggleSave(f)}
                    onCopied={(ok) => setToast(ok ? "Đã sao chép trích dẫn" : "Không sao chép được. Hãy chọn và sao chép thủ công.")}
                  />
                </li>
              ))}
            </ul>
            {hasMore && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => void load(page + 1)}
                  disabled={loadingMore}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-(--s-2) rounded-ap-pill px-(--s-5) text-(length:--text-callout) font-medium text-accent shadow-[inset_0_0_0_1px_var(--accent)] transition-colors hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:cursor-wait disabled:opacity-60"
                >
                  {loadingMore && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                  Xem thêm
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {toast && <AppToast message={toast} onClose={() => setToast(null)} />}
    </div>
  );
};

export default EvidenceBank;
