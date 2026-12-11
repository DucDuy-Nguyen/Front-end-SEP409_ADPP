import React, { useState } from "react";
import { CheckCircle2, ClipboardPaste, FileSpreadsheet, Keyboard, Loader2, Mail, Plus, Trash2, UserPlus, X } from "lucide-react";
import organizerApi from "../../../../api/organizerApi";
import type { CompetitionJudge, JudgeInviteResult } from "../../../../types";
import { formatDateTime } from "../../../../utils/formatDate";
import { UserCodeTag } from "../../../../components/common/UserCode";
import ConfirmSheet from "../../shared/ConfirmSheet";
import DialogError from "../../shared/DialogError";
import { badge, errorMessage, fieldClass, primaryBtn, secondaryBtn, surface } from "../../shared/organizerUi";
import {
  MAX_INVITE_ROWS,
  OUTCOME_BADGE,
  OUTCOME_TEXT,
  mergeRows,
  newRow,
  parsePastedJudges,
  toInviteBody,
  validateRows,
  type InviteRowDraft,
} from "./judgeInvite";
import JudgeExcelImport from "./JudgeExcelImport";

type InviteMode = "manual" | "excel";
const INVITE_MODES: { id: InviteMode; label: string; icon: typeof Keyboard }[] = [
  { id: "manual", label: "Nhập tay", icon: Keyboard },
  { id: "excel", label: "Nhập từ Excel", icon: FileSpreadsheet },
];

interface Props {
  competitionId: number;
  judges: CompetitionJudge[];
  onChanged: () => Promise<void> | void;
}

const iconBtn =
  "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-label-secondary transition-colors duration-(--t-fast) hover:bg-canvas-secondary hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-40";

/** One result of the invitation: the outcome as a soft badge, a failure as its message in red. */
const InviteResultRow: React.FC<{ r: JudgeInviteResult }> = ({ r }) => (
  <li data-testid={`invite-result-${r.email}`} className="flex flex-wrap items-center justify-between gap-x-(--s-4) gap-y-1 px-(--s-5) py-(--s-3)">
    <div className="min-w-0">
      <p className="truncate font-medium">{r.fullName || r.email}</p>
      {r.fullName && <p className="truncate text-(length:--text-caption) text-label-secondary">{r.email}</p>}
    </div>
    {r.outcome === "Failed" ? (
      <p role="alert" className="text-(length:--text-callout) text-ap-danger">
        {r.message || "Không mời được."}
      </p>
    ) : (
      <span className={`${badge} ${OUTCOME_BADGE[r.outcome]}`}>
        {r.outcome !== "AlreadyJudge" && <CheckCircle2 size={13} aria-hidden="true" />}
        {OUTCOME_TEXT[r.outcome]}
      </span>
    )}
  </li>
);

const JudgesTab: React.FC<Props> = ({ competitionId, judges, onChanged }) => {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [mode, setMode] = useState<InviteMode>("manual");
  const [excelBusy, setExcelBusy] = useState(false);
  const [rows, setRows] = useState<InviteRowDraft[]>(() => [newRow()]);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasteNote, setPasteNote] = useState("");
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [results, setResults] = useState<JudgeInviteResult[] | null>(null);

  const [removingId, setRemovingId] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [toRemove, setToRemove] = useState<CompetitionJudge | null>(null);
  const [removeError, setRemoveError] = useState("");

  const updateRow = (key: number, patch: Partial<InviteRowDraft>) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    setRowErrors((prev) => (prev[key] ? { ...prev, [key]: "" } : prev));
  };
  const addRow = () => setRows((prev) => (prev.length >= MAX_INVITE_ROWS ? prev : [...prev, newRow()]));
  const removeRow = (key: number) => setRows((prev) => (prev.length <= 1 ? [newRow()] : prev.filter((r) => r.key !== key)));

  const applyPaste = () => {
    const pasted = parsePastedJudges(pasteText);
    if (pasted.length === 0) {
      setPasteNote("Không tìm thấy email nào trong nội dung đã dán.");
      return;
    }
    const merged = mergeRows(rows, pasted);
    setRows(merged.rows);
    setPasteText("");
    setPasteOpen(false);
    setPasteNote(merged.skipped > 0 ? `Đã thêm tối đa ${MAX_INVITE_ROWS} dòng, bỏ qua ${merged.skipped} email.` : "");
  };

  const submit = async () => {
    setInviteError("");
    setNotice("");
    const errors = validateRows(rows);
    setRowErrors(errors);
    if (Object.values(errors).some(Boolean)) return;
    const body = toInviteBody(rows);
    if (body.length === 0) {
      setInviteError("Nhập ít nhất một email.");
      return;
    }
    setInviting(true);
    try {
      const res = await organizerApi.inviteJudges(competitionId, { judges: body, frontendOrigin: window.location.origin });
      if (!res?.success) {
        setInviteError(res?.message || "Không gửi được lời mời.");
        return;
      }
      const list = Array.isArray(res.data?.results) ? res.data.results : [];
      setResults(list);
      // Failed rows stay in the form to be fixed; the others are done
      const failed = new Set(list.filter((r) => r.outcome === "Failed").map((r) => String(r.email ?? "").trim().toLowerCase()));
      const remaining = rows.filter((r) => failed.has(r.email.trim().toLowerCase()));
      setRows(remaining.length > 0 ? remaining : [newRow()]);
      if (remaining.length === 0) setInviteOpen(false);
    } catch (err) {
      setInviteError(errorMessage(err, "Không gửi được lời mời."));
      return;
    } finally {
      setInviting(false);
    }
    // The invitation went through: a failed reload must not read as a failed invitation
    try {
      await onChanged();
    } catch {
      /* the list reloads on the next change */
    }
  };

  const remove = async () => {
    const j = toRemove;
    if (!j) return;
    setRemovingId(j.userId);
    setRemoveError("");
    setNotice("");
    try {
      await organizerApi.removeJudge(competitionId, j.userId);
      setNotice(`Đã xóa ${j.fullName}. Các trận chưa chấm của người này cần được phân công lại.`);
      setToRemove(null);
      await onChanged();
    } catch (err) {
      setRemoveError(errorMessage(err)); // stays in the open sheet
    } finally {
      setRemovingId(null);
    }
  };

  const filledCount = rows.filter((r) => r.email.trim()).length;

  return (
    <div className="space-y-(--s-5)">
      <div className="flex flex-wrap items-end justify-between gap-(--s-4)">
        <div className="min-w-0 space-y-1">
          <h2 className="text-(length:--text-headline) font-semibold">Giám khảo</h2>
          <p className="max-w-xl text-(length:--text-callout) text-label-secondary">
            Mời bằng email. Email chưa có tài khoản sẽ nhận link đặt mật khẩu.
          </p>
        </div>
        {!inviteOpen && (
          <button
            type="button"
            onClick={() => {
              setInviteOpen(true);
              setInviteError("");
            }}
            className={primaryBtn}
          >
            <UserPlus size={16} aria-hidden="true" />
            Mời giám khảo
          </button>
        )}
      </div>

      {notice && (
        <div role="status" data-toast="success" className="flex items-center gap-(--s-2) rounded-ap-md bg-accent-soft p-(--s-3) text-(length:--text-callout)">
          <CheckCircle2 size={16} className="shrink-0 text-accent" aria-hidden="true" />
          {notice}
        </div>
      )}

      {inviteOpen && (
        <section aria-labelledby="invite-title" className={`${surface} space-y-(--s-5) p-(--s-6)`} data-testid="invite-judges-form">
          <div className="flex items-start justify-between gap-(--s-3)">
            <div className="space-y-1">
              <h3 id="invite-title" className="text-(length:--text-headline) font-semibold">
                Mời giám khảo
              </h3>
              <p className="text-(length:--text-callout) text-label-secondary">Họ tên chỉ cần cho email chưa có tài khoản.</p>
            </div>
            <button type="button" aria-label="Đóng form mời" onClick={() => setInviteOpen(false)} disabled={inviting || excelBusy} className={iconBtn}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <div role="tablist" aria-label="Cách mời" className="inline-flex rounded-ap-pill bg-canvas-secondary p-1">
            {INVITE_MODES.map((m) => {
              const selected = mode === m.id;
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  id={`invite-mode-${m.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`invite-panel-${m.id}`}
                  onClick={() => setMode(m.id)}
                  disabled={inviting || excelBusy}
                  className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:cursor-not-allowed ${
                    selected ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
                  }`}
                >
                  <Icon size={15} aria-hidden="true" />
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Kept mounted: switching to "Nhập tay" and back keeps the chosen file and the import results */}
          <div id="invite-panel-excel" role="tabpanel" aria-labelledby="invite-mode-excel" hidden={mode !== "excel"}>
            <JudgeExcelImport competitionId={competitionId} onChanged={onChanged} onBusyChange={setExcelBusy} />
          </div>
          {mode === "manual" && (
          <div id="invite-panel-manual" role="tabpanel" aria-labelledby="invite-mode-manual" className="space-y-(--s-5)">

          <div className="space-y-(--s-3)">
            <div className="hidden grid-cols-[1fr_1fr_2.75rem] gap-(--s-3) px-1 text-(length:--text-caption) font-medium text-label-secondary sm:grid" aria-hidden="true">
              <span>Họ tên</span>
              <span>Email</span>
              <span />
            </div>
            <ul className="space-y-(--s-3)">
              {rows.map((r, i) => {
                const err = rowErrors[r.key];
                return (
                  <li key={r.key} className="space-y-1">
                    <div className="grid grid-cols-[1fr_2.75rem] gap-(--s-2) sm:grid-cols-[1fr_1fr_2.75rem] sm:gap-(--s-3)">
                      <label className="sr-only" htmlFor={`invite-name-${r.key}`}>
                        Họ tên dòng {i + 1}
                      </label>
                      <input
                        id={`invite-name-${r.key}`}
                        value={r.fullName}
                        onChange={(e) => updateRow(r.key, { fullName: e.target.value })}
                        placeholder="Nguyễn Văn A"
                        autoComplete="off"
                        disabled={inviting}
                        className={`${fieldClass} col-span-2 sm:col-span-1`}
                      />
                      <label className="sr-only" htmlFor={`invite-email-${r.key}`}>
                        Email dòng {i + 1}
                      </label>
                      <input
                        id={`invite-email-${r.key}`}
                        type="email"
                        inputMode="email"
                        value={r.email}
                        onChange={(e) => updateRow(r.key, { email: e.target.value })}
                        placeholder="giamkhao@example.com"
                        autoComplete="off"
                        disabled={inviting}
                        aria-invalid={err ? true : undefined}
                        aria-describedby={err ? `invite-error-${r.key}` : undefined}
                        className={`${fieldClass} ${err ? "ring-2 ring-ap-danger/40" : ""}`}
                      />
                      <button
                        type="button"
                        onClick={() => removeRow(r.key)}
                        disabled={inviting || (rows.length === 1 && !r.email && !r.fullName)}
                        aria-label={`Xóa dòng ${i + 1}`}
                        className={iconBtn}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                    {err && (
                      <p id={`invite-error-${r.key}`} className="px-1 text-(length:--text-caption) text-ap-danger">
                        {err}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-(--s-2)">
            <button type="button" onClick={addRow} disabled={inviting || rows.length >= MAX_INVITE_ROWS} className={secondaryBtn}>
              <Plus size={16} aria-hidden="true" />
              Thêm dòng
            </button>
            <button
              type="button"
              onClick={() => {
                setPasteOpen((v) => !v);
                setPasteNote("");
              }}
              aria-expanded={pasteOpen}
              disabled={inviting}
              className={secondaryBtn}
            >
              <ClipboardPaste size={16} aria-hidden="true" />
              Dán nhiều email
            </button>
            <span className="ml-auto text-(length:--text-caption) tabular-nums text-label-secondary">
              {rows.length}/{MAX_INVITE_ROWS} dòng
            </span>
          </div>

          {pasteOpen && (
            <div className="space-y-(--s-3) rounded-ap-lg bg-canvas-secondary p-(--s-4)">
              <label htmlFor="invite-paste" className="text-(length:--text-callout) font-medium">
                Dán danh sách
              </label>
              <textarea
                id="invite-paste"
                rows={5}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={"Mỗi dòng một người, ví dụ:\nNguyễn Văn A, a@example.com\nb@example.com"}
                className="w-full resize-y rounded-ap-md border border-transparent bg-elevated p-(--s-3) text-(length:--text-callout) text-label outline-none placeholder:text-label-tertiary focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/25"
              />
              <div className="flex justify-end gap-(--s-2)">
                <button type="button" onClick={() => setPasteOpen(false)} className={secondaryBtn}>
                  Hủy
                </button>
                <button type="button" onClick={applyPaste} disabled={!pasteText.trim()} className={primaryBtn}>
                  Thêm vào danh sách
                </button>
              </div>
            </div>
          )}
          {pasteNote && (
            <p role="status" className="text-(length:--text-caption) text-label-secondary">
              {pasteNote}
            </p>
          )}

          <DialogError message={inviteError} />

          <div className="flex justify-end gap-(--s-2) border-t border-separator pt-(--s-4)">
            <button type="button" onClick={() => setInviteOpen(false)} disabled={inviting} className={secondaryBtn}>
              Hủy
            </button>
            <button type="button" onClick={() => void submit()} disabled={inviting || filledCount === 0} className={primaryBtn}>
              {inviting ? <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Mail size={16} aria-hidden="true" />}
              {filledCount > 1 ? `Gửi ${filledCount} lời mời` : "Gửi lời mời"}
            </button>
          </div>
          </div>
          )}
        </section>
      )}

      {results && results.length > 0 && (
        <section aria-labelledby="invite-results-title" className={`${surface} overflow-hidden`} data-testid="invite-results">
          <div className="flex items-center justify-between gap-(--s-3) px-(--s-5) pt-(--s-4)">
            <h3 id="invite-results-title" className="text-(length:--text-callout) font-semibold">
              Kết quả mời
            </h3>
            <button type="button" aria-label="Ẩn kết quả mời" onClick={() => setResults(null)} className={iconBtn}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <ul className="divide-y divide-separator">
            {results.map((r, i) => (
              <InviteResultRow key={`${r.email}-${i}`} r={r} />
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Danh sách giám khảo" className={`${surface} overflow-hidden`}>
        {judges.length === 0 ? (
          <p className="p-(--s-6) text-center text-label-secondary">Chưa có giám khảo. Mời giám khảo để chốt kết quả các trận.</p>
        ) : (
          <ul className="divide-y divide-separator">
            {judges.map((j) => (
              <li key={j.userId} className="flex items-center justify-between gap-(--s-3) px-(--s-5) py-(--s-4)">
                <div className="min-w-0">
                  <p className="truncate font-medium">{j.fullName}</p>
                  <p className="truncate text-(length:--text-caption) text-label-secondary">
                    <UserCodeTag code={j.userCode} />
                    {j.userCode ? " · " : ""}
                    {j.email}
                    {j.assignedAt ? ` · thêm lúc ${formatDateTime(j.assignedAt)}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setToRemove(j);
                    setRemoveError("");
                  }}
                  disabled={removingId !== null}
                  aria-label={`Xóa giám khảo ${j.fullName}`}
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ap-danger hover:bg-ap-danger/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ap-danger/30 disabled:opacity-60"
                >
                  {removingId === j.userId ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {toRemove && (
        <ConfirmSheet
          title={`Xóa giám khảo ${toRemove.fullName}?`}
          message="Các trận chưa chấm của người này sẽ trở về trạng thái chưa có giám khảo."
          confirmLabel="Xóa giám khảo"
          destructive
          busy={removingId !== null}
          error={removeError}
          onConfirm={() => void remove()}
          onCancel={() => setToRemove(null)}
        />
      )}
    </div>
  );
};

export default JudgesTab;
