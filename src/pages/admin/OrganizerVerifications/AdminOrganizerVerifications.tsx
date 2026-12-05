import React, { useCallback, useEffect, useState } from "react";
import {
  ShieldCheck,
  Award,
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Eye,
  FileText,
  X,
  RotateCcw,
} from "lucide-react";
import organizerVerificationApi from "../../../api/organizerVerificationApi";
import { useNotificationCreated } from "../../../hooks/useNotificationCreated";
import type {
  AdminOrganizerVerificationListResponse,
  OrganizerVerificationRequestDto,
} from "../../../types/organizerVerification.types";

const ORG_TYPE_LABELS: Record<string, string> = {
  Individual: "Cá nhân",
  Club: "Câu lạc bộ",
  School: "Trường học",
  Enterprise: "Doanh nghiệp",
};

const REQUEST_STATUS_LABELS: Record<string, { label: string; tone: string }> = {
  Pending: { label: "Chờ duyệt", tone: "bg-blue-50 text-[#0B5ED7] dark:bg-blue-950/60" },
  NeedRevision: { label: "Cần bổ sung", tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300" },
  Approved: { label: "Đã duyệt", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300" },
  Verified: { label: "Đã duyệt", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300" },
  Rejected: { label: "Từ chối", tone: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300" },
  Revoked: { label: "Đã thu hồi", tone: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300" },
  Unverified: { label: "Chưa xác minh", tone: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" },
};

const formatOrgType = (type?: string | null) =>
  (type && ORG_TYPE_LABELS[type]) || type || "Cá nhân";

const formatRequestStatus = (status?: string | null) =>
  (status && REQUEST_STATUS_LABELS[status]) || {
    label: status || "Không rõ",
    tone: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  };

const AdminOrganizerVerifications: React.FC = () => {
  const [data, setData] = useState<AdminOrganizerVerificationListResponse | null>(null);
  const [statusTab, setStatusTab] = useState<string>("Pending");
  const [keyword, setKeyword] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [successMsg, setSuccessMsg] = useState<string>("");

  // Detail / review modal
  const [selected, setSelected] = useState<OrganizerVerificationRequestDto | null>(null);
  const [approveJudging, setApproveJudging] = useState<boolean>(false);
  const [reviewNote, setReviewNote] = useState<string>("");

  const fetchList = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await organizerVerificationApi.adminList({
        status: statusTab,
        keyword: keyword.trim() || undefined,
        page: 1,
        pageSize: 50,
      });
      if (res?.success && res.data) {
        setData(res.data);
      } else {
        setErrorMsg(res?.message || "Không thể tải danh sách hồ sơ.");
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      setErrorMsg(e?.message || "Lỗi kết nối đến máy chủ.");
    } finally {
      setLoading(false);
    }
  }, [statusTab, keyword]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  useNotificationCreated((n) => {
    if (n.type.toUpperCase().includes("VERIFICATION")) {
      void fetchList();
    }
  });

  const openDetail = (item: OrganizerVerificationRequestDto) => {
    setSelected(item);
    setApproveJudging(item.requestJudgingAuthority);
    setReviewNote("");
  };

  const handlePreviewDoc = async (requestId: number, docId: number) => {
    try {
      const blob = await organizerVerificationApi.adminFetchDocumentBlob(requestId, docId);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      setErrorMsg("Không thể tải tài liệu minh chứng.");
    }
  };

  const handleApprove = async () => {
    if (!selected) return;
    setActionLoading(true);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const res = await organizerVerificationApi.adminApprove(selected.requestId, {
        approveJudgingAuthority: approveJudging,
        note: reviewNote.trim() || undefined,
      });
      if (res?.success) {
        setSuccessMsg(res.message || "Đã phê duyệt hồ sơ Organizer.");
        setSelected(null);
        await fetchList();
        window.dispatchEvent(new Event("organizer-verification-updated"));
      } else {
        setErrorMsg(res?.message || "Phê duyệt thất bại.");
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      setErrorMsg(e?.message || "Lỗi khi phê duyệt.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRequestRevision = async () => {
    if (!selected) return;
    if (!reviewNote.trim()) {
      setErrorMsg("Vui lòng nhập ghi chú nêu rõ giấy tờ cần bổ sung.");
      return;
    }
    setActionLoading(true);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const res = await organizerVerificationApi.adminRequestRevision(selected.requestId, reviewNote.trim());
      if (res?.success) {
        setSuccessMsg("Đã gửi yêu cầu bổ sung hồ sơ.");
        setSelected(null);
        await fetchList();
        window.dispatchEvent(new Event("organizer-verification-updated"));
      } else {
        setErrorMsg(res?.message || "Gửi yêu cầu bổ sung thất bại.");
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      setErrorMsg(e?.message || "Lỗi khi gửi yêu cầu bổ sung.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!selected) return;
    if (!reviewNote.trim()) {
      setErrorMsg("Vui lòng nhập lý do từ chối hồ sơ.");
      return;
    }
    setActionLoading(true);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const res = await organizerVerificationApi.adminReject(selected.requestId, reviewNote.trim());
      if (res?.success) {
        setSuccessMsg("Đã từ chối hồ sơ xác minh.");
        setSelected(null);
        await fetchList();
        window.dispatchEvent(new Event("organizer-verification-updated"));
      } else {
        setErrorMsg(res?.message || "Từ chối thất bại.");
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      setErrorMsg(e?.message || "Lỗi khi từ chối.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRevoke = async (userId: number) => {
    const reason = window.prompt("Nhập lý do thu hồi xác minh Organizer:");
    if (!reason || !reason.trim()) return;
    setActionLoading(true);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const res = await organizerVerificationApi.adminRevokeUser(userId, reason.trim());
      if (res?.success) {
        setSuccessMsg("Đã thu hồi trạng thái xác minh Organizer.");
        setSelected(null);
        await fetchList();
      } else {
        setErrorMsg(res?.message || "Thu hồi thất bại.");
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      setErrorMsg(e?.message || "Lỗi khi thu hồi xác minh.");
    } finally {
      setActionLoading(false);
    }
  };

  const tabs = [
    { key: "Pending", label: "Chờ duyệt", count: data?.pendingCount ?? 0 },
    { key: "NeedRevision", label: "Cần bổ sung", count: data?.needRevisionCount ?? 0 },
    { key: "Approved", label: "Đã duyệt", count: data?.approvedCount ?? 0 },
    { key: "Rejected", label: "Từ chối", count: data?.rejectedCount ?? 0 },
    { key: "ALL", label: "Tất cả", count: data?.totalCount ?? 0 },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
            <ShieldCheck className="text-[#0B5ED7]" size={26} />
            <span>Duyệt hồ sơ Ban tổ chức & Giám khảo</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Thẩm định hồ sơ năng lực tổ chức (Bậc 1) và chứng chỉ năng lực chấm tranh biện (Bậc 2).
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchList()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer self-start"
        >
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          Làm mới
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Tabs + Search */}
      <div className="bg-white dark:bg-[#0F1726] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 flex flex-col lg:flex-row items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setStatusTab(t.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                statusTab === t.key
                  ? "bg-[#0B5ED7] text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
              }`}
            >
              {t.label} ({t.count})
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Tìm theo tên, email, tổ chức..."
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 rounded-xl"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-[#0F1726] rounded-3xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400">
            <RefreshCw size={22} className="animate-spin mx-auto mb-2 text-[#0B5ED7]" />
            Đang tải danh sách hồ sơ...
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400">
            Không có hồ sơ xác minh nào trong mục này.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#090E19] text-slate-500 uppercase text-[11px] font-bold border-b border-slate-200/80 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Hồ sơ / Người nộp</th>
                  <th className="px-4 py-3">Đối tượng & Tổ chức</th>
                  <th className="px-4 py-3">Thẩm quyền yêu cầu</th>
                  <th className="px-4 py-3">Tài liệu</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.items.map((item) => (
                  <tr key={item.requestId} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900 dark:text-slate-100">
                        #{item.requestId} • {item.representativeName}
                      </div>
                      <div className="text-[11px] text-slate-500">{item.userEmail}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">{formatOrgType(item.organizationType)}</div>
                      <div className="text-[11px] text-slate-500">{item.organizationName || "Cá nhân"}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-[#0B5ED7] font-bold text-[10px]">
                          Bậc 1: Tổ chức
                        </span>
                        {item.requestJudgingAuthority && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-bold text-[10px]">
                            Bậc 2: Giám khảo
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-semibold">{item.documents.length} tệp</td>
                    <td className="px-4 py-3">
                      {(() => {
                        const st = formatRequestStatus(item.status);
                        return (
                          <span className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${st.tone}`}>
                            {st.label}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(item)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0B5ED7] font-bold cursor-pointer"
                      >
                        <Eye size={13} />
                        Xem & Duyệt
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#0F1726] w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                Thẩm định hồ sơ #{selected.requestId} — {selected.representativeName}
              </h3>
              <button type="button" onClick={() => setSelected(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#090E19]">
              <div><span className="text-slate-400">Email:</span> <strong>{selected.userEmail}</strong></div>
              <div><span className="text-slate-400">SĐT xác minh:</span> <strong>{selected.contactPhone}</strong></div>
              <div><span className="text-slate-400">Đối tượng:</span> <strong>{formatOrgType(selected.organizationType)}</strong></div>
              <div><span className="text-slate-400">Tổ chức:</span> <strong>{selected.organizationName || "—"}</strong></div>
              <div><span className="text-slate-400">Chức vụ:</span> <strong>{selected.representativeRole || "—"}</strong></div>
              <div><span className="text-slate-400">MST / Mã trường:</span> <strong>{selected.organizationTaxOrCode || "—"}</strong></div>
              {selected.officialLinkUrl && (
                <div className="col-span-2">
                  <span className="text-slate-400">Website/Fanpage:</span>{" "}
                  <a href={selected.officialLinkUrl} target="_blank" rel="noreferrer" className="text-[#0B5ED7] underline font-semibold">
                    {selected.officialLinkUrl}
                  </a>
                </div>
              )}
            </div>

            {selected.requestJudgingAuthority && (
              <div className="p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 space-y-1">
                <div className="font-bold text-[#0B5ED7] flex items-center gap-1.5">
                  <Award size={14} /> Yêu cầu Bậc 2: Thẩm quyền Giám khảo chấm điểm tranh biện
                </div>
                <p className="text-slate-700 dark:text-slate-200">{selected.judgingExperienceSummary}</p>
              </div>
            )}

            <div className="space-y-2">
              <div className="font-bold text-slate-800 dark:text-slate-200">Tài liệu đính kèm ({selected.documents.length}):</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {selected.documents.map((doc) => (
                  <button
                    key={doc.documentId}
                    type="button"
                    onClick={() => void handlePreviewDoc(selected.requestId, doc.documentId)}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0B5ED7] text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800 dark:text-slate-200 truncate">{doc.docLabel}</div>
                      <div className="text-[11px] text-slate-400 truncate">{doc.fileName}</div>
                    </div>
                    <FileText size={16} className="text-[#0B5ED7] shrink-0" />
                  </button>
                ))}
              </div>
            </div>

            {selected.status === "Pending" && (
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                {selected.requestJudgingAuthority && (
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={approveJudging}
                      onChange={(e) => setApproveJudging(e.target.checked)}
                      className="w-4 h-4 accent-[#0B5ED7]"
                    />
                    <span>Cấp kèm thẩm quyền Giám khảo chấm điểm / ghi đè AI (Bậc 2)</span>
                  </label>
                )}

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Ghi chú / Lý do (bắt buộc khi Yêu cầu bổ sung hoặc Từ chối)
                  </label>
                  <textarea
                    rows={2}
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder="Nhập ghi chú gửi tới Ban tổ chức..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => void handleReject()}
                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                  >
                    <XCircle size={14} /> Từ chối
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => void handleRequestRevision()}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                  >
                    <RotateCcw size={14} /> Yêu cầu bổ sung
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => void handleApprove()}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                  >
                    <CheckCircle2 size={14} /> Phê duyệt
                  </button>
                </div>
              </div>
            )}

            {selected.status === "Approved" && (
              <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => void handleRevoke(selected.userId)}
                  className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold cursor-pointer"
                >
                  Thu hồi xác minh của Ban tổ chức này
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminOrganizerVerifications;

