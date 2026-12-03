import React, { useState } from "react";
import debateApi from "../../../api/debateApi";
import ConfirmSheet from "./ConfirmSheet";
import { errorMessage } from "./organizerUi";

export interface StartMatchTarget {
  debateSessionId: number;
  scheduledAt?: string | null;
  proName: string;
  conName: string;
}

/** The question of the retry: every player is ready but the topic was not revealed by itself. */
export const revealTopicQuestion = (t: Pick<StartMatchTarget, "proName" | "conName">) =>
  `Tất cả thí sinh trận ${t.proName} vs ${t.conName} đã sẵn sàng nhưng đề chưa được công bố. Công bố đề và bắt đầu thời gian chuẩn bị ngay?`;

/**
 * "Công bố đề": the BE reveals the topic by itself once every player is ready; this only retries it
 * (POST /api/debate/{sessionId}/start) when the session stayed Waiting. The error stays in the sheet.
 */
const StartMatchSheet: React.FC<{ target: StartMatchTarget; onStarted: () => void; onCancel: () => void }> = ({ target, onStarted, onCancel }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const start = async () => {
    setBusy(true);
    setError("");
    try {
      await debateApi.startDebateSession(target.debateSessionId);
      onStarted();
    } catch (err) {
      setError(errorMessage(err, "Không công bố được đề."));
      setBusy(false);
    }
  };

  return (
    <ConfirmSheet
      title="Công bố đề?"
      message={revealTopicQuestion(target)}
      confirmLabel="Công bố đề"
      busy={busy}
      error={error}
      onConfirm={() => void start()}
      onCancel={onCancel}
    />
  );
};

export default StartMatchSheet;
