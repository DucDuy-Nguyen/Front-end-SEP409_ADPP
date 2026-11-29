import React, { useState } from "react";
import debateApi from "../../../api/debateApi";
import { formatMatchTime, isBefore } from "../../../utils/competitionTime";
import ConfirmSheet from "./ConfirmSheet";
import { errorMessage } from "./organizerUi";

export interface StartMatchTarget {
  debateSessionId: number;
  scheduledAt?: string | null;
  proName: string;
  conName: string;
}

/** The question asked before starting: early (planned later) or a plain one. */
export const startMatchQuestion = (t: Pick<StartMatchTarget, "scheduledAt" | "proName" | "conName">, now = Date.now()) =>
  isBefore(t.scheduledAt, now)
    ? `Trận dự kiến lúc ${formatMatchTime(t.scheduledAt)}. Bắt đầu ngay?`
    : `Bắt đầu trận ${t.proName} vs ${t.conName}?`;

/** Confirm, then POST /api/debate/{sessionId}/start; the error stays in the sheet. */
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
      setError(errorMessage(err, "Không bắt đầu được trận."));
      setBusy(false);
    }
  };

  return (
    <ConfirmSheet
      title="Bắt đầu trận?"
      message={`${startMatchQuestion(target)} Bạn sẽ là giám khảo chấm trận này.`}
      confirmLabel="Bắt đầu trận"
      busy={busy}
      error={error}
      onConfirm={() => void start()}
      onCancel={onCancel}
    />
  );
};

export default StartMatchSheet;
