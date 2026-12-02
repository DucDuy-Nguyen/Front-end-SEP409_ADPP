import React from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import TermsViewer from "../../../components/terms/TermsViewer";
import { useTermsDocument } from "../../../hooks/useTermsDocument";
import type { TermsType } from "../../../types/terms.types";
import { secondaryBtn } from "../../organizer/shared/organizerUi";

const isType = (t?: string): t is TermsType => t === "participant" || t === "organizer";

const Reader: React.FC<{ type: TermsType }> = ({ type }) => {
  const { terms, loading, error, reload } = useTermsDocument(type);
  const other: TermsType = type === "participant" ? "organizer" : "participant";
  return (
    <div className="mx-auto max-w-3xl space-y-(--s-4) px-(--s-4) py-(--s-7)">
      {terms ? (
        <TermsViewer terms={terms} heightClass="h-[70vh]" />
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
      <p className="text-(length:--text-callout) text-label-secondary">
        Xem thêm:{" "}
        <Link to={`/terms/${other}`} className="text-accent hover:underline">
          {other === "participant" ? "Quy định dành cho thí sinh" : "Quy định dành cho ban tổ chức"}
        </Link>
      </p>
    </div>
  );
};

/** /terms/participant and /terms/organizer: anyone can read, no sign-in. */
const TermsPage: React.FC = () => {
  const { type } = useParams<{ type: string }>();
  if (!isType(type)) return <Navigate to="/terms/participant" replace />;
  return <Reader key={type} type={type} />;
};

export default TermsPage;
