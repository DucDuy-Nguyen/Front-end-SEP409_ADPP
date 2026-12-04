import React from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import TermsViewer from "../../../components/terms/TermsViewer";
import { useTermsDocument } from "../../../hooks/useTermsDocument";
import { useAuth } from "../../../hooks/useAuth";
import { getAuthenticatedHomePath } from "../../../utils/roleRedirect";
import type { TermsType } from "../../../types/terms.types";
import { secondaryBtn } from "../../organizer/shared/organizerUi";

const isType = (t?: string): t is TermsType => t === "participant" || t === "organizer";

const Reader: React.FC<{ type: TermsType }> = ({ type }) => {
  const { terms, loading, error, reload } = useTermsDocument(type);
  const { isAuthenticated, user, role, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const other: TermsType = type === "participant" ? "organizer" : "participant";

  const handleBack = () => {
    if (authLoading && !isAuthenticated) return;
    const state = location.state as { from?: string } | null;
    if (state?.from && state.from.startsWith("/") && !state.from.startsWith("//")) {
      navigate(state.from);
      return;
    }
    const historyIdx =
      typeof window !== "undefined" &&
      window.history.state &&
      typeof (window.history.state as { idx?: unknown }).idx === "number"
        ? (window.history.state as { idx: number }).idx
        : 0;
    if (historyIdx > 0) {
      navigate(-1);
      return;
    }
    navigate(isAuthenticated ? getAuthenticatedHomePath(user, role) : "/");
  };

  return (
    <div className="mx-auto max-w-3xl space-y-(--s-4) px-(--s-4) py-(--s-7)">
      <div>
        <button
          type="button"
          onClick={handleBack}
          data-testid="terms-back-button"
          className={`${secondaryBtn} min-h-9 px-(--s-4) text-(length:--text-caption)`}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Quay lại</span>
        </button>
      </div>

      {terms ? (
        <TermsViewer terms={terms} heightClass="h-[70vh]" />
      ) : loading ? (
        <div role="status" aria-label="Đang tải nội dung quy định" className="space-y-3 rounded-ap-xl bg-elevated p-6 shadow-ap-sm">
          <div className="h-6 w-2/3 animate-pulse rounded bg-canvas-secondary" />
          <div className="h-4 w-1/3 animate-pulse rounded bg-canvas-secondary" />
          <div className="h-4 w-full animate-pulse rounded bg-canvas-secondary" />
          <div className="h-4 w-5/6 animate-pulse rounded bg-canvas-secondary" />
          <div className="h-4 w-4/5 animate-pulse rounded bg-canvas-secondary" />
        </div>
      ) : (
        <div role="alert" className="flex flex-wrap items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <span className="min-w-0 flex-1">{error || "Không tìm thấy nội dung điều khoản."}</span>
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
