import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { debateApi } from "../../../api";
import DeviceCheck from "../../../components/debate/DeviceCheck";
import CompetitionMatchEnded from "../../../components/competition/common/CompetitionMatchEnded";
import { hasPassedDeviceCheck, markDeviceCheckPassed } from "../../../services/mediaDevices";
import { getCompetitionMatchEnded, type CompetitionMatchEndedInfo } from "../../../utils/debateErrors";
import DebateRoom from "./DebateRoom";

/**
 * /debater/debate/:sessionId: the microphone / camera check first, then the room. The room (timers, sockets, AI turns)
 * only mounts once the learner joins. Passing the check is remembered for the session in this tab, so a reload of a
 * room already entered goes straight back in.
 * A player of a competition match that is over gets "Trận đấu đã kết thúc" instead (no device check, no room).
 */
const DebateRoomEntry: React.FC = () => {
  const { sessionId = "" } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  // Kept in state too: with sessionStorage blocked the stored flag never sticks, and the learner must still get in
  const [joinedSession, setJoinedSession] = useState<string | null>(null);
  const [ended, setEnded] = useState<{ sessionId: string; info: CompetitionMatchEndedInfo } | null>(null);

  const inRoom = !sessionId || joinedSession === sessionId || hasPassedDeviceCheck(sessionId);

  // While the device check shows: is this a finished competition match? (the room checks for itself)
  useEffect(() => {
    const id = Number(sessionId);
    if (inRoom || !Number.isInteger(id) || id <= 0 || typeof debateApi.getSessionDetails !== "function") return;
    let cancelled = false;
    Promise.resolve(debateApi.getSessionDetails(id))
      .then((res) => {
        if (cancelled) return;
        const st = res?.data?.status;
        if (st === 4 || String(st) === "Cancelled") {
          // Skip device check for already-cancelled rooms so DebateRoom immediately shows the cancelled screen
          setJoinedSession(sessionId);
        }
      })
      .catch((err) => {
        const info = getCompetitionMatchEnded(err);
        if (info && !cancelled) setEnded({ sessionId, info });
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, inRoom]);

  if (ended && ended.sessionId === sessionId) return <CompetitionMatchEnded info={ended.info} />;

  if (inRoom) return <DebateRoom />;

  return (
    <DeviceCheck
      onJoin={() => {
        markDeviceCheckPassed(sessionId);
        setJoinedSession(sessionId);
      }}
      onCancel={() => navigate(-1)}
    />
  );
};

export default DebateRoomEntry;
