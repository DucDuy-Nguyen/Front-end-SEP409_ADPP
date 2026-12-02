import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FileText } from "lucide-react";
import termsApi from "../../api/termsApi";
import type { TermsAcceptance } from "../../types/terms.types";
import { formatLocalDateTime } from "../../utils/competitionTime";

/** Settings: read the terms again at any time (read only) and see which version of the organizer terms was accepted. */
const TermsAcceptanceCard: React.FC = () => {
  const [organizer, setOrganizer] = useState<TermsAcceptance | null>(null);

  useEffect(() => {
    let cancelled = false;
    termsApi
      .getMine()
      .then((res) => !cancelled && setOrganizer(res?.success && res.data ? res.data.organizer : null))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section aria-labelledby="terms-card-title" className="mt-6 space-y-3 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-[rgba(148,163,184,0.18)] dark:bg-[#0C131F]">
      <h2 id="terms-card-title" className="flex items-center gap-2 text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]">
        <FileText size={18} aria-hidden="true" /> Quy định
      </h2>
      <ul className="space-y-2 text-sm">
        <li>
          <Link to="/terms/organizer" className="font-medium text-[#0B5ED7] hover:underline">
            Quy định ban tổ chức
          </Link>
          {organizer?.acceptedVersion && (
            <p data-testid="organizer-terms-accepted" className="text-xs text-slate-500 dark:text-slate-400">
              Bạn đã đồng ý phiên bản {organizer.acceptedVersion}
              {organizer.acceptedAt ? ` lúc ${formatLocalDateTime(organizer.acceptedAt)}` : ""}
            </p>
          )}
        </li>
        <li>
          <Link to="/terms/participant" className="font-medium text-[#0B5ED7] hover:underline">
            Quy định dành cho thí sinh
          </Link>
        </li>
      </ul>
    </section>
  );
};

export default TermsAcceptanceCard;
