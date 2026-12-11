import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, CalendarDays, CheckCircle2, Mail } from "lucide-react";
import AppleAuthShell from "../../../components/auth/AppleAuthShell";
import PasswordInput from "../../../components/auth/PasswordInput";
import { judgeAccountApi } from "../../../api/organizerApi";
import type { JudgeSetupCompetition, JudgeSetupInfo } from "../../../types";
import { formatDate } from "../../../utils/formatDate";

export const MIN_PASSWORD_LENGTH = 8;

const LINK_INVALID = "Link đặt mật khẩu không hợp lệ.";

const STATUS_TEXT: Record<string, string> = {
  OpenRegistration: "Đang mở đăng ký",
  Ongoing: "Đang diễn ra",
  Completed: "Đã kết thúc",
};
const STATUS_BADGE: Record<string, string> = {
  OpenRegistration: "bg-accent-soft text-accent",
  Ongoing: "bg-ap-success/15 text-label",
};

/** "dd/MM/yyyy – dd/MM/yyyy", or only the start when there is no end. */
export const competitionDateRange = (c: Pick<JudgeSetupCompetition, "startDate" | "endDate">): string => {
  const start = formatDate(c.startDate);
  const end = formatDate(c.endDate);
  if (!start) return end;
  return end ? `${start} – ${end}` : start;
};

/** "Các giải bạn được mời chấm": an inset grouped list, read-only (the judge is not signed in yet). */
const InvitedCompetitions: React.FC<{ items: JudgeSetupCompetition[] }> = ({ items }) => (
  <section aria-labelledby="judge-setup-competitions" className="space-y-(--s-2)">
    <h2 id="judge-setup-competitions" className="px-(--s-1) text-(length:--text-caption) font-medium uppercase tracking-wide text-label-secondary">
      Các giải bạn được mời chấm
    </h2>
    <ul data-testid="judge-setup-competitions" className="divide-y divide-separator overflow-hidden rounded-ap-lg bg-canvas-secondary">
      {items.map((c) => {
        const range = competitionDateRange(c);
        return (
          <li key={c.competitionId} className="flex items-start gap-(--s-3) px-(--s-4) py-(--s-3)">
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="break-words text-(length:--text-callout) font-semibold leading-(--leading-snug) text-label">{c.title}</p>
              {c.organizerName && <p className="truncate text-(length:--text-caption) text-label-secondary">Tổ chức bởi {c.organizerName}</p>}
              {range && (
                <p className="flex items-center gap-1 text-(length:--text-caption) tabular-nums text-label-secondary">
                  <CalendarDays size={12} className="shrink-0" aria-hidden="true" />
                  {range}
                </p>
              )}
            </div>
            <span
              className={`shrink-0 rounded-ap-pill px-(--s-2) py-0.5 text-(length:--text-caption) font-medium ${
                STATUS_BADGE[c.status] ?? "bg-elevated text-label-secondary"
              }`}
            >
              {STATUS_TEXT[c.status] ?? c.status}
            </span>
          </li>
        );
      })}
    </ul>
  </section>
);

const messageOf = (err: unknown, fallback: string) => {
  const m = (err as { message?: unknown } | null)?.message;
  return typeof m === "string" && m.trim() ? m : fallback;
};

/**
 * /judge-setup?token=… (public): a judge account created by an invitation sets its password, then signs in.
 * GET checks the token (expired or already used → the message and what to do); POST sets the password.
 */
const JudgeSetup: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";

  const [info, setInfo] = useState<JudgeSetupInfo | null>(null);
  const [loadError, setLoadError] = useState(token ? "" : LINK_INVALID);
  const [loading, setLoading] = useState(Boolean(token));
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  // The short pause before going to sign-in: cleared if the page goes away first
  const redirectTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (redirectTimer.current != null) window.clearTimeout(redirectTimer.current);
    },
    []
  );

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    judgeAccountApi
      .getSetup(token)
      .then((res) => {
        if (cancelled) return;
        if (res?.success && res.data) setInfo(res.data);
        else setLoadError(res?.message || LINK_INVALID);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(messageOf(err, LINK_INVALID));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || done || !info) return;
    setError("");
    if (password.length < MIN_PASSWORD_LENGTH) return setError(`Mật khẩu cần tối thiểu ${MIN_PASSWORD_LENGTH} ký tự.`);
    if (password !== confirm) return setError("Mật khẩu nhập lại không khớp.");
    setSaving(true);
    try {
      const res = await judgeAccountApi.completeSetup({ token, newPassword: password });
      if (!res?.success) {
        setError(res?.message || "Không đặt được mật khẩu.");
        return;
      }
      setDone(true);
      redirectTimer.current = window.setTimeout(
        () => navigate("/login", { replace: true, state: { email: info.email, message: "Đã đặt mật khẩu. Hãy đăng nhập để bắt đầu chấm." } }),
        600
      );
    } catch (err) {
      setError(messageOf(err, "Không đặt được mật khẩu."));
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || done;

  return (
    <AppleAuthShell
      variant="recovery"
      title={info ? `Xin chào ${info.fullName}` : "Tài khoản giám khảo"}
      subtitle={info ? "Đặt mật khẩu để bắt đầu chấm các trận được phân công." : undefined}
      footer={
        <>
          Đã có mật khẩu?{" "}
          <Link to="/login" className="font-medium text-accent hover:underline focus-visible:outline-none focus-visible:underline">
            Đăng nhập
          </Link>
        </>
      }
    >
      {loading ? (
        <div role="status" className="flex items-center justify-center gap-(--s-2) py-(--s-7) text-(length:--text-callout) text-label-secondary">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" aria-hidden="true" />
          Đang kiểm tra link...
        </div>
      ) : loadError ? (
        <div data-testid="judge-setup-error" className="space-y-(--s-4)">
          <div role="alert" className="flex items-start gap-(--s-3) rounded-ap-md bg-ap-danger/10 p-(--s-4) text-(length:--text-callout) leading-(--leading-snug) text-label">
            <AlertCircle size={18} className="mt-0.5 shrink-0 text-ap-danger" aria-hidden="true" />
            <span className="break-words">{loadError}</span>
          </div>
          <p className="text-(length:--text-callout) leading-(--leading-body) text-label-secondary">
            Link có thể đã hết hạn hoặc đã được dùng. Hãy nhờ ban tổ chức giải gửi lại lời mời giám khảo để nhận link mới qua email.
          </p>
          <Link
            to="/login"
            className="flex h-12 w-full items-center justify-center rounded-ap-pill bg-canvas-secondary px-(--s-5) text-(length:--text-body) font-medium text-label transition-colors duration-(--t-fast) hover:bg-accent-soft hover:text-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
          >
            Về trang đăng nhập
          </Link>
        </div>
      ) : info ? (
        <form onSubmit={submit} className="flex flex-col gap-(--s-4)" noValidate>
          <p data-testid="judge-setup-email" className="flex items-center gap-(--s-2) rounded-ap-md bg-canvas-secondary px-(--s-4) py-(--s-3) text-(length:--text-callout) text-label">
            <Mail size={16} className="shrink-0 text-label-secondary" aria-hidden="true" />
            <span className="truncate">{info.email}</span>
          </p>

          {Array.isArray(info.competitions) && info.competitions.length > 0 && <InvitedCompetitions items={info.competitions} />}

          <PasswordInput
            appearance="apple"
            id="judge-setup-password"
            name="newPassword"
            label="Mật khẩu mới"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (error) setError("");
            }}
            autoComplete="new-password"
            required
            disabled={busy}
            helperText={`Tối thiểu ${MIN_PASSWORD_LENGTH} ký tự.`}
          />
          <PasswordInput
            appearance="apple"
            id="judge-setup-confirm"
            name="confirmPassword"
            label="Nhập lại mật khẩu"
            value={confirm}
            onChange={(e) => {
              setConfirm(e.target.value);
              if (error) setError("");
            }}
            autoComplete="new-password"
            required
            disabled={busy}
          />

          {error && (
            <div role="alert" aria-live="assertive" className="flex items-start gap-(--s-3) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout) leading-(--leading-snug) text-label">
              <AlertCircle size={18} className="mt-0.5 shrink-0 text-ap-danger" aria-hidden="true" />
              <span className="break-words">{error}</span>
            </div>
          )}
          {done && (
            <div role="status" className="flex items-center gap-(--s-3) rounded-ap-md bg-accent-soft p-(--s-3) text-(length:--text-callout) text-label">
              <CheckCircle2 size={18} className="shrink-0 text-accent" aria-hidden="true" />
              Đã đặt mật khẩu. Đang chuyển đến trang đăng nhập...
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex h-12 w-full cursor-pointer items-center justify-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-5) text-(length:--text-body) font-medium text-accent-contrast transition-[background-color,transform] duration-(--t-fast) ease-ap hover:bg-accent-hover active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" aria-hidden="true" />}
            Đặt mật khẩu
          </button>
        </form>
      ) : null}
    </AppleAuthShell>
  );
};

export default JudgeSetup;
