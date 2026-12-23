import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertCircle, ChevronLeft, Loader2, RefreshCw } from "lucide-react";
import adminApi from "../../../api/adminApi";
import AppToast from "../../../components/common/AppToast";
import AdminCoverPanel from "../../../components/competition/cover/AdminCoverPanel";
import ModerationDialog, { MODERATION_COPY } from "../../../components/competition/moderation/ModerationDialog";
import ReviewDocumentList from "../../../components/competition/review/ReviewDocumentList";
import ReviewStatusCard from "../../../components/competition/review/ReviewStatusCard";
import { useCompetitionUpdated } from "../../../hooks/useCompetitionStarted";
import type { AdminCompetitionReviewDetail } from "../../../types/competitionReview.types";
import { formatLocalDateTime } from "../../../utils/competitionTime";
import DialogError from "../../organizer/shared/DialogError";
import { badge, dangerBtn, errorMessage, fieldClass, primaryBtn, secondaryBtn, statusLabel, surface, typeLabel } from "../../organizer/shared/organizerUi";

type Decision = "approve" | "reject";

const COPY: Record<Decision, { title: string; label: string; hint: string; confirm: string; done: string }> = {
  approve: {
    title: "Duyệt giải này?",
    label: "Ghi chú (không bắt buộc)",
    hint: "Ban tổ chức sẽ được mở đăng ký và giải hiện trên danh sách công khai. Duyệt sẽ trừ 1 quyền tổ chức của ban tổ chức.",
    confirm: "Duyệt",
    done: "Đã duyệt giải",
  },
  reject: {
    title: "Từ chối giải này?",
    label: "Lý do từ chối",
    hint: "Ban tổ chức sẽ thấy lý do này, sửa giấy tờ rồi gửi lại.",
    confirm: "Từ chối",
    done: "Đã từ chối giải",
  },
};

const DecisionModal: React.FC<{
  decision: Decision;
  busy: boolean;
  error: string;
  onSubmit: (note: string) => void;
  onCancel: () => void;
}> = ({ decision, busy, error, onSubmit, onCancel }) => {
  const [note, setNote] = useState("");
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const copy = COPY[decision];
  const required = decision === "reject";
  const blocked = busy || (required && note.trim() === "");
  const cancel = useRef(onCancel);
  cancel.current = () => {
    if (!busy) onCancel();
  };

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    areaRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cancel.current();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="decision-title"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-(--scrim) p-4 backdrop-blur-sm animate-fade-in motion-reduce:animate-none sm:items-center"
      onClick={(e) => e.target === e.currentTarget && cancel.current()}
    >
      <form
        className="w-full max-w-md space-y-(--s-4) rounded-ap-xl bg-elevated p-(--s-6) shadow-ap-lg"
        onSubmit={(e) => {
          e.preventDefault();
          if (!blocked) onSubmit(note);
        }}
      >
        <h2 id="decision-title" className="text-(length:--text-headline) font-semibold">
          {copy.title}
        </h2>
        <p className="text-(length:--text-callout) text-label-secondary">{copy.hint}</p>
        <label className="block space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
          {copy.label}
          {required && <span className="text-ap-danger"> *</span>}
          <textarea
            ref={areaRef}
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 1000))}
            rows={4}
            required={required}
            className={`${fieldClass} h-auto py-(--s-3)`}
          />
        </label>
        <DialogError message={error} />
        <div className="flex flex-col-reverse gap-(--s-2) sm:flex-row sm:justify-end">
          <button type="button" onClick={() => cancel.current()} disabled={busy} className={secondaryBtn}>
            Hủy
          </button>
          <button type="submit" disabled={blocked} className={decision === "reject" ? dangerBtn : primaryBtn}>
            {busy && <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {copy.confirm}
          </button>
        </div>
      </form>
    </div>
  );
};

const Row: React.FC<{ k: string; children: React.ReactNode }> = ({ k, children }) => (
  <div className="flex justify-between gap-(--s-3) border-b border-separator pb-(--s-2) text-(length:--text-callout)">
    <dt className="shrink-0 text-label-secondary">{k}</dt>
    <dd className="min-w-0 break-words text-right font-medium">{children}</dd>
  </div>
);

/** /admin/competition-reviews/:id: one competition with its papers; approve or reject it (or block it). Nothing here edits it. */
const AdminCompetitionReviewDetailPage: React.FC = () => {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<AdminCompetitionReviewDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [decision, setDecision] = useState<Decision | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [blockOpen, setBlockOpen] = useState(false);
  const [toast, setToast] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await adminApi.getCompetitionReview(id);
      if (res?.success && res.data) setDetail(res.data);
      else setError(res?.message || "Không tải được giải.");
    } catch (err) {
      setError(errorMessage(err, "Không tải được giải."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  useCompetitionUpdated((e) => {
    if (Number(e.competitionId) !== Number(id)) return;
    if (e.kind === "review" || e.kind === "status" || e.kind === "cancelled") {
      void load();
    }
  });

  const submit = async (note: string) => {
    if (!decision) return;
    setBusy(true);
    setDialogError("");
    try {
      if (decision === "approve") await adminApi.approveCompetition(id, note);
      else await adminApi.rejectCompetition(id, note);
    } catch (err) {
      setDialogError(errorMessage(err));
      setBusy(false);
      // 409: the organizer withdrew it, or another admin already decided: show the truth
      if ((err as { status?: number })?.status === 409) void load();
      return;
    }
    const done = COPY[decision].done;
    setBusy(false);
    setDecision(null);
    await load();
    navigate("/admin/competition-reviews", { state: { notice: done } });
  };

  const block = async (reason: string) => {
    setBusy(true);
    setDialogError("");
    try {
      await adminApi.blockCompetition(id, reason);
    } catch (err) {
      setDialogError(errorMessage(err));
      setBusy(false);
      if ((err as { status?: number })?.status === 409) void load();
      return;
    }
    setBusy(false);
    setBlockOpen(false);
    setToast(MODERATION_COPY.block.done);
    await load();
  };

  if (loading) {
    return (
      <div role="status" className={`${surface} mx-auto mt-(--s-6) flex max-w-6xl items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary`}>
        <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
        Đang tải...
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="mx-auto max-w-6xl space-y-(--s-4) pt-(--s-6)">
        <Link to="/admin/competition-reviews" className="inline-flex items-center gap-1 text-(length:--text-callout) text-accent hover:underline">
          <ChevronLeft size={16} aria-hidden="true" /> Duyệt giải đấu
        </Link>
        <div role="alert" className="flex flex-wrap items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          <span className="min-w-0 flex-1">{error || "Không tìm thấy giải."}</span>
          <button type="button" onClick={() => void load()} className={secondaryBtn}>
            <RefreshCw size={14} aria-hidden="true" /> Thử lại
          </button>
        </div>
      </div>
    );
  }

  const { competition: c, organizer, review } = detail;
  const organizerName = organizer?.fullName || organizer?.name || "—";
  const spectators = c.allowSpectators ?? c.audienceEnabled;
  // A competition that is over or already down cannot be blocked
  const canBlock = !["Cancelled", "Completed"].includes(String(c.status));

  return (
    <div className="mx-auto max-w-6xl space-y-(--s-5) pb-(--s-8)">
      <section className="space-y-(--s-2) pt-(--s-4)">
        <Link to="/admin/competition-reviews" className="inline-flex min-h-9 items-center gap-1 text-(length:--text-callout) text-accent hover:underline">
          <ChevronLeft size={16} aria-hidden="true" /> Duyệt giải đấu
        </Link>
        <AdminCoverPanel
          competitionId={c.competitionId}
          title={c.title}
          imageUrl={c.imageUrl}
          onRemoved={() => {
            setDetail((d) => (d ? { ...d, competition: { ...d.competition, imageUrl: null } } : d));
            setToast("Đã gỡ ảnh bìa");
          }}
        />
        <div className="flex flex-wrap items-center gap-(--s-2)">
          <span className={`${badge} bg-canvas-secondary text-label-secondary`}>{typeLabel(c.competitionType)}</span>
          <span
            data-testid="competition-status"
            className={`${badge} ${String(c.status) === "Cancelled" ? "bg-ap-danger/10 text-ap-danger" : "bg-canvas-secondary text-label-secondary"}`}
          >
            {statusLabel(c.status)}
          </span>
        </div>
        <h1 className="text-(length:--text-title) font-bold leading-(--leading-tight) tracking-(--tracking-display)">{c.title}</h1>
        <p className="text-(length:--text-callout) text-label-secondary">Quản trị viên chỉ xem thông tin giải. Giải do ban tổ chức chỉnh sửa.</p>
      </section>

      {error && (
        <div role="alert" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          {error}
        </div>
      )}

      <div className="grid gap-(--s-5) lg:grid-cols-2">
        <div className="space-y-(--s-5)">
          <section className={`${surface} space-y-(--s-4) p-(--s-5)`} aria-labelledby="rv-comp">
            <h2 id="rv-comp" className="text-(length:--text-headline) font-semibold">
              Thông tin giải
            </h2>
            {c.description && <p className="whitespace-pre-line text-(length:--text-callout) leading-(--leading-body) text-label-secondary">{c.description}</p>}
            <dl className="space-y-(--s-2)">
              <Row k="Loại">{typeLabel(c.competitionType)}</Row>
              <Row k="Thể thức">{c.formatName || "—"}</Row>
              <Row k="Số người tối đa">{c.maxParticipants ?? "Không giới hạn"}</Row>
              <Row k="Mở đăng ký">{formatLocalDateTime(c.registrationStart) || "—"}</Row>
              <Row k="Hạn đăng ký">{formatLocalDateTime(c.registrationEnd) || "—"}</Row>
              <Row k="Bắt đầu">{formatLocalDateTime(c.startDate) || "—"}</Row>
              <Row k="Kết thúc">{formatLocalDateTime(c.endDate) || "—"}</Row>
              <Row k="Công khai">{c.isPublic ? "Có" : "Không"}</Row>
              {spectators !== undefined && <Row k="Khán giả">{spectators ? "Cho phép" : "Không"}</Row>}
              <Row k="Xử thua nếu vắng sau">{c.forfeitAfterMinutes ?? 10} phút</Row>
            </dl>
          </section>

          <section className={`${surface} space-y-(--s-3) p-(--s-5)`} aria-labelledby="rv-org">
            <h2 id="rv-org" className="text-(length:--text-headline) font-semibold">
              Ban tổ chức
            </h2>
            <dl className="space-y-(--s-2)">
              <Row k="Tên">{organizerName}</Row>
              <Row k="Email">{organizer?.email || "—"}</Row>
              <Row k="Điện thoại">{organizer?.phoneNumber || "—"}</Row>
            </dl>
          </section>
        </div>

        <div className="space-y-(--s-5)">
          <ReviewStatusCard review={review} />
          {review.requestNote && review.approvalStatus !== "Pending" && (
            <section className={`${surface} space-y-(--s-1) p-(--s-5)`}>
              <h2 className="text-(length:--text-callout) font-semibold">Lời nhắn của ban tổ chức</h2>
              <p className="whitespace-pre-line text-(length:--text-callout) text-label-secondary">{review.requestNote}</p>
            </section>
          )}
          <section className={`${surface} space-y-(--s-3) p-(--s-5)`} aria-labelledby="rv-docs">
            <h2 id="rv-docs" className="text-(length:--text-headline) font-semibold">
              Giấy tờ ({review.documents.length})
            </h2>
            <ReviewDocumentList competitionId={c.competitionId} documents={review.documents} allowPreview />
          </section>
        </div>
      </div>

      {(review.approvalStatus === "Pending" || canBlock) && (
        <div
          data-testid="review-actions"
          className="sticky bottom-(--s-4) z-20 flex flex-wrap items-center justify-end gap-(--s-3) rounded-ap-xl bg-elevated/90 p-(--s-4) shadow-ap-lg ring-1 ring-separator backdrop-blur-xl"
        >
          {canBlock && (
            <button type="button" onClick={() => { setDialogError(""); setBlockOpen(true); }} className={review.approvalStatus === "Pending" ? secondaryBtn : dangerBtn}>
              Khóa giải
            </button>
          )}
          {review.approvalStatus === "Pending" && (
            <>
              <button type="button" onClick={() => { setDialogError(""); setDecision("reject"); }} className={dangerBtn}>
                Từ chối
              </button>
              <button type="button" onClick={() => { setDialogError(""); setDecision("approve"); }} className={primaryBtn}>
                Duyệt
              </button>
            </>
          )}
        </div>
      )}

      {blockOpen && (
        <ModerationDialog action="block" busy={busy} error={dialogError} onSubmit={(r) => void block(r)} onCancel={() => setBlockOpen(false)} />
      )}

      {toast && <AppToast message={toast} onClose={() => setToast("")} />}

      {decision && <DecisionModal decision={decision} busy={busy} error={dialogError} onSubmit={(n) => void submit(n)} onCancel={() => setDecision(null)} />}
    </div>
  );
};

export default AdminCompetitionReviewDetailPage;
