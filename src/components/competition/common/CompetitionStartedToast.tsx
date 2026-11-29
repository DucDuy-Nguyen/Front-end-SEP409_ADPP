import React, { useRef, useState } from "react";
import organizerApi from "../../../api/organizerApi";
import AppToast from "../../common/AppToast";
import { useAuth } from "../../../hooks/useAuth";
import { useCompetitionStarted, useMyMatchEvents } from "../../../hooks/useCompetitionStarted";
import { ROLES } from "../../../utils/constants";
import { formatMatchTime } from "../../../utils/competitionTime";

interface ToastState {
  message: string;
  action?: { label: string; to: string };
  tone?: "default" | "warning";
}

/**
 * Toasts for competition events from the hub:
 * a competition started, my match room is ready, my match got a time, my match result is published.
 */
const CompetitionStartedToast: React.FC = () => {
  const { role } = useAuth();
  const [toast, setToast] = useState<ToastState | null>(null);
  const isOrganizer = role === ROLES.ORGANIZER;
  const competitionLink = (id: number, tab: "bracket" | "schedule") =>
    isOrganizer ? `/organizer/competitions/${id}/${tab}` : `/debater/competitions/${id}?tab=${tab}`;

  useCompetitionStarted((e) =>
    setToast({
      message: `🏁 ${e.title} đã bắt đầu${e.startedEarly ? " sớm hơn dự kiến" : ""}`,
      action: { label: "Xem sơ đồ", to: competitionLink(e.competitionId, "bracket") },
    })
  );

  // Staff only (owner/judge of that competition): a finished match waits for grading, or the AI grading failed
  const staffOf = useRef<Promise<Set<number>> | null>(null);
  const isStaffOf = async (competitionId: number) => {
    if (!staffOf.current) {
      staffOf.current = organizerApi
        .getMyCompetitions()
        .then((res) => new Set((res?.success && Array.isArray(res.data) ? res.data : []).map((c) => Number(c.competitionId))))
        .catch(() => {
          staffOf.current = null; // ask again next time
          return new Set<number>();
        });
    }
    return (await staffOf.current).has(Number(competitionId));
  };
  const matchNumber = async (competitionId: number, matchId: number) => {
    try {
      const res = await organizerApi.getMatches({ competitionId });
      const m = res?.success && Array.isArray(res.data) ? res.data.find((x) => x.matchId === matchId) : undefined;
      // The list has no bracket number: name the match by its two sides
      return m?.proName && m?.conName ? `${m.proName} vs ${m.conName}` : `#${matchId}`;
    } catch {
      return `#${matchId}`;
    }
  };

  useMyMatchEvents({
    onStatusChanged: (e) => {
      // Players: the organizer published the result of my match
      if (e.status === "Completed" && !isOrganizer) {
        setToast({
          message: "Kết quả trận đã được công bố",
          action: { label: "Xem kết quả", to: `/debater/competitions/${e.competitionId}/matches/${e.matchId}/result` },
        });
        return;
      }
      const failed = e.evaluationStatus === "Failed" || e.evaluationStatus === "TimedOut";
      if (e.status !== "Evaluating" && !failed) return;
      void (async () => {
        if (!(await isStaffOf(e.competitionId))) return;
        const k = await matchNumber(e.competitionId, e.matchId);
        const review = { label: "Chấm điểm", to: `/organizer/competitions/${e.competitionId}/matches/${e.matchId}/review` };
        setToast(
          failed
            ? { message: `Trận ${k}: AI chấm lỗi – cần chấm tay`, action: review, tone: "warning" }
            : { message: `Trận ${k} đã kết thúc – chờ chấm`, action: review }
        );
      })();
    },
    onReady: (e) =>
      setToast({
        message: `Phòng đấu đã sẵn sàng · ${e.topicTitle}`,
        action: { label: "Vào phòng", to: `/debater/debate/${e.debateSessionId}` },
      }),
    onScheduled: (e) =>
      setToast({
        message: e.scheduledAt ? `Trận ${e.roundName} của bạn lúc ${formatMatchTime(e.scheduledAt)}` : `Trận ${e.roundName} của bạn chưa có lịch mới`,
        action: { label: "Xem lịch", to: competitionLink(e.competitionId, "schedule") },
      }),
    onForfeited: (e) =>
      setToast({
        message: `${e.roundName ? `Trận ${e.roundName}` : "Một trận"}${e.competitionTitle ? ` · ${e.competitionTitle}` : ""}: ${e.forfeitSide} bị xử thua do vắng mặt`,
        action: { label: "Xem sơ đồ", to: competitionLink(e.competitionId, "bracket") },
      }),
  });

  if (!toast) return null;
  return <AppToast message={toast.message} action={toast.action} tone={toast.tone} duration={8000} onClose={() => setToast(null)} />;
};

export default CompetitionStartedToast;
