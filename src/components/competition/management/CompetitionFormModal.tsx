import React, { useState, useEffect, useRef } from "react";
import { AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import Modal from "../../common/Modal";
import Button from "../../common/Button";
import competitionApi from "../../../api/competitionApi";
import { useCredit } from "../../../hooks/useCredit";
import { Link } from "react-router-dom";
import { useAuth } from "../../../hooks/useAuth";
import { ROLES } from "../../../utils/constants";
import { CompetitionDetail, CreateCompetitionDto, PatchCompetitionDto, CompetitionType } from "../../../types";
import { toDateInputString, parseApiDate } from "../../../utils/formatDate";
import CompetitionCoverEditor from "../cover/CompetitionCoverEditor";
import { coverErrorMessage, optimizeCoverImage } from "../../../utils/competitionImage";
import {
  COMPETITION_SCALE_META,
  evaluateOrganizerEntitlements,
  getRequiredScaleFromParticipants,
  getScaleCompetitionLabel,
  getScaleRightLabel,
  getScaleShortLabel,
} from "../../../utils/organizerEntitlements";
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
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const isSubmittingRef = useRef(false);
  const initialSnapshotRef = useRef<{
    title: string;
    description: string;
    competitionType: CompetitionType;
    maxParticipants: number | "";
    registrationStart: string;
    registrationEnd: string;
    startDate: string;
    endDate: string;
    isPublic: boolean;
    forfeitAfterMinutes: number | "";
    matchPrepMinutes: number | "";
    matchTurnMinutes: number | "";
    matchTurnPrepSeconds: number | "";
  } | null>(null);
  const { role } = useAuth();
  const topUpPath = role === ROLES.ORGANIZER ? "/organizer/payments" : "/debater/payments";

  const {
    organizerEntitlements,
    refreshEntitlements,
    organizerLoading,
    organizerError,
    loading: creditLoading,
  } = useCredit();
  const [entitlementLoading, setEntitlementLoading] = useState(creditLoading);

  useEffect(() => {
    setEntitlementLoading(creditLoading || Boolean(organizerLoading));
  }, [creditLoading, organizerLoading]);

  useEffect(() => {
    if (isOpen && !isEditing && organizerEntitlements === null) {
      setEntitlementLoading(true);
      void refreshEntitlements().finally(() => setEntitlementLoading(false));
    }
  }, [isOpen, isEditing, organizerEntitlements, refreshEntitlements]);

  const isTeamCompetition = competitionType === "TEAM";
  const effectiveMaxParticipants =
    maxParticipants === ""
      ? null
      : isTeamCompetition
        ? Number(maxParticipants) * 2
        : Number(maxParticipants);
  const participantCount = effectiveMaxParticipants ?? 16;
  const requiredScale = getRequiredScaleFromParticipants(participantCount);
  const entitlementEval = evaluateOrganizerEntitlements(
    organizerEntitlements?.remainingByScale,
    requiredScale
  );
  const isEntitlementInsufficient = entitlementEval !== null && !entitlementEval.hasEnoughRights;
  const capitalize = (text: string) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

  useEffect(() => {
    if (competitionToEdit) {
      const editIsTeam = (competitionToEdit.competitionType || "INDIVIDUAL") === "TEAM";
      const initialCapacity: number | "" =
        competitionToEdit.maxParticipants != null
          ? editIsTeam
            ? Math.max(1, Math.round(competitionToEdit.maxParticipants / 2))
            : competitionToEdit.maxParticipants
          : "";
      const nextSnapshot = {
        title: competitionToEdit.title || "",
        description: competitionToEdit.description || "",
        competitionType: competitionToEdit.competitionType || "INDIVIDUAL",
        maxParticipants: initialCapacity,
        registrationStart: toDateInputString(competitionToEdit.registrationStart),
        registrationEnd: toDateInputString(competitionToEdit.registrationEnd),
        startDate: toDateInputString(competitionToEdit.startDate),
        endDate: toDateInputString(competitionToEdit.endDate),
        isPublic: competitionToEdit.isPublic ?? true,
        forfeitAfterMinutes: competitionToEdit.forfeitAfterMinutes ?? 10,
        matchPrepMinutes: toMinutes(competitionToEdit.matchPrepSeconds, PREP_MINUTES.fallback),
        matchTurnMinutes: toMinutes(competitionToEdit.matchTurnSeconds, TURN_MINUTES.fallback),
        matchTurnPrepSeconds: competitionToEdit.matchTurnPrepSeconds ?? DEFAULT_TURN_PREP_SECONDS,
      };
      setTitle(nextSnapshot.title);
      setDescription(nextSnapshot.description);
      setCompetitionType(nextSnapshot.competitionType);
      setMaxParticipants(nextSnapshot.maxParticipants);
      setRegistrationStart(nextSnapshot.registrationStart);
      setRegistrationEnd(nextSnapshot.registrationEnd);
      setStartDate(nextSnapshot.startDate);
      setEndDate(nextSnapshot.endDate);
      setIsPublic(nextSnapshot.isPublic);
      setForfeitAfterMinutes(nextSnapshot.forfeitAfterMinutes);
      setMatchPrepMinutes(nextSnapshot.matchPrepMinutes);
      setMatchTurnMinutes(nextSnapshot.matchTurnMinutes);
      setMatchTurnPrepSeconds(nextSnapshot.matchTurnPrepSeconds);
      initialSnapshotRef.current = nextSnapshot;
    } else {
      // Default dates for new competition in local time
      const now = new Date();
      const inOneWeek = new Date(now.getTime() + 7 * 86400000);
      const inTwoWeeks = new Date(now.getTime() + 14 * 86400000);
      const inThreeWeeks = new Date(now.getTime() + 21 * 86400000);

      const nextSnapshot = {
        title: "",
        description: "",
        competitionType: "INDIVIDUAL" as CompetitionType,
        maxParticipants: 16 as number | "",
        registrationStart: toDateInputString(now),
        registrationEnd: toDateInputString(inOneWeek),
        startDate: toDateInputString(inTwoWeeks),
        endDate: toDateInputString(inThreeWeeks),
        isPublic: true,
        forfeitAfterMinutes: 10 as number | "",
        matchPrepMinutes: PREP_MINUTES.fallback as number | "",
        matchTurnMinutes: TURN_MINUTES.fallback as number | "",
        matchTurnPrepSeconds: DEFAULT_TURN_PREP_SECONDS as number | "",
      };
      setTitle(nextSnapshot.title);
      setDescription(nextSnapshot.description);
      setCompetitionType(nextSnapshot.competitionType);
      setMaxParticipants(nextSnapshot.maxParticipants);
      setRegistrationStart(nextSnapshot.registrationStart);
      setRegistrationEnd(nextSnapshot.registrationEnd);
      setStartDate(nextSnapshot.startDate);
      setEndDate(nextSnapshot.endDate);
      setIsPublic(nextSnapshot.isPublic);
      setForfeitAfterMinutes(nextSnapshot.forfeitAfterMinutes);
      setMatchPrepMinutes(nextSnapshot.matchPrepMinutes);
      setMatchTurnMinutes(nextSnapshot.matchTurnMinutes);
      setMatchTurnPrepSeconds(nextSnapshot.matchTurnPrepSeconds);
      initialSnapshotRef.current = nextSnapshot;
    }
    setFieldErrors({});
    setServerError(null);
    setNeedsTopUp(false);
    setPendingCover(null);
    setCoverProgress(null);
    setShowDiscardConfirm(false);
  }, [competitionToEdit, isOpen]);

  const isBusy = loading || coverProgress !== null;

  const hasUnsavedChanges = (() => {
    const snap = initialSnapshotRef.current;
    if (!snap) return false;
    return (
      Boolean(pendingCover) ||
      title !== snap.title ||
      description !== snap.description ||
      competitionType !== snap.competitionType ||
      maxParticipants !== snap.maxParticipants ||
      registrationStart !== snap.registrationStart ||
      registrationEnd !== snap.registrationEnd ||
      startDate !== snap.startDate ||
      endDate !== snap.endDate ||
      isPublic !== snap.isPublic ||
      forfeitAfterMinutes !== snap.forfeitAfterMinutes ||
      matchPrepMinutes !== snap.matchPrepMinutes ||
      matchTurnMinutes !== snap.matchTurnMinutes ||
      matchTurnPrepSeconds !== snap.matchTurnPrepSeconds
    );
  })();

  const requestClose = () => {
    if (isBusy) return;
    if (hasUnsavedChanges) {
      setShowDiscardConfirm(true);
      return;
    }
    onClose();
  };

  // Validation function
  const validateForm = (): boolean => {
    const errors: FormErrors = {};

    if (!title.trim()) {
      errors.title = "Tên cuộc thi là bắt buộc.";
    } else if (title.trim().length > 200) {
      errors.title = "Tên cuộc thi không được vượt quá 200 ký tự.";
    }

    const capacityUntouchedEmpty =
      isEditing && maxParticipants === "" && initialSnapshotRef.current?.maxParticipants === "";
    const rawCap = Number(maxParticipants);
    if (capacityUntouchedEmpty) {
      // Legacy competition without maxParticipants: allow editing other fields without forcing capacity
    } else if (maxParticipants === "" || !Number.isInteger(rawCap)) {
      errors.maxParticipants = isTeamCompetition
        ? "Vui lòng nhập số đội tối đa (số nguyên từ 2 đến 16)."
        : "Vui lòng nhập số thí sinh tối đa (số nguyên từ 2 đến 32).";
    } else if (isTeamCompetition) {
      if (rawCap < 2) {
        errors.maxParticipants = "Giải đồng đội (2v2) cần tối thiểu 2 đội (4 thí sinh).";
      } else if (rawCap > 16) {
        errors.maxParticipants = "Giải đồng đội (2v2) cho phép tối đa 16 đội (32 thí sinh).";
      }
    } else if (rawCap < 2) {
      errors.maxParticipants = "Giải cá nhân (1v1) cần tối thiểu 2 thí sinh.";
    } else if (rawCap > 32) {
      errors.maxParticipants = "Giải cá nhân (1v1) cho phép tối đa 32 thí sinh.";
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
    if (isSubmittingRef.current || isBusy) return;
    if (!validateForm()) return;

    isSubmittingRef.current = true;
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
        if (effectiveMaxParticipants !== (competitionToEdit.maxParticipants ?? null)) {
          patchData.maxParticipants = effectiveMaxParticipants;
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
          maxParticipants: effectiveMaxParticipants ?? undefined,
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
          await refreshEntitlements().catch(() => {});
          if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("entitlements_updated"));
          }
          let created = res.data;
          let coverError: string | undefined;
          if (pendingCover && created?.competitionId) {
            setCoverProgress(0);
            try {
              const fileToUpload = await optimizeCoverImage(pendingCover);
              const img = await competitionApi.uploadImage(created.competitionId, fileToUpload, setCoverProgress);
              if (img?.success && img.data) created = { ...created, imageUrl: img.data.imageUrl ?? null };
              else coverError = img?.message || "Tải ảnh thất bại. Vui lòng thử lại.";
            } catch (imgErr) {
              coverError = coverErrorMessage(imgErr, "Tải ảnh thất bại. Vui lòng thử lại.");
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
          `Bạn chưa có quyền phù hợp để tạo ${getScaleCompetitionLabel(requiredScale)}. Vui lòng mua gói tổ chức phù hợp.`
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
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  const inputCls = (hasError?: boolean) =>
    `h-10 w-full rounded-xl border bg-elevated px-3 text-sm text-label placeholder:text-label-tertiary transition-colors focus:border-accent focus:outline-hidden focus:ring-2 focus:ring-accent/25 ${
      hasError ? "border-rose-400 bg-rose-50/20 dark:border-rose-500" : "border-separator"
    }`;
  const labelCls = "mb-1.5 block text-sm font-medium text-label";
  const sectionCls = "space-y-4 border-t border-separator pt-5 first:border-t-0 first:pt-0";
  const sectionTitleCls = "text-base font-semibold tracking-tight text-label";
  const hintCls = "mt-1.5 text-xs leading-relaxed text-label-secondary";

  if (!isOpen) return null;

  return (
    <>
    <Modal
      isOpen={isOpen}
      onClose={requestClose}
      title={isEditing ? "Chỉnh sửa thông tin cuộc thi" : "Tạo cuộc thi / giải đấu mới"}
      maxWidth="max-w-4xl"
      closeOnOutsideClick={false}
      closeOnEscape={false}
      disableClose={isBusy}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={requestClose} disabled={isBusy} className="h-10 px-4 text-sm">
            Hủy
          </Button>
          <Button
            variant="primary"
            size="sm"
            type="submit"
            form="competition-form-modal"
            disabled={isBusy || (!isEditing && isEntitlementInsufficient)}
            className="h-10 px-5 text-sm"
          >
            {isBusy ? "Đang lưu..." : isEditing ? "Lưu thay đổi" : "Tạo cuộc thi"}
          </Button>
        </>
      }
    >
      <form id="competition-form-modal" onSubmit={handleSubmit} className="space-y-6 text-sm">
        {serverError && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-sm font-medium text-rose-700 dark:text-rose-200">
            {serverError}
            {needsTopUp && (
              <Link
                to={topUpPath}
                onClick={onClose}
                className="mt-2 block text-xs font-semibold text-rose-700 underline dark:text-rose-300"
              >
                Đến trang Gói tổ chức để mua thêm quyền →
              </Link>
            )}
          </div>
        )}

        {/* 1. Thông tin giải đấu */}
        <section className={sectionCls}>
          <h4 className={sectionTitleCls}>Thông tin giải đấu</h4>
          <div className="space-y-4">
            <div>
              <label className={labelCls}>
                Tên giải đấu <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                className={inputCls(Boolean(fieldErrors.title))}
                placeholder="Ví dụ: Giải Tranh Biện Sinh Viên Toàn Quốc 2026..."
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (fieldErrors.title) setFieldErrors((prev) => ({ ...prev, title: undefined }));
                }}
              />
              {fieldErrors.title && (
                <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">{fieldErrors.title}</p>
              )}
            </div>

            <div>
              <label className={labelCls}>Mô tả thể lệ &amp; nội dung</label>
              <textarea
                rows={3}
                className="w-full rounded-xl border border-separator bg-elevated px-3 py-2.5 text-sm text-label placeholder:text-label-tertiary transition-colors focus:border-accent focus:outline-hidden focus:ring-2 focus:ring-accent/25"
                placeholder="Chi tiết về chủ đề, quy tắc chấm điểm, cơ cấu giải thưởng..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <CompetitionCoverEditor
              competitionId={isEditing ? competitionToEdit?.competitionId : null}
              title={title.trim() || competitionToEdit?.title || "Giải đấu mới"}
              imageUrl={competitionToEdit?.imageUrl ?? null}
              disabled={loading || Boolean(competitionToEdit?.isBlocked)}
              onChange={onImageChange}
              onPendingFileChange={setPendingCover}
            />
            {coverProgress !== null && (
              <div className="space-y-1.5" aria-live="polite">
                <p className="text-xs text-label-secondary">Đã tạo giải, đang tải ảnh bìa... {coverProgress}%</p>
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
          </div>
        </section>

        {/* 2. Hình thức và quy mô */}
        <section className={sectionCls}>
          <h4 className={sectionTitleCls}>Hình thức và quy mô</h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="competitionType" className={labelCls}>
                Hình thức thi đấu <span className="text-rose-500">*</span>
              </label>
              <select
                id="competitionType"
                name="competitionType"
                disabled={isEditing}
                className={`${inputCls()} disabled:cursor-not-allowed disabled:bg-canvas-secondary disabled:text-label-secondary`}
                value={competitionType}
                onChange={(e) => {
                  const nextType = e.target.value as CompetitionType;
                  if (nextType !== competitionType && maxParticipants !== "") {
                    const num = Number(maxParticipants);
                    if (Number.isFinite(num) && num > 0) {
                      if (nextType === "TEAM") {
                        setMaxParticipants(Math.min(16, Math.max(2, Math.floor(num / 2))));
                      } else {
                        setMaxParticipants(Math.min(32, Math.max(2, num * 2)));
                      }
                    }
                  }
                  setCompetitionType(nextType);
                  if (fieldErrors.maxParticipants) {
                    setFieldErrors((prev) => ({ ...prev, maxParticipants: undefined }));
                  }
                }}
              >
                <option value="INDIVIDUAL">Cá nhân (1v1)</option>
                <option value="TEAM">Đồng đội (2v2)</option>
              </select>
              {isEditing && (
                <p className={hintCls}>Không thể đổi hình thức thi đấu khi đã tạo.</p>
              )}
            </div>

            <div>
              <span className={labelCls}>Định dạng phòng đấu</span>
              <p
                data-testid="competition-format-readonly"
                aria-live="polite"
                className="flex h-10 items-center rounded-xl border border-separator bg-canvas-secondary px-3 text-sm text-label"
              >
                <span className="text-label-secondary">Hình thức:</span>
                <span className="ml-1.5 font-semibold tabular-nums">{competitionType === "TEAM" ? "2 vs 2" : "1 vs 1"}</span>
              </p>
              <p className={hintCls}>
                {competitionType === "TEAM"
                  ? "Hai đội đối kháng, mỗi đội 2 người."
                  : "Hai thí sinh đối kháng trực tiếp."}
              </p>
            </div>

            <div>
              <label className={labelCls}>
                Số lượng tối đa ({isTeamCompetition ? "Đội" : "Thí sinh"}) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={2}
                max={isTeamCompetition ? 16 : 32}
                step={1}
                className={inputCls(Boolean(fieldErrors.maxParticipants))}
                placeholder={isTeamCompetition ? "Ví dụ: 8" : "Ví dụ: 16"}
                value={maxParticipants}
                onChange={(e) => {
                  setMaxParticipants(e.target.value ? Number(e.target.value) : "");
                  if (fieldErrors.maxParticipants) setFieldErrors((prev) => ({ ...prev, maxParticipants: undefined }));
                }}
              />
              {fieldErrors.maxParticipants ? (
                <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">{fieldErrors.maxParticipants}</p>
              ) : (
                <p className={hintCls}>
                  {isTeamCompetition
                    ? `Tối thiểu 2 đội, tối đa 16 đội${effectiveMaxParticipants ? ` (= ${effectiveMaxParticipants} thí sinh)` : ""}.`
                    : "Tối thiểu 2 thí sinh, tối đa 32 thí sinh."}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <input
              type="checkbox"
              id="isPublic"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="h-4 w-4 rounded-sm accent-accent"
            />
            <label htmlFor="isPublic" className="cursor-pointer text-sm font-medium text-label">
              Công khai cuộc thi (Hiển thị cho tất cả thí sinh)
            </label>
          </div>
        </section>

        {/* 3. Lịch trình tổ chức */}
        <section className={sectionCls}>
          <h4 className={sectionTitleCls}>Lịch trình tổ chức</h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="comp-reg-start" className={labelCls}>
                Mở đăng ký (dự kiến) <span className="text-rose-500">*</span>
              </label>
              <input
                id="comp-reg-start"
                type="datetime-local"
                required
                className={inputCls(Boolean(fieldErrors.registrationStart))}
                value={registrationStart}
                onChange={(e) => {
                  setRegistrationStart(e.target.value);
                  if (fieldErrors.registrationStart) setFieldErrors((prev) => ({ ...prev, registrationStart: undefined }));
                }}
              />
              {fieldErrors.registrationStart && (
                <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">{fieldErrors.registrationStart}</p>
              )}
            </div>

            <div>
              <label htmlFor="comp-reg-end" className={labelCls}>
                Hạn đăng ký <span className="text-rose-500">*</span>
              </label>
              <input
                id="comp-reg-end"
                type="datetime-local"
                required
                className={inputCls(Boolean(fieldErrors.registrationEnd))}
                value={registrationEnd}
                onChange={(e) => {
                  setRegistrationEnd(e.target.value);
                  if (fieldErrors.registrationEnd) setFieldErrors((prev) => ({ ...prev, registrationEnd: undefined }));
                }}
              />
              {fieldErrors.registrationEnd && (
                <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">{fieldErrors.registrationEnd}</p>
              )}
            </div>

            <div>
              <label htmlFor="comp-start" className={labelCls}>
                Bắt đầu dự kiến <span className="text-rose-500">*</span>
              </label>
              <input
                id="comp-start"
                type="datetime-local"
                aria-describedby="comp-planned-hint"
                required
                className={inputCls(Boolean(fieldErrors.startDate))}
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (fieldErrors.startDate) setFieldErrors((prev) => ({ ...prev, startDate: undefined }));
                }}
              />
              {fieldErrors.startDate && (
                <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">{fieldErrors.startDate}</p>
              )}
            </div>

            <div>
              <label htmlFor="comp-end" className={labelCls}>Kết thúc dự kiến</label>
              <input
                id="comp-end"
                type="datetime-local"
                aria-describedby="comp-planned-hint"
                className={inputCls(Boolean(fieldErrors.endDate))}
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  if (fieldErrors.endDate) setFieldErrors((prev) => ({ ...prev, endDate: undefined }));
                }}
              />
              {fieldErrors.endDate && (
                <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">{fieldErrors.endDate}</p>
              )}
            </div>
          </div>

          <p id="comp-planned-hint" className="text-xs text-label-secondary">
            Ban tổ chức có thể bắt đầu sớm hoặc muộn hơn lịch dự kiến.
          </p>

          <div className="max-w-xs">
            <label htmlFor="comp-forfeit" className={labelCls}>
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
              className={inputCls(Boolean(fieldErrors.forfeitAfterMinutes))}
              value={forfeitAfterMinutes}
              onChange={(e) => {
                setForfeitAfterMinutes(e.target.value === "" ? "" : Number(e.target.value));
                if (fieldErrors.forfeitAfterMinutes) setFieldErrors((prev) => ({ ...prev, forfeitAfterMinutes: undefined }));
              }}
            />
            <p id="comp-forfeit-hint" className={hintCls}>
              Quá giờ thi đấu + {forfeitAfterMinutes === "" ? "X" : forfeitAfterMinutes} phút mà một bên chưa có mặt sẽ bị xử thua.
            </p>
            {fieldErrors.forfeitAfterMinutes && (
              <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">{fieldErrors.forfeitAfterMinutes}</p>
            )}
          </div>
        </section>

        {/* 4. Cấu hình thời gian tranh biện */}
        <section className={sectionCls}>
          <h4 className={sectionTitleCls}>Cấu hình thời gian tranh biện</h4>
          <fieldset className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <legend className="sr-only">Cấu hình thời gian tranh biện</legend>
            {(
              [
                {
                  id: "comp-prep",
                  label: "Chuẩn bị ban đầu",
                  ariaLabel: "Thời gian chuẩn bị mặc định",
                  unit: "phút",
                  value: matchPrepMinutes,
                  set: setMatchPrepMinutes,
                  range: PREP_MINUTES,
                  error: fieldErrors.matchPrepMinutes,
                  key: "matchPrepMinutes" as const,
                  hint: `Từ công bố đề đến lượt 1 (1–15 phút)${offMinuteNote(competitionToEdit?.matchPrepSeconds, matchPrepMinutes)}`,
                },
                {
                  id: "comp-turn",
                  label: "Phát biểu mỗi lượt",
                  ariaLabel: "Thời gian mỗi lượt",
                  unit: "phút",
                  value: matchTurnMinutes,
                  set: setMatchTurnMinutes,
                  range: TURN_MINUTES,
                  error: fieldErrors.matchTurnMinutes,
                  key: "matchTurnMinutes" as const,
                  hint: `Thời lượng phát biểu mỗi lượt (1–10 phút)${offMinuteNote(competitionToEdit?.matchTurnSeconds, matchTurnMinutes)}`,
                },
              ]
            ).map((f) => (
              <div key={f.id} className="flex flex-col">
                <label htmlFor={f.id} className="mb-1.5 flex min-h-5 items-center justify-between gap-2 text-sm font-medium text-label">
                  <span>
                    {f.label} <span className="text-rose-500">*</span>
                  </span>
                  <span className="text-xs font-normal text-label-secondary">{f.unit}</span>
                </label>
                <input
                  id={f.id}
                  aria-label={f.ariaLabel}
                  type="number"
                  inputMode="numeric"
                  min={f.range.min}
                  max={f.range.max}
                  step={1}
                  required
                  aria-describedby={`${f.id}-hint`}
                  aria-invalid={Boolean(f.error)}
                  className={inputCls(Boolean(f.error))}
                  value={f.value}
                  onChange={(e) => {
                    f.set(e.target.value === "" ? "" : Number(e.target.value));
                    if (f.error) setFieldErrors((prev) => ({ ...prev, [f.key]: undefined }));
                  }}
                />
                <p id={`${f.id}-hint`} className={hintCls}>
                  {f.hint}
                </p>
                {f.error && <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">{f.error}</p>}
              </div>
            ))}

            <div className="flex flex-col">
              <label htmlFor="comp-turn-prep" className="mb-1.5 flex min-h-5 items-center justify-between gap-2 text-sm font-medium text-label">
                <span>
                  Chuẩn bị mỗi lượt <span className="text-rose-500">*</span>
                </span>
                <span className="text-xs font-normal text-label-secondary">giây</span>
              </label>
              <select
                id="comp-turn-prep"
                aria-label="Chuẩn bị trước mỗi lượt"
                required
                aria-describedby="comp-turn-prep-hint"
                aria-invalid={Boolean(fieldErrors.matchTurnPrepSeconds)}
                className={`${inputCls(Boolean(fieldErrors.matchTurnPrepSeconds))} tabular-nums`}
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
              <p id="comp-turn-prep-hint" className={hintCls}>
                Giữa 2 lượt nói ({clockOf(TURN_PREP_RANGE.min)}–{clockOf(TURN_PREP_RANGE.max)}, bước 15 giây)
              </p>
              {fieldErrors.matchTurnPrepSeconds && (
                <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">{fieldErrors.matchTurnPrepSeconds}</p>
              )}
            </div>
          </fieldset>
        </section>

        {/* 5. Quyền tổ chức */}
        {!isEditing && (
          <section className={sectionCls}>
            <div
              data-testid="organizer-entitlement-summary"
              className={`rounded-2xl border p-5 space-y-4 transition-colors ${
                isEntitlementInsufficient || (organizerError && !entitlementEval)
                  ? "border-rose-200 dark:border-rose-800/60 bg-rose-50/40 dark:bg-rose-950/20"
                  : "border-separator bg-canvas-secondary/60 dark:bg-slate-900/40"
              }`}
            >
              {/* Card Header */}
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <h4 className={sectionTitleCls}>Quyền tổ chức</h4>
                {entitlementLoading && !entitlementEval ? (
                  <span className="inline-flex items-center rounded-full bg-canvas-secondary px-3 py-1 text-xs font-medium text-label-secondary">
                    Đang kiểm tra...
                  </span>
                ) : organizerError && !entitlementEval ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 dark:bg-rose-950/60 px-3 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    <AlertCircle size={14} aria-hidden="true" />
                    Lỗi kiểm tra
                  </span>
                ) : isEntitlementInsufficient ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 dark:bg-rose-950/60 px-3 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    <AlertCircle size={14} aria-hidden="true" />
                    Thiếu quyền
                  </span>
                ) : entitlementEval?.hasEnoughRights ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 size={14} aria-hidden="true" />
                    Đủ quyền
                  </span>
                ) : null}
              </div>

              {/* Loading Skeleton */}
              {entitlementLoading && !entitlementEval ? (
                <div className="space-y-3 animate-pulse" aria-label="Đang tải quyền tổ chức">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="h-16 rounded-xl bg-separator/60" />
                    <div className="h-16 rounded-xl bg-separator/60" />
                    <div className="h-16 rounded-xl bg-separator/60" />
                  </div>
                  <div className="h-14 rounded-xl bg-separator/40" />
                </div>
              ) : organizerError && !entitlementEval ? (
                <div className="flex items-center justify-between gap-3 flex-wrap text-sm">
                  <p className="text-rose-700 dark:text-rose-300">{organizerError}</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void refreshEntitlements()}
                    className="h-9 gap-1.5 text-xs"
                  >
                    <RefreshCw size={13} aria-hidden="true" />
                    Thử lại
                  </Button>
                </div>
              ) : entitlementEval ? (
                <>
                  {/* Balance Overview: 3 balanced cards */}
                  <div
                    data-testid="owned-entitlements-breakdown"
                    className="grid grid-cols-1 gap-3 sm:grid-cols-3"
                  >
                    <div className="rounded-xl border border-separator bg-elevated px-3.5 py-3">
                      <p className="text-xs text-label-secondary">Giải nhỏ</p>
                      <p data-testid="owned-small-count" className="mt-1 text-xl font-semibold tabular-nums text-label">
                        {entitlementEval.ownedByScale.SMALL}
                      </p>
                    </div>
                    <div className="rounded-xl border border-separator bg-elevated px-3.5 py-3">
                      <p className="text-xs text-label-secondary">Giải trung bình</p>
                      <p data-testid="owned-medium-count" className="mt-1 text-xl font-semibold tabular-nums text-label">
                        {entitlementEval.ownedByScale.MEDIUM}
                      </p>
                    </div>
                    <div className="rounded-xl border border-separator bg-elevated px-3.5 py-3">
                      <p className="text-xs text-label-secondary">Giải lớn</p>
                      <p data-testid="owned-large-count" className="mt-1 text-xl font-semibold tabular-nums text-label">
                        {entitlementEval.ownedByScale.LARGE}
                      </p>
                    </div>
                  </div>

                  {/* Usage Summary rows */}
                  <div className="divide-y divide-separator rounded-xl border border-separator bg-elevated px-4 text-sm">
                    <div className="flex items-center justify-between gap-4 py-2.5">
                      <span className="text-label-secondary">Quy mô giải đấu</span>
                      <span className="font-medium text-label">
                        {getScaleShortLabel(requiredScale)} ({COMPETITION_SCALE_META[requiredScale].capacityText})
                      </span>
                    </div>
                    {entitlementEval.hasEnoughRights && entitlementEval.selectedEntitlementType ? (
                      <>
                        <div className="flex items-center justify-between gap-4 py-2.5">
                          <span className="text-label-secondary">Quyền sẽ dùng khi giải được duyệt</span>
                          <span className="font-semibold text-label">
                            1 {getScaleRightLabel(entitlementEval.selectedEntitlementType)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4 py-2.5">
                          <span className="text-label-secondary">
                            {capitalize(getScaleRightLabel(entitlementEval.selectedEntitlementType))} còn lại sau khi được duyệt:
                          </span>
                          <span data-testid="expected-remaining-after" className="font-semibold tabular-nums text-label">
                            {entitlementEval.selectedEntitlementRemaining} → {entitlementEval.expectedRemainingAfterCreation}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center justify-between gap-4 py-2.5">
                        <span className="text-label-secondary">Quyền tối thiểu cần có</span>
                        <span className="font-semibold text-rose-700 dark:text-rose-300">
                          1 {getScaleRightLabel(requiredScale)}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Concise helper or insufficient CTA */}
                  {entitlementEval.hasEnoughRights ? (
                    <p className="text-xs leading-relaxed text-label-secondary">
                      {entitlementEval.selectedEntitlementType === "LARGE" && entitlementEval.isUsingHigherTierRight
                        ? "Quyền giải lớn được sử dụng cho mọi quy mô. Chỉ trừ 1 quyền khi quản trị viên duyệt giải. Thí sinh tham gia miễn phí."
                        : entitlementEval.selectedEntitlementType === "MEDIUM" && entitlementEval.isUsingHigherTierRight
                        ? "Quyền giải trung bình được sử dụng cho quy mô nhỏ và trung bình. Chỉ trừ 1 quyền khi quản trị viên duyệt giải. Thí sinh tham gia miễn phí."
                        : "Tạo giải chưa trừ quyền: chỉ trừ 1 quyền khi quản trị viên duyệt giải. Thí sinh tham gia miễn phí."}
                    </p>
                  ) : (
                    <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
                      <span className="text-xs font-medium text-rose-700 dark:text-rose-300">
                        Bạn chưa có quyền phù hợp để tạo {getScaleCompetitionLabel(requiredScale)}.
                      </span>
                      <Link
                        to={`/organizer/payments?highlight=${requiredScale}&returnTo=${encodeURIComponent("/organizer/competitions")}`}
                        className="inline-flex h-9 items-center rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700"
                      >
                        Mua gói tổ chức
                      </Link>
                    </div>
                  )}
                </>
              ) : null}
            </div>

            <p className="mt-3 text-xs text-label-secondary">
              * Sau khi tạo, cuộc thi sẽ ở trạng thái <strong>Bản nháp</strong> và bạn sẽ tự động là Giám khảo. Bạn có thể mở đăng ký khi đã sẵn sàng.
            </p>
          </section>
        )}
      </form>
    </Modal>

    {showDiscardConfirm && (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="discard-competition-title"
        className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      >
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-elevated p-6 text-label shadow-2xl space-y-4">
          <div className="space-y-1.5">
            <h4 id="discard-competition-title" className="text-base font-semibold text-label">
              {isEditing ? "Hủy chỉnh sửa cuộc thi?" : "Hủy tạo cuộc thi?"}
            </h4>
            <p className="text-xs leading-relaxed text-label-secondary">
              Thông tin bạn vừa nhập chưa được lưu. Nếu thoát, các thay đổi sẽ bị mất.
            </p>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={() => {
                setShowDiscardConfirm(false);
                onClose();
              }}
              className="border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
            >
              Thoát không lưu
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="button"
              autoFocus
              onClick={() => setShowDiscardConfirm(false)}
            >
              Tiếp tục chỉnh sửa
            </Button>
          </div>
        </div>
      </div>
    )}
    </>
  );
};

export default CompetitionFormModal;
