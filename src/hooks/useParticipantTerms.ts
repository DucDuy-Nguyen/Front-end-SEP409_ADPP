import { useCallback, useRef, useState } from "react";
import termsApi from "../api/termsApi";
import { TERMS_CODES, errorCode } from "../types/terms.types";
import { errorMessage } from "../pages/organizer/shared/organizerUi";
import { useTermsDocument } from "./useTermsDocument";

export const TERMS_UPDATED_NOTICE = "Quy định vừa được cập nhật, vui lòng đọc lại";

/**
 * A participant agrees to the terms per competition: tick, then (on the button) accept the version just read,
 * then do the real action. The reading dialog opens from the link or when the Backend still asks for the terms.
 */
export const useParticipantTerms = (competitionId: number | null | undefined) => {
  const { terms, loading, error, reload } = useTermsDocument("participant", competitionId != null);
  const [agreed, setAgreed] = useState(false);
  // The text was scrolled to the end: only then can the box be ticked
  const [readAll, setReadAll] = useState(false);
  // Changes when the text must be read again (the reader starts over)
  const [readKey, setReadKey] = useState(0);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [acceptError, setAcceptError] = useState("");
  const readAgain = useCallback(() => {
    setAgreed(false);
    setReadAll(false);
    setReadKey((k) => k + 1);
  }, []);
  const latest = useRef(terms);
  latest.current = terms;

  /** true: the terms are accepted and the real action may go on */
  const ensureAccepted = useCallback(async (): Promise<boolean> => {
    if (!agreed || competitionId == null) return false;
    setAcceptError("");
    const doc = latest.current ?? (await reload());
    if (!doc) {
      setAcceptError("Không tải được quy định. Vui lòng thử lại.");
      return false;
    }
    try {
      await termsApi.acceptParticipant(doc.version, competitionId);
      return true;
    } catch (err) {
      if (errorCode(err) === TERMS_CODES.versionOutdated) {
        // The terms changed while the person was reading: fetch the new text, read again
        await reload();
        readAgain();
        setNotice(TERMS_UPDATED_NOTICE);
      } else {
        setAcceptError(errorMessage(err, "Không ghi nhận được việc đồng ý quy định."));
      }
      return false;
    }
  }, [agreed, competitionId, reload, readAgain]);

  /** The Backend still answered PARTICIPANT_TERMS_REQUIRED: untick and show the terms */
  const onRequired = useCallback(() => {
    readAgain();
    setNotice("Bạn cần đọc và đồng ý quy định dành cho thí sinh để tiếp tục.");
  }, [readAgain]);

  const openTerms = useCallback(() => {
    setNotice("");
    setOpen(true);
  }, []);

  return {
    terms,
    termsLoading: loading,
    termsError: error,
    reload,
    agreed,
    setAgreed,
    readAll,
    setReadAll,
    readKey,
    open,
    notice,
    acceptError,
    openTerms,
    closeTerms: () => setOpen(false),
    ensureAccepted,
    onRequired,
    /** For the hook of the competition: stops an action unless the terms were accepted */
    isRequiredError: (err: unknown) => errorCode(err) === TERMS_CODES.participantRequired,
  };
};

export type ParticipantTerms = ReturnType<typeof useParticipantTerms>;
