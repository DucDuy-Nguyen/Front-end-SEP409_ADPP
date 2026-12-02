import React from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import type { ParticipantTerms } from "../../hooks/useParticipantTerms";
import TermsViewer from "./TermsViewer";
import { secondaryBtn, surface } from "../../pages/organizer/shared/organizerUi";

/**
 * The participant terms shown on the page itself. The box can only be ticked after the text was read to the end;
 * the buttons that register, create a team or join one wait for the tick.
 */
const ParticipantTermsReader: React.FC<{ terms: ParticipantTerms }> = ({ terms }) => (
  <section aria-label="Quy định dành cho thí sinh" data-testid="participant-terms" className={`${surface} space-y-(--s-3) p-(--s-5)`}>
    {terms.notice && (
      <p role="status" data-testid="terms-notice" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-warning/15 p-(--s-3) text-(length:--text-callout)">
        <AlertCircle size={16} className="shrink-0 text-ap-warning" aria-hidden="true" />
        {terms.notice}
      </p>
    )}

    {terms.terms ? (
      <TermsViewer key={`${terms.terms.version}-${terms.readKey}`} terms={terms.terms} heightClass="h-72" onReachedEnd={() => terms.setReadAll(true)} />
    ) : terms.termsLoading ? (
      <p role="status" className="flex items-center justify-center gap-(--s-2) py-(--s-6) text-label-secondary">
        <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> Đang tải quy định...
      </p>
    ) : (
      <div role="alert" className="flex flex-wrap items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
        <span className="min-w-0 flex-1">{terms.termsError || "Không tải được quy định."}</span>
        <button type="button" onClick={() => void terms.reload()} className={secondaryBtn}>
          Thử lại
        </button>
      </div>
    )}

    <div className="flex items-start gap-(--s-3) text-(length:--text-callout)">
      <input
        id="participant-terms-agree"
        type="checkbox"
        checked={terms.agreed}
        disabled={!terms.readAll}
        onChange={(e) => terms.setAgreed(e.target.checked)}
        className="mt-1 h-5 w-5 shrink-0 cursor-pointer disabled:cursor-not-allowed"
      />
      <label htmlFor="participant-terms-agree" className={terms.readAll ? "cursor-pointer" : "text-label-secondary"}>
        Tôi đã đọc và đồng ý Quy định dành cho thí sinh
      </label>
    </div>
    {terms.terms && !terms.readAll && (
      <p data-testid="terms-read-hint" className="pl-8 text-(length:--text-caption) text-label-secondary" aria-live="polite">
        Cuộn hết điều khoản ở trên để có thể tick đồng ý.
      </p>
    )}
    <p className="pl-8 text-(length:--text-caption) text-label-secondary">
      Giải thưởng do ban tổ chức cam kết và chịu trách nhiệm trao; ADPP không giữ hay chi trả tiền thưởng.
    </p>
    {terms.acceptError && (
      <p role="alert" className="pl-8 text-(length:--text-caption) text-ap-danger">
        {terms.acceptError}
      </p>
    )}
  </section>
);

export default ParticipantTermsReader;
