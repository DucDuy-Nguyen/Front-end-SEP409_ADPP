import React, { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, Loader2, Search } from "lucide-react";
import organizerApi from "../../../api/organizerApi";
import { CandidatePurpose, CompetitionCandidate } from "../../../types";
import { UserCodeTag } from "../../../components/common/UserCode";
import { formatUserCode, parseUserIdentifier } from "../../../utils/userCode";
import { fieldClass, primaryBtn } from "./organizerUi";
import { resolveAvatarUrl } from "../../../utils/avatarImage";

/** Who to add: picked from the search (userId), or typed as a public ID (userCode) or an email. */
export type CandidateTarget =
  | { userId: number; label: string }
  | { userCode: string; label: string }
  | { email: string; label: string };

/** The request body for a target (POST .../participants or .../judges). */
export const candidateBody = (t: CandidateTarget) =>
  "userId" in t ? { userId: t.userId } : "userCode" in t ? { userCode: t.userCode } : { email: t.email };

interface Props {
  competitionId: number | string;
  purpose: CandidatePurpose;
  onPick: (target: CandidateTarget) => void;
  busy?: boolean;
  submitLabel: string;
  /** The add failed (e.g. "Không tìm thấy người dùng có ID này."): shown right under the input. */
  error?: string;
}

/**
 * "ID người dùng hoặc email": a 5-character ID adds by { userCode }, anything with "@" by { email };
 * other text searches by name (debounced 300 ms) to pick from the results.
 */
const CandidatePicker: React.FC<Props> = ({ competitionId, purpose, onPick, busy, submitLabel, error }) => {
  const [keyword, setKeyword] = useState("");
  const [results, setResults] = useState<CompetitionCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const reqRef = useRef(0);
  const errorId = useId();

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

  const typed = parseUserIdentifier(keyword);
  const inputId = `candidate-search-${purpose}`;

  return (
    <div className="space-y-(--s-3)">
      <label htmlFor={inputId} className="text-(length:--text-callout) text-label-secondary">
        ID người dùng hoặc email
      </label>
      <div className="space-y-(--s-1)">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-(--s-3) top-1/2 -translate-y-1/2 text-label-tertiary" aria-hidden="true" />
          <input
            id={inputId}
            type="search"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Ví dụ: 47TH5 hoặc ten@email.com"
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className={`${fieldClass} pl-(--s-7) ${error ? "ring-2 ring-ap-danger/50" : ""}`}
          />
          {searching && (
            <Loader2 size={16} className="absolute right-(--s-3) top-1/2 -translate-y-1/2 animate-spin text-label-tertiary" aria-hidden="true" />
          )}
        </div>
        {error && (
          <p id={errorId} role="alert" data-testid="candidate-error" className="flex items-start gap-1.5 text-(length:--text-caption) text-ap-danger">
            <AlertCircle size={14} className="mt-px shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}
      </div>

      {typed && (
        <button
          type="button"
          disabled={busy}
          data-testid="candidate-add-typed"
          onClick={() =>
            onPick(
              "userCode" in typed
                ? { userCode: typed.userCode, label: formatUserCode(typed.userCode) }
                : { email: typed.email, label: typed.email }
            )
          }
          className={primaryBtn}
        >
          {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
          {"userCode" in typed ? `${submitLabel} theo ID ${formatUserCode(typed.userCode)}` : `${submitLabel} theo email ${typed.email}`}
        </button>
      )}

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
                  {resolveAvatarUrl(c.avatarUrl) ? (
                    <img src={resolveAvatarUrl(c.avatarUrl)!} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span aria-hidden="true">{(c.fullName || c.email || "?").charAt(0).toUpperCase()}</span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-(length:--text-callout) font-medium">{c.fullName}</span>
                  <span className="block truncate text-(length:--text-caption) text-label-secondary">
                    <UserCodeTag code={c.userCode} />
                    {c.userCode ? " · " : ""}
                    {c.email}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {!searching && keyword.trim().length >= 2 && results.length === 0 && !typed && (
        <p className="text-(length:--text-caption) text-label-secondary">Không tìm thấy. Bạn có thể nhập đúng ID 5 ký tự hoặc email để thêm.</p>
      )}
    </div>
  );
};

export default CandidatePicker;
