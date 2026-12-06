import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { AlertCircle, Check, Loader2, Lock, MoreHorizontal, UserMinus, Users, X } from "lucide-react";
import organizerApi from "../../../../api/organizerApi";
import competitionApi from "../../../../api/competitionApi";
import { useCompetitionUpdated } from "../../../../hooks/useCompetitionStarted";
import { useNotificationCreated } from "../../../../hooks/useNotificationCreated";
import type { OrganizerTeam, OrganizerTeamPlayer, OrganizerTeamsResponse } from "../../../../types";
import { UserCodeTag } from "../../../../components/common/UserCode";
import AppToast from "../../../../components/common/AppToast";
import ConfirmSheet from "../../shared/ConfirmSheet";
import { formatUserCode } from "../../../../utils/userCode";
import { badge, errorMessage, primaryBtn, secondaryBtn, surface } from "../../shared/organizerUi";

/** The filters of the list (segmented control), in this order. */
export const TEAM_FILTERS = [
  { id: "all", label: "Tất cả", statuses: null, empty: "Chưa có đội nào đăng ký." },
  { id: "Pending", label: "Chờ duyệt", statuses: ["Pending"], empty: "Chưa có đội nào chờ duyệt." },
  { id: "Active", label: "Đã duyệt", statuses: ["Active"], empty: "Chưa có đội nào được duyệt." },
  { id: "Forming", label: "Đang lập", statuses: ["Forming"], empty: "Không có đội nào đang lập." },
  { id: "Rejected", label: "Bị từ chối", statuses: ["Rejected"], empty: "Không có đội nào bị từ chối." },
  { id: "out", label: "Đã rút/Bị loại", statuses: ["Withdrawn", "Removed"], empty: "Không có đội nào rút hoặc bị loại." },
] as const;
type FilterId = (typeof TEAM_FILTERS)[number]["id"];

const STATUS_BADGE: Record<string, { label: string; tone: string }> = {
  Forming: { label: "Đang lập", tone: "bg-canvas-secondary text-label-secondary" },
  Pending: { label: "Chờ duyệt", tone: "bg-ap-warning/15 text-label" },
  Active: { label: "Đã duyệt", tone: "bg-ap-success/15 text-label" },
  Rejected: { label: "Bị từ chối", tone: "bg-ap-danger/10 text-ap-danger" },
  Withdrawn: { label: "Đã rút", tone: "bg-canvas-secondary text-label-tertiary" },
  Removed: { label: "Bị loại", tone: "bg-ap-danger/10 text-ap-danger" },
};

/** A team may be removed while it is still in the competition. */
const REMOVABLE = ["Forming", "Pending", "Active", "Rejected"];

const inFilter = (status: string, filter: FilterId) => {
  const statuses = TEAM_FILTERS.find((f) => f.id === filter)?.statuses as readonly string[] | null | undefined;
  return !statuses || statuses.includes(status);
};

const countOf = (data: OrganizerTeamsResponse, filter: FilterId) => {
  if (filter === "all") return data.teams.length;
  const statuses = TEAM_FILTERS.find((f) => f.id === filter)?.statuses ?? [];
  return statuses.reduce((sum, s) => sum + (data.counts?.[s as keyof OrganizerTeamsResponse["counts"]] ?? 0), 0);
};

/** Captain and teammate, whether the Backend sends { captain, member } or members[] with isCaptain. */
const playersOf = (team: OrganizerTeam): { captain: OrganizerTeamPlayer | null; teammate: OrganizerTeamPlayer | null } => {
  const list = team.members ?? [];
  // No isCaptain flag at all: the first player is the captain
  const captain = team.captain ?? list.find((m) => m.isCaptain) ?? (list.some((m) => m.isCaptain) ? null : list[0] ?? null);
  const teammate = team.member ?? list.find((m) => !m.isCaptain && m.userId !== captain?.userId) ?? null;
  return { captain, teammate };
};

const Avatar: React.FC<{ name: string; url?: string | null }> = ({ name, url }) => {
  const [broken, setBroken] = useState(false);
  return (
    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-soft text-(length:--text-callout) font-semibold text-accent">
      {url && !broken ? (
        <img src={url} alt="" className="h-full w-full object-cover" onError={() => setBroken(true)} />
      ) : (
        (name.trim().charAt(0) || "?").toUpperCase()
      )}
    </span>
  );
};

const PlayerRow: React.FC<{ player: OrganizerTeamPlayer; captain?: boolean }> = ({ player, captain }) => (
  <li className="flex items-center gap-(--s-3) py-(--s-2)">
    <Avatar name={player.fullName} url={player.avatarUrl} />
    <div className="min-w-0 flex-1">
      <p className="flex flex-wrap items-center gap-x-(--s-2) gap-y-0.5">
        <span className="truncate font-medium">{player.fullName}</span>
        {captain && <span className={`${badge} bg-accent-soft text-accent`}>Đội trưởng</span>}
        {player.isActive === false && (
          <span className={`${badge} bg-ap-danger/10 text-ap-danger`}>
            <Lock size={11} aria-hidden="true" />
            Tài khoản bị khoá
          </span>
        )}
      </p>
      <p className="flex flex-wrap items-center gap-x-(--s-2) text-(length:--text-caption) text-label-secondary">
        <UserCodeTag code={player.userCode} prefix="ID " copyable />
        {player.email && <span className="truncate">{player.email}</span>}
      </p>
    </div>
  </li>
);

/** "Loại đội khỏi giải" behind a small "…" menu (a destructive action, one click further). */
const TeamMenu: React.FC<{ teamName: string; disabled: boolean; onRemove: () => void }> = ({ teamName, disabled, onRemove }) => {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const itemRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    itemRef.current?.focus();
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Thao tác khác với đội ${teamName}`}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-label-secondary transition-colors duration-(--t-fast) hover:bg-canvas-secondary hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:opacity-50"
      >
        <MoreHorizontal size={18} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={`Thao tác với đội ${teamName}`}
          className="absolute right-0 z-20 mt-1 min-w-52 rounded-ap-md bg-elevated p-1 shadow-ap-lg animate-fade-in motion-reduce:animate-none"
        >
          <button
            ref={itemRef}
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onRemove();
            }}
            className="flex w-full cursor-pointer items-center gap-(--s-2) rounded-ap-sm px-(--s-3) py-(--s-2) text-left text-(length:--text-callout) font-medium text-ap-danger hover:bg-ap-danger/10 focus-visible:bg-ap-danger/10 focus-visible:outline-none"
          >
            <UserMinus size={16} aria-hidden="true" />
            Loại đội khỏi giải
          </button>
        </div>
      )}
    </div>
  );
};

type PendingAction = { kind: "reject" | "remove"; team: OrganizerTeam };

interface Props {
  competitionId: number;
  /** The competition's owner (a judge only looks: no actions, whatever the Backend says). */
  isOwner: boolean;
  /** Teams were approved, rejected or removed: the page refreshes its "chờ duyệt" count. */
  onChanged?: () => void;
}

/**
 * "Quản lý đội" of a TEAM competition: every team with its players, filtered by status, and what the organizer may
 * do with it (approve / reject a pending team, remove a team).
 */
const TeamsTab: React.FC<Props> = ({ competitionId, isOwner, onChanged }) => {
  const [data, setData] = useState<OrganizerTeamsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [filter, setFilter] = useState<FilterId>("all");
  // "Chờ duyệt" opens first when there is something to review (once; the organizer's choice wins after that)
  const filterChosenRef = useRef(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<PendingAction | null>(null);
  const [confirmError, setConfirmError] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const segmentRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const onChangedRef = useRef(onChanged);
  onChangedRef.current = onChanged;

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const res = await organizerApi.getTeams(competitionId);
      if (res?.success && res.data) {
        const next = { ...res.data, teams: Array.isArray(res.data.teams) ? res.data.teams : [], counts: res.data.counts ?? {} };
        setData(next);
        if (!filterChosenRef.current) {
          filterChosenRef.current = true;
          if ((next.counts.Pending ?? 0) > 0) setFilter("Pending");
        }
      } else {
        setLoadError(res?.message || "Không tải được danh sách đội.");
      }
    } catch (err) {
      setLoadError(errorMessage(err, "Không tải được danh sách đội."));
    } finally {
      setLoading(false);
    }
  }, [competitionId]);

  useEffect(() => {
    void load();
  }, [load]);

  useCompetitionUpdated((e) => {
    if (Number(e.competitionId) !== competitionId) return;
    if (e.kind === "slots") {
      void load();
      onChangedRef.current?.();
    }
  });

  useNotificationCreated((n) => {
    const notifCompId = Number((n.data as { competitionId?: unknown } | null)?.competitionId);
    if (notifCompId !== competitionId) return;
    if (n.type === "TEAM_REGISTRATION_SUBMITTED" || n.type === "TEAM_WITHDRAWN" || n.type === "TEAM_MEMBER_LEFT") {
      void load();
      onChangedRef.current?.();
    }
  });

  const done = async (message: string) => {
    setToast(message);
    await load();
    onChangedRef.current?.();
  };

  const approve = async (team: OrganizerTeam) => {
    setBusyId(team.teamId);
    setActionError("");
    try {
      const res = await competitionApi.approveTeam(competitionId, team.teamId);
      if (res?.success === false) {
        setActionError(res.message || "Không duyệt được đội.");
        return;
      }
      await done(`Đã duyệt đội ${team.teamName}`);
    } catch (err) {
      // e.g. "Competition has reached maximum team capacity."
      setActionError(errorMessage(err, "Không duyệt được đội."));
    } finally {
      setBusyId(null);
    }
  };

  const runConfirmed = async () => {
    if (!confirm) return;
    const { kind, team } = confirm;
    setBusyId(team.teamId);
    setConfirmError("");
    try {
      const res =
        kind === "reject"
          ? await competitionApi.rejectTeam(competitionId, team.teamId)
          : await competitionApi.removeTeam(competitionId, team.teamId);
      if (res?.success === false) {
        setConfirmError(res.message || "Thao tác không thành công.");
        return;
      }
      setConfirm(null);
      await done(kind === "reject" ? `Đã từ chối đơn của đội ${team.teamName}` : `Đã loại đội ${team.teamName} khỏi giải`);
    } catch (err) {
      setConfirmError(errorMessage(err, "Thao tác không thành công.")); // stays in the open sheet
    } finally {
      setBusyId(null);
    }
  };

  const chooseFilter = (id: FilterId) => {
    filterChosenRef.current = true;
    setFilter(id);
  };
  const onSegmentKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = TEAM_FILTERS.length - 1;
    const next = e.key === "ArrowRight" ? (index === last ? 0 : index + 1) : e.key === "ArrowLeft" ? (index === 0 ? last : index - 1) : null;
    if (next === null) return;
    e.preventDefault();
    chooseFilter(TEAM_FILTERS[next].id);
    segmentRefs.current[next]?.focus();
  };

  if (loading) {
    return (
      <div role="status" className={`${surface} flex items-center justify-center gap-(--s-2) p-(--s-6) text-label-secondary`}>
        <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
        Đang tải danh sách đội...
      </div>
    );
  }

  if (!data) {
    return (
      <div role="alert" className="flex items-center justify-between gap-(--s-3) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
        <span className="flex items-center gap-(--s-2)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          {loadError}
        </span>
        <button type="button" onClick={() => void load()} className="cursor-pointer font-medium text-accent hover:underline">
          Thử lại
        </button>
      </div>
    );
  }

  const canReview = isOwner && data.canReview;
  const canRemove = isOwner && data.canRemove;
  const shown = data.teams.filter((t) => inFilter(String(t.status), filter));
  const activeFilter = TEAM_FILTERS.find((f) => f.id === filter)!;

  return (
    <div className="space-y-(--s-4)">
      <div className="flex flex-wrap items-baseline justify-between gap-(--s-2)">
        <h2 data-testid="teams-approved-summary" className="text-(length:--text-headline) font-semibold">
          {data.capacity != null ? `Đã duyệt ${data.approvedCount}/${data.capacity} đội` : `Đã duyệt ${data.approvedCount} đội`}
        </h2>
      </div>

      <div className="-mx-(--s-4) overflow-x-auto px-(--s-4) sm:mx-0 sm:px-0">
        <div role="tablist" aria-label="Lọc đội theo trạng thái" className="inline-flex gap-1 rounded-ap-pill bg-canvas-secondary p-1">
          {TEAM_FILTERS.map((f, i) => {
            const selected = filter === f.id;
            const count = countOf(data, f.id);
            return (
              <button
                key={f.id}
                ref={(el) => {
                  segmentRefs.current[i] = el;
                }}
                id={`teams-filter-${f.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls="teams-panel"
                aria-label={`${f.label}, ${count} đội`}
                tabIndex={selected ? 0 : -1}
                onClick={() => chooseFilter(f.id)}
                onKeyDown={(e) => onSegmentKeyDown(e, i)}
                className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-(--s-2) whitespace-nowrap rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                  selected ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
                }`}
              >
                {f.label}
                <span aria-hidden="true" className={`min-w-5 rounded-full px-1.5 text-center text-(length:--text-caption) tabular-nums ${selected ? "bg-accent-soft text-accent" : "text-label-tertiary"}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {loadError && (
        <div role="alert" className="flex items-center justify-between gap-(--s-3) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <span className="flex items-center gap-(--s-2)">
            <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
            {loadError}
          </span>
          <button type="button" onClick={() => void load()} className="cursor-pointer font-medium text-accent hover:underline">
            Thử lại
          </button>
        </div>
      )}

      {actionError && (
        <div role="alert" className="flex items-start gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="mt-0.5 shrink-0 text-ap-danger" aria-hidden="true" />
          <span className="min-w-0 flex-1">{actionError}</span>
          <button type="button" aria-label="Đóng thông báo lỗi" onClick={() => setActionError("")} className="shrink-0 cursor-pointer text-label-secondary hover:text-label">
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      <div id="teams-panel" role="tabpanel" aria-labelledby={`teams-filter-${filter}`}>
        {shown.length === 0 ? (
          <div data-testid="teams-empty" className={`${surface} space-y-(--s-2) px-(--s-6) py-(--s-7) text-center`}>
            <Users size={26} className="mx-auto text-label-tertiary" aria-hidden="true" />
            <p className="text-(length:--text-callout) text-label-secondary">{activeFilter.empty}</p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-(--s-3) lg:grid-cols-2">
            {shown.map((team) => {
              const status = String(team.status);
              const { captain, teammate } = playersOf(team);
              const busy = busyId === team.teamId;
              const showReview = canReview && status === "Pending";
              const showRemove = canRemove && REMOVABLE.includes(status);
              return (
                <li key={team.teamId} data-testid={`team-card-${team.teamId}`} className={`${surface} flex flex-col gap-(--s-3) p-(--s-5)`}>
                  <div className="flex items-start justify-between gap-(--s-2)">
                    <div className="flex min-w-0 flex-wrap items-center gap-(--s-2)">
                      <h3 className="truncate text-(length:--text-headline) font-semibold leading-(--leading-snug)">{team.teamName}</h3>
                      <span data-testid="team-status" className={`${badge} ${STATUS_BADGE[status]?.tone ?? "bg-canvas-secondary text-label-secondary"}`}>
                        {STATUS_BADGE[status]?.label ?? status}
                      </span>
                    </div>
                    {showRemove && <TeamMenu teamName={team.teamName} disabled={busyId !== null} onRemove={() => { setConfirm({ kind: "remove", team }); setConfirmError(""); }} />}
                  </div>

                  <ul aria-label={`Người chơi của đội ${team.teamName}`} className="divide-y divide-separator">
                    {captain && <PlayerRow player={captain} captain />}
                    {teammate ? (
                      <PlayerRow player={teammate} />
                    ) : (
                      <li data-testid="no-teammate" className="py-(--s-2) text-(length:--text-callout) text-label-tertiary">
                        Chưa có đồng đội
                        {team.invitedUser && (
                          <span className="block text-(length:--text-caption) text-label-secondary">
                            Đang mời: {team.invitedUser.fullName}
                            {team.invitedUser.userCode ? ` · ${formatUserCode(team.invitedUser.userCode)}` : ""}
                          </span>
                        )}
                      </li>
                    )}
                  </ul>

                  {showReview && (
                    <div className="mt-auto flex flex-wrap justify-end gap-(--s-2) border-t border-separator pt-(--s-3)">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirm({ kind: "reject", team });
                          setConfirmError("");
                        }}
                        disabled={busyId !== null}
                        aria-label={`Từ chối đội ${team.teamName}`}
                        className={`${secondaryBtn} text-ap-danger`}
                      >
                        <X size={16} aria-hidden="true" />
                        Từ chối
                      </button>
                      <button
                        type="button"
                        onClick={() => void approve(team)}
                        disabled={busyId !== null}
                        aria-label={`Duyệt đội ${team.teamName}`}
                        className={primaryBtn}
                      >
                        {busy && !confirm ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
                        Duyệt
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {confirm && (
        <ConfirmSheet
          title={confirm.kind === "reject" ? `Từ chối đội ${confirm.team.teamName}?` : `Loại đội ${confirm.team.teamName} khỏi giải?`}
          message={
            confirm.kind === "reject"
              ? "Đội trưởng sẽ thấy đơn bị từ chối và có thể đổi đồng đội rồi gửi lại."
              : "Đội sẽ không còn thi đấu trong giải này. Thao tác này không hoàn tác được."
          }
          confirmLabel={confirm.kind === "reject" ? "Từ chối" : "Loại đội"}
          destructive
          busy={busyId === confirm.team.teamId}
          error={confirmError}
          onConfirm={() => void runConfirmed()}
          onCancel={() => setConfirm(null)}
        />
      )}

      {toast && <AppToast message={toast} onClose={() => setToast(null)} />}
    </div>
  );
};

export default TeamsTab;
