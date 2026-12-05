import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import GoogleLoginButton from "../../../components/auth/GoogleLoginButton";
import AppleAuthShell from "../../../components/auth/AppleAuthShell";
import PasswordInput from "../../../components/auth/PasswordInput";
import PasswordStrength from "../../../components/auth/PasswordStrength";
import PasswordRequirements from "../../../components/auth/PasswordRequirements";
import ConfirmPasswordInput from "../../../components/auth/ConfirmPasswordInput";
import authApi from "../../../api/authApi";
import userApi from "../../../api/userApi";
import { useAuth } from "../../../hooks/useAuth";
import { AccountRegistrationType, OrganizationType, User } from "../../../types";
import { ROLES } from "../../../utils/constants";
import { getDefaultDashboardPath } from "../../../utils/roleRedirect";
import { getAuthErrorMessage } from "../../../utils/authError";
import { CheckCircle2, AlertCircle, RefreshCw, ShieldCheck, ArrowLeft } from "lucide-react";

const ORGANIZATION_TYPES: Array<{ value: OrganizationType; label: string }> = [
  { value: "Individual", label: "Cá nhân" },
  { value: "School", label: "Trường học" },
  { value: "Club", label: "Câu lạc bộ" },
  { value: "Enterprise", label: "Doanh nghiệp" },
  { value: "Other", label: "Khác" },
];

export interface RegisterProps {
  accountType?: AccountRegistrationType;
}

const Register: React.FC<RegisterProps> = ({ accountType = "Debater" }) => {
  const isOrganizer = accountType === "Organizer";
  const navigate = useNavigate();
  const { googleLogin, upgradeToOrganizer, user, setUser } = useAuth();

  const [step, setStep] = useState<"form" | "otp" | "confirm-upgrade" | "complete-profile">("form");
  const [isUpgradeFlow, setIsUpgradeFlow] = useState(false);
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    phoneNumber: "",
    organizationType: "School" as OrganizationType,
    organizationName: "",
    password: "",
    confirmPassword: "",
  });
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    return () => {
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.removeItem("adpp_org_google_flow");
      }
    };
  }, []);

  const handleRoleRedirect = (role?: string) => {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem("adpp_org_google_flow");
    }
    navigate(getDefaultDashboardPath(role));
  };

  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!formData.fullName.trim() || !formData.email.trim() || !formData.password) {
      setError("Vui lòng điền đầy đủ các trường thông tin bắt buộc.");
      return;
    }

    if (isOrganizer) {
      if (!formData.phoneNumber.trim() || formData.phoneNumber.trim().length < 8) {
        setError("Vui lòng nhập số điện thoại hợp lệ.");
        return;
      }
      if (formData.organizationType !== "Individual" && !formData.organizationName.trim()) {
        setError("Vui lòng nhập tên tổ chức hoặc đơn vị.");
        return;
      }
    }

    if (formData.password.length < 8) {
      setError("Mật khẩu phải có ít nhất 8 ký tự.");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }

    if (!acceptedTerms) {
      setError("Vui lòng đồng ý với Điều khoản sử dụng để tiếp tục.");
      return;
    }

    setLoading(true);

    try {
      const payload = {
        fullName: formData.fullName.trim(),
        email: formData.email.trim(),
        password: formData.password,
        accountType,
        ...(isOrganizer
          ? {
              phoneNumber: formData.phoneNumber.trim(),
              organizationType: formData.organizationType,
              organizationName: formData.organizationName.trim() || undefined,
            }
          : {}),
      };

      const res = isOrganizer
        ? await authApi.registerOrganizer(payload)
        : await authApi.register(payload);

      if (res && res.success) {
        setSuccessMsg(res.message || "Mã OTP đã được gửi về email của bạn.");
        setCountdown(60);
        setStep("otp");
      } else {
        setError(res?.message || "Đăng ký thất bại. Vui lòng thử lại.");
      }
    } catch (err: unknown) {
      setError(getAuthErrorMessage(err, "Không thể kết nối đến máy chủ xác thực."));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!otpCode.trim()) {
      setError("Vui lòng nhập mã OTP 6 chữ số.");
      return;
    }

    setLoading(true);

    try {
      const res = await authApi.verifyRegisterOtp({
        email: formData.email.trim(),
        otpCode: otpCode.trim(),
      });

      if (res && res.success) {
        setSuccessMsg("Kích hoạt tài khoản thành công! Đang chuyển đến trang đăng nhập...");
        setTimeout(() => {
          navigate("/login");
        }, 1500);
      } else {
        setError(res?.message || "Mã OTP không chính xác hoặc đã hết hạn.");
      }
    } catch (err: unknown) {
      const errorObj = err as { message?: string };
      setError(errorObj?.message || "Mã OTP không hợp lệ.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setError("");
    setResending(true);
    try {
      const res = await authApi.sendOtp({
        email: formData.email.trim(),
        type: "Registration",
      });
      if (res && res.success) {
        setSuccessMsg("Mã OTP mới đã được gửi lại vào email của bạn.");
        setCountdown(60);
      } else {
        setError(res?.message || "Không thể gửi lại mã OTP.");
      }
    } catch (err: unknown) {
      const errorObj = err as { message?: string };
      setError(errorObj?.message || "Gửi lại OTP thất bại.");
    } finally {
      setResending(false);
    }
  };

  const handleGoogleSuccess = async (idToken: string) => {
    if (loading) return;
    setError("");
    setSuccessMsg("");
    setLoading(true);
    if (isOrganizer && typeof sessionStorage !== "undefined") {
      sessionStorage.setItem("adpp_org_google_flow", "1");
    }
    try {
      const result = await googleLogin(idToken, {
        accountType,
        ...(isOrganizer
          ? {
              phoneNumber: formData.phoneNumber.trim() || undefined,
              organizationType: formData.organizationType,
              organizationName: formData.organizationName.trim() || undefined,
            }
          : {}),
      });
      if (result.success && result.user) {
        const signedInUser = result.user;
        const hasOrganizerRole =
          signedInUser.role === ROLES.ORGANIZER ||
          (signedInUser.roles || []).some((r) => {
            const low = r.toLowerCase();
            return low === "lecturer" || low === "organizer" || low === "educator";
          });

        if (isOrganizer && !hasOrganizerRole && signedInUser.role === ROLES.DEBATER) {
          setFormData((prev) => ({
            ...prev,
            fullName: signedInUser.fullName || prev.fullName,
            email: signedInUser.email || prev.email,
          }));
          setIsUpgradeFlow(true);
          setStep("confirm-upgrade");
          return;
        }

        const missingOrganizerProfile =
          isOrganizer &&
          hasOrganizerRole &&
          (!signedInUser.phoneNumber ||
            !signedInUser.organizationType ||
            (signedInUser.organizationType !== "Individual" && !signedInUser.organizationName));

        if (missingOrganizerProfile) {
          setFormData((prev) => ({
            ...prev,
            fullName: signedInUser.fullName || prev.fullName,
            email: signedInUser.email || prev.email,
            phoneNumber: signedInUser.phoneNumber || prev.phoneNumber,
            organizationType: (signedInUser.organizationType as OrganizationType) || prev.organizationType,
            organizationName: signedInUser.organizationName || prev.organizationName,
          }));
          setIsUpgradeFlow(false);
          setSuccessMsg("Xác thực Google thành công! Vui lòng hoàn thiện thông tin Người tổ chức.");
          setStep("complete-profile");
          return;
        }

        setSuccessMsg("Đăng ký bằng Google thành công! Đang chuyển hướng...");
        setTimeout(() => {
          handleRoleRedirect(hasOrganizerRole && isOrganizer ? ROLES.ORGANIZER : signedInUser.role);
        }, 400);
      } else {
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.removeItem("adpp_org_google_flow");
        }
        setError(getAuthErrorMessage(result, "Xác thực tài khoản Google thất bại."));
      }
    } catch (err: unknown) {
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.removeItem("adpp_org_google_flow");
      }
      setError(getAuthErrorMessage(err, "Lỗi xác thực Google."));
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!formData.fullName.trim()) {
      setError("Vui lòng nhập họ và tên.");
      return;
    }
    if (!formData.phoneNumber.trim() || formData.phoneNumber.trim().length < 8) {
      setError("Vui lòng nhập số điện thoại hợp lệ.");
      return;
    }
    if (formData.organizationType !== "Individual" && !formData.organizationName.trim()) {
      setError("Vui lòng nhập tên tổ chức hoặc đơn vị.");
      return;
    }

    setLoading(true);
    try {
      if (isUpgradeFlow && upgradeToOrganizer) {
        const upRes = await upgradeToOrganizer({
          phoneNumber: formData.phoneNumber.trim(),
          organizationType: formData.organizationType,
          organizationName: formData.organizationName.trim() || undefined,
        });
        if (upRes.success && upRes.user) {
          setSuccessMsg("Đã đăng ký thêm quyền Người tổ chức! Đang chuyển đến Organizer Dashboard...");
          setTimeout(() => {
            handleRoleRedirect(ROLES.ORGANIZER);
          }, 400);
          return;
        }
        setError(upRes.message || "Không thể đăng ký thêm quyền Người tổ chức.");
        return;
      }

      const res = await userApi.updateMyProfile({
        fullName: formData.fullName.trim(),
        phoneNumber: formData.phoneNumber.trim(),
        organizationType: formData.organizationType,
        organizationName: formData.organizationName.trim() || undefined,
      });

      if (res?.success && res.data) {
        const updated: User = {
          ...(user || {
            email: res.data.email,
            fullName: res.data.fullName,
            role: ROLES.ORGANIZER,
          }),
          fullName: res.data.fullName || formData.fullName.trim(),
          phoneNumber: res.data.phoneNumber ?? formData.phoneNumber.trim(),
          organizationType: res.data.organizationType ?? formData.organizationType,
          organizationName: res.data.organizationName ?? (formData.organizationName.trim() || null),
        };
        setUser(updated);
        setSuccessMsg("Hoàn thiện hồ sơ Người tổ chức thành công! Đang chuyển hướng...");
        setTimeout(() => {
          handleRoleRedirect(ROLES.ORGANIZER);
        }, 400);
      } else {
        setError(res?.message || "Không thể cập nhật hồ sơ Người tổ chức.");
      }
    } catch (err: unknown) {
      setError(getAuthErrorMessage(err, "Không thể lưu thông tin hồ sơ."));
    } finally {
      setLoading(false);
    }
  };

  const fieldClass =
    "h-12 w-full rounded-ap-md border border-transparent bg-canvas-secondary px-(--s-4) text-(length:--text-body) text-label placeholder:text-label-tertiary outline-none transition-[box-shadow,border-color] duration-(--t-fast) ease-ap focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/25 disabled:cursor-not-allowed disabled:opacity-60";
  const labelClass = "text-(length:--text-caption) font-medium text-label-secondary";
  const primaryButton =
    "flex h-12 w-full cursor-pointer items-center justify-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-5) text-(length:--text-body) font-medium text-accent-contrast transition-[background-color,transform] duration-(--t-fast) ease-ap hover:bg-accent-hover active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-60";
  const spinner = <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />;

  return (
    <AppleAuthShell
      variant="register"
      title={
        step === "confirm-upgrade"
          ? "Tài khoản đã tồn tại"
          : step === "complete-profile"
          ? "Hoàn thiện hồ sơ Người tổ chức"
          : step === "form"
          ? isOrganizer
            ? "Đăng ký Người tổ chức"
            : "Đăng ký Người tranh biện"
          : "Xác thực Email OTP"
      }
      subtitle={
        step === "confirm-upgrade"
          ? "Tài khoản Google này đã được đăng ký với vai trò Người tranh biện."
          : step === "complete-profile"
          ? "Bổ sung thông tin liên hệ và đơn vị tổ chức để hoàn tất tài khoản"
          : step === "form"
          ? isOrganizer
            ? "Tạo và vận hành giải đấu tranh biện chuyên nghiệp trên ADPP"
            : "Gia nhập nền tảng rèn luyện tranh biện AI chuẩn Quốc tế"
          : `Nhập mã xác thực 6 chữ số vừa được gửi đến email: ${formData.email}`
      }
      footer={
        <div className="flex flex-col gap-1.5">
          <div>
            <Link to="/register" className="font-medium text-label-secondary hover:text-label hover:underline">
              Chọn lại loại tài khoản
            </Link>
            {" · "}
            <Link
              to={isOrganizer ? "/register/debater" : "/register/organizer"}
              className="font-medium text-accent hover:underline"
            >
              {isOrganizer ? "Đăng ký Người tranh biện" : "Đăng ký Người tổ chức"}
            </Link>
          </div>
          <div>
            Đã có tài khoản?{" "}
            <Link to="/login" className="font-medium text-accent hover:underline focus-visible:outline-none focus-visible:underline">
              Đăng nhập ngay
            </Link>
          </div>
        </div>
      }
    >
      {/* Step indicator */}
      <ol aria-label="Các bước đăng ký" className="mb-(--s-5) flex items-center justify-center gap-(--s-3) text-(length:--text-caption)">
        {[
          { id: "form", label: "Thông tin" },
          { id: "otp", label: "Xác thực OTP" },
        ].map((item, index) => {
          const isCurrent = step === item.id;
          const isDone = step === "otp" && item.id === "form";
          return (
            <React.Fragment key={item.id}>
              {index > 0 && <li aria-hidden="true" className="h-px w-8 bg-separator" />}
              <li
                aria-current={isCurrent ? "step" : undefined}
                className={`inline-flex items-center gap-(--s-2) font-medium ${isCurrent ? "text-label" : "text-label-secondary"}`}
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-[12px] ${
                    isCurrent
                      ? "bg-accent text-accent-contrast"
                      : isDone
                      ? "bg-accent-soft text-accent"
                      : "bg-canvas-secondary text-label-tertiary"
                  }`}
                >
                  {isDone ? <CheckCircle2 size={14} aria-hidden="true" /> : index + 1}
                </span>
                <span>{item.label}</span>
              </li>
            </React.Fragment>
          );
        })}
      </ol>

      {/* Alert Messages */}
      {error && (
        <div
          role="alert"
          aria-live="assertive"
          className="mb-(--s-4) flex items-start gap-(--s-3) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout) leading-(--leading-snug) text-label"
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-ap-danger" aria-hidden="true" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {successMsg && (
        <div role="status" data-toast="success" className="mb-(--s-4) flex items-center gap-(--s-3) rounded-ap-md bg-accent-soft p-(--s-3) text-(length:--text-callout) text-label">
          <CheckCircle2 size={18} className="shrink-0 text-accent" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      {step === "form" ? (
        <div>
          <GoogleLoginButton
            onSuccess={handleGoogleSuccess}
            onError={(msg) => setError(getAuthErrorMessage(msg, "Đăng ký bằng Google thất bại."))}
            disabled={loading}
            buttonText="signup_with"
            text="Đăng ký bằng Google"
          />

          <div className="my-(--s-5) flex items-center gap-(--s-3)" role="separator" aria-label="hoặc dùng email">
            <span className="h-px flex-1 bg-separator" />
            <span className="text-(length:--text-caption) text-label-tertiary">hoặc dùng email</span>
            <span className="h-px flex-1 bg-separator" />
          </div>

          <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-(--s-4)">
            {/* Full Name */}
            <div className="flex flex-col gap-(--s-2)">
              <label htmlFor="reg-fullname" className={labelClass}>
                Họ và tên<span className="sr-only"> (bắt buộc)</span>
              </label>
              <input
                id="reg-fullname"
                name="fullName"
                type="text"
                placeholder="Ví dụ: Nguyễn Văn A"
                autoComplete="name"
                value={formData.fullName}
                onChange={handleChange}
                required
                autoFocus
                disabled={loading}
                className={fieldClass}
              />
            </div>

            {/* Email Address */}
            <div className="flex flex-col gap-(--s-2)">
              <label htmlFor="reg-email" className={labelClass}>
                Địa chỉ Email<span className="sr-only"> (bắt buộc)</span>
              </label>
              <input
                id="reg-email"
                name="email"
                type="email"
                placeholder="your.email@example.com"
                autoComplete="email"
                value={formData.email}
                onChange={handleChange}
                required
                disabled={loading}
                className={fieldClass}
              />
            </div>

            {isOrganizer && (
              <>
                <div className="flex flex-col gap-(--s-2)">
                  <label htmlFor="reg-phone" className={labelClass}>
                    Số điện thoại<span className="sr-only"> (bắt buộc)</span>
                  </label>
                  <input
                    id="reg-phone"
                    name="phoneNumber"
                    type="tel"
                    placeholder="Ví dụ: 0912345678"
                    autoComplete="tel"
                    value={formData.phoneNumber}
                    onChange={handleChange}
                    required
                    disabled={loading}
                    className={fieldClass}
                  />
                </div>

                <div className="flex flex-col gap-(--s-2)">
                  <label htmlFor="reg-org-type" className={labelClass}>
                    Loại tổ chức
                  </label>
                  <select
                    id="reg-org-type"
                    name="organizationType"
                    value={formData.organizationType}
                    onChange={handleChange}
                    disabled={loading}
                    className={fieldClass}
                  >
                    {ORGANIZATION_TYPES.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-(--s-2)">
                  <label htmlFor="reg-org-name" className={labelClass}>
                    Tên tổ chức hoặc đơn vị
                    {formData.organizationType === "Individual" ? " (không bắt buộc)" : ""}
                  </label>
                  <input
                    id="reg-org-name"
                    name="organizationName"
                    type="text"
                    placeholder={
                      formData.organizationType === "Individual"
                        ? "Có thể bỏ trống nếu đăng ký cá nhân"
                        : "Ví dụ: CLB Tranh biện Đại học FPT"
                    }
                    value={formData.organizationName}
                    onChange={handleChange}
                    required={formData.organizationType !== "Individual"}
                    disabled={loading}
                    className={fieldClass}
                  />
                </div>
              </>
            )}

            {/* Password Field */}
            <div>
              <PasswordInput
                appearance="apple"
                id="reg-password"
                name="password"
                label="Mật khẩu"
                value={formData.password}
                onChange={handleChange}
                placeholder="••••••••••••"
                autoComplete="new-password"
                required
                disabled={loading}
              />
              <PasswordStrength appearance="apple" password={formData.password} />
              <PasswordRequirements appearance="apple" password={formData.password} />
            </div>

            {/* Confirm Password Field */}
            <ConfirmPasswordInput
              appearance="apple"
              id="reg-confirm-password"
              name="confirmPassword"
              label="Xác nhận mật khẩu"
              value={formData.confirmPassword}
              originalPassword={formData.password}
              onChange={handleChange}
              autoComplete="new-password"
              required
              disabled={loading}
            />

            <label className="flex cursor-pointer items-start gap-2.5 text-(length:--text-caption) text-label-secondary">
              <input
                id="reg-terms"
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                disabled={loading}
                className="mt-0.5 h-4 w-4 rounded border-separator accent-accent"
              />
              <span>
                Tôi đồng ý với Điều khoản sử dụng (
                <Link
                  to={isOrganizer ? "/terms/organizer" : "/terms/participant"}
                  state={{ from: isOrganizer ? "/register/organizer" : "/register/debater" }}
                  className="font-medium text-accent hover:underline"
                >
                  {isOrganizer ? "Quy định dành cho Ban tổ chức" : "Quy định dành cho thí sinh"}
                </Link>
                ) và Chính sách bảo mật của ADPP.
              </span>
            </label>

            <button type="submit" disabled={loading} className={primaryButton}>
              {loading ? (
                <>
                  {spinner}
                  <span>Đang khởi tạo tài khoản...</span>
                </>
              ) : (
                <span>Tiếp tục & nhận mã OTP</span>
              )}
            </button>
          </form>
        </div>
      ) : step === "confirm-upgrade" ? (
        <div className="flex flex-col gap-(--s-4)" data-testid="confirm-upgrade-organizer">
          <div className="rounded-ap-md border border-indigo-200 bg-indigo-50/70 p-4 text-(length:--text-callout) text-label dark:border-indigo-800 dark:bg-indigo-950/40">
            Tài khoản Google này đã được đăng ký với vai trò Người tranh biện. Bạn có muốn đăng ký thêm quyền Người tổ chức không?
          </div>
          <p className="text-(length:--text-caption) text-label-secondary">
            Email: <strong>{formData.email || user?.email}</strong>. Quyền Người tranh biện, lượt AI và lịch sử cũ sẽ được giữ nguyên.
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={() => setStep("complete-profile")}
            className={primaryButton}
          >
            Đăng ký quyền Người tổ chức
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => handleRoleRedirect(ROLES.DEBATER)}
            className="flex h-12 w-full cursor-pointer items-center justify-center rounded-ap-pill border border-separator bg-canvas-secondary px-(--s-5) text-(length:--text-body) font-medium text-label transition-colors hover:bg-accent-soft"
          >
            Tiếp tục với tài khoản Người tranh biện
          </button>
        </div>
      ) : step === "complete-profile" ? (
        <form onSubmit={handleCompleteProfileSubmit} className="flex flex-col gap-(--s-4)">
          <div className="flex flex-col gap-(--s-2)">
            <label htmlFor="complete-fullname" className={labelClass}>
              Họ và tên
            </label>
            <input
              id="complete-fullname"
              name="fullName"
              type="text"
              placeholder="Ví dụ: Nguyễn Văn A"
              value={formData.fullName}
              onChange={handleChange}
              required
              disabled={loading}
              className={fieldClass}
            />
          </div>

          <div className="flex flex-col gap-(--s-2)">
            <label htmlFor="complete-email" className={labelClass}>
              Email Google
            </label>
            <input
              id="complete-email"
              name="email"
              type="email"
              value={formData.email || user?.email || ""}
              readOnly
              disabled
              className={fieldClass}
            />
          </div>

          <div className="flex flex-col gap-(--s-2)">
            <label htmlFor="complete-phone" className={labelClass}>
              Số điện thoại
            </label>
            <input
              id="complete-phone"
              name="phoneNumber"
              type="tel"
              placeholder="Ví dụ: 0912345678"
              value={formData.phoneNumber}
              onChange={handleChange}
              required
              disabled={loading}
              className={fieldClass}
            />
          </div>

          <div className="flex flex-col gap-(--s-2)">
            <label htmlFor="complete-org-type" className={labelClass}>
              Loại tổ chức
            </label>
            <select
              id="complete-org-type"
              name="organizationType"
              value={formData.organizationType}
              onChange={handleChange}
              disabled={loading}
              className={fieldClass}
            >
              {ORGANIZATION_TYPES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-(--s-2)">
            <label htmlFor="complete-org-name" className={labelClass}>
              Tên tổ chức hoặc đơn vị
              {formData.organizationType === "Individual" ? " (không bắt buộc)" : ""}
            </label>
            <input
              id="complete-org-name"
              name="organizationName"
              type="text"
              placeholder={
                formData.organizationType === "Individual"
                  ? "Có thể bỏ trống nếu đăng ký cá nhân"
                  : "Ví dụ: CLB Tranh biện Đại học FPT"
              }
              value={formData.organizationName}
              onChange={handleChange}
              required={formData.organizationType !== "Individual"}
              disabled={loading}
              className={fieldClass}
            />
          </div>

          <button type="submit" disabled={loading} className={primaryButton}>
            {loading ? (
              <>
                {spinner}
                <span>Đang lưu hồ sơ...</span>
              </>
            ) : (
              <span>Hoàn tất & vào trang Quản lý</span>
            )}
          </button>
        </form>
      ) : (
        /* STEP 2: OTP VERIFICATION */
        <form onSubmit={handleVerifyOtpSubmit} className="flex flex-col gap-(--s-4)">
          <div className="flex flex-col gap-(--s-2)">
            <div className="flex items-baseline justify-between gap-(--s-3)">
              <label htmlFor="reg-otp" className={labelClass}>
                Mã xác thực OTP (6 chữ số)
              </label>
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={countdown > 0 || resending}
                className={`inline-flex items-center gap-(--s-2) text-(length:--text-caption) font-medium transition-colors focus-visible:outline-none focus-visible:underline ${
                  countdown > 0 || resending ? "cursor-not-allowed text-label-tertiary" : "cursor-pointer text-accent hover:underline"
                }`}
              >
                <RefreshCw size={13} className={resending ? "animate-spin" : ""} aria-hidden="true" />
                <span>{countdown > 0 ? `Gửi lại sau (${countdown}s)` : "Gửi lại mã OTP"}</span>
              </button>
            </div>

            <input
              id="reg-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              required
              autoFocus
              className="h-14 w-full rounded-ap-md border border-transparent bg-canvas-secondary px-(--s-4) text-center font-mono text-2xl tracking-[0.3em] text-label placeholder:text-label-tertiary outline-none transition-[box-shadow,border-color] duration-(--t-fast) ease-ap focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/25"
            />
          </div>

          <button type="submit" disabled={loading} className={primaryButton}>
            {loading ? (
              <>
                {spinner}
                <span>Đang xác thực...</span>
              </>
            ) : (
              <>
                <ShieldCheck size={18} aria-hidden="true" />
                <span>Xác thực & hoàn tất đăng ký</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setStep("form")}
            className="mx-auto inline-flex min-h-(--touch-target) cursor-pointer items-center gap-(--s-2) text-(length:--text-callout) font-medium text-label-secondary transition-colors hover:text-label focus-visible:outline-none focus-visible:underline"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Chỉnh sửa lại thông tin đăng ký</span>
          </button>
        </form>
      )}
    </AppleAuthShell>
  );
};

export default Register;
