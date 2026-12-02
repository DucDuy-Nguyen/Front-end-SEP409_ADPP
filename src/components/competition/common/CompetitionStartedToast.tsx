import React, { useRef, useState } from "react";
import organizerApi from "../../../api/organizerApi";
import AppToast from "../../common/AppToast";
import { useAuth } from "../../../hooks/useAuth";
import { useMyMatchEvents } from "../../../hooks/useCompetitionStarted";
import { ROLES } from "../../../utils/constants";

interface ToastState {
  message: string;
  action?: { label: string; to: string };
  tone?: "default" | "warning";
}

/**
 * Toasts that the Backend does not send as notifications: a side was declared absent, and the AI grading of a
 * match failed (for its judges). Started / room ready / scheduled / result are notifications now (see the bell).
 */
const CompetitionStartedToast: React.FC = () => {
  const { role } = useAuth();
  const [toast, setToast] = useState<ToastState | null>(null);
  const isOrganizer = role === ROLES.ORGANIZER;
  const competitionLink = (id: number, tab: "bracket" | "schedule") =>
    isOrganizer ? `/organizer/competitions/${id}/${tab}` : `/debater/competitions/${id}?tab=${tab}`;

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
      const failed = e.evaluationStatus === "Failed" || e.evaluationStatus === "TimedOut";
      if (!failed) return;
      void (async () => {
        if (!(await isStaffOf(e.competitionId))) return;
        const k = await matchNumber(e.competitionId, e.matchId);
        const review = { label: "Chấm điểm", to: `/organizer/competitions/${e.competitionId}/matches/${e.matchId}/review` };
        setToast({ message: `Trận ${k}: AI chấm lỗi – cần chấm tay`, action: review, tone: "warning" });
      })();
    },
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
