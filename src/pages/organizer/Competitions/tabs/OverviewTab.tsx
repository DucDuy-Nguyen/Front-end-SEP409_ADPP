import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, Loader2, ShieldAlert } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import competitionApi from "../../../../api/competitionApi";
import CompetitionFormModal from "../../../../components/competition/management/CompetitionFormModal";
import CompetitionTime from "../../../../components/competition/common/CompetitionTime";
import AppToast from "../../../../components/common/AppToast";
import { CompetitionDetail } from "../../../../types";
import { formatLocalDateTime } from "../../../../utils/competitionTime";
import ConfirmSheet from "../../shared/ConfirmSheet";
import {
  canDeleteDraft,
  closeRegistrationConfirm,
  DELETE_DRAFT_TITLE,
  deleteDraftMessage,
  openRegistrationConfirm,
  startConfirm,
} from "../../shared/competitionActions";
import { competitionPath } from "../../shared/organizerNav";
import { approvalLabel } from "../../../../utils/competitionReview";
import { dangerBtn, errorMessage, primaryBtn, secondaryBtn, statusLabel, surface, typeLabel } from "../../shared/organizerUi";
import { DEFAULT_TURN_PREP_SECONDS, durationText } from "../../../../utils/matchTiming";

interface Props {
  competition: CompetitionDetail;
  isOwner: boolean;
  onChanged: () => Promise<void> | void;
}

type ActionId = "open" | "close" | "bracket" | "start" | "complete" | "cancel";

const ACTIONS: Record<ActionId, { label: string; run: (id: number) => Promise<unknown>; done: string; confirmLabel: string; destructive?: boolean }> = {
  open: { label: "Mở đăng ký", run: competitionApi.openRegistration, done: "Đã mở đăng ký", confirmLabel: "Mở đăng ký" },
  close: { label: "Đóng đăng ký", run: competitionApi.closeRegistration, done: "Đã đóng đăng ký", confirmLabel: "Đóng đăng ký" },
  bracket: { label: "Bốc thăm tự động", run: (id) => competitionApi.generateBracket(id), done: "Đã bốc thăm và tạo sơ đồ", confirmLabel: "Bốc thăm" },
  start: { label: "Bắt đầu giải", run: competitionApi.startCompetition, done: "Đã bắt đầu giải", confirmLabel: "Bắt đầu" },
  complete: { label: "Kết thúc giải", run: competitionApi.completeCompetition, done: "Giải đã kết thúc", confirmLabel: "Kết thúc" },
  cancel: { label: "Hủy giải", run: competitionApi.cancelCompetition, done: "Đã hủy giải", confirmLabel: "Hủy giải", destructive: true },
};

const CANCELLABLE = ["Draft", "OpenRegistration", "RegistrationClosed"];

/** 300 → "5 phút", 90 → "1 phút 30 giây". */
const minutesText = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const sec = seconds % 60;
  return sec ? `${m} phút ${sec} giây` : `${m} phút`;
};

const OverviewTab: React.FC<Props> = ({ competition, isOwner, onChanged }) => {
  const id = competition.competitionId;
  const status = String(competition.status);
  // Older competitions have no approval field: they are all approved
  const approval = competition.approvalStatus ?? "Approved";
  const needsApproval = approval !== "Approved";
  // Frozen by an admin: nothing but cancelling
  const frozen = Boolean(competition.isBlocked);
  const [busy, setBusy] = useState<ActionId | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [confirm, setConfirm] = useState<{ id: ActionId; title: string; message: string } | null>(null);
  const [dialogError, setDialogError] = useState("");
  /** Opening failed for the registration window: offer to edit it. */
  const [deadlineFix, setDeadlineFix] = useState(false);
  const [hasBracket, setHasBracket] = useState(false);
  const navigate = useNavigate();
  // A draft never approved is deleted (and its organizer right refunded) rather than cancelled
  const deletable = canDeleteDraft(competition);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const deleteDraft = async () => {
    setDeleting(true);
    setDeleteError("");
    try {
      const res = await competitionApi.deleteDraftCompetition(id);
      const refunded = (res?.data?.refundedRights ?? 0) > 0;
      navigate("/organizer/competitions?status=draft", {
        replace: true,
        state: { toast: refunded ? "Đã xoá bản nháp và hoàn 1 quyền tổ chức" : "Đã xoá bản nháp" },
      });
    } catch (err) {
      setDeleteError(errorMessage(err));
      setDeleting(false);
    }
  };

  // "Bắt đầu giải" needs a drawn bracket
  const checkBracket = useCallback(async () => {
    if (status !== "RegistrationClosed") return setHasBracket(false);
    try {
      const res = await competitionApi.getBracket(id);
      setHasBracket(Boolean(res?.success && res.data && !res.data.isPreview && (res.data.rounds ?? []).length > 0));
    } catch {
      setHasBracket(false);
    }
  }, [id, status]);

  useEffect(() => {
    void checkBracket();
  }, [checkBracket]);

  // An approved competition (new flow) with no usable topic cannot start: remind the owner
  const [noTopics, setNoTopics] = useState(false);
  const wantsTopics = isOwner && competition.approvalStatus === "Approved" && ["Draft", "OpenRegistration", "RegistrationClosed"].includes(status);
  useEffect(() => {
    if (!wantsTopics) {
      setNoTopics(false);
      return;
    }
    let cancelled = false;
    Promise.resolve()
      .then(() => competitionApi.getTopics(id))
      .then((res) => {
        if (!cancelled && res?.success && res.data) setNoTopics(!res.data.topics.some((t) => t.isUsable));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [wantsTopics, id]);

  const execute = async (aid: ActionId, inSheet: boolean) => {
    setBusy(aid);
    setError("");
    setDialogError("");
    setDeadlineFix(false);
    try {
      await ACTIONS[aid].run(id);
    } catch (err) {
      const msg = errorMessage(err);
      (inSheet ? setDialogError : setError)(msg);
      if (aid === "open" && (err as { status?: number })?.status === 409) setDeadlineFix(true);
      setBusy(null);
      return;
    }
    setConfirm(null);
    setToast(ACTIONS[aid].done);
    try {
      await onChanged();
      await checkBracket();
    } finally {
      setBusy(null);
    }
  };

  const request = (aid: ActionId) => {
    const ask: Partial<Record<ActionId, string | null>> = {
      open: openRegistrationConfirm(competition),
      close: closeRegistrationConfirm(competition),
      start: startConfirm(competition),
      bracket: "Hệ thống sẽ tự xếp vị trí. Sau khi bốc thăm sẽ không thể đổi người tham gia.",
      complete: "Kết thúc giải đấu?",
      cancel: "Hủy giải đấu? Thao tác này không hoàn tác được.",
    };
    const message = ask[aid];
    if (!message) return void execute(aid, false);
    setDialogError("");
    setDeadlineFix(false);
    setConfirm({ id: aid, title: `${ACTIONS[aid].label}?`, message });
  };

  const fixDeadline = (
    <button
      type="button"
      onClick={() => {
        setConfirm(null);
        setDeadlineFix(false);
        setEditOpen(true);
      }}
      className="min-h-9 shrink-0 cursor-pointer rounded-ap-pill bg-elevated px-(--s-4) text-(length:--text-callout) font-medium text-accent shadow-ap-sm hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
    >
      Sửa hạn đăng ký
    </button>
  );

  const actionIds: ActionId[] =
    status === "Draft"
      ? ["open"]
      : status === "OpenRegistration"
        ? ["close"]
        : status === "RegistrationClosed"
          ? [hasBracket ? "start" : "bracket"]
          : status === "Ongoing"
            ? ["complete"]
            : [];

  const rows: [string, React.ReactNode][] = [
    ["Thể thức", typeLabel(competition.competitionType)],
    ["Trạng thái", statusLabel(status)],
    ["Số người tối đa", competition.maxParticipants ?? "Không giới hạn"],
    ["Mở đăng ký (dự kiến)", formatLocalDateTime(competition.registrationStart) || "—"],
    ["Hạn đăng ký", formatLocalDateTime(competition.registrationEnd) || "—"],
    ["Bắt đầu dự kiến", formatLocalDateTime(competition.startDate) || "—"],
    ["Kết thúc dự kiến", formatLocalDateTime(competition.endDate) || "—"],
    ["Thời gian thực", <CompetitionTime key="t" times={competition} withIcon={false} className="justify-end text-right" />],
    ["Xử thua nếu vắng sau", `${competition.forfeitAfterMinutes ?? 10} phút`],
    ["Thời gian chuẩn bị mặc định", minutesText(competition.matchPrepSeconds ?? 300)],
    ["Thời gian mỗi lượt", minutesText(competition.matchTurnSeconds ?? 180)],
    [
      "Chuẩn bị trước mỗi lượt",
      (competition.matchTurnPrepSeconds ?? DEFAULT_TURN_PREP_SECONDS) === 0
        ? "Không chuẩn bị, nói ngay"
        : durationText(competition.matchTurnPrepSeconds ?? DEFAULT_TURN_PREP_SECONDS),
    ],
    ["Công khai", competition.isPublic ? "Có" : "Không"],
  ];
  if (competition.championName) {
    rows.push([
      "Vô địch",
      <span key="champion" className="inline-flex flex-wrap items-center justify-end gap-2">
        <span>{competition.championName}</span>
        {isOwner && (
          <Link to={competitionPath(id, "certificate")} className="text-(length:--text-caption) font-medium text-accent hover:underline">
            Tạo giấy chứng nhận
          </Link>
        )}
      </span>,
    ]);
  }

  return (
    <div className="space-y-(--s-5)">
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          <span className="min-w-0 flex-1">{error}</span>
          {deadlineFix && fixDeadline}
        </div>
      )}

      {isOwner && needsApproval && status === "Draft" && (
        <div
          role="note"
          data-testid="approval-banner"
          className="flex flex-wrap items-center gap-(--s-3) rounded-ap-lg bg-ap-warning/15 p-(--s-4) text-(length:--text-callout)"
        >
          <ShieldAlert size={18} className="shrink-0 text-ap-warning" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            Giải cần được duyệt trước khi mở đăng ký <span className="text-label-secondary">({approvalLabel(approval)})</span>
          </span>
          <Link to={competitionPath(id, "review")} className={secondaryBtn}>
            Đến tab Duyệt giải
          </Link>
        </div>
      )}

      {noTopics && (
        <div role="note" data-testid="topics-reminder" className="flex flex-wrap items-center gap-(--s-3) rounded-ap-lg bg-ap-warning/15 p-(--s-4) text-(length:--text-callout)">
          <ShieldAlert size={18} className="shrink-0 text-ap-warning" aria-hidden="true" />
          <span className="min-w-0 flex-1">Hãy soạn ít nhất một đề thi trước khi bắt đầu giải</span>
          <Link to={competitionPath(id, "topics")} className={secondaryBtn}>
            Đến tab Đề thi
          </Link>
        </div>
      )}

      {isOwner && (actionIds.length > 0 || CANCELLABLE.includes(status)) && (
        <div className="flex flex-wrap gap-(--s-2)">
          {actionIds.map((aid) => (
            <button
              key={aid}
              type="button"
              onClick={() => request(aid)}
              disabled={busy !== null || frozen || (aid === "open" && needsApproval)}
              title={frozen ? "Giải đang bị khóa" : aid === "open" && needsApproval ? "Giải cần được duyệt trước khi mở đăng ký" : undefined}
              className={primaryBtn}
            >
              {busy === aid && !confirm && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {ACTIONS[aid].label}
            </button>
          ))}
          {status === "Draft" && (
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              disabled={busy !== null || frozen || approval === "Pending"}
              title={frozen ? "Giải đang bị khóa" : approval === "Pending" ? "Giải đang chờ duyệt nên không sửa được. Rút lại yêu cầu để sửa." : undefined}
              className={secondaryBtn}
            >
              Sửa
            </button>
          )}
          {deletable ? (
            <button
              type="button"
              onClick={() => {
                setDeleteError("");
                setDeleteOpen(true);
              }}
              disabled={busy !== null || deleting}
              className={dangerBtn}
            >
              Xoá nháp
            </button>
          ) : (
            CANCELLABLE.includes(status) && (
              <button type="button" onClick={() => request("cancel")} disabled={busy !== null} className={dangerBtn}>
                {ACTIONS.cancel.label}
              </button>
            )
          )}
        </div>
      )}

      <div className={`${surface} p-(--s-5) sm:p-(--s-6)`}>
        {competition.description && (
          <p className="mb-(--s-5) max-w-[680px] whitespace-pre-line text-(length:--text-body) leading-(--leading-body) text-label-secondary">
            {competition.description}
          </p>
        )}
        <dl className="grid grid-cols-1 gap-x-(--s-6) gap-y-(--s-3) sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-(--s-3) border-b border-separator pb-(--s-2) text-(length:--text-callout)">
              <dt className="text-label-secondary">{k}</dt>
              <dd className="text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      {confirm && (
        <ConfirmSheet
          title={confirm.title}
          message={confirm.message}
          confirmLabel={ACTIONS[confirm.id].confirmLabel}
          destructive={ACTIONS[confirm.id].destructive}
          busy={busy === confirm.id}
          error={dialogError}
          errorAction={confirm.id === "open" && deadlineFix ? fixDeadline : undefined}
          onConfirm={() => void execute(confirm.id, true)}
          onCancel={() => setConfirm(null)}
        />
      )}

      {deleteOpen && (
        <ConfirmSheet
          title={DELETE_DRAFT_TITLE}
          message={deleteDraftMessage(competition.title)}
          confirmLabel="Xoá nháp"
          destructive
          busy={deleting}
          error={deleteError}
          onConfirm={() => void deleteDraft()}
          onCancel={() => setDeleteOpen(false)}
        />
      )}

      {editOpen && (
        <CompetitionFormModal
          isOpen={editOpen}
          onClose={() => setEditOpen(false)}
          competitionToEdit={competition}
          onSuccess={() => {
            setToast("Đã lưu thay đổi");
            setError("");
            void onChanged();
          }}
          onImageChange={() => void onChanged()}
        />
      )}

      {toast && <AppToast message={toast} onClose={() => setToast("")} />}
    </div>
  );
};

export default OverviewTab;
