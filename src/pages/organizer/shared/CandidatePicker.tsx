import React, { useEffect, useRef, useState } from "react";
import { Loader2, Search } from "lucide-react";
import organizerApi from "../../../api/organizerApi";
import { CandidatePurpose, CompetitionCandidate } from "../../../types";
import { fieldClass, primaryBtn } from "./organizerUi";

interface Props {
  competitionId: number | string;
  purpose: CandidatePurpose;
  /** Picked from the search, or typed as an email. */
  onPick: (target: { userId: number; label: string } | { email: string; label: string }) => void;
  busy?: boolean;
  submitLabel: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Search users (debounced 300ms) to add as participant or judge, or type an email. */
const CandidatePicker: React.FC<Props> = ({ competitionId, purpose, onPick, busy, submitLabel }) => {
  const [keyword, setKeyword] = useState("");
  const [results, setResults] = useState<CompetitionCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const reqRef = useRef(0);

  useEffect(() => {
    const term = keyword.trim();
    if (term.length < 2) {
      reqRef.current += 1; // drop any search still in flight
      setResults([]);
      setSearching(false);
      return;
    }
    const id = ++reqRef.current;
    setSearching(true);
    const timer = setTimeout(() => {
      organizerApi
        .getCandidates(competitionId, purpose, term)
        .then((res) => {
          if (reqRef.current === id) setResults(res?.success && Array.isArray(res.data) ? res.data : []);
        })
        .catch(() => {
          if (reqRef.current === id) setResults([]);
        })
        .finally(() => {
          if (reqRef.current === id) setSearching(false);
        });
    }, 300);
    return () => clearTimeout(timer);
  }, [keyword, competitionId, purpose]);

  const isEmail = EMAIL_RE.test(keyword.trim());
  const inputId = `candidate-search-${purpose}`;

  return (
    <div className="space-y-(--s-3)">
      <label htmlFor={inputId} className="text-(length:--text-callout) text-label-secondary">
        Tìm theo tên hoặc email
      </label>
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-(--s-3) top-1/2 -translate-y-1/2 text-label-tertiary" aria-hidden="true" />
        <input
          id={inputId}
          type="search"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="Nhập tên hoặc email..."
          autoComplete="off"
          className={`${fieldClass} pl-(--s-7)`}
        />
        {searching && (
          <Loader2 size={16} className="absolute right-(--s-3) top-1/2 -translate-y-1/2 animate-spin text-label-tertiary" aria-hidden="true" />
        )}
      </div>

      {results.length > 0 && (
        <ul aria-label="Kết quả tìm kiếm" className="max-h-64 divide-y divide-separator overflow-y-auto rounded-ap-md bg-canvas-secondary">
          {results.map((c) => (
            <li key={c.userId}>
              <button
                type="button"
                disabled={busy}
                onClick={() => onPick({ userId: c.userId, label: c.fullName || c.email })}
                className="flex w-full cursor-pointer items-center gap-(--s-3) px-(--s-3) py-(--s-2) text-left transition-colors hover:bg-accent-soft focus-visible:bg-accent-soft focus-visible:outline-none disabled:opacity-60"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-soft text-(length:--text-callout) font-semibold text-accent">
                  {c.avatarUrl ? (
                    <img src={c.avatarUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span aria-hidden="true">{(c.fullName || c.email || "?").charAt(0).toUpperCase()}</span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-(length:--text-callout) font-medium">{c.fullName}</span>
                  <span className="block truncate text-(length:--text-caption) text-label-secondary">{c.email}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {!searching && keyword.trim().length >= 2 && results.length === 0 && !isEmail && (
        <p className="text-(length:--text-caption) text-label-secondary">Không tìm thấy. Bạn có thể nhập đúng email để thêm.</p>
      )}

      {isEmail && (
        <button
          type="button"
          disabled={busy}
          onClick={() => onPick({ email: keyword.trim(), label: keyword.trim() })}
          className={primaryBtn}
        >
          {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
          {submitLabel} theo email {keyword.trim()}
        </button>
      )}
    </div>
  );
};

export default CandidatePicker;
