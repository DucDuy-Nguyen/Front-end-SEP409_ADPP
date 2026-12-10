import React, { useCallback, useEffect, useState } from "react";
import { formatUserCode } from "../../../../utils/userCode";
import { AlertCircle, AlertTriangle, CheckCircle2, DoorClosed, DoorOpen, Info, Loader2, Play, PlayCircle, RotateCcw, X } from "lucide-react";
import { useAuth } from "../../../../hooks/useAuth";
import competitionApi from "../../../../api/competitionApi";
import organizerApi from "../../../../api/organizerApi";
import CompetitionTopicPicker from "../../../../components/competition/match/CompetitionTopicPicker";
import CompetitionBracketView from "../../../../components/competition/bracket/CompetitionBracketView";
import { seatsFromBracket, type Seats } from "../../../../components/competition/bracket/seating";
import BracketSeatingBoard from "./BracketSeatingBoard";
import ConfirmSheet from "../../shared/ConfirmSheet";
import DialogError from "../../shared/DialogError";
import AppToast from "../../../../components/common/AppToast";
import CompetitionFormModal from "../../../../components/competition/management/CompetitionFormModal";
import { closeRegistrationConfirm, openRegistrationConfirm, startConfirm } from "../../shared/competitionActions";
import ScheduleSheet from "../../shared/ScheduleSheet";
import ForfeitSheet from "../../shared/ForfeitSheet";
import CheckInStatus from "../../../../components/competition/common/CheckInStatus";
import { useCompetitionUpdated, useMyMatchEvents } from "../../../../hooks/useCompetitionStarted";
import { isBefore } from "../../../../utils/competitionTime";
import StartMatchSheet, { type StartMatchTarget } from "../../shared/StartMatchSheet";
import ReadyWaitStep, { readyProgressOf } from "../../shared/ReadyWaitStep";
import MatchTimingSection from "../../../../components/competition/match/MatchTimingSection";
import { slotText } from "../../../../components/competition/bracket/BracketMatchCard";
import { Link } from "react-router-dom";
import { reviewPath, useFromHere, watchPath } from "../../shared/organizerNav";
import { CalendarClock } from "lucide-react";
import { formatMatchTime } from "../../../../utils/competitionTime";
import type { OrganizerMatchItem } from "../../../../types";
import { Bracket, BracketMatch, CompetitionDetail, CompetitionJudge } from "../../../../types";
import { dangerBtn, errorMessage, primaryBtn, secondaryBtn } from "../../shared/organizerUi";
import { hasNoJudge, isAssignedTo, NO_JUDGE_LABEL } from "../../shared/matchAccess";

interface Props {
  competition: CompetitionDetail;
  judges: CompetitionJudge[];
  isOwner: boolean;
  /** A judge of this competition: on the matches assigned to them only, sees check-in, prepare, start, forfeit and grading. */
  isJudge?: boolean;
  /** The competition status changed (draw, start). */
  onChanged?: () => void | Promise<void>;
}

const NO_JUDGE_ASSIGN = ["Bye", "Completed", "Cancelled"];

const BracketTab: React.FC<Props> = ({ competition, judges, isOwner, isJudge = false, onChanged }) => {
  const { user: currentUser } = useAuth();
  const id = competition.competitionId;
  const ownerId = competition.createdBy ?? (isOwner ? currentUser?.userId : null);
  const invitedJudges = judges.filter((j) => ownerId == null || Number(j.userId) !== Number(ownerId));
  const myId = currentUser?.userId ?? null;
  const fromHere = useFromHere();
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [preparing, setPreparing] = useState<BracketMatch | null>(null);
  const [topicChoice, setTopicChoice] = useState("");
  // The bracket as the tab sees it: decides between seating and the read view
  const [bracket, setBracket] = useState<Bracket | null>(null);
  const [bracketLoaded, setBracketLoaded] = useState(false);
  const [seedSeats, setSeedSeats] = useState<Seats | null>(null);
  const [confirm, setConfirmState] = useState<"reseat" | "start" | "close" | "open" | null>(null);
  // Error of the open sheet or dialog, shown inside it
  const [dialogError, setDialogError] = useState("");
  const setConfirm = (next: "reseat" | "start" | "close" | "open" | null) => {
    setConfirmState(next);
    setDialogError("");
    setDeadlineFix(false);
  };
  /** Opening failed for the registration window: offer to edit it. */
  const [deadlineFix, setDeadlineFix] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [toast, setToast] = useState("");

  const fetchBracket = useCallback(async () => {
    try {
      const res = await competitionApi.getBracket(id, true);
      setBracket(res?.success && res.data ? res.data : null);
    } catch {
      setBracket(null); // the read view below shows the error
    } finally {
      setBracketLoaded(true);
    }
  }, [id]);

  // The bracket has no canStart: take it (and the session status) from the organizer list
  const [orgMatches, setOrgMatches] = useState<Map<number, OrganizerMatchItem>>(new Map());
  const fetchOrgMatches = useCallback(async () => {
    if (!isOwner && !isJudge) return;
    try {
      const res = await organizerApi.getMatches({ competitionId: id });
      setOrgMatches(new Map((res?.success && Array.isArray(res.data) ? res.data : []).map((m) => [m.matchId, m])));
    } catch {
      setOrgMatches(new Map());
    }
  }, [id, isOwner, isJudge]);
  useEffect(() => {
    void fetchOrgMatches();
  }, [fetchOrgMatches, reloadKey]);

  const [scheduling, setScheduling] = useState<BracketMatch | null>(null);
  const [starting, setStarting] = useState<StartMatchTarget | null>(null);
  const [forfeiting, setForfeiting] = useState<BracketMatch | null>(null);

  useCompetitionUpdated((e) => {
    if (Number(e.competitionId) !== id) return;
    if (e.kind === "bracket" || e.kind === "cancelled" || e.kind === "judges") {
      reload();
    }
  });

  // Live: a check-in updates the marks at once; a forfeit reloads everything
  useMyMatchEvents({
    onCheckIn: (e) => {
      if (e.competitionId != null && e.competitionId !== id) return;
      setOrgMatches((prev) => {
        const cur = prev.get(e.matchId);
        if (!cur) return prev;
        const next = new Map(prev);
        next.set(e.matchId, {
          ...cur,
          checkIn: {
            ...(cur.checkIn ?? { proReady: false, conReady: false }),
            proReady: e.proReady,
            conReady: e.conReady,
            ...(Array.isArray(e.readyUserIds) ? { readyUserIds: e.readyUserIds } : {}),
            ...(typeof e.totalPlayers === "number" ? { totalPlayers: e.totalPlayers } : {}),
          },
          // Someone still missing: no retry. Everyone here: ask the server (it decides canStart).
          canStart: e.proReady && e.conReady ? cur.canStart : false,
        });
        return next;
      });
      if (e.proReady && e.conReady) void fetchOrgMatches();
    },
    onForfeited: (e) => {
      if (e.competitionId === id) reload();
    },
    // The topic was revealed (the match is now running): its footer changes
    onTopicRevealed: (e) => {
      if (Number(e.competitionId) === Number(id)) void fetchOrgMatches();
    },
  });

  useEffect(() => {
    void fetchBracket();
  }, [fetchBracket, reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  /** inDialog: the error goes into the open sheet or dialog instead of the top of the tab. */
  const run = async (key: string, action: () => Promise<unknown>, done: string, statusChanged = false, inDialog = false) => {
    setBusy(key);
    setError("");
    setDialogError("");
    setDeadlineFix(false);
    setNotice("");
    try {
      await action();
    } catch (err) {
      (inDialog ? setDialogError : setError)(errorMessage(err));
      setDeadlineFix(key === "open" && (err as { status?: number })?.status === 409);
      setBusy(null);
      return false;
    }
    setNotice(done);
    reload();
    try {
      if (statusChanged) await onChanged?.();
    } finally {
      setBusy(null);
    }
    return true;
  };

  const start = async () => {
    if (await run("start", () => competitionApi.startCompetition(id), "", true, true)) {
      setConfirm(null);
      setNotice("");
      setToast("Đã bắt đầu giải");
    }
  };

  /** Undo the draw and go back to seating, with everyone in the seat they had. */
  const reseat = async () => {
    // Set before the reload, so the board mounts with the old seats
    setSeedSeats(bracket ? seatsFromBracket(bracket) : null);
    const ok = await run("reseat", () => competitionApi.deleteBracket(id), "Đã hủy sơ đồ. Bạn có thể xếp lại.", true, true);
    if (ok) setConfirm(null);
    else setSeedSeats(null);
  };

  // Never the numeric userId: the name, else the public ID, else just "Giám khảo"
  const judgeName = (userId: number) => {
    const judge = judges.find((j) => j.userId === userId);
    return judge?.fullName || (judge?.userCode ? `Giám khảo ${formatUserCode(judge.userCode)}` : "Giám khảo");
  };

  const assign = (m: BracketMatch, value: string) => {
    const ownerUserId = currentUser?.userId != null ? Number(currentUser.userId) : null;
    void run(
      `judge-${m.matchId}`,
      () => organizerApi.assignMatchJudge(id, m.matchId, value === "" ? ownerUserId : Number(value)),
      value === "" ? `Đã bỏ phân công giám khảo trận ${m.bracketPosition}.` : `Đã giao trận ${m.bracketPosition} cho ${judgeName(Number(value))}.`
    );
  };

  const openPrepare = (m: BracketMatch) => {
    setPreparing(m);
    setDialogError("");
    setTopicChoice("");
  };

  const prepare = async () => {
    if (!preparing || !topicChoice) return;
    const ok = await run(
      `prep-${preparing.matchId}`,
      () => competitionApi.prepareDebate(preparing.matchId, { topicId: Number(topicChoice) }),
      `Đã chuẩn bị phiên cho trận ${preparing.bracketPosition}.`,
      false,
      true
    );
    if (ok) setPreparing(null);
  };

  const renderActions = (b: Bracket) => {
    if (!isOwner || b.isPreview || b.competitionStatus !== "RegistrationClosed" || b.rounds.length === 0) return null;
    return (
      <>
        <button type="button" onClick={() => setConfirm("start")} disabled={busy !== null} className={primaryBtn}>
          <Play size={16} aria-hidden="true" /> Bắt đầu giải
        </button>
        <button type="button" onClick={() => setConfirm("reseat")} disabled={busy !== null} className={dangerBtn}>
          <RotateCcw size={16} aria-hidden="true" /> Xếp lại sơ đồ
        </button>
      </>
    );
  };

  const seating = isOwner && bracket?.isPreview === true && bracket.competitionStatus === "RegistrationClosed";

  // Before seating is possible: what the owner has to do first
  const doOpen = async (inSheet: boolean) => {
    if (await run("open", () => competitionApi.openRegistration(id), "Đã mở đăng ký.", true, inSheet)) setConfirm(null);
  };
  const doClose = async (inSheet: boolean) => {
    if (await run("close", () => competitionApi.closeRegistration(id), "Đã đóng đăng ký. Bạn có thể xếp sơ đồ.", true, inSheet)) setConfirm(null);
  };
  const openRegistration = () => (openRegistrationConfirm(competition) ? setConfirm("open") : void doOpen(false));
  const closeRegistration = () => (closeRegistrationConfirm(competition) ? setConfirm("close") : void doClose(false));

  const fixDeadline = (
    <button
      type="button"
      onClick={() => {
        setConfirm(null);
        setEditOpen(true);
      }}
      className="min-h-9 shrink-0 cursor-pointer rounded-ap-pill bg-elevated px-(--s-4) text-(length:--text-callout) font-medium text-accent shadow-ap-sm hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
    >
      Sửa hạn đăng ký
    </button>
  );
  const nextStep = (() => {
    if (!isOwner || !bracket?.isPreview) return null;
    if (bracket.competitionStatus === "Draft") {
      return {
        text: "Mở đăng ký rồi đóng đăng ký để bắt đầu xếp sơ đồ",
        action: (
          <button type="button" onClick={openRegistration} disabled={busy !== null} className={primaryBtn}>
            {busy === "open" && !confirm ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <DoorOpen size={16} aria-hidden="true" />}
            Mở đăng ký
          </button>
        ),
      };
    }
    if (bracket.competitionStatus === "OpenRegistration") {
      return {
        text: `Đóng đăng ký để xếp người vào sơ đồ (${bracket.entrantCount} người đã duyệt)`,
        action: (
          <button type="button" onClick={closeRegistration} disabled={busy !== null} className={primaryBtn}>
            {busy === "close" && !confirm ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <DoorClosed size={16} aria-hidden="true" />}
            Đóng đăng ký
          </button>
        ),
      };
    }
    return null;
  })();

  const matchLabel = (m: BracketMatch) => `Trận ${m.bracketPosition} · ${slotText(m.pro)} vs ${slotText(m.con)}`;
  const smallBtn =
    "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-ap-pill px-(--s-3) text-(length:--text-caption) font-medium transition-colors duration-(--t-fast) focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30";
  const softBtn = `${smallBtn} bg-accent-soft text-accent hover:bg-accent/15`;
  const linkBtn = "text-(length:--text-caption) font-medium text-accent hover:underline focus-visible:outline-none focus-visible:underline";

  /** Under each card: time, judge, then the one next step for this match. */
  const renderMatchFooter = (m: BracketMatch) => {
    const status = String(m.status);
    // A judge only acts on the matches assigned to them: the others show no footer at all
    const mine = isAssignedTo(m.assignedJudgeUserId, myId);
    if ((!isOwner && !(isJudge && mine)) || ["Completed", "Bye", "Cancelled"].includes(status)) return null;
    const noJudge = hasNoJudge(m.assignedJudgeUserId, ownerId);
    const org = orgMatches.get(m.matchId);
    const sessionId = m.debateSessionId ?? org?.debateSessionId ?? null;
    const sessionStatus = org?.debateSessionStatus ?? m.debateSessionStatus ?? null;
    const scheduledAt = org?.scheduledAt ?? m.scheduledAt ?? null;
    const checkIn = org?.checkIn ?? m.checkIn ?? null;
    // Every player ready while the session is still Waiting: the retry "Công bố đề" (the server decides)
    const canStart =
      org?.canStart ?? (status === "Ready" && Boolean(sessionId) && sessionStatus === "Waiting" && Boolean(checkIn?.proReady && checkIn?.conReady));
    const canForfeit = Boolean(org?.canForfeit);
    const bothAbsent = status === "Ready" && Boolean(checkIn) && !checkIn!.proReady && !checkIn!.conReady && Boolean(checkIn!.deadline) && !isBefore(checkIn!.deadline);
    const selectId = `judge-select-${m.matchId}`;

    let step: React.ReactNode = null;
    if (status === "Ready" && !sessionId) {
      step = (
        <button type="button" onClick={() => void openPrepare(m)} className={softBtn}>
          <PlayCircle size={14} aria-hidden="true" /> Chuẩn bị phiên
        </button>
      );
    } else if (status === "Ready" && sessionId && (sessionStatus == null || sessionStatus === "Waiting")) {
      step = (
        <>
          <ReadyWaitStep
            progress={readyProgressOf(checkIn, competition.competitionType === "TEAM" ? 2 : 1)}
            canReveal={canStart}
            onReveal={() => setStarting({ debateSessionId: sessionId, scheduledAt, proName: slotText(m.pro), conName: slotText(m.con) })}
          />
          <Link to={watchPath(sessionId)} state={fromHere} className={linkBtn}>
            Quan sát
          </Link>
        </>
      );
    } else if (status === "Ongoing" && sessionId) {
      step = (
        <Link to={watchPath(sessionId)} state={fromHere} className={softBtn}>
          Xem trận
        </Link>
      );
    } else if (status === "Evaluating") {
      // Only the assigned judge grades and finalizes; the owner waits for them
      step = mine ? (
        <Link to={reviewPath(id, m.matchId)} state={fromHere} className={softBtn}>
          Chấm điểm
        </Link>
      ) : noJudge ? null : (
        <span className="text-(length:--text-caption) text-label-secondary">Chờ giám khảo chốt</span>
      );
    }

    return (
      <div className="space-y-1.5" data-testid={`match-footer-${m.matchId}`}>
        <div className="flex items-center justify-between gap-(--s-2) text-(length:--text-caption)">
          <span className={`flex min-w-0 items-center gap-1 truncate ${scheduledAt ? "text-label" : "text-label-tertiary"}`}>
            <CalendarClock size={13} className="shrink-0" aria-hidden="true" />
            {scheduledAt ? formatMatchTime(scheduledAt) : "Chưa xếp lịch"}
          </span>
          {isOwner && (
            <button type="button" onClick={() => setScheduling(m)} className={linkBtn} aria-label={`${scheduledAt ? "Đổi lịch" : "Đặt lịch"} trận ${m.bracketPosition}`}>
              {scheduledAt ? "Đổi lịch" : "Đặt lịch"}
            </button>
          )}
        </div>
        {status === "Ready" && checkIn && (
          <div className="flex items-center justify-between gap-(--s-2)" data-testid={`check-in-${m.matchId}`}>
            {bothAbsent ? (
              <span role="status" className="truncate rounded-ap-sm bg-ap-warning/15 px-(--s-2) py-0.5 text-(length:--text-caption) font-medium">
                Cả hai bên vắng mặt – giám khảo quyết định
              </span>
            ) : (
              <CheckInStatus checkIn={checkIn} compact />
            )}
          </div>
        )}
        {isOwner && noJudge && (
          <p
            data-testid={`no-judge-${m.matchId}`}
            className="truncate rounded-ap-sm bg-ap-warning/15 px-(--s-2) py-0.5 text-(length:--text-caption) font-medium text-label"
            title={NO_JUDGE_LABEL}
          >
            {NO_JUDGE_LABEL}
          </p>
        )}
        {isOwner && !NO_JUDGE_ASSIGN.includes(status) && (
          <>
            <label htmlFor={selectId} className="sr-only">
              Giám khảo trận {m.bracketPosition}
            </label>
            <select
              id={selectId}
              value={noJudge ? "" : String(m.assignedJudgeUserId)}
              onChange={(e) => assign(m, e.target.value)}
              disabled={busy !== null}
              className="h-8 w-full cursor-pointer rounded-ap-md bg-canvas-secondary px-(--s-2) text-(length:--text-caption) text-label outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
            >
              {/* The owner's own entry: picking it unassigns the match */}
              <option value="">Giám khảo: Chưa phân công (chủ giải)</option>
              {invitedJudges.map((j) => (
                <option key={j.userId} value={j.userId}>
                  Giám khảo: {j.fullName}
                </option>
              ))}
            </select>
          </>
        )}
        {(step || canForfeit) && (
          <div className="flex flex-wrap items-center gap-x-(--s-3) gap-y-1">
            {step}
            {canForfeit && (
              <button type="button" onClick={() => setForfeiting(m)} className={`${linkBtn} text-ap-danger`}>
                Xử thua…
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-(--s-4)">
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          <span className="min-w-0 flex-1">{error}</span>
          {deadlineFix && fixDeadline}
        </div>
      )}
      {notice && (
        <div role="status" data-toast="success" className="flex items-center gap-(--s-2) rounded-ap-md bg-accent-soft p-(--s-3) text-(length:--text-callout)">
          <CheckCircle2 size={16} className="shrink-0 text-accent" aria-hidden="true" />
          {notice}
        </div>
      )}

      {nextStep && (
        <div className="flex flex-col gap-(--s-4) rounded-ap-xl bg-elevated p-(--s-5) shadow-ap-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-(--s-3) text-(length:--text-body)">
            <Info size={20} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
            <span>{nextStep.text}</span>
          </p>
          <div className="shrink-0">{nextStep.action}</div>
        </div>
      )}

      {isOwner && invitedJudges.length === 0 && (
        <div
          role="note"
          className="flex flex-wrap items-center justify-between gap-(--s-3) rounded-ap-md bg-ap-warning/15 p-(--s-3) text-(length:--text-callout) text-label"
        >
          <div className="flex min-w-0 flex-1 items-start gap-(--s-2)">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-ap-warning" aria-hidden="true" />
            <p className="leading-(--leading-body)">
              Giải chưa có giám khảo. Chủ giải không chốt kết quả, nên mỗi trận cần một giám khảo được phân công trước khi chấm.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-(--s-3) text-(length:--text-caption)">
            <Link to={`/organizer/competitions/${id}?tab=judges`} className="font-semibold text-accent hover:underline">
              Mời giám khảo
            </Link>
          </div>
        </div>
      )}

      {!bracketLoaded ? (
        <p role="status" className="py-(--s-6) text-center text-(length:--text-callout) text-label-secondary">
          Đang tải sơ đồ...
        </p>
      ) : seating && bracket ? (
        <BracketSeatingBoard
          key={reloadKey}
          competitionId={id}
          bracket={bracket}
          initialSeats={seedSeats}
          onSaved={(message) => {
            setToast(message);
            setSeedSeats(null);
            reload();
            void onChanged?.();
          }}
        />
      ) : (
      <CompetitionBracketView
        competitionId={id}
        startDate={competition.startDate}
        judges={judges}
        reloadKey={reloadKey}
        renderActions={renderActions}
        renderMatchFooter={isOwner || isJudge ? renderMatchFooter : undefined}
        footerHeight={isOwner ? 176 : 84}
        // Review / finalize: the assigned judge only, never the owner
        matchLink={(m) =>
          isJudge && isAssignedTo(m.assignedJudgeUserId, myId) && m.matchId > 0 && (m.status === "Evaluating" || m.status === "Completed")
            ? reviewPath(id, m.matchId)
            : null
        }
      />
      )}

      {confirm === "reseat" && (
        <ConfirmSheet
          title="Xếp lại sơ đồ?"
          message="Sơ đồ và các trận hiện tại sẽ bị xóa. Mọi người được giữ ở vị trí cũ để bạn chỉnh tiếp."
          confirmLabel="Xếp lại"
          destructive
          busy={busy === "reseat"}
          error={dialogError}
          onConfirm={() => void reseat()}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm === "open" && (
        <ConfirmSheet
          title="Mở đăng ký?"
          message={openRegistrationConfirm(competition) ?? "Mở đăng ký?"}
          confirmLabel="Mở đăng ký"
          busy={busy === "open"}
          error={dialogError}
          errorAction={deadlineFix ? fixDeadline : undefined}
          onConfirm={() => void doOpen(true)}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm === "close" && (
        <ConfirmSheet
          title="Đóng đăng ký?"
          message={closeRegistrationConfirm(competition) ?? "Đóng đăng ký?"}
          confirmLabel="Đóng đăng ký"
          busy={busy === "close"}
          error={dialogError}
          onConfirm={() => void doClose(true)}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm === "start" && (
        <ConfirmSheet
          title="Bắt đầu giải?"
          message={startConfirm(competition)}
          confirmLabel="Bắt đầu"
          busy={busy === "start"}
          error={dialogError}
          onConfirm={() => void start()}
          onCancel={() => setConfirm(null)}
        />
      )}

      {scheduling && (
        <ScheduleSheet
          competitionId={id}
          matchId={scheduling.matchId}
          label={matchLabel(scheduling)}
          scheduledAt={orgMatches.get(scheduling.matchId)?.scheduledAt ?? scheduling.scheduledAt}
          inProgress={scheduling.status === "Ongoing" || scheduling.status === "Evaluating"}
          onSaved={(message) => {
            setScheduling(null);
            setToast(message);
            reload();
          }}
          onClose={() => setScheduling(null)}
        />
      )}
      {forfeiting && (
        <ForfeitSheet
          competitionId={id}
          matchId={forfeiting.matchId}
          proName={slotText(forfeiting.pro)}
          conName={slotText(forfeiting.con)}
          onDone={(message) => {
            setForfeiting(null);
            setToast(message);
            reload();
          }}
          onClose={() => setForfeiting(null)}
        />
      )}
      {starting && (
        <StartMatchSheet
          target={starting}
          onStarted={() => {
            setStarting(null);
            setToast("Đã công bố đề");
            reload();
          }}
          onCancel={() => setStarting(null)}
        />
      )}

      {toast && <AppToast message={toast} onClose={() => setToast("")} />}

      {editOpen && (
        <CompetitionFormModal
          isOpen={editOpen}
          onClose={() => setEditOpen(false)}
          competitionToEdit={competition}
          onSuccess={() => {
            setError("");
            setDeadlineFix(false);
            setToast("Đã lưu thay đổi");
            void onChanged?.();
          }}
        />
      )}

      {preparing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="prepare-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-(--scrim) p-4 backdrop-blur-sm sm:items-center"
          onClick={(e) => e.target === e.currentTarget && busy === null && setPreparing(null)}
        >
          <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-(--s-4) overflow-y-auto rounded-ap-xl bg-elevated p-(--s-6) shadow-ap-lg">
            <div className="flex items-start justify-between gap-(--s-3)">
              <h2 id="prepare-title" className="text-(length:--text-headline) font-semibold">
                Chuẩn bị phiên · Trận {preparing.bracketPosition}
              </h2>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setPreparing(null)}
                disabled={busy !== null}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-label-secondary hover:bg-canvas-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            {isOwner &&
              !(preparing.assignedJudgeUserId != null && Number(preparing.assignedJudgeUserId) !== Number(ownerId ?? currentUser?.userId)) && (
                <div
                  role="note"
                  className="flex items-start gap-(--s-3) rounded-ap-md bg-ap-warning/15 p-(--s-3) text-(length:--text-caption) leading-(--leading-body) text-label"
                >
                  <AlertTriangle size={16} className="mt-0.5 shrink-0 text-ap-warning" aria-hidden="true" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <p>Trận này chưa có giám khảo. Hãy phân công giám khảo để trận được chấm và chốt kết quả.</p>
                    {invitedJudges.length > 0 && (
                      <div className="flex flex-wrap items-center gap-(--s-2)">
                        <label htmlFor="prepare-quick-judge" className="font-medium text-label">
                          Chọn nhanh giám khảo:
                        </label>
                        <select
                          id="prepare-quick-judge"
                          defaultValue=""
                          disabled={busy !== null}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) return;
                            const pickedId = Number(val);
                            void run(
                              `judge-${preparing.matchId}`,
                              () => organizerApi.assignMatchJudge(id, preparing.matchId, pickedId),
                              `Đã giao trận ${preparing.bracketPosition} cho ${judgeName(pickedId)}.`
                            ).then((ok) => {
                              if (ok) setPreparing((prev) => (prev ? { ...prev, assignedJudgeUserId: pickedId } : prev));
                            });
                          }}
                          className="h-9 min-w-[200px] flex-1 cursor-pointer rounded-ap-md bg-elevated px-(--s-3) text-(length:--text-caption) text-label shadow-ap-sm outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
                        >
                          <option value="">— Chọn giám khảo đã mời —</option>
                          {invitedJudges.map((j) => (
                            <option key={j.userId} value={j.userId}>
                              {j.fullName}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-x-(--s-3) gap-y-1 pt-0.5">
                      <Link
                        to={`/organizer/competitions/${id}?tab=judges`}
                        onClick={() => setPreparing(null)}
                        className="font-semibold text-accent hover:underline"
                      >
                        Mời giám khảo →
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            <CompetitionTopicPicker
              id="prepare-topic"
              competitionId={id}
              roundNumber={bracket?.rounds.find((r) => r.matches.some((m) => m.matchId === preparing.matchId))?.roundNumber ?? null}
              value={topicChoice}
              onChange={setTopicChoice}
              onError={setDialogError}
              disabled={busy !== null}
            />
            {/* Match timing: the owner only */}
            {isOwner && (
              <MatchTimingSection
                competitionId={id}
                matchId={preparing.matchId}
                defaultPrepSeconds={competition.matchPrepSeconds}
                defaultTurnSeconds={competition.matchTurnSeconds}
                defaultTurnPrepSeconds={competition.matchTurnPrepSeconds}
              />
            )}
            <DialogError message={dialogError} />
            <div className="flex justify-end gap-(--s-2)">
              <button type="button" onClick={() => setPreparing(null)} disabled={busy !== null} className={secondaryBtn}>
                Hủy
              </button>
              <button type="button" onClick={() => void prepare()} disabled={!topicChoice || busy !== null} className={primaryBtn}>
                {busy?.startsWith("prep-") && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                Tạo phiên
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BracketTab;
