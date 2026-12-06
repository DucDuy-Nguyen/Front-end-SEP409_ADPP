import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, UserPlus, X } from "lucide-react";
import competitionApi from "../../../../api/competitionApi";
import organizerApi from "../../../../api/organizerApi";
import { useCompetitionUpdated } from "../../../../hooks/useCompetitionStarted";
import { useNotificationCreated } from "../../../../hooks/useNotificationCreated";
import { CompetitionDetail, CompetitionRegistration } from "../../../../types";
import { formatDateTime } from "../../../../utils/formatDate";
import TeamsTab from "./TeamsTab";
import CandidatePicker, { candidateBody, type CandidateTarget } from "../../shared/CandidatePicker";
import { UserCodeTag } from "../../../../components/common/UserCode";
import DialogError from "../../shared/DialogError";
import { dangerBtn, errorMessage, fieldClass, primaryBtn, secondaryBtn, statusLabel, surface } from "../../shared/organizerUi";

const FILTERS = ["Pending", "Approved", "Rejected", "Cancelled"] as const;
type Filter = (typeof FILTERS)[number];

interface Props {
  competition: CompetitionDetail;
  /** TEAM: a team was approved or turned down (the page refreshes its "chờ duyệt" count). */
  onPendingChanged?: () => void;
}

/** Ask for a reason, for reject and remove. */
interface ReasonDialog {
  kind: "reject" | "remove";
  registration: CompetitionRegistration;
}

const RegistrationsTab: React.FC<Props> = ({ competition, onPendingChanged }) => {
  const id = competition.competitionId;
  const isTeam = competition.competitionType === "TEAM";
  const [filter, setFilter] = useState<Filter>("Pending");
  const [rows, setRows] = useState<CompetitionRegistration[]>([]);
  const [hasBracket, setHasBracket] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dialog, setDialogState] = useState<ReasonDialog | null>(null);
  // Errors of the open reason dialog, shown inside it
  const [dialogError, setDialogError] = useState("");
  const [addError, setAddError] = useState("");
  const setDialog = (next: ReasonDialog | null) => {
    setDialogState(next);
    setDialogError("");
  };
  const [reason, setReason] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [note, setNote] = useState("");
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    // A TEAM competition: TeamsTab loads the teams itself
    if (isTeam) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await competitionApi.getRegistrations(id, filter);
      setRows(res?.success && Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(errorMessage(err, "Không tải được danh sách."));
    } finally {
      setLoading(false);
    }
  }, [id, filter, isTeam]);

  useEffect(() => {
    void load();
  }, [load]);

  useCompetitionUpdated((e) => {
    if (isTeam || Number(e.competitionId) !== id) return;
    if (e.kind === "slots") {
      void load();
      onPendingChanged?.();
    } else if (e.kind === "bracket") {
      competitionApi
        .getBracket(id)
        .then((res) => setHasBracket(Boolean(res?.success && res.data && !res.data.isPreview && res.data.rounds.length > 0)))
        .catch(() => setHasBracket(false));
    }
  });

  useNotificationCreated((n) => {
    if (isTeam) return;
    const notifCompId = Number((n.data as { competitionId?: unknown } | null)?.competitionId);
    if (notifCompId !== id) return;
    if (n.type === "COMPETITION_REGISTRATION_RECEIVED" || n.type === "COMPETITION_REGISTRATION_WITHDRAWN") {
      void load();
      onPendingChanged?.();
    }
  });

  // "Add participant" is only for individual competitions without a bracket yet.
  useEffect(() => {
    if (isTeam) return;
    competitionApi
      .getBracket(id)
      // A preview has rounds too: only a real (drawn) bracket counts
      .then((res) => setHasBracket(Boolean(res?.success && res.data && !res.data.isPreview && res.data.rounds.length > 0)))
      .catch(() => setHasBracket(false));
  }, [id, isTeam]);

  const approve = async (r: CompetitionRegistration) => {
    setBusyId(r.registrationId);
    setError("");
    setNotice("");
    try {
      await competitionApi.approveRegistration(id, r.registrationId);
      setNotice(`Đã duyệt ${r.userName}.`);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const submitReason = async () => {
    if (!dialog || !reason.trim()) return;
    const r = dialog.registration;
    setBusyId(r.registrationId);
    setDialogError("");
    setNotice("");
    try {
      if (dialog.kind === "reject") await competitionApi.rejectRegistration(id, r.registrationId, reason.trim());
      else await competitionApi.updateRegistrationStatus(id, r.registrationId, reason.trim());
      setNotice(dialog.kind === "reject" ? `Đã từ chối ${r.userName}.` : `Đã loại ${r.userName}.`);
      setDialog(null);
      setReason("");
      await load();
    } catch (err) {
      // Keep the dialog open so the reason is not lost
      setDialogError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const addParticipant = async (target: CandidateTarget) => {
    setAdding(true);
    setAddError("");
    setNotice("");
    try {
      const body = candidateBody(target);
      await organizerApi.addParticipant(id, { ...body, note: note.trim() || undefined });
      setNotice(`Đã thêm ${target.label}.`);
      setNote("");
      setAddOpen(false);
      await load();
    } catch (err) {
      setAddError(errorMessage(err));
    } finally {
      setAdding(false);
    }
  };

  const alerts = (
    <>
      {error && (
        <div role="alert" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          {error}
        </div>
      )}
      {notice && (
        <div role="status" data-toast="success" className="flex items-center gap-(--s-2) rounded-ap-md bg-accent-soft p-(--s-3) text-(length:--text-callout)">
          <CheckCircle2 size={16} className="shrink-0 text-accent" aria-hidden="true" />
          {notice}
        </div>
      )}
    </>
  );

  // A TEAM competition is managed in "Quản lý đội" (this tab is hidden for it; an old link still lands somewhere useful)
  if (isTeam) return <TeamsTab competitionId={id} isOwner onChanged={onPendingChanged} />;

  return (
    <div className="space-y-(--s-4)">
      <div className="flex flex-wrap items-center justify-between gap-(--s-3)">
        <div role="group" aria-label="Lọc trạng thái" className="inline-flex flex-wrap gap-1 rounded-ap-pill bg-canvas-secondary p-1">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={`min-h-10 cursor-pointer rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                filter === f ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
              }`}
            >
              {f === "Cancelled" ? "Đã hủy" : statusLabel(f)}
            </button>
          ))}
        </div>
        {!hasBracket && (
          <button
            type="button"
            onClick={() => {
              setAddOpen((v) => !v);
              setAddError("");
            }}
            aria-expanded={addOpen}
            className={secondaryBtn}
          >
            <UserPlus size={16} aria-hidden="true" />
            Thêm người tham gia
          </button>
        )}
      </div>

      {alerts}

      {addOpen && !hasBracket && (
        <div className={`${surface} space-y-(--s-4) p-(--s-5)`}>
          <div className="space-y-(--s-2)">
            <label htmlFor="participant-note" className="text-(length:--text-callout) text-label-secondary">
              Ghi chú (không bắt buộc)
            </label>
            <input id="participant-note" value={note} onChange={(e) => setNote(e.target.value)} className={fieldClass} maxLength={300} />
          </div>
          <CandidatePicker
            competitionId={id}
            purpose="participant"
            busy={adding}
            submitLabel="Thêm"
            error={addError}
            onPick={(t) => void addParticipant(t)}
          />
        </div>
      )}

      <div className={`${surface} overflow-hidden`}>
        {loading ? (
          <p className="p-(--s-6) text-center text-label-secondary">Đang tải...</p>
        ) : rows.length === 0 ? (
          <p className="p-(--s-6) text-center text-label-secondary">Không có đăng ký nào.</p>
        ) : (
          <ul className="divide-y divide-separator">
            {rows.map((r) => {
              const busy = busyId === r.registrationId;
              const status = String(r.status);
              return (
                <li key={r.registrationId} className="flex flex-col gap-(--s-3) px-(--s-5) py-(--s-4) sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.userName}</p>
                    <p className="truncate text-(length:--text-caption) text-label-secondary">
                      <UserCodeTag code={r.userCode} />
                      {r.userCode ? " · " : ""}
                      {r.userEmail} · {formatDateTime(r.registeredAt)}
                      {r.note ? ` · ${r.note}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-(--s-2)">
                    {status === "Pending" && (
                      <>
                        <button type="button" disabled={busy} onClick={() => void approve(r)} className={primaryBtn}>
                          {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                          Duyệt
                        </button>
                        <button type="button" disabled={busy} onClick={() => setDialog({ kind: "reject", registration: r })} className={secondaryBtn}>
                          Từ chối
                        </button>
                      </>
                    )}
                    {status === "Approved" && (
                      <button type="button" disabled={busy} onClick={() => setDialog({ kind: "remove", registration: r })} className={dangerBtn}>
                        Loại
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {dialog && (
        <div role="dialog" aria-modal="true" aria-labelledby="reason-title" className="fixed inset-0 z-50 flex items-end justify-center bg-(--scrim) p-4 backdrop-blur-sm sm:items-center">
          <div className="w-full max-w-md space-y-(--s-4) rounded-ap-xl bg-elevated p-(--s-6) shadow-ap-lg">
            <div className="flex items-start justify-between gap-(--s-3)">
              <h2 id="reason-title" className="text-(length:--text-headline) font-semibold">
                {dialog.kind === "reject" ? "Từ chối" : "Loại"} {dialog.registration.userName}
              </h2>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setDialog(null)}
                disabled={busyId !== null}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-label-secondary hover:bg-canvas-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <label htmlFor="reason-input" className="block text-(length:--text-callout) text-label-secondary">
              Lý do (bắt buộc)
            </label>
            <textarea
              id="reason-input"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full resize-none rounded-ap-md border border-transparent bg-canvas-secondary p-(--s-3) text-(length:--text-callout) outline-none focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/25"
            />
            <DialogError message={dialogError} />
            <div className="flex justify-end gap-(--s-2)">
              <button type="button" onClick={() => setDialog(null)} disabled={busyId !== null} className={secondaryBtn}>
                Hủy
              </button>
              <button
                type="button"
                disabled={!reason.trim() || busyId !== null}
                aria-busy={busyId !== null}
                onClick={() => void submitReason()}
                className={dangerBtn}
              >
                {busyId !== null && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RegistrationsTab;
