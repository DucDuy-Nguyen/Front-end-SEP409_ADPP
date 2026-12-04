import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  Loader2,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import certificateApi from "../../../api/certificateApi";
import AppToast from "../../../components/common/AppToast";
import CertificateCardPreview from "../../../components/competition/certificate/CertificateCardPreview";
import type { AdminCertificateListResponse, CertificateDto } from "../../../types/certificate.types";
import {
  exportCertificatePng,
  getCertificateVerifyUrl,
  toCertificateRenderData,
} from "../../../utils/certificateExport";
import { formatLocalDateTime } from "../../../utils/competitionTime";

/** /admin/certificates: System-wide certificate registry, search, filter, preview, and revocation (BR-06, BR-07, BR-11). */
const CertificateManagement: React.FC = () => {
  const [data, setData] = useState<AdminCertificateListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | "Valid" | "Revoked">("All");
  const [page, setPage] = useState(1);

  const [detailCert, setDetailCert] = useState<CertificateDto | null>(null);
  const [revokeCert, setRevokeCert] = useState<CertificateDto | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revokeError, setRevokeError] = useState("");
  const [toast, setToast] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await certificateApi.listForAdmin({
        search: search.trim() || undefined,
        status: statusFilter,
        page,
        pageSize: 20,
      });
      if (res?.success && res.data) {
        setData(res.data);
      } else {
        setError(res?.message || "Không tải được danh sách chứng nhận.");
      }
    } catch {
      setError("Không tải được danh sách chứng nhận.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 250);
    return () => clearTimeout(timer);
  }, [load]);

  const handleRevoke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeCert) return;
    if (!revokeReason.trim()) {
      setRevokeError("Bắt buộc nhập lý do thu hồi giấy chứng nhận.");
      return;
    }
    setRevokeBusy(true);
    setRevokeError("");
    try {
      const res = await certificateApi.revoke(revokeCert.id, revokeReason.trim());
      if (res?.success) {
        setToast(`Đã thu hồi chứng nhận ${revokeCert.certificateCode}`);
        setRevokeCert(null);
        setRevokeReason("");
        if (detailCert?.id === revokeCert.id && res.data) {
          setDetailCert(res.data);
        }
        await load();
      } else {
        setRevokeError(res?.message || "Không thể thu hồi chứng nhận.");
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setRevokeError(msg || "Không thể thu hồi chứng nhận.");
    } finally {
      setRevokeBusy(false);
    }
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.totalCount / data.pageSize)) : 1;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
          <Award size={24} className="text-amber-600" aria-hidden="true" />
          Quản lý Giấy chứng nhận
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Tra cứu toàn bộ giấy chứng nhận đã phát hành trên hệ thống, xem lịch sử và thu hồi khi cần thiết.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500">Tổng chứng nhận</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {(data?.validCount ?? 0) + (data?.revokedCount ?? 0)}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs dark:border-emerald-900/40 dark:bg-emerald-950/20">
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Đang hợp lệ (Valid)</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">{data?.validCount ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-red-200 bg-red-50/50 p-4 shadow-xs dark:border-red-900/40 dark:bg-red-950/20">
          <p className="text-xs font-medium text-red-700 dark:text-red-400">Đã thu hồi (Revoked)</p>
          <p className="mt-1 text-2xl font-bold text-red-700 dark:text-red-300">{data?.revokedCount ?? 0}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="relative min-w-[240px] flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Tìm theo tên người nhận, tên giải đấu hoặc mã chứng nhận..."
            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {(["All", "Valid", "Revoked"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setPage(1);
                setStatusFilter(st);
              }}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === st
                  ? "bg-white text-blue-600 shadow-xs dark:bg-slate-700 dark:text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
              }`}
            >
              {st === "All" ? "Tất cả" : st === "Valid" ? "Hợp lệ" : "Đã thu hồi"}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle size={18} /> {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500">
            <Loader2 size={18} className="animate-spin" /> Đang tải...
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="py-14 text-center text-sm text-slate-500">Không có giấy chứng nhận nào khớp điều kiện lọc.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-4 py-3 font-semibold">Mã chứng nhận</th>
                  <th className="px-4 py-3 font-semibold">Người nhận</th>
                  <th className="px-4 py-3 font-semibold">Giải đấu</th>
                  <th className="px-4 py-3 font-semibold">Danh hiệu</th>
                  <th className="px-4 py-3 font-semibold">Ngày cấp</th>
                  <th className="px-4 py-3 font-semibold">Trạng thái</th>
                  <th className="px-4 py-3 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.items.map((cert) => {
                  const isRevoked = cert.status === "Revoked";
                  return (
                    <tr key={cert.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono text-xs font-semibold">{cert.certificateCode}</td>
                      <td className="px-4 py-3 font-medium">{cert.recipientName}</td>
                      <td className="max-w-[220px] truncate px-4 py-3 text-slate-600 dark:text-slate-300" title={cert.tournamentName}>
                        {cert.tournamentName}
                      </td>
                      <td className="px-4 py-3 text-xs">{cert.achievementLabel}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{formatLocalDateTime(cert.issuedAt)}</td>
                      <td className="px-4 py-3">
                        {isRevoked ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-950/60 dark:text-red-300">
                            <ShieldAlert size={12} /> Đã thu hồi
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <CheckCircle2 size={12} /> Hợp lệ
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailCert(cert)}
                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-slate-100 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <Eye size={13} /> Chi tiết
                          </button>
                          {!isRevoked && (
                            <button
                              type="button"
                              onClick={() => {
                                setRevokeCert(cert);
                                setRevokeReason("");
                                setRevokeError("");
                              }}
                              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-red-50 px-2.5 text-xs font-semibold text-red-600 hover:bg-red-100 dark:bg-red-950/40 dark:text-red-300"
                            >
                              <ShieldAlert size={13} /> Thu hồi
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {data && totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800">
            <span>
              Trang {page} / {totalPages} ({data.totalCount} kết quả)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="cursor-pointer rounded-lg border px-3 py-1 disabled:opacity-40"
              >
                Trước
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="cursor-pointer rounded-lg border px-3 py-1 disabled:opacity-40"
              >
                Sau
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {detailCert && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={(e) => e.target === e.currentTarget && setDetailCert(null)}
        >
          <div className="max-h-[90vh] w-full max-w-4xl space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Chi tiết chứng nhận {detailCert.certificateCode}
                </h2>
                <p className="text-xs text-slate-500">
                  Phát hành bởi {detailCert.issuedByName || `#${detailCert.issuedBy}`} lúc {formatLocalDateTime(detailCert.issuedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailCert(null)}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            {detailCert.status === "Revoked" && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                <p className="font-bold">Đã thu hồi bởi {detailCert.revokedByName || `#${detailCert.revokedBy}`} lúc {formatLocalDateTime(detailCert.revokedAt)}</p>
                <p className="mt-1">Lý do: {detailCert.revocationReason}</p>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
              <CertificateCardPreview data={toCertificateRenderData(detailCert)} />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <a
                href={getCertificateVerifyUrl(detailCert.certificateCode)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-slate-100 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
              >
                <ExternalLink size={14} /> Mở trang xác thực
              </a>
              <button
                type="button"
                onClick={() => void exportCertificatePng(toCertificateRenderData(detailCert))}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Download size={14} /> Tải PNG
              </button>
              {detailCert.status !== "Revoked" && (
                <button
                  type="button"
                  onClick={() => {
                    setRevokeCert(detailCert);
                    setRevokeReason("");
                    setRevokeError("");
                  }}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700"
                >
                  <ShieldAlert size={14} /> Thu hồi chứng nhận
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Revoke Modal */}
      {revokeCert && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={(e) => !revokeBusy && e.target === e.currentTarget && setRevokeCert(null)}
        >
          <form onSubmit={handleRevoke} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Thu hồi giấy chứng nhận</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Mã <span className="font-mono font-semibold">{revokeCert.certificateCode}</span> của{" "}
              <strong>{revokeCert.recipientName}</strong> sẽ chuyển sang trạng thái <strong>Đã thu hồi</strong> và vẫn lưu lịch sử tra cứu.
            </p>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Lý do thu hồi (bắt buộc) *
              </label>
              <textarea
                rows={3}
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                maxLength={1000}
                placeholder="Nhập lý do thu hồi (VD: Sai thông tin người nhận, điều chỉnh kết quả giải đấu...)"
                className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              {revokeError && <p className="mt-1 text-xs text-red-600">{revokeError}</p>}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={revokeBusy}
                onClick={() => setRevokeCert(null)}
                className="h-10 cursor-pointer rounded-xl bg-slate-100 px-4 text-sm font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={revokeBusy}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {revokeBusy && <Loader2 size={14} className="animate-spin" />}
                Xác nhận thu hồi
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && <AppToast message={toast} onClose={() => setToast("")} />}
    </div>
  );
};

export default CertificateManagement;

