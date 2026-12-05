import React, { useCallback, useEffect, useState } from "react";
import {
  ShieldCheck,
  Award,
  Upload,
  FileText,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  RefreshCw,
  Eye,
  Lock,
  X,
} from "lucide-react";
import organizerVerificationApi from "../../../api/organizerVerificationApi";
import { useNotificationCreated } from "../../../hooks/useNotificationCreated";
import { useAuth } from "../../../hooks/useAuth";
import type {
  MyOrganizerVerificationOverviewResponse,
  VerificationOrgGroup,
} from "../../../types/organizerVerification.types";

interface DocSlot {
  docType: string;
  label: string;
}

const TIER2_JUDGING_SLOTS: DocSlot[] = [
  {
    docType: "ADJUDICATOR_CERT",
    label: "Chứng chỉ / Giấy chứng nhận Giám khảo (WSDC, BP, AP, VDO, Trường Teen...)",
  },
  {
    docType: "JUDGING_TRACK_RECORD",
    label: "Minh chứng kinh nghiệm chấm giải / thành tích tranh biện",
  },
  {
    docType: "ACADEMIC_CREDENTIAL",
    label: "Thẻ Giảng viên / Giáo viên hoặc xác nhận chuyên môn",
  },
  {
    docType: "JUDGE_PANEL_DECISION",
    label: "Quyết định thành lập Ban Giám khảo / Hội đồng chuyên môn",
  },
];

const ORG_TYPE_LABELS: Record<string, string> = {
  Individual: "Cá nhân",
  Club: "Câu lạc bộ",
  School: "Trường học",
  Enterprise: "Doanh nghiệp",
};

const STATUS_META: Record<string, { label: string; desc: string; tone: string }> = {
  Verified: {
    label: "Đã xác minh (Ban tổ chức)",
    desc: "Tài khoản đã được Quản trị viên phê duyệt và có đầy đủ quyền tổ chức giải đấu.",
    tone: "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/40 text-emerald-800 dark:text-emerald-200",
  },
  Pending: {
    label: "Đang chờ Admin phê duyệt",
    desc: "Hồ sơ của bạn đang được thẩm định (thời gian xử lý dự kiến 24–48 giờ làm việc).",
    tone: "bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-900/40 text-blue-800 dark:text-blue-200",
  },
  NeedRevision: {
    label: "Cần bổ sung hồ sơ",
    desc: "Quản trị viên yêu cầu bổ sung hoặc chụp rõ lại giấy tờ. Vui lòng xem ghi chú bên dưới và nộp lại.",
    tone: "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/40 text-amber-800 dark:text-amber-200",
  },
  Rejected: {
    label: "Hồ sơ bị từ chối",
    desc: "Hồ sơ chưa đạt yêu cầu xác minh. Vui lòng xem lý do và chuẩn bị lại thông tin/minh chứng hợp lệ.",
    tone: "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/40 text-rose-800 dark:text-rose-200",
  },
  Revoked: {
    label: "Đã thu hồi xác minh",
    desc: "Trạng thái xác minh đã bị thu hồi. Bạn cần nộp lại hồ sơ mới để được xem xét kích hoạt lại.",
    tone: "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/40 text-rose-800 dark:text-rose-200",
  },
  Unverified: {
    label: "Chưa xác minh hồ sơ",
    desc: "Bạn cần nộp hồ sơ xác minh tư cách Ban tổ chức để được Quản trị viên phê duyệt trước khi tạo giải đấu.",
    tone: "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/40 text-amber-800 dark:text-amber-200",
  },
};

const formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const OrganizerVerificationPage: React.FC = () => {
  const { user, setUser } = useAuth();
  const [overview, setOverview] = useState<MyOrganizerVerificationOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Form state
  const [orgType, setOrgType] = useState<VerificationOrgGroup>("Individual");
  const [orgName, setOrgName] = useState("");
  const [repName, setRepName] = useState("");
  const [repRole, setRepRole] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [orgTaxOrCode, setOrgTaxOrCode] = useState("");
  const [officialLink, setOfficialLink] = useState("");
  const [legalDeclared, setLegalDeclared] = useState(false);

  // Tier 1 multi-file list (ORG_CAPABILITY_PROOF, optional)
  const [tier1Files, setTier1Files] = useState<File[]>([]);

  // Tier 2 state (multiple files per judging doc type)
  const [requestJudging, setRequestJudging] = useState(false);
  const [judgingSummary, setJudgingSummary] = useState("");
  const [codeOfConduct, setCodeOfConduct] = useState(false);
  const [tier2FilesByType, setTier2FilesByType] = useState<Record<string, File[]>>({});

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await organizerVerificationApi.getMine();
      if (res?.success && res.data) {
        setOverview(res.data);
        if (user) {
          const nextStatus = String(res.data.verificationStatus ?? "");
          const nextCanJudge = Boolean(res.data.canJudgeMatches);
          if (
            user.organizerVerificationStatus !== nextStatus ||
            Boolean(user.canJudgeMatches) !== nextCanJudge
          ) {
            setUser({
              ...user,
              organizerVerificationStatus: nextStatus,
              organizerVerifiedAt: res.data.verifiedAt ?? user.organizerVerifiedAt,
              canJudgeMatches: nextCanJudge,
            });
          }
        }
        const rawType = res.data.currentOrganizationType || res.data.latestRequest?.organizationType || "Individual";
        if (rawType === "Club" || rawType === "School" || rawType === "Enterprise" || rawType === "Individual") {
          setOrgType(rawType);
        }
        setOrgName(res.data.currentOrganizationName || res.data.latestRequest?.organizationName || "");
        setContactPhone(res.data.currentPhoneNumber || res.data.latestRequest?.contactPhone || "");
        if (res.data.latestRequest) {
          setRepName(res.data.latestRequest.representativeName || "");
          setRepRole(res.data.latestRequest.representativeRole || "");
          setOrgTaxOrCode(res.data.latestRequest.organizationTaxOrCode || "");
          setOfficialLink(res.data.latestRequest.officialLinkUrl || "");
          setJudgingSummary(res.data.latestRequest.judgingExperienceSummary || "");
        }
      } else {
        setErrorMsg(res?.message || "Không thể tải thông tin xác minh.");
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      setErrorMsg(e?.message || "Lỗi kết nối đến máy chủ.");
    } finally {
      setLoading(false);
    }
  }, [user, setUser]);

  useNotificationCreated((n) => {
    if (n.type.toUpperCase().includes("VERIFICATION")) {
      void loadOverview();
    }
  });

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleAddTier1Files = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    setTier1Files((prev) => [...prev, ...incoming].slice(0, 10));
  };

  const handleRemoveTier1File = (idx: number) => {
    setTier1Files((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAddTier2Files = (docType: string, fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    setTier2FilesByType((prev) => ({
      ...prev,
      [docType]: [...(prev[docType] || []), ...incoming],
    }));
  };

  const handleRemoveTier2File = (docType: string, idx: number) => {
    setTier2FilesByType((prev) => ({
      ...prev,
      [docType]: (prev[docType] || []).filter((_, i) => i !== idx),
    }));
  };

  const handlePreviewMyDoc = async (docId: number) => {
    try {
      const blob = await organizerVerificationApi.fetchMyDocumentBlob(docId);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      setErrorMsg("Không thể mở tệp tài liệu.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    const statusKeyNow = overview?.verificationStatus || "Unverified";
    const isTier1Only = statusKeyNow === "Verified" && !overview?.canJudgeMatches;
    const effectiveRequestJudging = requestJudging || isTier1Only;

    const allFiles: { docType: string; file: File }[] = [];
    if (!isTier1Only) {
      for (const file of tier1Files) {
        allFiles.push({ docType: "ORG_CAPABILITY_PROOF", file });
      }
    }
    if (effectiveRequestJudging) {
      for (const [docType, list] of Object.entries(tier2FilesByType)) {
        for (const file of list) {
          allFiles.push({ docType, file });
        }
      }
    }

    if (allFiles.length > 10) {
      setErrorMsg("Tổng số tệp đính kèm không được vượt quá 10 tệp cho mỗi lần nộp hồ sơ.");
      return;
    }

    const fd = new FormData();
    fd.append("organizationType", orgType);
    if (orgName.trim()) fd.append("organizationName", orgName.trim());
    fd.append("representativeName", repName.trim());
    if (repRole.trim()) fd.append("representativeRole", repRole.trim());
    fd.append("contactPhone", contactPhone.trim());
    if (orgTaxOrCode.trim()) fd.append("organizationTaxOrCode", orgTaxOrCode.trim());
    if (officialLink.trim()) fd.append("officialLinkUrl", officialLink.trim());
    fd.append("legalDeclarationAccepted", String(legalDeclared));
    fd.append("requestJudgingAuthority", String(effectiveRequestJudging));
    if (judgingSummary.trim()) fd.append("judgingExperienceSummary", judgingSummary.trim());
    fd.append("codeOfConductAccepted", String(codeOfConduct));

    for (const item of allFiles) {
      fd.append("docTypes", item.docType);
      fd.append("files", item.file);
    }

    setSubmitting(true);
    try {
      const res = await organizerVerificationApi.submit(fd);
      if (res?.success) {
        setSuccessMsg(res.message || "Nộp hồ sơ xác minh thành công!");
        setTier1Files([]);
        setTier2FilesByType({});
        await loadOverview();
      } else {
        setErrorMsg(res?.message || "Nộp hồ sơ thất bại.");
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      setErrorMsg(e?.message || "Lỗi khi gửi hồ sơ xác minh.");
    } finally {
      setSubmitting(false);
    }
  };

  const statusKey = overview?.verificationStatus || "Unverified";
  const meta = STATUS_META[statusKey] || STATUS_META.Unverified;
  const isPending = overview?.latestRequest?.status === "Pending";
  const isFullyVerified = statusKey === "Verified" && Boolean(overview?.canJudgeMatches);
  const canSubmitForm = !isPending && !isFullyVerified;
  const isTier1OnlyVerified = statusKey === "Verified" && !overview?.canJudgeMatches;

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
            <ShieldCheck className="text-[#0B5ED7]" size={26} />
            <span>Xác minh hồ sơ Ban tổ chức & Thẩm quyền chấm điểm</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Hoàn tất xác minh tư cách tổ chức (Bậc 1) để mở quyền tạo giải đấu, và bổ sung hồ sơ Giám khảo (Bậc 2) nếu bạn trực tiếp chấm điểm/ghi đè điểm AI.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer self-start"
        >
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          Làm mới
        </button>
      </div>

      {/* Status Card */}
      {overview && (
        <div className={`p-4.5 rounded-2xl border space-y-2.5 ${meta.tone}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm">
              {statusKey === "Verified" ? (
                <CheckCircle2 size={18} />
              ) : statusKey === "Pending" ? (
                <Clock size={18} />
              ) : (
                <AlertCircle size={18} />
              )}
              <span>{meta.label}</span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {statusKey === "Verified" && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold">
                  <ShieldCheck size={12} /> Bậc 1: Ban tổ chức đã xác minh
                </span>
              )}
              {overview.canJudgeMatches ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#0B5ED7] text-white text-[11px] font-bold">
                  <Award size={12} /> Bậc 2: BGK đã xác minh chuyên môn
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold">
                  Chưa mở Bậc 2 (Chấm thủ công / Ghi đè AI)
                </span>
              )}
            </div>
          </div>
          <p className="text-xs opacity-90">{meta.desc}</p>
          {overview.latestRequest?.reviewNote && (
            <div className="p-3 rounded-xl bg-white/70 dark:bg-black/20 text-xs">
              <strong>Phản hồi từ Quản trị viên:</strong> {overview.latestRequest.reviewNote}
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-center gap-2">
          <XCircle size={16} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div data-toast="success" className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Submission Form */}
      {canSubmitForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-[#0F1726] rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 space-y-5 shadow-xs text-xs"
        >
          <h2 className="text-base font-black text-slate-900 dark:text-slate-100">
            {isTier1OnlyVerified
              ? "Nộp bổ sung hồ sơ Thẩm quyền Giám khảo (Bậc 2)"
              : "Nộp hồ sơ xác minh Ban tổ chức"}
          </h2>

          {/* Org info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Nhóm đối tượng đăng ký <span className="text-rose-500">*</span>
              </label>
              <select
                value={orgType}
                onChange={(e) => setOrgType(e.target.value as VerificationOrgGroup)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-semibold"
              >
                <option value="Individual">Cá nhân</option>
                <option value="Club">CLB tranh biện</option>
                <option value="School">Trường học</option>
                <option value="Enterprise">Doanh nghiệp</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Tên tổ chức / CLB / Trường {orgType !== "Individual" && <span className="text-rose-500">*</span>}
              </label>
              <input
                type="text"
                required={orgType !== "Individual"}
                placeholder={orgType === "Individual" ? "Không bắt buộc với cá nhân" : "VD: CLB Tranh biện ĐH FPT"}
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Họ tên người đại diện <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Nguyễn Văn A"
                value={repName}
                onChange={(e) => setRepName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Chức vụ / Vai trò
              </label>
              <input
                type="text"
                placeholder="VD: Chủ nhiệm CLB, Giảng viên phụ trách..."
                value={repRole}
                onChange={(e) => setRepRole(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Số điện thoại xác minh <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                required
                placeholder="0901234567"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Website hoặc Fanpage chính thức (tùy chọn)
              </label>
              <input
                type="url"
                placeholder="https://facebook.com/..."
                value={officialLink}
                onChange={(e) => setOfficialLink(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200"
              />
            </div>

            {(orgType === "Enterprise" || orgType === "School") && (
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {orgType === "Enterprise" ? "Mã số thuế doanh nghiệp" : "Mã trường / Mã đơn vị"} (tùy chọn)
                </label>
                <input
                  type="text"
                  placeholder="Giúp Quản trị viên tra cứu nhanh hơn"
                  value={orgTaxOrCode}
                  onChange={(e) => setOrgTaxOrCode(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200"
                />
              </div>
            )}
          </div>

          {/* Tier 1: Minh chứng năng lực tổ chức (không thu thập CCCD, hỗ trợ upload nhiều file) */}
          {!isTier1OnlyVerified && (
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  1. Hồ sơ năng lực tổ chức (Bậc 1)
                </h3>
                <span className="text-[11px] text-slate-400">PDF, PNG, JPG, WebP (tối đa 5 MB/file, tối đa 10 tệp)</span>
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090E19]/70 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Minh chứng năng lực tổ chức
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Thư giới thiệu, chứng nhận, minh chứng sự kiện đã tổ chức (tùy chọn). Che thông tin cá nhân không cần thiết.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#0B5ED7] cursor-pointer hover:bg-blue-50 shrink-0 self-start sm:self-center">
                    <Upload size={14} />
                    <span>Chọn tệp</span>
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.png,.jpg,.jpeg,.webp"
                      className="hidden"
                      onChange={(e) => {
                        handleAddTier1Files(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>

                {tier1Files.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {tier1Files.map((file, idx) => (
                      <div
                        key={`${file.name}-${idx}`}
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200/70 dark:border-blue-900/50 text-slate-700 dark:text-slate-200"
                      >
                        <FileText size={13} className="text-[#0B5ED7] shrink-0" />
                        <span className="font-semibold max-w-[200px] truncate">{file.name}</span>
                        <span className="text-[10px] text-slate-400">({formatBytes(file.size)})</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveTier1File(idx)}
                          className="text-slate-400 hover:text-rose-500 cursor-pointer"
                          title="Gỡ tệp"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tier 2 Judging Authority */}
          <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={requestJudging || isTier1OnlyVerified}
                disabled={isTier1OnlyVerified}
                onChange={(e) => setRequestJudging(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#0B5ED7]"
              />
              <div>
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Award size={15} className="text-[#0B5ED7]" />
                  2. Đăng ký thêm thẩm quyền Giám khảo chấm điểm Debate (Bậc 2)
                </span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Mở quyền chấm điểm thủ công và điều chỉnh/ghi đè kết quả AI Evaluator sau mỗi trận đấu.
                </p>
              </div>
            </label>

            {(requestJudging || isTier1OnlyVerified) && (
              <div className="space-y-3 pl-6">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Tóm tắt kinh nghiệm tranh biện / chấm giải <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    placeholder="VD: 3 năm làm Giám khảo WSDC / VDO, thông thạo thể thức BP & 1v1, từng chấm 20+ trận..."
                    value={judgingSummary}
                    onChange={(e) => setJudgingSummary(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200"
                  />
                </div>

                <p className="font-bold text-slate-700 dark:text-slate-300">
                  Tải lên ít nhất 1 minh chứng chuyên môn chấm điểm (có thể chọn nhiều tệp) <span className="text-rose-500">*</span>
                </p>
                <div className="grid grid-cols-1 gap-2.5">
                  {TIER2_JUDGING_SLOTS.map((slot) => {
                    const list = tier2FilesByType[slot.docType] || [];
                    return (
                      <div
                        key={slot.docType}
                        className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#090E19]/60 space-y-2"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <span className="font-medium text-slate-700 dark:text-slate-300">{slot.label}</span>
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#0B5ED7] cursor-pointer hover:bg-blue-50 shrink-0 self-start sm:self-center">
                            <Upload size={13} />
                            <span>Chọn tệp</span>
                            <input
                              type="file"
                              multiple
                              accept=".pdf,.png,.jpg,.jpeg,.webp"
                              className="hidden"
                              onChange={(e) => {
                                handleAddTier2Files(slot.docType, e.target.files);
                                e.target.value = "";
                              }}
                            />
                          </label>
                        </div>
                        {list.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {list.map((f, idx) => (
                              <span
                                key={`${f.name}-${idx}`}
                                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px]"
                              >
                                <FileText size={11} className="text-[#0B5ED7]" />
                                <span className="max-w-[180px] truncate font-semibold">{f.name}</span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveTier2File(slot.docType, idx)}
                                  className="text-slate-400 hover:text-rose-500 cursor-pointer"
                                >
                                  <X size={11} />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <label className="flex items-start gap-2 cursor-pointer p-3 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/50">
                  <input
                    type="checkbox"
                    required
                    checked={codeOfConduct}
                    onChange={(e) => setCodeOfConduct(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#0B5ED7]"
                  />
                  <span className="text-slate-700 dark:text-slate-200">
                    <strong>Cam kết công tâm (Adjudicator Code of Conduct):</strong> Tôi cam kết chấm điểm khách quan, không xung đột lợi ích và luôn ghi rõ lý do chuyên môn mỗi khi điều chỉnh điểm AI.
                  </span>
                </label>
              </div>
            )}
          </div>

          {/* Chính sách bảo vệ dữ liệu cá nhân (Nghị định 13/2023/NĐ-CP) */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#090E19] border border-slate-200/80 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
              <Lock size={15} className="text-[#0B5ED7] shrink-0" />
              <span>Chính sách bảo vệ dữ liệu cá nhân (Nghị định 13/2023/NĐ-CP)</span>
            </div>
            <ul className="list-disc pl-5 space-y-1 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              <li>
                <strong>Không thu thập giấy tờ định danh nhạy cảm:</strong> ADPP <strong>không yêu cầu</strong> cung cấp CCCD, CMND hay Hộ chiếu. Vui lòng tự che mờ các thông tin cá nhân không cần thiết trước khi tải tệp lên.
              </li>
              <li>
                <strong>Mục đích xử lý dữ liệu:</strong> Thông tin liên hệ và tệp minh chứng chỉ được sử dụng cho mục đích thẩm định tư cách Organizer và thẩm quyền Giám khảo trên nền tảng ADPP.
              </li>
              <li>
                <strong>Bảo mật &amp; Kiểm soát truy cập:</strong> Mọi tệp đính kèm được lưu trữ riêng tư, chỉ chính chủ và Quản trị viên có phân quyền mới được xem qua xác thực JWT; tuyệt đối không chia sẻ cho bên thứ ba.
              </li>
              <li>
                <strong>Quyền của chủ thể dữ liệu:</strong> Bạn có quyền xem lại, yêu cầu cập nhật hoặc yêu cầu xóa tệp minh chứng đã nộp sau khi hoàn tất quá trình xác minh.
              </li>
            </ul>
          </div>

          {/* Legal & Privacy Consent */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                required
                checked={legalDeclared}
                onChange={(e) => setLegalDeclared(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#0B5ED7]"
              />
              <span className="text-slate-700 dark:text-slate-300">
                Tôi đã đọc <strong>Chính sách bảo vệ dữ liệu cá nhân</strong>, cam đoan toàn bộ thông tin và minh chứng cung cấp là chính xác và đồng ý cho ADPP lưu trữ phục vụ mục đích xác minh.
              </span>
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white font-bold shadow-xs cursor-pointer disabled:opacity-50 inline-flex items-center gap-2"
              >
                {submitting && <RefreshCw size={14} className="animate-spin" />}
                <span>Gửi hồ sơ xác minh</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* History */}
      {overview && overview.history.length > 0 && (
        <div className="bg-white dark:bg-[#0F1726] rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 space-y-4 shadow-xs text-xs">
          <h2 className="text-base font-black text-slate-900 dark:text-slate-100">Lịch sử nộp hồ sơ</h2>
          <div className="space-y-3">
            {overview.history.map((item, idx) => (
              <div
                key={item.requestId}
                className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-[#090E19] space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    Lần nộp {overview.history.length - idx} — {ORG_TYPE_LABELS[item.organizationType] ?? item.organizationType}
                    {item.organizationName ? ` (${item.organizationName})` : ""}
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    {item.status === "Pending"
                      ? "Chờ duyệt"
                      : item.status === "NeedRevision"
                        ? "Cần bổ sung"
                        : item.status === "Approved" || item.status === "Verified"
                          ? "Đã duyệt"
                          : item.status === "Rejected"
                            ? "Từ chối"
                            : item.status === "Revoked"
                              ? "Đã thu hồi"
                              : item.status}
                  </span>
                </div>
                <div className="text-slate-500">
                  Nộp lúc: {new Date(item.submittedAt).toLocaleString("vi-VN")}
                  {item.requestJudgingAuthority && " • Có đăng ký Bậc 2 (Giám khảo)"}
                </div>
                {item.reviewNote && (
                  <p className="text-amber-700 dark:text-amber-300 font-medium">Ghi chú duyệt: {item.reviewNote}</p>
                )}
                {item.documents.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {item.documents.map((d) => (
                      <button
                        key={d.documentId}
                        type="button"
                        onClick={() => void handlePreviewMyDoc(d.documentId)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#0B5ED7] font-semibold hover:bg-blue-50 cursor-pointer"
                      >
                        <FileText size={12} />
                        <span>{d.fileName}</span>
                        <Eye size={12} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default OrganizerVerificationPage;
