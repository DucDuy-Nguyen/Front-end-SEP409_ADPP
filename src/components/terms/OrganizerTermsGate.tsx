import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, Loader2, LogOut } from "lucide-react";
import termsApi from "../../api/termsApi";
import { useAuth } from "../../hooks/useAuth";
import { useTermsDocument } from "../../hooks/useTermsDocument";
import { TERMS_CODES, errorCode, type TermsAcceptance } from "../../types/terms.types";
import { errorMessage, primaryBtn, secondaryBtn } from "../../pages/organizer/shared/organizerUi";
import TermsViewer from "./TermsViewer";

/** How long the organizer must stay on the screen before agreeing */
export const MIN_READ_SECONDS = 10;
export const TERMS_UPDATED_NOTICE = "Quy định vừa được cập nhật, vui lòng đọc lại";
const COMMITMENT = "Tôi đã đọc toàn bộ quy định và cam kết tuân thủ khi tổ chức giải trên ADPP";

interface Ctx {
  /** What the Backend knows about this organizer's agreement (null: not loaded or unknown) */
  acceptance: TermsAcceptance | null;
  /** Shows the blocking screen again (e.g. after ORGANIZER_TERMS_REQUIRED) */
  openGate: () => void;
  /** true when the error is ORGANIZER_TERMS_REQUIRED */
  isRequiredError: (err: unknown) => boolean;
}

const OrganizerTermsContext = createContext<Ctx>({ acceptance: null, openGate: () => {}, isRequiredError: (e) => errorCode(e) === TERMS_CODES.organizerRequired });

/** Safe outside the gate: openGate does nothing, the Backend still blocks the action. */
export const useOrganizerTerms = () => useContext(OrganizerTermsContext);

interface BlockerProps {
  onAccepted: () => void;
}

/** The full-page screen: read to the end, stay 10 seconds, tick, then agree to the version just read. */
export const OrganizerTermsBlocker: React.FC<BlockerProps> = ({ onAccepted }) => {
  const { terms, loading, error, reload } = useTermsDocument("organizer");
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [reachedEnd, setReachedEnd] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(MIN_READ_SECONDS);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [notice, setNotice] = useState("");
  const mounted = useRef(true);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    // The page behind is hidden: put the reader into the dialog
    headingRef.current?.focus();
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // The countdown starts again whenever the text is a new one
  const version = terms?.version;
  useEffect(() => {
    setSecondsLeft(MIN_READ_SECONDS);
    const timer = window.setInterval(() => setSecondsLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => window.clearInterval(timer);
  }, [version]);

  const ready = Boolean(terms) && reachedEnd && secondsLeft === 0 && checked && !busy;

  const accept = async () => {
    if (!terms || !ready) return;
    setBusy(true);
    setSubmitError("");
    try {
      await termsApi.acceptOrganizer(terms.version);
    } catch (err) {
      if (!mounted.current) return;
      if (errorCode(err) === TERMS_CODES.versionOutdated) {
        // The terms changed while the organizer was reading: new text, everything starts again
        setReachedEnd(false);
        setChecked(false);
        setSecondsLeft(MIN_READ_SECONDS);
        const fresh = await reload();
        if (!mounted.current) return;
        if (fresh) setNotice(TERMS_UPDATED_NOTICE);
        else setSubmitError("Quy định vừa được cập nhật nhưng chưa tải được bản mới. Vui lòng thử lại.");
      } else {
        setSubmitError(errorMessage(err, "Không ghi nhận được việc đồng ý quy định."));
      }
      setBusy(false);
      return;
    }
    if (!mounted.current) return;
    setBusy(false);
    onAccepted();
  };

  const signOut = async () => {
    try {
      await logout();
    } finally {
      navigate("/login", { replace: true });
    }
  };

  const hint = !terms
    ? ""
    : !reachedEnd
      ? "Cuộn xuống cuối nội dung để tiếp tục."
      : secondsLeft > 0
        ? `Vui lòng đọc kỹ: còn ${secondsLeft} giây.`
        : !checked
          ? "Tick vào ô cam kết để tiếp tục."
          : "";

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="organizer-terms-heading" className="fixed inset-0 z-[80] overflow-y-auto bg-canvas">
      <div className="mx-auto max-w-3xl space-y-(--s-5) px-(--s-4) py-(--s-6)">
        <div className="flex items-center justify-between gap-(--s-3)">
          <h1 ref={headingRef} tabIndex={-1} id="organizer-terms-heading" className="outline-none text-(length:--text-title) font-bold leading-(--leading-tight) tracking-(--tracking-display)">
            Quy định dành cho ban tổ chức
          </h1>
          <button type="button" onClick={() => void signOut()} className={secondaryBtn}>
            <LogOut size={16} aria-hidden="true" /> Đăng xuất
          </button>
        </div>
        <p className="text-(length:--text-callout) text-label-secondary">Bạn cần đọc và đồng ý quy định này trước khi dùng khu vực ban tổ chức.</p>

        {notice && (
          <p role="status" data-testid="terms-notice" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-warning/15 p-(--s-3) text-(length:--text-callout)">
            <AlertCircle size={16} className="shrink-0 text-ap-warning" aria-hidden="true" />
            {notice}
          </p>
        )}

        {terms ? (
          <TermsViewer key={terms.version} terms={terms} onReachedEnd={() => setReachedEnd(true)} />
        ) : loading ? (
          <p role="status" className="flex items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary">
            <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> Đang tải...
          </p>
        ) : (
          <div role="alert" className="flex flex-wrap items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
            <span className="min-w-0 flex-1">{error || "Không tải được quy định."}</span>
            <button type="button" onClick={() => void reload()} className={secondaryBtn}>
              Thử lại
            </button>
          </div>
        )}

        <label className="flex cursor-pointer items-start gap-(--s-3) rounded-ap-md bg-canvas-secondary p-(--s-3) text-(length:--text-callout)">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 cursor-pointer" />
          <span>{COMMITMENT}</span>
        </label>

        {submitError && (
          <p role="alert" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
            <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
            {submitError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-(--s-3)">
          {hint && (
            <span data-testid="terms-hint" className="text-(length:--text-callout) text-label-secondary" aria-live="polite">
              {hint}
            </span>
          )}
          <button type="button" onClick={() => void accept()} disabled={!ready} className={primaryBtn}>
            {busy && <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            Tôi đã đọc và đồng ý
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * Around the organizer area: when the Backend says the organizer terms are not accepted (or an action answered
 * ORGANIZER_TERMS_REQUIRED) the blocking screen replaces the page. The page stays mounted underneath, so nothing typed is lost.
 */
export const OrganizerTermsGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [acceptance, setAcceptance] = useState<TermsAcceptance | null>(null);
  const [loading, setLoading] = useState(true);
  const [forced, setForced] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await termsApi.getMine();
      setAcceptance(res?.success && res.data ? res.data.organizer : null);
    } catch {
      // Unknown: do not lock anybody out; the Backend still refuses what needs the terms
      setAcceptance(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const openGate = useCallback(() => {
    setForced(true);
    void refresh();
  }, [refresh]);

  const value = useMemo<Ctx>(
    () => ({ acceptance, openGate, isRequiredError: (e) => errorCode(e) === TERMS_CODES.organizerRequired }),
    [acceptance, openGate]
  );
  const blocked = forced || Boolean(acceptance?.needsAcceptance);

  if (loading) {
    return (
      <div role="status" className="flex min-h-screen items-center justify-center gap-(--s-2) text-label-secondary">
        <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> Đang tải...
      </div>
    );
  }

  return (
    <OrganizerTermsContext.Provider value={value}>
      {blocked && (
        <OrganizerTermsBlocker
          onAccepted={() => {
            setForced(false);
            void refresh();
          }}
        />
      )}
      <div hidden={blocked} aria-hidden={blocked || undefined}>
        {children}
      </div>
    </OrganizerTermsContext.Provider>
  );
};

export default OrganizerTermsGate;
