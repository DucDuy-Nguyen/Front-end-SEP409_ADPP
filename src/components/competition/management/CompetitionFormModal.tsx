import React, { useState, useEffect } from "react";
import Modal from "../../common/Modal";
import Button from "../../common/Button";
import competitionApi from "../../../api/competitionApi";
import { useCredit } from "../../../hooks/useCredit";
import { Link } from "react-router-dom";
import { useAuth } from "../../../hooks/useAuth";
import { ROLES } from "../../../utils/constants";
import { CompetitionDetail, CreateCompetitionDto, PatchCompetitionDto, CompetitionType } from "../../../types";
import { toDateInputString, parseApiDate } from "../../../utils/formatDate";
import createCompetitionBg from "../../../assets/images/banners/create-competition-bg.webp";
import AdppMascot from "../../common/AdppMascot";
import CompetitionCoverEditor from "../cover/CompetitionCoverEditor";
import { coverErrorMessage } from "../../../utils/competitionImage";
import { useOrganizerTerms } from "../../terms/OrganizerTermsGate";
import {
  DEFAULT_TURN_PREP_SECONDS,
  TURN_PREP_RANGE,
  clockOf,
  turnPrepChoices,
  turnPrepError,
  turnPrepOptionLabel,
} from "../../../utils/matchTiming";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  competitionToEdit?: CompetitionDetail | null;
  /** extra.coverError: the competition was created but its cover image could not be uploaded. */
  onSuccess: (createdOrUpdatedComp?: CompetitionDetail, extra?: { coverError?: string }) => void;
  /** Editing: the cover was uploaded or removed (it is saved at once, not with "Lưu thay đổi"). */
  onImageChange?: (imageUrl: string | null) => void;
}

interface FormErrors {
  title?: string;
  registrationStart?: string;
  registrationEnd?: string;
  startDate?: string;
  endDate?: string;
  maxParticipants?: string;
  forfeitAfterMinutes?: string;
  matchPrepMinutes?: string;
  matchTurnMinutes?: string;
  matchTurnPrepSeconds?: string;
}

/** Default match times (minutes) and their bounds; sent to the BE in seconds. */
const PREP_MINUTES = { min: 1, max: 15, fallback: 5 } as const;
const TURN_MINUTES = { min: 1, max: 10, fallback: 3 } as const;
const toMinutes = (seconds: number | null | undefined, fallback: number) =>
  seconds != null && Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds / 60) : fallback;

/** A stored value that is not a whole minute (e.g. 90 s): say what it really is while the field still shows it rounded. */
const offMinuteNote = (seconds: number | null | undefined, minutes: number | "") =>
  seconds != null && seconds > 0 && seconds % 60 !== 0 && minutes === Math.round(seconds / 60)
    ? ` · Hiện tại ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}, giữ nguyên nếu không đổi`
    : "";

// Business Rule: Bất kỳ Authenticated user nào cũng có thể tạo cuộc thi (Creator tự động thành Judge). Khi Backend bổ sung Credit Cost API sau này sẽ integrate tiếp.

const CompetitionFormModal: React.FC<Props> = ({
  isOpen,
  onClose,
  competitionToEdit,
  onSuccess,
  onImageChange,
}) => {
  const isEditing = Boolean(competitionToEdit);
  const { openGate: openOrganizerTerms } = useOrganizerTerms();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [competitionType, setCompetitionType] = useState<CompetitionType>("INDIVIDUAL");
  const [maxParticipants, setMaxParticipants] = useState<number | "">("");
  const [registrationStart, setRegistrationStart] = useState("");
  const [registrationEnd, setRegistrationEnd] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  // A side not here this many minutes after the match time forfeits (1–120)
  const [forfeitAfterMinutes, setForfeitAfterMinutes] = useState<number | "">(10);
  // Default preparation (1–15 min) and turn time (1–10 min) of every match
  const [matchPrepMinutes, setMatchPrepMinutes] = useState<number | "">(PREP_MINUTES.fallback);
  const [matchTurnMinutes, setMatchTurnMinutes] = useState<number | "">(TURN_MINUTES.fallback);
  // Preparation before each turn (0–300 s, step 15; 0 = speak at once)
  const [matchTurnPrepSeconds, setMatchTurnPrepSeconds] = useState<number | "">(DEFAULT_TURN_PREP_SECONDS);

  // Creating: the cover picked before the competition exists, uploaded right after it is created (needs the id)
  const [pendingCover, setPendingCover] = useState<File | null>(null);
  const [coverProgress, setCoverProgress] = useState<number | null>(null);

  const [fieldErrors, setFieldErrors] = useState<FormErrors>({});
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  // Set when the create failed for lack of credit: shows a top-up link
  const [needsTopUp, setNeedsTopUp] = useState(false);
  const { role } = useAuth();
  const topUpPath = role === ROLES.ORGANIZER ? "/organizer/payments" : "/debater/payments";

  const { organizerEntitlements, refreshEntitlements, loading: creditLoading } = useCredit();
  const [entitlementLoading, setEntitlementLoading] = useState(creditLoading);

  useEffect(() => {
    setEntitlementLoading(creditLoading);
  }, [creditLoading]);

  useEffect(() => {
    if (isOpen && !isEditing && organizerEntitlements === null) {
      setEntitlementLoading(true);
      void refreshEntitlements().finally(() => setEntitlementLoading(false));
    }
  }, [isOpen, isEditing, organizerEntitlements, refreshEntitlements]);

  const participantCount = Number(maxParticipants) || 16;
  const requiredScale: "SMALL" | "MEDIUM" | "LARGE" =
    participantCount <= 8 ? "SMALL" : participantCount <= 16 ? "MEDIUM" : "LARGE";
  const availableScaleRights = organizerEntitlements?.remainingByScale?.[requiredScale] ?? null;
  const isEntitlementInsufficient = availableScaleRights !== null && availableScaleRights <= 0;

  useEffect(() => {
    if (competitionToEdit) {
      setTitle(competitionToEdit.title || "");
      setDescription(competitionToEdit.description || "");
      setCompetitionType(competitionToEdit.competitionType || "INDIVIDUAL");
      setMaxParticipants(competitionToEdit.maxParticipants ?? "");
      setRegistrationStart(toDateInputString(competitionToEdit.registrationStart));
      setRegistrationEnd(toDateInputString(competitionToEdit.registrationEnd));
      setStartDate(toDateInputString(competitionToEdit.startDate));
      setEndDate(toDateInputString(competitionToEdit.endDate));
      setIsPublic(competitionToEdit.isPublic ?? true);
      setForfeitAfterMinutes(competitionToEdit.forfeitAfterMinutes ?? 10);
      setMatchPrepMinutes(toMinutes(competitionToEdit.matchPrepSeconds, PREP_MINUTES.fallback));
      setMatchTurnMinutes(toMinutes(competitionToEdit.matchTurnSeconds, TURN_MINUTES.fallback));
      setMatchTurnPrepSeconds(competitionToEdit.matchTurnPrepSeconds ?? DEFAULT_TURN_PREP_SECONDS);
    } else {
      // Default dates for new competition in local time
      const now = new Date();
      const inOneWeek = new Date(now.getTime() + 7 * 86400000);
      const inTwoWeeks = new Date(now.getTime() + 14 * 86400000);
      const inThreeWeeks = new Date(now.getTime() + 21 * 86400000);

      setTitle("");
      setDescription("");
      setCompetitionType("INDIVIDUAL");
      setMaxParticipants(16);
      setRegistrationStart(toDateInputString(now));
      setRegistrationEnd(toDateInputString(inOneWeek));
      setStartDate(toDateInputString(inTwoWeeks));
      setEndDate(toDateInputString(inThreeWeeks));
      setIsPublic(true);
      setForfeitAfterMinutes(10);
      setMatchPrepMinutes(PREP_MINUTES.fallback);
      setMatchTurnMinutes(TURN_MINUTES.fallback);
      setMatchTurnPrepSeconds(DEFAULT_TURN_PREP_SECONDS);
    }
    setFieldErrors({});
    setServerError(null);
    setNeedsTopUp(false);
    setPendingCover(null);
    setCoverProgress(null);
  }, [competitionToEdit, isOpen]);

  // Validation function
  const validateForm = (): boolean => {
    const errors: FormErrors = {};

    if (!title.trim()) {
      errors.title = "Tên cuộc thi là bắt buộc.";
    } else if (title.trim().length > 200) {
      errors.title = "Tên cuộc thi không được vượt quá 200 ký tự.";
    }

    if (maxParticipants !== "" && Number(maxParticipants) <= 0) {
      errors.maxParticipants = "Số lượng tối đa phải lớn hơn 0.";
    }

    const forfeit = Number(forfeitAfterMinutes);
    if (forfeitAfterMinutes === "" || !Number.isInteger(forfeit) || forfeit < 1 || forfeit > 120) {
      errors.forfeitAfterMinutes = "Nhập số phút từ 1 đến 120.";
    }

    // Editing: a stored value the field cannot show exactly (e.g. 20 min from older data) is not sent while untouched,
    // so it never blocks saving the other fields
    const untouched = (minutes: number | "", seconds: number | null | undefined, fallback: number) =>
      isEditing && minutes !== "" && minutes === toMinutes(seconds, fallback);
    const prepMin = Number(matchPrepMinutes);
    if (untouched(matchPrepMinutes, competitionToEdit?.matchPrepSeconds, PREP_MINUTES.fallback)) {
      // kept as stored
    } else if (matchPrepMinutes === "" || !Number.isInteger(prepMin) || prepMin < PREP_MINUTES.min || prepMin > PREP_MINUTES.max) {
      errors.matchPrepMinutes = `Nhập số phút từ ${PREP_MINUTES.min} đến ${PREP_MINUTES.max}.`;
    }
    const turnMin = Number(matchTurnMinutes);
    if (untouched(matchTurnMinutes, competitionToEdit?.matchTurnSeconds, TURN_MINUTES.fallback)) {
      // kept as stored
    } else if (matchTurnMinutes === "" || !Number.isInteger(turnMin) || turnMin < TURN_MINUTES.min || turnMin > TURN_MINUTES.max) {
      errors.matchTurnMinutes = `Nhập số phút từ ${TURN_MINUTES.min} đến ${TURN_MINUTES.max}.`;
    }
    const turnPrepMsg = turnPrepError(matchTurnPrepSeconds);
    if (turnPrepMsg) errors.matchTurnPrepSeconds = turnPrepMsg;

    if (!registrationStart) {
      errors.registrationStart = "Thời gian mở đăng ký (dự kiến) là bắt buộc.";
    }

    if (!registrationEnd) {
      errors.registrationEnd = "Hạn đăng ký là bắt buộc.";
    } else if (registrationStart && new Date(registrationEnd) <= new Date(registrationStart)) {
      errors.registrationEnd = "Hạn đăng ký phải sau thời gian mở đăng ký.";
    }

    if (!startDate) {
      errors.startDate = "Bắt đầu dự kiến là bắt buộc.";
    } else if (registrationEnd && new Date(startDate) < new Date(registrationEnd)) {
      errors.startDate = "Bắt đầu dự kiến phải từ hoặc sau hạn đăng ký.";
    }

    if (endDate && startDate && new Date(endDate) < new Date(startDate)) {
      errors.endDate = "Kết thúc dự kiến phải từ hoặc sau bắt đầu dự kiến.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setLoading(true);
    setServerError(null);
    setNeedsTopUp(false);

    try {
      if (isEditing && competitionToEdit) {
        // PATCH only updated fields (partial update)
        const patchData: PatchCompetitionDto = {};

        if (title.trim() !== competitionToEdit.title) {
          patchData.title = title.trim();
        }
        if ((description.trim() || undefined) !== (competitionToEdit.description || undefined)) {
          patchData.description = description.trim();
        }
        if ((maxParticipants ? Number(maxParticipants) : null) !== (competitionToEdit.maxParticipants ?? null)) {
          patchData.maxParticipants = maxParticipants ? Number(maxParticipants) : null;
        }
        const origRegStartISO = parseApiDate(competitionToEdit.registrationStart)?.toISOString();
        const regStartISO = new Date(registrationStart).toISOString();
        if (regStartISO !== origRegStartISO) {
          patchData.registrationStart = regStartISO;
        }

        const origRegEndISO = parseApiDate(competitionToEdit.registrationEnd)?.toISOString();
        const regEndISO = new Date(registrationEnd).toISOString();
        if (regEndISO !== origRegEndISO) {
          patchData.registrationEnd = regEndISO;
        }

        const origStartDateISO = parseApiDate(competitionToEdit.startDate)?.toISOString();
        const startDateISO = new Date(startDate).toISOString();
        if (startDateISO !== origStartDateISO) {
          patchData.startDate = startDateISO;
        }

        const origEndDateISO = competitionToEdit.endDate ? parseApiDate(competitionToEdit.endDate)?.toISOString() : null;
        const endDateISO = endDate ? new Date(endDate).toISOString() : null;
        if (endDateISO !== origEndDateISO) {
          patchData.endDate = endDateISO;
        }
        if (Number(forfeitAfterMinutes) !== (competitionToEdit.forfeitAfterMinutes ?? 10)) {
          patchData.forfeitAfterMinutes = Number(forfeitAfterMinutes);
        }
        if (isPublic !== competitionToEdit.isPublic) {
          patchData.isPublic = isPublic;
        }
        // The field shows whole minutes: a stored 90 s shows as 2 and is only sent when the minutes were changed,
        // so saving other fields never turns 90 s into 120 s
        if (Number(matchPrepMinutes) !== toMinutes(competitionToEdit.matchPrepSeconds, PREP_MINUTES.fallback)) {
          patchData.matchPrepSeconds = Number(matchPrepMinutes) * 60;
        }
        if (Number(matchTurnMinutes) !== toMinutes(competitionToEdit.matchTurnSeconds, TURN_MINUTES.fallback)) {
          patchData.matchTurnSeconds = Number(matchTurnMinutes) * 60;
        }
        if (Number(matchTurnPrepSeconds) !== (competitionToEdit.matchTurnPrepSeconds ?? DEFAULT_TURN_PREP_SECONDS)) {
          patchData.matchTurnPrepSeconds = Number(matchTurnPrepSeconds);
        }

        const res = await competitionApi.patchCompetition(competitionToEdit.competitionId, patchData);
        if (res.success) {
          onSuccess(res.data);
          onClose();
        } else {
          setServerError(res.message || "Cập nhật cuộc thi thất bại.");
        }
      } else {
        // POST create new competition
        // Backend handles CreatedBy from JWT, and initial status is Draft
        const createData: CreateCompetitionDto = {
          title: title.trim(),
          description: description.trim() || undefined,
          competitionType,
          maxParticipants: maxParticipants ? Number(maxParticipants) : undefined,
          registrationStart: new Date(registrationStart).toISOString(),
          registrationEnd: new Date(registrationEnd).toISOString(),
          startDate: new Date(startDate).toISOString(),
          endDate: endDate ? new Date(endDate).toISOString() : undefined,
          isPublic,
          forfeitAfterMinutes: Number(forfeitAfterMinutes),
          matchPrepSeconds: Number(matchPrepMinutes) * 60,
          matchTurnSeconds: Number(matchTurnMinutes) * 60,
          matchTurnPrepSeconds: Number(matchTurnPrepSeconds),
        };

        const res = await competitionApi.createCompetition(createData);
        if (res.success) {
          void refreshEntitlements();
          if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("entitlements_updated"));
          }
          let created = res.data;
          let coverError: string | undefined;
          if (pendingCover && created?.competitionId) {
            setCoverProgress(0);
            try {
              const img = await competitionApi.uploadImage(created.competitionId, pendingCover, setCoverProgress);
              if (img?.success && img.data) created = { ...created, imageUrl: img.data.imageUrl ?? null };
              else coverError = img?.message || "Không tải được ảnh bìa.";
            } catch (imgErr) {
              coverError = coverErrorMessage(imgErr, "Không tải được ảnh bìa.");
            } finally {
              setCoverProgress(null);
            }
          }
          onSuccess(created, coverError ? { coverError } : undefined);
          onClose();
        } else {
          setServerError(res.message || "Tạo cuộc thi thất bại.");
        }
      }
    } catch (err: unknown) {
      const e = err as {
        message?: string;
        code?: string;
        status?: number;
        statusCode?: number;
        errors?: Record<string, string[]> | string;
        data?: { code?: string };
      };

      const httpStatus = e.status || e.statusCode;
      const errCode = e.code || e.data?.code;
      const isInsufficient = errCode === "INSUFFICIENT_ORGANIZER_ENTITLEMENT";

      if (errCode === "ORGANIZER_TERMS_REQUIRED") {
        // The organizer terms are not accepted (or changed): the reading screen opens, this form keeps what was typed
        openOrganizerTerms();
        setServerError("Bạn cần đọc và đồng ý Quy định dành cho ban tổ chức trước khi tạo giải.");
      } else if (isInsufficient) {
        setNeedsTopUp(true);
        setServerError(
          `Bạn chưa có đủ quyền Organizer quy mô ${requiredScale} để tạo giải đấu này. Vui lòng mua gói Organizer phù hợp.`
        );
      } else if (httpStatus === 401) {
        setServerError("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.");
      } else if (httpStatus === 403 || e.errors === "FORBIDDEN" || e.code === "FORBIDDEN") {
        setServerError(
          isEditing ? "Bạn không có quyền thực hiện thao tác này trên cuộc thi." : "Chỉ Ban tổ chức mới được tạo cuộc thi."
        );
      } else if (
        e.errors &&
        typeof e.errors === "object" &&
        !Array.isArray(e.errors) &&
        Object.keys(e.errors).some((k) => /matchTurnPrepSeconds/i.test(k))
      ) {
        // The BE refused the per-turn preparation: the message goes under that field
        const key = Object.keys(e.errors).find((k) => /matchTurnPrepSeconds/i.test(k)) as string;
        const msg = ([] as unknown[]).concat((e.errors as Record<string, unknown>)[key]).find((v) => typeof v === "string") as string | undefined;
        setFieldErrors((prev) => ({ ...prev, matchTurnPrepSeconds: msg || e.message || "Thời gian chuẩn bị trước mỗi lượt không hợp lệ." }));
        setServerError(e.message || msg || "Đã xảy ra lỗi khi lưu cuộc thi.");
      } else if (e.errors && typeof e.errors === "object" && !Array.isArray(e.errors)) {
        const firstErr = Object.values(e.errors)
          .flat()
          .find((val) => typeof val === "string");
        setServerError(firstErr || e.message || "Đã xảy ra lỗi khi lưu cuộc thi.");
      } else if (typeof e.errors === "string" && e.errors.trim()) {
        setServerError(e.message || e.errors || "Đã xảy ra lỗi khi lưu cuộc thi.");
      } else {
        setServerError(e.message || "Đã xảy ra lỗi khi lưu cuộc thi.");
      }
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? "Chỉnh sửa thông tin cuộc thi" : "Tạo cuộc thi / giải đấu mới"}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {!isEditing && (
          <div className="relative overflow-hidden rounded-2xl border border-amber-200/80 dark:border-amber-800/50 bg-indigo-50/70 dark:bg-slate-800/80 p-4">
            <img
              src={createCompetitionBg}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-85"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white/95 via-white/85 to-white/15 dark:from-slate-900/95 dark:via-slate-900/85 dark:to-slate-900/20" />
            <div className="relative z-10 flex items-center justify-between gap-4">
              <div className="space-y-1 max-w-md">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Tổ chức cuộc thi tranh biện của bạn
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Thiết lập giải đấu, quản lý thí sinh và xây dựng sân chơi tranh biện chuyên nghiệp.
                </p>
              </div>
              <div className="hidden sm:block shrink-0">
                <AdppMascot mood="celebrating" size="xs" />
              </div>
            </div>
          </div>
        )}

        {serverError && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 font-semibold rounded-xl text-xs">
            {serverError}
            {needsTopUp && (
              <Link to={topUpPath} onClick={onClose} className="mt-2 block font-bold text-[#0B5ED7] underline">
                Nạp thêm Credit
              </Link>
            )}
          </div>
        )}

        {/* Cover image: picked now and uploaded after creating; uploaded at once when editing */}
        <CompetitionCoverEditor
          competitionId={isEditing ? competitionToEdit?.competitionId : null}
          title={title.trim() || competitionToEdit?.title || "Giải đấu mới"}
          imageUrl={competitionToEdit?.imageUrl ?? null}
          disabled={loading || Boolean(competitionToEdit?.isBlocked)}
          onChange={onImageChange}
          onPendingFileChange={setPendingCover}
        />
        {coverProgress !== null && (
          <div className="space-y-1" aria-live="polite">
            <p className="text-(length:--text-caption) text-label-secondary">Đã tạo giải, đang tải ảnh bìa... {coverProgress}%</p>
            <div
              role="progressbar"
              aria-label="Tiến trình tải ảnh bìa"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={coverProgress}
              className="h-1.5 overflow-hidden rounded-full bg-separator"
            >
              <div className="h-full rounded-full bg-accent transition-[width] duration-(--t-base) motion-reduce:transition-none" style={{ width: `${coverProgress}%` }} />
            </div>
          </div>
        )}

        {/* Title */}
        <div>
          <label className="block font-bold text-slate-700 mb-1">
            Tên giải đấu <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
            className={`w-full px-3 py-2 border rounded-xl focus:ring-2 focus:ring-[#0B5ED7] focus:outline-hidden transition-colors ${
              fieldErrors.title ? "border-rose-400 bg-rose-50/20" : "border-slate-200"
            }`}
            placeholder="Ví dụ: Giải Tranh Biện Sinh Viên Toàn Quốc 2026..."
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (fieldErrors.title) setFieldErrors((prev) => ({ ...prev, title: undefined }));
            }}
          />
          {fieldErrors.title && (
            <p className="text-rose-600 text-[11px] font-medium mt-1">{fieldErrors.title}</p>
          )}
        </div>

        {/* Description */}
        <div>
          <label className="block font-bold text-slate-700 mb-1">Mô tả thể lệ & nội dung</label>
          <textarea
            rows={3}
            className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#0B5ED7] focus:outline-hidden"
            placeholder="Chi tiết về chủ đề, quy tắc chấm điểm, cơ cấu giải thưởng..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        {/* Competition Type & Format */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Hình thức thi đấu <span className="text-rose-500">*</span>
            </label>
            <select
              id="competitionType"
              name="competitionType"
              disabled={isEditing}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white focus:ring-2 focus:ring-[#0B5ED7] focus:outline-hidden disabled:bg-slate-100 disabled:text-slate-500"
              value={competitionType}
              onChange={(e) => setCompetitionType(e.target.value as CompetitionType)}
            >
              <option value="INDIVIDUAL">Cá nhân (INDIVIDUAL - 1v1)</option>
              <option value="TEAM">Đồng đội (TEAM - 2v2)</option>
            </select>
            {isEditing && (
              <p className="text-[10px] text-slate-400 mt-0.5">Không thể đổi hình thức thi đấu khi đã tạo.</p>
            )}
          </div>

          {/* The format follows the type: the Backend picks it (TEAM → "2 vs 2", INDIVIDUAL → "1 vs 1"), nothing is sent */}
          <div className="flex flex-col justify-end">
            <p
              data-testid="competition-format-readonly"
              aria-live="polite"
              className="flex min-h-10 items-center rounded-ap-md bg-canvas-secondary px-(--s-3) text-(length:--text-callout) text-label"
            >
              <span className="text-label-secondary">Hình thức:</span>
              <span className="ml-1.5 font-semibold tabular-nums">{competitionType === "TEAM" ? "2 vs 2" : "1 vs 1"}</span>
            </p>
            <p className="mt-0.5 text-[10px] text-slate-400">
              {competitionType === "TEAM"
                ? "Hai đội đối kháng, mỗi đội 2 người. Đổi theo loại giải."
                : "Hai thí sinh đối kháng trực tiếp. Đổi theo loại giải."}
            </p>
          </div>
        </div>

        {/* Max Participants */}
        <div>
          <label className="block font-bold text-slate-700 mb-1">
            Số lượng tối đa ({competitionType === "TEAM" ? "Đội" : "Thí sinh"})
          </label>
          <input
            type="number"
            min={2}
            className={`w-full px-3 py-2 border rounded-xl focus:ring-2 focus:ring-[#0B5ED7] focus:outline-hidden ${
              fieldErrors.maxParticipants ? "border-rose-400 bg-rose-50/20" : "border-slate-200"
            }`}
            placeholder="Ví dụ: 16"
            value={maxParticipants}
            onChange={(e) => {
              setMaxParticipants(e.target.value ? Number(e.target.value) : "");
              if (fieldErrors.maxParticipants) setFieldErrors((prev) => ({ ...prev, maxParticipants: undefined }));
            }}
          />
          {fieldErrors.maxParticipants && (
            <p className="text-rose-600 text-[11px] font-medium mt-1">{fieldErrors.maxParticipants}</p>
          )}
        </div>

        {/* Registration Dates */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="comp-reg-start" className="block font-bold text-slate-700 mb-1">
              Mở đăng ký (dự kiến) <span className="text-rose-500">*</span>
            </label>
            <input
              id="comp-reg-start"
              type="datetime-local"
              required
              className={`w-full px-3 py-2 border rounded-xl focus:ring-2 focus:ring-[#0B5ED7] focus:outline-hidden ${
                fieldErrors.registrationStart ? "border-rose-400 bg-rose-50/20" : "border-slate-200"
              }`}
              value={registrationStart}
              onChange={(e) => {
                setRegistrationStart(e.target.value);
                if (fieldErrors.registrationStart) setFieldErrors((prev) => ({ ...prev, registrationStart: undefined }));
              }}
            />
            {fieldErrors.registrationStart && (
              <p className="text-rose-600 text-[11px] font-medium mt-1">{fieldErrors.registrationStart}</p>
            )}
          </div>

          <div>
            <label htmlFor="comp-reg-end" className="block font-bold text-slate-700 mb-1">
              Hạn đăng ký <span className="text-rose-500">*</span>
            </label>
            <input
              id="comp-reg-end"
              type="datetime-local"
              required
              className={`w-full px-3 py-2 border rounded-xl focus:ring-2 focus:ring-[#0B5ED7] focus:outline-hidden ${
                fieldErrors.registrationEnd ? "border-rose-400 bg-rose-50/20" : "border-slate-200"
              }`}
              value={registrationEnd}
              onChange={(e) => {
                setRegistrationEnd(e.target.value);
                if (fieldErrors.registrationEnd) setFieldErrors((prev) => ({ ...prev, registrationEnd: undefined }));
              }}
            />
            {fieldErrors.registrationEnd && (
              <p className="text-rose-600 text-[11px] font-medium mt-1">{fieldErrors.registrationEnd}</p>
            )}
          </div>
        </div>

        {/* Competition Dates */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="comp-start" className="block font-bold text-slate-700 mb-1">
              Bắt đầu dự kiến <span className="text-rose-500">*</span>
            </label>
            <input
              id="comp-start"
              type="datetime-local"
              aria-describedby="comp-planned-hint"
              required
              className={`w-full px-3 py-2 border rounded-xl focus:ring-2 focus:ring-[#0B5ED7] focus:outline-hidden ${
                fieldErrors.startDate ? "border-rose-400 bg-rose-50/20" : "border-slate-200"
              }`}
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (fieldErrors.startDate) setFieldErrors((prev) => ({ ...prev, startDate: undefined }));
              }}
            />
            {fieldErrors.startDate && (
              <p className="text-rose-600 text-[11px] font-medium mt-1">{fieldErrors.startDate}</p>
            )}
          </div>

          <div>
            <label htmlFor="comp-end" className="block font-bold text-slate-700 mb-1">Kết thúc dự kiến</label>
            <input
              id="comp-end"
              type="datetime-local"
              aria-describedby="comp-planned-hint"
              className={`w-full px-3 py-2 border rounded-xl focus:ring-2 focus:ring-[#0B5ED7] focus:outline-hidden ${
                fieldErrors.endDate ? "border-rose-400 bg-rose-50/20" : "border-slate-200"
              }`}
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                if (fieldErrors.endDate) setFieldErrors((prev) => ({ ...prev, endDate: undefined }));
              }}
            />
            {fieldErrors.endDate && (
              <p className="text-rose-600 text-[11px] font-medium mt-1">{fieldErrors.endDate}</p>
            )}
          </div>
        </div>

        <p id="comp-planned-hint" className="-mt-2 text-[11px] text-slate-500">
          Ban tổ chức có thể bắt đầu sớm hoặc muộn hơn
        </p>

        {/* Forfeit after absence */}
        <div>
          <label htmlFor="comp-forfeit" className="block font-bold text-slate-700 mb-1">
            Xử thua nếu vắng sau (phút) <span className="text-rose-500">*</span>
          </label>
          <input
            id="comp-forfeit"
            type="number"
            inputMode="numeric"
            min={1}
            max={120}
            step={1}
            required
            aria-describedby="comp-forfeit-hint"
            aria-invalid={Boolean(fieldErrors.forfeitAfterMinutes)}
            className={`w-full px-3 py-2 border rounded-xl focus:ring-2 focus:ring-[#0B5ED7] focus:outline-hidden sm:w-40 ${
              fieldErrors.forfeitAfterMinutes ? "border-rose-400 bg-rose-50/20" : "border-slate-200"
            }`}
            value={forfeitAfterMinutes}
            onChange={(e) => {
              setForfeitAfterMinutes(e.target.value === "" ? "" : Number(e.target.value));
              if (fieldErrors.forfeitAfterMinutes) setFieldErrors((prev) => ({ ...prev, forfeitAfterMinutes: undefined }));
            }}
          />
          <p id="comp-forfeit-hint" className="mt-1 text-[11px] text-slate-500">
            Quá giờ thi đấu + {forfeitAfterMinutes === "" ? "X" : forfeitAfterMinutes} phút mà một bên chưa có mặt sẽ bị xử thua
          </p>
          {fieldErrors.forfeitAfterMinutes && (
            <p className="text-rose-600 text-[11px] font-medium mt-1">{fieldErrors.forfeitAfterMinutes}</p>
          )}
        </div>

        {/* Default match times (minutes; sent in seconds) */}
        <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <legend className="sr-only">Thời gian trận mặc định</legend>
          {(
            [
              {
                id: "comp-prep",
                label: "Thời gian chuẩn bị mặc định (phút)",
                value: matchPrepMinutes,
                set: setMatchPrepMinutes,
                range: PREP_MINUTES,
                error: fieldErrors.matchPrepMinutes,
                key: "matchPrepMinutes" as const,
                hint: `Từ khi đề được công bố đến lượt 1 (1–15 phút)${offMinuteNote(competitionToEdit?.matchPrepSeconds, matchPrepMinutes)}`,
              },
              {
                id: "comp-turn",
                label: "Thời gian mỗi lượt (phút)",
                value: matchTurnMinutes,
                set: setMatchTurnMinutes,
                range: TURN_MINUTES,
                error: fieldErrors.matchTurnMinutes,
                key: "matchTurnMinutes" as const,
                hint: `Thời gian phát biểu của mỗi lượt (1–10 phút)${offMinuteNote(competitionToEdit?.matchTurnSeconds, matchTurnMinutes)}`,
              },
            ]
          ).map((f) => (
            <div key={f.id}>
              <label htmlFor={f.id} className="block font-bold text-slate-700 mb-1">
                {f.label} <span className="text-rose-500">*</span>
              </label>
              <input
                id={f.id}
                type="number"
                inputMode="numeric"
                min={f.range.min}
                max={f.range.max}
                step={1}
                required
                aria-describedby={`${f.id}-hint`}
                aria-invalid={Boolean(f.error)}
                className={`w-full px-3 py-2 border rounded-xl focus:ring-2 focus:ring-[#0B5ED7] focus:outline-hidden ${
                  f.error ? "border-rose-400 bg-rose-50/20" : "border-slate-200"
                }`}
                value={f.value}
                onChange={(e) => {
                  f.set(e.target.value === "" ? "" : Number(e.target.value));
                  if (f.error) setFieldErrors((prev) => ({ ...prev, [f.key]: undefined }));
                }}
              />
              <p id={`${f.id}-hint`} className="mt-1 text-[11px] text-slate-500">
                {f.hint}
              </p>
              {f.error && <p className="text-rose-600 text-[11px] font-medium mt-1">{f.error}</p>}
            </div>
          ))}
          <div>
            <label htmlFor="comp-turn-prep" className="block font-bold text-slate-700 mb-1">
              Chuẩn bị trước mỗi lượt <span className="text-rose-500">*</span>
            </label>
            <select
              id="comp-turn-prep"
              required
              aria-describedby="comp-turn-prep-hint"
              aria-invalid={Boolean(fieldErrors.matchTurnPrepSeconds)}
              className={`w-full min-h-[38px] px-3 py-2 border rounded-xl bg-white dark:bg-slate-900 tabular-nums focus:ring-2 focus:ring-[#0B5ED7] focus:outline-hidden ${
                fieldErrors.matchTurnPrepSeconds ? "border-rose-400 bg-rose-50/20" : "border-slate-200"
              }`}
              value={matchTurnPrepSeconds === "" ? "" : String(matchTurnPrepSeconds)}
              onChange={(e) => {
                setMatchTurnPrepSeconds(e.target.value === "" ? "" : Number(e.target.value));
                if (fieldErrors.matchTurnPrepSeconds) setFieldErrors((prev) => ({ ...prev, matchTurnPrepSeconds: undefined }));
              }}
            >
              {turnPrepChoices(typeof matchTurnPrepSeconds === "number" ? matchTurnPrepSeconds : null).map((s) => (
                <option key={s} value={s}>
                  {turnPrepOptionLabel(s)}
                </option>
              ))}
            </select>
            <p id="comp-turn-prep-hint" className="mt-1 text-[11px] text-slate-500">
              Giữa 2 lượt nói và khi sang vòng mới ({clockOf(TURN_PREP_RANGE.min)}–{clockOf(TURN_PREP_RANGE.max)}, bước 15 giây)
            </p>
            {fieldErrors.matchTurnPrepSeconds && (
              <p className="text-rose-600 text-[11px] font-medium mt-1">{fieldErrors.matchTurnPrepSeconds}</p>
            )}
          </div>
        </fieldset>

        {/* Public Toggle */}
        <div className="flex items-center gap-2 pt-2">
          <input
            type="checkbox"
            id="isPublic"
            checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)}
            className="w-4 h-4 text-[#0B5ED7] rounded-sm focus:ring-[#0B5ED7] accent-[#0B5ED7]"
          />
          <label htmlFor="isPublic" className="font-semibold text-slate-700 cursor-pointer">
            Công khai cuộc thi (Hiển thị cho tất cả thí sinh)
          </label>
        </div>

        {!isEditing && (
          <div
            className={`p-3.5 rounded-xl border space-y-2 transition-all ${
              isEntitlementInsufficient
                ? "bg-rose-50/80 border-rose-200 text-rose-900"
                : "bg-amber-50/80 border-amber-200 text-amber-900"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold flex-wrap gap-2">
              <span className="flex items-center gap-1.5">
                <span>🏆 Quyền tạo giải yêu cầu:</span>
                <span className="text-xs font-extrabold px-2 py-0.5 rounded-lg border bg-amber-100 text-amber-800 border-amber-300">
                  1 quyền {requiredScale}
                </span>
              </span>
              <span className="flex items-center gap-1.5 text-xs font-bold">
                <span className="text-slate-600">Quyền {requiredScale} hiện có:</span>
                <span
                  className={`font-mono font-extrabold ${
                    isEntitlementInsufficient ? "text-rose-600" : "text-[#008A64]"
                  }`}
                >
                  {entitlementLoading
                    ? "Đang tải..."
                    : availableScaleRights !== null
                    ? `${availableScaleRights} quyền`
                    : "--"}
                </span>
              </span>
            </div>

            <p className="text-[11px] leading-relaxed opacity-90">
              * Quy mô: {requiredScale === "SMALL" ? "SMALL (tối đa 8 cá nhân hoặc 4 đội)" : requiredScale === "MEDIUM" ? "MEDIUM (tối đa 16 cá nhân hoặc 8 đội)" : "LARGE (tối đa 32 cá nhân hoặc 16 đội)"}. Hệ thống trừ 1 quyền Organizer tương ứng khi tạo giải thành công. Thí sinh tham gia thi đấu miễn phí.
            </p>

            {isEntitlementInsufficient && (
              <div className="flex items-center justify-between pt-1 border-t border-rose-200/80 text-xs flex-wrap gap-2">
                <span className="font-semibold text-rose-700">
                  ⚠️ Bạn chưa có quyền Organizer quy mô {requiredScale}.
                </span>
                <Link
                  to={`/organizer/payments?highlight=${requiredScale}&returnTo=${encodeURIComponent("/organizer/competitions")}`}
                  className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-[11px] transition-colors"
                >
                  Mua gói Organizer →
                </Link>
              </div>
            )}
          </div>
        )}

        {!isEditing && (
          <p className="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
            * Sau khi tạo, cuộc thi sẽ ở trạng thái <strong>Bản nháp (Draft)</strong> và bạn sẽ tự động là Giám khảo. Bạn có thể mở đăng ký khi đã sẵn sàng.
          </p>
        )}

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <Button variant="outline" size="sm" onClick={onClose} disabled={loading}>
            Hủy
          </Button>
          <Button variant="primary" size="sm" type="submit" disabled={loading}>
            {loading ? "Đang lưu..." : isEditing ? "Lưu thay đổi" : "Tạo cuộc thi"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default CompetitionFormModal;
