import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { AlertCircle, Check, Clock, Loader2, Search, UserPlus, Users, X } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import type { InvitationCandidate, PendingTeamInvitation } from "../../../types";
import { formatDateTime } from "../../../utils/formatDate";
import { UserCodeTag } from "../../common/UserCode";

/** Wait this long after the last keystroke before searching. */
export const INVITE_SEARCH_DEBOUNCE_MS = 300;

export const CANCEL_TO_INVITE_HINT = "Hủy lời mời hiện tại để mời người khác";

const errorText = (err: unknown, fallback: string) => {
  const message = (err as { message?: unknown } | null)?.message;
  return typeof message === "string" && message.trim() ? message : fallback;
};

const statusOf = (err: unknown) => {
  const e = err as { status?: unknown; statusCode?: unknown } | null;
  return Number(e?.status ?? e?.statusCode ?? 0);
};

const Avatar: React.FC<{ name: string; url?: string | null }> = ({ name, url }) => {
  const [broken, setBroken] = useState(false);
  const initial = (name.trim().charAt(0) || "?").toUpperCase();
  return (
    <span
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-soft text-(length:--text-callout) font-semibold text-accent"
    >
      {url && !broken ? (
        <img src={url} alt="" className="h-full w-full object-cover" onError={() => setBroken(true)} />
      ) : (
        initial
      )}
    </span>
  );
};

interface Props {
  competitionId: number | string;
  teamId: number | string;
  /** A short message for the page's toast ("Đã gửi lời mời tới …", "Đã hủy lời mời", the Backend's error). */
  onToast: (message: string) => void;
  /** The team's invitations changed: the page reloads the team. */
  onChanged?: () => void;
}

type SearchState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "done"; items: InvitationCandidate[] };

/**
 * The captain of a 2v2 team invites the teammate. A team has at most one invitation waiting:
 * it is shown on top ("Lời mời đang chờ", with "Hủy lời mời"), and while it waits nobody else can be invited.
 * Below, a search by name or ID (GET .../invitation-candidates, 300 ms after typing stops).
 */
const TeamInviteSearch: React.FC<Props> = ({ competitionId, teamId, onToast, onChanged }) => {
  const inputId = useId();
  const hintId = useId();
  const pendingTitleId = useId();
  const lockedHintId = useId();
  const [query, setQuery] = useState("");
  const [state, setState] = useState<SearchState>({ kind: "idle" });
  const [pending, setPending] = useState<PendingTeamInvitation | null>(null);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  // The invitation being sent: every "Mời" is off at once (a ref too, so a double click in the same tick is ignored)
  const [invitingId, setInvitingId] = useState<number | null>(null);
  const invitingRef = useRef(false);
  // Only the answer of the latest search is shown (an older one may come back later)
  const latestSearchRef = useRef(0);
  const callbacks = useRef({ onToast, onChanged });
  callbacks.current = { onToast, onChanged };

  const trimmed = query.trim();
  const queryRef = useRef(trimmed);
  queryRef.current = trimmed;

  const loadPending = useCallback(async () => {
    try {
      const res = await competitionApi.getPendingInvitation(competitionId, teamId);
      // A failed read (success: false) keeps what is shown: hiding a real invitation would invite into a 409
      if (res?.success) setPending(res.data ?? null);
    } catch {
      // Unknown: keep what is shown; the next action reloads it
    }
  }, [competitionId, teamId]);

  const runSearch = useCallback(
    async (q: string) => {
      const search = ++latestSearchRef.current;
      if (!q) {
        setState({ kind: "idle" });
        return;
      }
      try {
        const res = await competitionApi.getInvitationCandidates(competitionId, teamId, q);
        if (search !== latestSearchRef.current) return;
        if (res?.success) setState({ kind: "done", items: Array.isArray(res.data) ? res.data.slice(0, 10) : [] });
        else setState({ kind: "error", message: errorText(res, "Không tìm được người dùng. Vui lòng thử lại.") });
      } catch (err) {
        if (search !== latestSearchRef.current) return;
        setState({ kind: "error", message: errorText(err, "Không tìm được người dùng. Vui lòng thử lại.") });
      }
    },
    [competitionId, teamId]
  );

  // The pending invitation, when the screen opens
  useEffect(() => {
    void loadPending();
  }, [loadPending]);

  // The search, 300 ms after typing stops (the skeleton shows only for a new query, not for a reload)
  useEffect(() => {
    if (!trimmed) {
      ++latestSearchRef.current;
      setState({ kind: "idle" });
      return;
    }
    const timer = setTimeout(() => {
      setState({ kind: "loading" });
      void runSearch(trimmed);
    }, INVITE_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [trimmed, runSearch]);

  // After an invitation or a cancel: the pending card and the "Mời" buttons (canInvite) both change
  const reloadAll = async () => {
    await Promise.all([loadPending(), queryRef.current ? runSearch(queryRef.current) : Promise.resolve()]);
    callbacks.current.onChanged?.();
  };

  const invite = async (candidate: InvitationCandidate) => {
    if (invitingRef.current || !candidate.userCode) return;
    invitingRef.current = true;
    setInvitingId(candidate.userId);
    try {
      const res = await competitionApi.sendTeamInvitation(competitionId, teamId, { userCode: candidate.userCode });
      if (res?.success) {
        callbacks.current.onToast(`Đã gửi lời mời tới ${candidate.fullName}`);
      } else {
        callbacks.current.onToast(errorText(res, "Gửi lời mời thất bại."));
      }
      await reloadAll();
    } catch (err) {
      callbacks.current.onToast(errorText(err, "Gửi lời mời thất bại."));
      // 409: someone was invited meanwhile (another tab): show who
      if (statusOf(err) === 409) await reloadAll();
    } finally {
      invitingRef.current = false;
      setInvitingId(null);
    }
  };

  const cancelPending = async () => {
    if (!pending || cancelling) return;
    setCancelling(true);
    try {
      const res = await competitionApi.cancelTeamInvitation(competitionId, teamId, pending.requestId);
      if (res?.success === false) {
        callbacks.current.onToast(errorText(res, "Không hủy được lời mời."));
      } else {
        callbacks.current.onToast("Đã hủy lời mời");
      }
    } catch (err) {
      callbacks.current.onToast(errorText(err, "Không hủy được lời mời."));
    } finally {
      setConfirmingCancel(false);
      setCancelling(false);
      await reloadAll();
    }
  };

  const locked = pending !== null;
  // formatDateTime answers "" for a missing or invalid date: then no "Gửi lúc"
  const sentAt = pending?.createdAt ? formatDateTime(pending.createdAt) : "";

  return (
    <div className="space-y-(--s-4)">
      {pending && (
        <section
          aria-labelledby={pendingTitleId}
          data-testid="pending-invitation"
          className="space-y-(--s-3) rounded-ap-lg bg-canvas-secondary p-(--s-4)"
        >
          <h3 id={pendingTitleId} className="flex items-center gap-1.5 text-(length:--text-caption) font-medium text-label-secondary">
            <Clock size={13} aria-hidden="true" />
            Lời mời đang chờ
          </h3>
          <div className="flex items-center gap-(--s-3)">
            <Avatar key={pending.avatarUrl ?? ""} name={pending.userName} url={pending.avatarUrl} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-(length:--text-callout) font-semibold text-label">{pending.userName}</span>
              <span className="block text-(length:--text-caption) tabular-nums text-label-secondary">
                <UserCodeTag code={pending.userCode} />
                {sentAt && <>{pending.userCode ? " · " : ""}Gửi lúc {sentAt}</>}
              </span>
            </span>
          </div>

          {confirmingCancel ? (
            <div role="group" aria-label="Xác nhận hủy lời mời" className="space-y-(--s-2) border-t border-separator pt-(--s-3)">
              <p className="text-(length:--text-callout) font-medium text-label">Hủy lời mời gửi tới {pending.userName}?</p>
              <div className="flex flex-wrap justify-end gap-(--s-2)">
                <button
                  type="button"
                  onClick={() => setConfirmingCancel(false)}
                  disabled={cancelling}
                  className="inline-flex min-h-9 cursor-pointer items-center rounded-ap-pill px-(--s-4) text-(length:--text-caption) font-medium text-accent transition-colors duration-(--t-fast) hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:opacity-50"
                >
                  Giữ lại
                </button>
                <button
                  type="button"
                  onClick={() => void cancelPending()}
                  disabled={cancelling}
                  data-testid="pending-invitation-confirm-cancel"
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-ap-pill bg-ap-danger px-(--s-4) text-(length:--text-caption) font-medium text-white transition-[opacity,transform] duration-(--t-fast) hover:opacity-90 active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ap-danger/40 disabled:opacity-50"
                >
                  {cancelling && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
                  Hủy lời mời
                </button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setConfirmingCancel(true)}
                data-testid="pending-invitation-cancel"
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-ap-pill px-(--s-4) text-(length:--text-caption) font-medium text-ap-danger transition-colors duration-(--t-fast) hover:bg-ap-danger/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ap-danger/30"
              >
                <X size={13} aria-hidden="true" />
                Hủy lời mời
              </button>
            </div>
          )}
        </section>
      )}

      <div className="space-y-(--s-3)">
        <label htmlFor={inputId} className="sr-only">
          Tìm đồng đội theo tên hoặc ID
        </label>
        <div className="relative">
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute left-(--s-3) top-1/2 -translate-y-1/2 text-label-tertiary"
          />
          <input
            id={inputId}
            type="search"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nhập tên hoặc ID"
            aria-describedby={hintId}
            data-testid="invite-search-input"
            className="h-11 w-full rounded-ap-md bg-canvas-secondary pl-10 pr-(--s-3) text-(length:--text-body) text-label placeholder:text-label-tertiary transition-shadow duration-(--t-fast) focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
          />
        </div>

        {/* Said once per search, not the whole list again */}
        <p id={hintId} role="status" className="sr-only">
          {state.kind === "idle"
            ? "Tìm đồng đội theo tên hoặc ID"
            : state.kind === "loading"
              ? "Đang tìm"
              : state.kind === "done"
                ? state.items.length === 0
                  ? "Không tìm thấy người phù hợp"
                  : `${state.items.length} kết quả`
                : ""}
        </p>

        <div className="min-h-[9.5rem]">
          {state.kind === "idle" && (
            <p data-testid="invite-search-idle" className="flex flex-col items-center gap-(--s-2) py-(--s-6) text-center text-(length:--text-callout) text-label-secondary">
              <Users size={22} className="text-label-tertiary" aria-hidden="true" />
              Tìm đồng đội theo tên hoặc ID
            </p>
          )}

          {state.kind === "loading" && (
            <ul data-testid="invite-search-loading" aria-busy="true" aria-label="Đang tìm" className="space-y-(--s-1)">
              {[0, 1, 2].map((i) => (
                <li key={i} className="flex items-center gap-(--s-3) rounded-ap-md p-(--s-2)">
                  <span className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-canvas-secondary motion-reduce:animate-none" />
                  <span className="flex-1 space-y-1.5">
                    <span className="block h-3.5 w-2/5 animate-pulse rounded-full bg-canvas-secondary motion-reduce:animate-none" />
                    <span className="block h-3 w-1/5 animate-pulse rounded-full bg-canvas-secondary motion-reduce:animate-none" />
                  </span>
                </li>
              ))}
            </ul>
          )}

          {state.kind === "error" && (
            <p role="alert" data-testid="invite-search-error" className="flex items-start gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout) text-label">
              <AlertCircle size={16} className="mt-0.5 shrink-0 text-ap-danger" aria-hidden="true" />
              {state.message}
            </p>
          )}

          {state.kind === "done" && state.items.length === 0 && (
            <p data-testid="invite-search-empty" className="py-(--s-6) text-center text-(length:--text-callout) text-label-secondary">
              Không tìm thấy người phù hợp
            </p>
          )}

          {state.kind === "done" && state.items.length > 0 && (
            <>
              {(locked || state.items.some((c) => c.canInvite === false && !c.hasPendingRequest)) && (
                <p id={lockedHintId} data-testid="invite-locked-hint" className="mb-(--s-2) text-(length:--text-caption) text-label-secondary">
                  {CANCEL_TO_INVITE_HINT}
                </p>
              )}
              <ul aria-label="Kết quả tìm kiếm" className="max-h-80 space-y-(--s-1) overflow-y-auto">
                {state.items.map((c) => {
                  const alreadyInvited = c.hasPendingRequest || pending?.userId === c.userId;
                  // No public ID from the Backend: nothing to send the invitation with
                  const blocked = !alreadyInvited && (c.canInvite === false || locked || !c.userCode);
                  const busy = invitingId === c.userId;
                  return (
                    <li
                      key={c.userId}
                      data-testid={`invite-candidate-${c.userId}`}
                      className="flex items-center gap-(--s-3) rounded-ap-md p-(--s-2) transition-colors duration-(--t-fast) hover:bg-canvas-secondary"
                    >
                      <Avatar key={c.avatarUrl ?? ""} name={c.fullName} url={c.avatarUrl} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-(length:--text-callout) font-semibold text-label">{c.fullName}</span>
                        <UserCodeTag code={c.userCode} className="block text-(length:--text-caption) text-label-secondary" />
                      </span>
                      <button
                        type="button"
                        onClick={() => void invite(c)}
                        disabled={alreadyInvited || blocked || invitingId !== null}
                        title={blocked ? CANCEL_TO_INVITE_HINT : undefined}
                        aria-label={alreadyInvited ? `Đã mời ${c.fullName}` : `Mời ${c.fullName}`}
                        aria-describedby={blocked ? lockedHintId : undefined}
                        className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-ap-pill px-(--s-4) text-(length:--text-caption) font-medium transition-[background-color,transform] duration-(--t-fast) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40 ${
                          alreadyInvited
                            ? "cursor-default bg-canvas-secondary text-label-secondary"
                            : "cursor-pointer bg-accent text-accent-contrast hover:bg-accent-hover active:scale-[0.97] motion-reduce:active:scale-100 disabled:cursor-not-allowed disabled:opacity-50"
                        }`}
                      >
                        {alreadyInvited ? (
                          <Check size={13} aria-hidden="true" />
                        ) : busy ? (
                          <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <UserPlus size={13} aria-hidden="true" />
                        )}
                        {alreadyInvited ? "Đã mời" : "Mời"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default TeamInviteSearch;
