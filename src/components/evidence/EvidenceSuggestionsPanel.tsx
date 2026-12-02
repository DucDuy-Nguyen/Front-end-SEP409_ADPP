import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, ExternalLink, RefreshCw, Search, SearchX, X } from "lucide-react";
import evidenceBankApi from "../../api/evidenceBankApi";
import type { EvidenceFact, EvidenceSuggestions } from "../../types";
import EvidenceCard, { EvidenceCardSkeleton } from "./EvidenceCard";
import {
  EVIDENCE_BANK_PATH,
  EVIDENCE_NOT_ALLOWED_IN_COMPETITION,
  EVIDENCE_SEARCH_DEBOUNCE_MS,
  EVIDENCE_UNAVAILABLE_MESSAGE,
  evidenceErrorCode,
  evidenceErrorStatus,
  isEvidenceUnavailable,
  isSameArticleAsPrevious,
  saveErrorMessage,
} from "../../utils/evidenceBank";

// Results stay while the learner is in the room: switching tabs does not ask again.
// Key: sessionId → (query, "" = the motion's suggestions) → result. The room clears its
// entry when it closes; at most a few rooms are kept in case that never happens.
const cache = new Map<number, Map<string, EvidenceSuggestions>>();
/** What was typed in the search box, so it is still there when the tab opens again. */
const lastQuery = new Map<number, string>();
const MAX_CACHED_SESSIONS = 5;

export const clearEvidenceSuggestionsCache = (sessionId?: number) => {
  if (sessionId === undefined) {
    cache.clear();
    lastQuery.clear();
  } else {
    cache.delete(sessionId);
    lastQuery.delete(sessionId);
  }
};

const readCache = (sessionId: number, q: string) => cache.get(sessionId)?.get(q) ?? null;
const writeCache = (sessionId: number, q: string, value: EvidenceSuggestions) => {
  if (!cache.has(sessionId)) {
    // Forget the oldest room first
    while (cache.size >= MAX_CACHED_SESSIONS) cache.delete(cache.keys().next().value as number);
    cache.set(sessionId, new Map());
  }
  cache.get(sessionId)!.set(q, value);
};
/** A bookmark changed: every cached list of this room shows it. */
const markSavedInCache = (sessionId: number, factId: number, isSaved: boolean) => {
  cache.get(sessionId)?.forEach((value, key, map) => {
    if (value.items.some((f) => f.factId === factId)) {
      map.set(key, { ...value, items: value.items.map((f) => (f.factId === factId ? { ...f, isSaved } : f)) });
    }
  });
};

const errorText = (err: unknown): string => {
  const code = evidenceErrorCode(err);
  if (code === EVIDENCE_NOT_ALLOWED_IN_COMPETITION) return "Không dùng ngân hàng dẫn chứng trong trận đấu của giải.";
  if (code === "NOT_PARTICIPANT") return "Bạn không tham gia trận này nên không xem được gợi ý dẫn chứng.";
  if (isEvidenceUnavailable(err)) return EVIDENCE_UNAVAILABLE_MESSAGE;
  if (evidenceErrorStatus(err) === 404) return "Không tìm thấy phiên tranh biện này.";
  return (err as { message?: string })?.message || "Không tải được gợi ý dẫn chứng.";
};

export interface EvidenceSuggestionsPanelProps {
  sessionId: number;
}

/** "Dẫn chứng" tab of the practice room: facts for the motion, a quick search, bookmarks. */
const EvidenceSuggestionsPanel: React.FC<EvidenceSuggestionsPanelProps> = ({ sessionId }) => {
  const [query, setQuery] = useState(() => lastQuery.get(sessionId) ?? "");
  const [q, setQ] = useState(() => (lastQuery.get(sessionId) ?? "").trim());
  const [data, setData] = useState<EvidenceSuggestions | null>(() => readCache(sessionId, q));
  const [loading, setLoading] = useState(() => !readCache(sessionId, q));
  const [error, setError] = useState<{ text: string; retry: boolean } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const requestId = useRef(0);
  const pending = useRef(new Set<number>());

  useEffect(() => {
    lastQuery.set(sessionId, query);
  }, [sessionId, query]);

  useEffect(() => {
    const t = window.setTimeout(() => setQ(query.trim()), EVIDENCE_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [query]);

  const load = useCallback(
    async (force = false) => {
      const id = ++requestId.current;
      const cached = force ? null : readCache(sessionId, q);
      if (cached) {
        setData(cached);
        setError(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await evidenceBankApi.getSessionSuggestions(sessionId, q ? { q } : {});
        if (id !== requestId.current) return;
        if (!res?.success || !res.data) throw res;
        writeCache(sessionId, q, res.data);
        setData(res.data);
      } catch (err) {
        if (id !== requestId.current) return;
        const code = evidenceErrorCode(err);
        const status = evidenceErrorStatus(err);
        setData(null);
        // A refusal (competition, not a player, no session) does not change by trying again
        setError({ text: errorText(err), retry: !(status === 403 || status === 404 || code === EVIDENCE_NOT_ALLOWED_IN_COMPETITION) });
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    },
    [sessionId, q]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const setSavedHere = (factId: number, isSaved: boolean) => {
    markSavedInCache(sessionId, factId, isSaved);
    setData((prev) => (prev ? { ...prev, items: prev.items.map((f) => (f.factId === factId ? { ...f, isSaved } : f)) } : prev));
  };

  const toggleSave = async (fact: EvidenceFact) => {
    if (pending.current.has(fact.factId)) return;
    pending.current.add(fact.factId);
    const saving = !fact.isSaved;
    setSavedHere(fact.factId, saving);
    try {
      const res = saving ? await evidenceBankApi.save(fact.factId) : await evidenceBankApi.unsave(fact.factId);
      if (!res?.success) throw res;
      setToast(saving ? "Đã lưu dẫn chứng" : "Đã bỏ lưu dẫn chứng");
    } catch (err) {
      setSavedHere(fact.factId, !saving);
      setToast(saveErrorMessage(err, saving));
    } finally {
      pending.current.delete(fact.factId);
    }
  };

  const items = data?.items ?? [];

  return (
    <div className="space-y-(--s-4)">
      <div className="space-y-(--s-2)">
        <div className="relative">
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-(--s-3) top-1/2 -translate-y-1/2 text-label-tertiary" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm dẫn chứng khác…"
            aria-label="Tìm dẫn chứng cho trận này"
            className="h-11 w-full rounded-ap-md bg-canvas-secondary pl-9 pr-10 text-(length:--text-callout) text-label placeholder:text-label-tertiary focus:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Xoá tìm kiếm, quay lại gợi ý theo đề"
              className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-label-tertiary hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
        <a
          href={EVIDENCE_BANK_PATH}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Mở ngân hàng dẫn chứng (mở tab mới)"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-ap-sm text-(length:--text-callout) font-medium text-accent hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
        >
          Mở ngân hàng dẫn chứng
          <ExternalLink size={14} aria-hidden="true" />
        </a>
      </div>

      {data && !loading && !error && (
        <p data-testid="evidence-suggestions-heading" className="text-(length:--text-callout) text-label-secondary">
          {q ? (
            <>Kết quả cho “{q}”</>
          ) : (
            <>
              Gợi ý cho đề: <span className="font-medium text-label">{data.motion}</span>
            </>
          )}
        </p>
      )}

      <div aria-busy={loading} className="space-y-(--s-3)">
        {loading ? (
          [0, 1, 2].map((i) => <EvidenceCardSkeleton key={i} compact />)
        ) : error ? (
          <div role="alert" className="flex flex-col items-center gap-(--s-3) rounded-ap-lg bg-canvas-secondary p-(--s-5) text-center">
            <AlertCircle size={22} className="text-ap-warning" aria-hidden="true" />
            <p className="text-(length:--text-callout) text-label">{error.text}</p>
            {error.retry && (
              <button
                type="button"
                onClick={() => void load(true)}
                className="inline-flex min-h-11 cursor-pointer items-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-5) text-(length:--text-callout) font-medium text-accent-contrast hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40"
              >
                <RefreshCw size={15} aria-hidden="true" />
                Thử lại
              </button>
            )}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-(--s-2) rounded-ap-lg bg-canvas-secondary p-(--s-5) text-center">
            <SearchX size={22} className="text-label-tertiary" aria-hidden="true" />
            <p className="text-(length:--text-callout) text-label-secondary">Không tìm thấy dẫn chứng phù hợp. Thử từ khoá khác.</p>
          </div>
        ) : (
          <ul className="space-y-(--s-3)">
            {items.map((fact, index) => (
              <li key={fact.factId}>
                <EvidenceCard
                  fact={fact}
                  compact
                  showTopic={false}
                  sameArticle={isSameArticleAsPrevious(items, index)}
                  onToggleSave={(f) => void toggleSave(f)}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      {toast && (
        <p role="status" aria-live="polite" className="sr-only">
          {toast}
        </p>
      )}
      {toast && <ToastTimer onDone={() => setToast(null)} text={toast} />}
    </div>
  );
};

/** A small inline note (the room has no room for a floating toast over the composer). */
const ToastTimer: React.FC<{ text: string; onDone: () => void }> = ({ text, onDone }) => {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t = window.setTimeout(() => done.current(), 3000);
    return () => window.clearTimeout(t);
  }, [text]);
  return (
    <p aria-hidden="true" className="sticky bottom-0 rounded-ap-pill bg-elevated/90 px-(--s-4) py-(--s-2) text-center text-(length:--text-callout) font-medium shadow-ap-md backdrop-blur-xl">
      {text}
    </p>
  );
};

export default EvidenceSuggestionsPanel;
