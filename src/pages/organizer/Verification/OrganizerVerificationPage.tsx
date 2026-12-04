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
} from "lucide-react";
import organizerVerificationApi from "../../../api/organizerVerificationApi";
import type {
  MyOrganizerVerificationOverviewResponse,
  VerificationOrgGroup,
} from "../../../types/organizerVerification.types";

interface DocSlot {
  docType: string;
  label: string;
  required: boolean;
  hint?: string;
}

const TIER1_SLOTS: Record<VerificationOrgGroup, DocSlot[]> = {
  Individual: [
    {
      docType: "REPRESENTATIVE_ID",
      label: "Giấy tờ xác minh danh tính người đại diện (CCCD / Passport)",
      required: true,
      hint: "Bạn có thể chèn chữ 'Chỉ dùng để xác minh tại ADPP' lên ảnh giấy tờ.",
    },
    {
      docType: "PAST_EVENT_PROOF",
      label: "Minh chứng từng tổ chức giải đấu (tùy chọn)",
      required: false,
    },
  ],
  Club: [
    {
      docType: "REPRESENTATIVE_ID",
      label: "Giấy tờ xác minh danh tính người đại diện (CCCD / Passport)",
      required: true,
      hint: "Bạn có thể chèn chữ 'Chỉ dùng để xác minh tại ADPP' lên ảnh giấy tờ.",
    },
    {
      docType: "CLUB_CERT",
      label: "Giấy xác nhận hoạt động CLB tranh biện",
      required: true,
    },
    {
      docType: "AUTH_LETTER",
      label: "Giấy giới thiệu hoặc ủy quyền từ CLB",
      required: true,
    },
    {
      docType: "PAST_EVENT_PROOF",
      label: "Minh chứng từng tổ chức giải đấu (tùy chọn)",
      required: false,
    },
  ],
  School: [
    {
      docType: "REPRESENTATIVE_ID",
      label: "Giấy tờ xác minh danh tính người đại diện (CCCD / Passport)",
      required: true,
    },
    {
      docType: "AUTH_LETTER",
      label: "Giấy giới thiệu hoặc ủy quyền từ Trường / Khoa",
      required: true,
    },
    {
      docType: "ORG_DECISION",
      label: "Quyết định thành lập hoặc tài liệu xác minh tổ chức",
      required: true,
    },
    {
      docType: "PAST_EVENT_PROOF",
      label: "Minh chứng từng tổ chức giải đấu (tùy chọn)",
      required: false,
    },
  ],
  Enterprise: [
    {
      docType: "REPRESENTATIVE_ID",
      label: "Giấy tờ xác minh danh tính người đại diện (CCCD / Passport)",
      required: true,
    },
    {
      docType: "AUTH_LETTER",
      label: "Giấy giới thiệu hoặc ủy quyền từ Doanh nghiệp",
      required: true,
    },
    {
      docType: "BUSINESS_LICENSE",
      label: "Giấy phép đăng ký doanh nghiệp (GPKD)",
      required: true,
    },
    {
      docType: "PAST_EVENT_PROOF",
      label: "Minh chứng từng tổ chức giải đấu (tùy chọn)",
      required: false,
    },
  ],
};

const TIER2_JUDGING_SLOTS: DocSlot[] = [
  {
    docType: "ADJUDICATOR_CERT",
    label: "Chứng chỉ / Giấy chứng nhận Giám khảo (WSDC, BP, AP, VDO, Trường Teen...)",
    required: false,
  },
  {
    docType: "JUDGING_TRACK_RECORD",
    label: "Minh chứng kinh nghiệm chấm giải / thành tích tranh biện",
    required: false,
  },
  {
    docType: "ACADEMIC_CREDENTIAL",
    label: "Thẻ Giảng viên / Giáo viên hoặc xác nhận chuyên môn",
    required: false,
  },
  {
    docType: "JUDGE_PANEL_DECISION",
    label: "Quyết định thành lập Ban Giám khảo / Hội đồng chuyên môn",
    required: false,
  },
];

const STATUS_META: Record<
  string,
  { label: string; desc: string; tone: string }
> = {
  Verified: {
    label: "Đã xác minh (Verified Organizer)",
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
    desc: "Hồ sơ chưa đạt yêu cầu xác minh. Vui lòng xem lý do và chuẩn bị lại giấy tờ hợp lệ.",
    tone: "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/40 text-rose-800 dark:text-rose-200",
  },
  Revoked: {
    label: "Đã thu hồi xác minh",
    desc: "Trạng thái xác minh đã bị thu hồi. Bạn cần nộp lại hồ sơ mới để được xem xét kích hoạt lại.",
    tone: "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/40 text-rose-800 dark:text-rose-200",
  },
  Unverified: {
    label: "Chưa xác minh hồ sơ",
    desc: "Bạn cần nộp hồ sơ xác minh tư cách Organizer để được Quản trị viên phê duyệt trước khi tạo giải đấu.",
    tone: "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/40 text-amber-800 dark:text-amber-200",
  },
};

const OrganizerVerificationPage: React.FC = () => {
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

  // Tier 2 state
  const [requestJudging, setRequestJudging] = useState(false);
  const [judgingSummary, setJudgingSummary] = useState("");
  const [codeOfConduct, setCodeOfConduct] = useState(false);

  // Uploaded files map: docType -> File
  const [filesByType, setFilesByType] = useState<Record<string, File | null>>({});

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await organizerVerificationApi.getMine();
      if (res?.success && res.data) {
        setOverview(res.data);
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
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleFileChange = (docType: string, file: File | null) => {
    setFilesByType((prev) => ({ ...prev, [docType]: file }));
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

    const selectedEntries = Object.entries(filesByType).filter(([, f]) => f !== null) as [string, File][];
    if (selectedEntries.length === 0) {
      setErrorMsg("Vui lòng chọn ít nhất một tệp giấy tờ minh chứng để nộp.");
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
    fd.append("requestJudgingAuthority", String(requestJudging));
    if (judgingSummary.trim()) fd.append("judgingExperienceSummary", judgingSummary.trim());
    fd.append("codeOfConductAccepted", String(codeOfConduct));

    for (const [docType, file] of selectedEntries) {
      fd.append("docTypes", docType);
      fd.append("files", file);
    }

    setSubmitting(true);
    try {
      const res = await organizerVerificationApi.submit(fd);
      if (res?.success) {
        setSuccessMsg(res.message || "Nộp hồ sơ xác minh thành công!");
        setFilesByType({});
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
            <span>Xác minh hồ sơ Organizer & Thẩm quyền chấm điểm</span>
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
                  <ShieldCheck size={12} /> Bậc 1: Organizer đã xác minh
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
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-center gap-2">
          <XCircle size={16} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center gap-2">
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
              : "Nộp hồ sơ xác minh Organizer"}
          </h2>

          {/* Org info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Nhóm đối tượng đăng ký <span className="text-rose-500">*</span>
              </label>
              <select
                value={orgType}
                onChange={(e) => {
                  setOrgType(e.target.value as VerificationOrgGroup);
                  setFilesByType({});
                }}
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

          {/* Tier 1 Documents */}
          {!isTier1OnlyVerified && (
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  1. Giấy tờ xác minh tư cách tổ chức (Bậc 1)
                </h3>
                <span className="text-[11px] text-slate-400">PDF, PNG, JPG, WebP (tối đa 5 MB/file)</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#090E19] border border-slate-200/60 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-2">
                <Lock size={14} className="text-[#0B5ED7] shrink-0" />
                <span>Giấy tờ được bảo mật và chỉ Quản trị viên có thẩm quyền mới được xem để duyệt hồ sơ.</span>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {TIER1_SLOTS[orgType].map((slot) => (
                  <div
                    key={slot.docType}
                    className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#090E19]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200">
                        {slot.label} {slot.required && <span className="text-rose-500">*</span>}
                      </p>
                      {slot.hint && <p className="text-[11px] text-slate-400 mt-0.5">{slot.hint}</p>}
                    </div>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#0B5ED7] cursor-pointer hover:bg-blue-50 shrink-0">
                      <Upload size={13} />
                      <span>{filesByType[slot.docType]?.name || "Chọn tệp"}</span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                        className="hidden"
                        onChange={(e) => handleFileChange(slot.docType, e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                ))}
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
                  Tải lên ít nhất 1 minh chứng chuyên môn chấm điểm <span className="text-rose-500">*</span>
                </p>
                <div className="grid grid-cols-1 gap-2.5">
                  {TIER2_JUDGING_SLOTS.map((slot) => (
                    <div
                      key={slot.docType}
                      className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#090E19]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <span className="font-medium text-slate-700 dark:text-slate-300">{slot.label}</span>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#0B5ED7] cursor-pointer hover:bg-blue-50 shrink-0">
                        <Upload size={13} />
                        <span>{filesByType[slot.docType]?.name || "Chọn tệp"}</span>
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg,.webp"
                          className="hidden"
                          onChange={(e) => handleFileChange(slot.docType, e.target.files?.[0] || null)}
                        />
                      </label>
                    </div>
                  ))}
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

          {/* Legal Declaration */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                required
                checked={legalDeclared}
                onChange={(e) => setLegalDeclared(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#0B5ED7]"
              />
              <span className="text-slate-700 dark:text-slate-300">
                Tôi cam đoan toàn bộ thông tin và giấy tờ cung cấp là chính xác, thuộc quyền đại diện hợp pháp của tôi/tổ chức và đồng ý cho ADPP lưu trữ phục vụ mục đích xác minh.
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
            {overview.history.map((item) => (
              <div
                key={item.requestId}
                className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-[#090E19] space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    Hồ sơ #{item.requestId} — {item.organizationType}
                    {item.organizationName ? ` (${item.organizationName})` : ""}
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    {item.status}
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
                        <span>{d.docLabel}</span>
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

