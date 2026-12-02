import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import certificateApi from "../../../api/certificateApi";
import type { PublicCertificateVerificationDto } from "../../../types/certificate.types";
import { formatLongDateVi, formatShortDateVi } from "../../../utils/certificateExport";

/** Public anonymous page: /verify-certificate/:certificateCode */
const VerifyCertificatePage: React.FC = () => {
  const { certificateCode = "" } = useParams<{ certificateCode: string }>();
  const navigate = useNavigate();

  const [lookupInput, setLookupInput] = useState(certificateCode);
  const [result, setResult] = useState<PublicCertificateVerificationDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLookupInput(certificateCode);
    if (!certificateCode.trim()) {
      setLoading(false);
      setResult({ verificationStatus: "NotFound" });
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError("");

    certificateApi
      .verifyByCode(certificateCode)
      .then((res) => {
        if (cancelled) return;
        if (res?.success && res.data) {
          setResult(res.data);
        } else {
          setResult({ verificationStatus: "NotFound", certificateCode });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("Không thể kết nối máy chủ xác thực lúc này. Vui lòng thử lại sau.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [certificateCode]);

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupInput.trim().toUpperCase();
    if (!cleaned) return;
    navigate(`/verify-certificate/${encodeURIComponent(cleaned)}`);
  };

  const status = result?.verificationStatus ?? "NotFound";

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600">
          <Award size={28} aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          Xác thực Giấy chứng nhận ADPP
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Tra cứu công khai tính hợp lệ của giấy chứng nhận giải đấu AI Debate Practice Platform.
        </p>
      </div>

      {/* Quick lookup form */}
      <form onSubmit={handleLookupSubmit} className="mb-6 flex gap-2">
        <div className="relative flex-1">
          <Search
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={lookupInput}
            onChange={(e) => setLookupInput(e.target.value)}
            placeholder="Nhập mã chứng nhận (VD: ADPP-2026-A8F92C71)"
            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>
        <button
          type="submit"
          className="h-11 shrink-0 cursor-pointer rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
        >
          Tra cứu
        </button>
      </form>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-600 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          <Loader2 size={18} className="animate-spin" aria-hidden="true" />
          Đang xác thực mã chứng nhận...
        </div>
      ) : error ? (
        <div role="alert" className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle size={20} className="shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : status === "NotFound" ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            <XCircle size={28} aria-hidden="true" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Không tìm thấy giấy chứng nhận</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Mã <span className="font-mono font-semibold">{certificateCode || "—"}</span> không tồn tại trên hệ thống ADPP.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {/* Status Header */}
          {status === "Valid" ? (
            <div className="flex flex-wrap items-center gap-3 border-b border-emerald-200 bg-emerald-50 px-6 py-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
              <ShieldCheck size={26} className="shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <div>
                <p className="text-base font-bold text-emerald-800 dark:text-emerald-300">Giấy chứng nhận hợp lệ</p>
                <p className="text-xs text-emerald-700 dark:text-emerald-400">
                  Thông tin đã được xác thực trực tiếp từ cơ sở dữ liệu chính thức của ADPP.
                </p>
              </div>
              <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white">
                <CheckCircle2 size={13} aria-hidden="true" /> Valid
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3 border-b border-red-200 bg-red-50 px-6 py-4 dark:border-red-900/50 dark:bg-red-950/30">
              <ShieldAlert size={26} className="shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
              <div>
                <p className="text-base font-bold text-red-800 dark:text-red-300">Giấy chứng nhận đã bị thu hồi</p>
                <p className="text-xs text-red-700 dark:text-red-400">
                  Chứng nhận này không còn hiệu lực sử dụng.
                  {result?.revocationReason ? ` Lý do: ${result.revocationReason}` : ""}
                </p>
              </div>
              <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white">
                <ShieldAlert size={13} aria-hidden="true" /> Revoked
              </span>
            </div>
          )}

          {/* Public Verified Details (zero sensitive personal data) */}
          <dl className="divide-y divide-slate-100 px-6 py-2 text-sm dark:divide-slate-800">
            <div className="flex flex-wrap justify-between gap-2 py-3">
              <dt className="text-slate-500 dark:text-slate-400">Mã chứng nhận</dt>
              <dd className="font-mono font-bold text-slate-900 dark:text-white">{result?.certificateCode}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 py-3">
              <dt className="text-slate-500 dark:text-slate-400">Họ và tên người nhận</dt>
              <dd className="font-bold text-slate-900 dark:text-white">{result?.recipientName}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 py-3">
              <dt className="text-slate-500 dark:text-slate-400">Danh hiệu đạt được</dt>
              <dd className="font-semibold text-amber-700 dark:text-amber-400">
                {result?.achievementLabel} ({result?.achievement})
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 py-3">
              <dt className="text-slate-500 dark:text-slate-400">Giải đấu</dt>
              <dd className="text-right font-semibold text-slate-900 dark:text-white">{result?.tournamentName}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 py-3">
              <dt className="text-slate-500 dark:text-slate-400">Thời gian giải đấu</dt>
              <dd className="font-medium text-slate-800 dark:text-slate-200">
                {formatShortDateVi(result?.tournamentStartDate)} – {formatShortDateVi(result?.tournamentEndDate)}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 py-3">
              <dt className="text-slate-500 dark:text-slate-400">Đơn vị tổ chức</dt>
              <dd className="text-right font-medium text-slate-800 dark:text-slate-200">{result?.organizerName}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 py-3">
              <dt className="text-slate-500 dark:text-slate-400">Ngày cấp chứng nhận</dt>
              <dd className="font-medium text-slate-800 dark:text-slate-200">{formatLongDateVi(result?.issuedAt)}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 py-3">
              <dt className="text-slate-500 dark:text-slate-400">Trạng thái</dt>
              <dd className="font-semibold">
                {status === "Valid" ? (
                  <span className="text-emerald-600 dark:text-emerald-400">Hợp lệ (Valid)</span>
                ) : (
                  <span className="text-red-600 dark:text-red-400">
                    Đã thu hồi (Revoked){result?.revokedAt ? ` · ${formatShortDateVi(result.revokedAt)}` : ""}
                  </span>
                )}
              </dd>
            </div>
          </dl>
        </div>
      )}

      <div className="mt-6 text-center">
        <Link to="/" className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
          ← Quay về trang chủ ADPP
        </Link>
      </div>
    </div>
  );
};

export default VerifyCertificatePage;

