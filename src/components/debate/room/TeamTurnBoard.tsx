import React, { useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, Clock, HandHelping, Loader2, Mic, Users, X } from "lucide-react";
import { isSameUserId } from "../../../utils/debateSpeaker";

export interface TeamTurnParticipant {
  userId?: number | null;
  speakerName?: string | null;
  side: number | string;
}

export interface TeamTurnMessage {
  roundNumber: number;
  speakerUserId?: string | number;
  speakerName?: string;
  side: string;
}

export interface TeamTurnBoardProps {
  currentRound: number;
  currentTurnSide?: number | string | null;
  proParticipants: TeamTurnParticipant[];
  conParticipants: TeamTurnParticipant[];
  messages: TeamTurnMessage[];
  currentUserId?: string | number | null;
  remoteSpeakingUser?: { userId: number; fullName: string } | null;
  isCurrentUserRecording?: boolean;
  expectedSpeakerUserId?: number | null;
  expectedSpeakerName?: string | null;
  round3ProSpeaker?: { userId: number; name?: string | null } | null;
  round3ConSpeaker?: { userId: number; name?: string | null } | null;
  isMicHandedOff?: boolean;
  canPassMic?: boolean;
  isPassingMic?: boolean;
  onPassMic?: () => void;
}

const isSidePro = (side?: number | string | null) => {
  if (side === 1) return true;
  const s = String(side ?? "").trim().toUpperCase();
  return s === "PRO" || s === "AFFIRMATIVE";
};

const formatNames = (
  members: TeamTurnParticipant[],
  currentUserId?: string | number | null
): string => {
  if (members.length === 0) return "Đang cập nhật...";
  return members
    .map((m, idx) => {
      const base = m.speakerName?.trim() || `Thí sinh ${idx + 1}`;
      return isSameUserId(m.userId, currentUserId) ? `${base} (Bạn)` : base;
    })
    .join(" / ");
};

const TeamTurnBoard: React.FC<TeamTurnBoardProps> = ({
  currentRound,
  currentTurnSide,
  proParticipants,
  conParticipants,
  messages,
  currentUserId,
  remoteSpeakingUser,
  isCurrentUserRecording = false,
  expectedSpeakerUserId = null,
  expectedSpeakerName = null,
  round3ProSpeaker = null,
  round3ConSpeaker = null,
  isMicHandedOff = false,
  canPassMic = false,
  isPassingMic = false,
  onPassMic,
}) => {
  const [showOrderModal, setShowOrderModal] = useState(false);

  const turnInfo = useMemo(() => {
    const roundMsgs = messages.filter((m) => m.roundNumber === currentRound);
    const proSpoken = roundMsgs.some((m) => isSidePro(m.side));
    const conSpoken = roundMsgs.some((m) => !isSidePro(m.side));

    const round1Msgs = messages.filter((m) => m.roundNumber === 1);
    const proR1Msg = round1Msgs.find((m) => isSidePro(m.side));
    const conR1Msg = round1Msgs.find((m) => !isSidePro(m.side));
    const findUserIdFromMsg = (
      msg: TeamTurnMessage | undefined,
      pool: TeamTurnParticipant[],
      fallbackSelectedId?: number | null
    ): string | number | undefined => {
      if (msg?.speakerUserId != null) return msg.speakerUserId;
      if (msg?.speakerName) {
        const matched = pool.find(
          (p) => p.speakerName?.trim().toLowerCase() === msg.speakerName?.trim().toLowerCase()
        );
        if (matched?.userId != null) return matched.userId;
      }
      if (currentRound === 1 && fallbackSelectedId != null) return fallbackSelectedId;
      return undefined;
    };
    const proR1UserId = findUserIdFromMsg(proR1Msg, proParticipants, round3ProSpeaker?.userId);
    const conR1UserId = findUserIdFromMsg(conR1Msg, conParticipants, round3ConSpeaker?.userId);

    const resolveMemberForRound = (
      pool: TeamTurnParticipant[],
      r1UserId: string | number | undefined,
      roundNum: number
    ): TeamTurnParticipant | null => {
      if (pool.length === 0 || r1UserId == null || roundNum !== 2) return null;
      return pool.find((p) => !isSameUserId(p.userId, r1UserId)) ?? pool[0];
    };

    const formatForRound = (
      pool: TeamTurnParticipant[],
      r1UserId: string | number | undefined,
      roundNum: number,
      overrideUserId?: number | null,
      overrideName?: string | null
    ): string => {
      if (overrideUserId != null) {
        const m = pool.find((p) => isSameUserId(p.userId, overrideUserId));
        const name = m?.speakerName?.trim() || overrideName || "Thí sinh";
        return isSameUserId(overrideUserId, currentUserId) ? `${name} (Bạn)` : name;
      }
      const designated = resolveMemberForRound(pool, r1UserId, roundNum);
      if (designated) {
        const base = designated.speakerName?.trim() || "Thí sinh";
        return isSameUserId(designated.userId, currentUserId) ? `${base} (Bạn)` : base;
      }
      return formatNames(pool, currentUserId);
    };

    const currentIsPro = isSidePro(currentTurnSide);
    const currentPool = currentIsPro ? proParticipants : conParticipants;
    const currentR1Id = currentIsPro ? proR1UserId : conR1UserId;
    const nextSideIsPro = !currentIsPro;
    const nextPool = nextSideIsPro ? proParticipants : conParticipants;
    const nextR1Id = nextSideIsPro ? proR1UserId : conR1UserId;

    const isVotedRound = currentRound === 1 || currentRound === 3;
    const proR3OverrideId = isVotedRound ? (round3ProSpeaker?.userId ?? (currentIsPro ? expectedSpeakerUserId : null)) : (currentIsPro ? expectedSpeakerUserId : null);
    const proR3OverrideName = isVotedRound ? (round3ProSpeaker?.name ?? (currentIsPro ? expectedSpeakerName : null)) : (currentIsPro ? expectedSpeakerName : null);
    const conR3OverrideId = isVotedRound ? (round3ConSpeaker?.userId ?? (!currentIsPro ? expectedSpeakerUserId : null)) : (!currentIsPro ? expectedSpeakerUserId : null);
    const conR3OverrideName = isVotedRound ? (round3ConSpeaker?.name ?? (!currentIsPro ? expectedSpeakerName : null)) : (!currentIsPro ? expectedSpeakerName : null);

    const activeOverrideId = currentIsPro ? proR3OverrideId : conR3OverrideId;
    const activeOverrideName = currentIsPro ? proR3OverrideName : conR3OverrideName;
    const nextOverrideId = nextSideIsPro ? proR3OverrideId : conR3OverrideId;
    const nextOverrideName = nextSideIsPro ? proR3OverrideName : conR3OverrideName;

    // Active presenter label
    const activeRecorder =
      remoteSpeakingUser &&
      currentPool.find((p) => isSameUserId(p.userId, remoteSpeakingUser.userId));
    const selfInCurrent = currentPool.find((p) => isSameUserId(p.userId, currentUserId));

    const currentLabel =
      activeOverrideId != null
        ? formatForRound(currentPool, currentR1Id, currentRound, activeOverrideId, activeOverrideName)
        : activeRecorder
        ? `${activeRecorder.speakerName || remoteSpeakingUser.fullName}`
        : isCurrentUserRecording && selfInCurrent
        ? `${selfInCurrent.speakerName || "Bạn"} (Bạn)`
        : formatForRound(currentPool, currentR1Id, currentRound);

    const isMyTurnNow =
      activeOverrideId != null
        ? isSameUserId(activeOverrideId, currentUserId)
        : Boolean(selfInCurrent);

    // 2 turns per round (Opening & Rebuttal: PRO -> CON; Closing Round 3: CON -> PRO = 6 turns total)
    const isLastTurnOfRound = roundMsgs.length >= 1;
    const isLastTurnOfDebate = currentRound >= 3 && isLastTurnOfRound;

    let nextLabel: string;
    let nextSideTag: "PRO" | "CON" | "END";
    let isMeUpNext = false;

    if (isLastTurnOfDebate) {
      nextLabel = "Kết thúc & Chấm điểm";
      nextSideTag = "END";
    } else if (isLastTurnOfRound) {
      const nextRoundNum = currentRound + 1;
      const nextRoundStartsWithCon = nextRoundNum === 3;
      const nextRoundPool = nextRoundStartsWithCon ? conParticipants : proParticipants;
      const nextRoundR1Id = nextRoundStartsWithCon ? conR1UserId : proR1UserId;
      const nextDesignated = resolveMemberForRound(nextRoundPool, nextRoundR1Id, nextRoundNum);
      nextLabel = `Vòng ${nextRoundNum} · ${formatForRound(nextRoundPool, nextRoundR1Id, nextRoundNum)}`;
      nextSideTag = nextRoundStartsWithCon ? "CON" : "PRO";
      isMeUpNext = nextDesignated
        ? isSameUserId(nextDesignated.userId, currentUserId)
        : nextRoundPool.some((p) => isSameUserId(p.userId, currentUserId));
    } else {
      const nextDesignated = resolveMemberForRound(nextPool, nextR1Id, currentRound);
      nextLabel = formatForRound(nextPool, nextR1Id, currentRound, nextOverrideId, nextOverrideName);
      nextSideTag = nextSideIsPro ? "PRO" : "CON";
      isMeUpNext =
        nextOverrideId != null
          ? isSameUserId(nextOverrideId, currentUserId)
          : nextDesignated
          ? isSameUserId(nextDesignated.userId, currentUserId)
          : nextPool.some((p) => isSameUserId(p.userId, currentUserId));
    }

    // Build 2-turn schedule for the current round modal (Round 1 & 2: PRO -> CON; Round 3 Closing: CON -> PRO)
    const proSlot = {
      side: "PRO" as const,
      speaker: formatForRound(
        proParticipants,
        proR1UserId,
        currentRound,
        proR3OverrideId,
        proR3OverrideName
      ),
      done: proSpoken,
    };
    const conSlot = {
      side: "CON" as const,
      speaker: formatForRound(
        conParticipants,
        conR1UserId,
        currentRound,
        conR3OverrideId,
        conR3OverrideName
      ),
      done: conSpoken,
    };
    const slots =
      currentRound === 3
        ? [
            { order: 1, ...conSlot },
            { order: 2, ...proSlot },
          ]
        : [
            { order: 1, ...proSlot },
            { order: 2, ...conSlot },
          ];

    const activeSlotOrder = slots.find((s) => !s.done)?.order ?? 2;

    return {
      currentIsPro,
      currentLabel,
      isMyTurnNow,
      isLiveSpeaking: Boolean(activeRecorder || (isCurrentUserRecording && selfInCurrent)),
      nextLabel,
      nextSideTag,
      isMeUpNext,
      slots,
      activeSlotOrder,
      roundLabel:
        currentRound === 1 ? "Mở đầu" : currentRound === 2 ? "Phản biện" : "Kết luận",
    };
  }, [
    currentRound,
    currentTurnSide,
    proParticipants,
    conParticipants,
    messages,
    currentUserId,
    remoteSpeakingUser,
    isCurrentUserRecording,
    expectedSpeakerUserId,
    expectedSpeakerName,
    round3ProSpeaker,
    round3ConSpeaker,
  ]);

  return (
    <>
      <div
        data-testid="team-2v2-turn-board"
        className="mx-3 mt-2 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0F1726]/95 px-3.5 py-2.5 shadow-xs shrink-0"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {/* Current Presenter */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                turnInfo.currentIsPro
                  ? "bg-blue-50 text-[#0B5ED7] dark:bg-blue-950/60 dark:text-blue-400"
                  : "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400"
              }`}
            >
              <Mic size={15} className={turnInfo.isLiveSpeaking ? "animate-pulse" : ""} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Đang trình bày
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    turnInfo.currentIsPro
                      ? "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                      : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                  }`}
                >
                  {turnInfo.currentIsPro ? "PRO" : "CON"}
                </span>
                {turnInfo.isMyTurnNow && (
                  <span className="rounded-full bg-emerald-100 dark:bg-emerald-950 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    Lượt của bạn
                  </span>
                )}
              </div>
              <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                {turnInfo.currentLabel}
              </p>
            </div>
          </div>

          <ArrowRight size={14} className="hidden sm:block text-slate-300 dark:text-slate-600 shrink-0" />

          {/* Up Next */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1 sm:border-l sm:border-slate-100 sm:dark:border-slate-800 sm:pl-3">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
              <Clock size={15} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Chuẩn bị tiếp theo
                </span>
                {turnInfo.nextSideTag !== "END" && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      turnInfo.nextSideTag === "PRO"
                        ? "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                        : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                    }`}
                  >
                    {turnInfo.nextSideTag}
                  </span>
                )}
                {turnInfo.isMeUpNext && (
                  <span className="rounded-full bg-amber-100 dark:bg-amber-950 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                    Sắp tới lượt bạn
                  </span>
                )}
              </div>
              <p className="truncate text-xs font-semibold text-slate-700 dark:text-slate-300">
                {turnInfo.nextLabel}
              </p>
            </div>
          </div>

          {/* Actions: Pass Mic to Teammate + Full turn order popup */}
          <div className="flex items-center gap-1.5 shrink-0">
            {isMicHandedOff && turnInfo.isMyTurnNow && (
              <span className="rounded-full bg-amber-100 dark:bg-amber-950/70 px-2 py-1 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                Đồng đội đã nhường mic
              </span>
            )}
            {canPassMic && onPassMic && (
              <button
                type="button"
                data-testid="pass-mic-teammate-btn"
                disabled={isPassingMic}
                onClick={onPassMic}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors cursor-pointer disabled:opacity-60"
              >
                {isPassingMic ? <Loader2 size={13} className="animate-spin" /> : <HandHelping size={13} />}
                <span>Nhường mic cho đồng đội</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowOrderModal(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <Users size={13} />
              <span>Thứ tự lượt</span>
            </button>
          </div>
        </div>
      </div>

      {/* Turn Order Popup Modal */}
      {showOrderModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setShowOrderModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1726] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Thứ tự trình bày 2 vs 2 — Vòng {currentRound} ({turnInfo.roundLabel})
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Mỗi vòng 2 lượt (V1 &amp; V2: PRO → CON · V3 Kết luận: CON → PRO) · Tổng 6 lượt / 3 vòng · Vòng 2 đổi đồng đội, Vòng 1 &amp; 3 bỏ phiếu chọn (hết 1p sẽ random)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOrderModal(false)}
                aria-label="Đóng"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2">
              {turnInfo.slots.map((slot) => {
                const isActive = !slot.done && slot.order === turnInfo.activeSlotOrder;
                const isUpNext = !slot.done && slot.order === turnInfo.activeSlotOrder + 1;
                return (
                  <div
                    key={slot.order}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-xs ${
                      isActive
                        ? "border-[#0B5ED7] bg-blue-50/70 dark:border-blue-500/60 dark:bg-blue-950/30"
                        : isUpNext
                        ? "border-amber-300 bg-amber-50/60 dark:border-amber-700/60 dark:bg-amber-950/20"
                        : slot.done
                        ? "border-slate-100 bg-slate-50/60 dark:border-slate-800/60 dark:bg-slate-900/30 opacity-75"
                        : "border-slate-200/80 dark:border-slate-800"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200/80 dark:bg-slate-800 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        {slot.done ? <CheckCircle2 size={14} className="text-emerald-600" /> : slot.order}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                              slot.side === "PRO"
                                ? "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                                : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                            }`}
                          >
                            {slot.side === "PRO" ? "Ủng hộ (PRO)" : "Phản đối (CON)"}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate font-semibold text-slate-800 dark:text-slate-200">
                          {slot.speaker}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        slot.done
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                          : isActive
                          ? "bg-[#0B5ED7] text-white"
                          : isUpNext
                          ? "bg-amber-200 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200"
                          : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {slot.done
                        ? "Đã xong"
                        : isActive
                        ? "Đang trình bày"
                        : isUpNext
                        ? "Chuẩn bị"
                        : "Chờ lượt"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default TeamTurnBoard;
