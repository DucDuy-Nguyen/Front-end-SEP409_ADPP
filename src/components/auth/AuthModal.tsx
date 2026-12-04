import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Sparkles, X } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { ROLES } from "../../utils/constants";
import GoogleLoginButton from "./GoogleLoginButton";
import PasswordInput from "./PasswordInput";
import PasswordStrength from "./PasswordStrength";
import PasswordRequirements from "./PasswordRequirements";
import ConfirmPasswordInput from "./ConfirmPasswordInput";
import authApi from "../../api/authApi";
import { getAuthErrorMessage } from "../../utils/authError";

export type AuthModalMode = "login" | "register";

export interface AuthModalProps {
  isOpen: boolean;
  initialMode?: AuthModalMode;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  initialMode = "login",
  onClose,
}) => {
  const { login, googleLogin, role } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<AuthModalMode>(initialMode);

  // Login state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  // Register state
  const [regFullName, setRegFullName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [regError, setRegError] = useState("");
  const [regLoading, setRegLoading] = useState(false);

  useEffect(() => {
    setActiveTab(initialMode);
  }, [initialMode, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const handleRoleRedirect = (userRole?: string) => {
    const r = String(userRole || role);
    if (r === "Administrator" || r === "Admin" || r === ROLES.ADMIN) {
      navigate("/admin/dashboard");
    } else if (r === "Organizer" || r === ROLES.ORGANIZER) {
      navigate("/organizer/dashboard");
    } else {
      navigate("/debater/dashboard");
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    if (!loginEmail.trim() || !loginPassword) {
      setLoginError("Vui lòng nhập đầy đủ email và mật khẩu.");
      return;
    }
    setLoginLoading(true);
    try {
      const res = await login({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      onClose();
      handleRoleRedirect(res?.user?.role);
    } catch (err: unknown) {
      setLoginError(getAuthErrorMessage(err, "login"));
    } finally {
      setLoginLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError("");
    if (!regFullName.trim() || !regEmail.trim() || !regPassword) {
      setRegError("Vui lòng điền đầy đủ thông tin bắt buộc.");
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setRegError("Mật khẩu xác nhận không khớp.");
      return;
    }
    if (!agreeTerms) {
      setRegError("Vui lòng đồng ý với điều khoản sử dụng.");
      return;
    }
    setRegLoading(true);
    try {
      await authApi.register({
        fullName: regFullName.trim(),
        email: regEmail.trim(),
        password: regPassword,
      });
      onClose();
      navigate("/verify-otp", { state: { email: regEmail.trim() } });
    } catch (err: unknown) {
      setRegError(getAuthErrorMessage(err, "register"));
    } finally {
      setRegLoading(false);
    }
  };

  const handleGoogleSuccess = async (idToken: string) => {
    try {
      const res = await googleLogin(idToken);
      onClose();
      handleRoleRedirect(res?.user?.role);
    } catch (err: unknown) {
      setLoginError(getAuthErrorMessage(err, "google"));
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-md"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[440px] max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-7 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ"
              className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-5 text-center">
              <div className="mx-auto mb-2.5 inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Tài khoản ADPP</span>
              </div>
              <h2
                id="auth-modal-title"
                className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white"
              >
                {activeTab === "login" ? "Chào mừng trở lại" : "Tạo tài khoản ADPP"}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {activeTab === "login"
                  ? "Đăng nhập để tiếp tục luyện tập tranh biện cùng AI."
                  : "Bắt đầu hành trình rèn luyện tư duy phản biện miễn phí."}
              </p>
            </div>

            {/* Tab Switcher */}
            <div className="mb-5 grid grid-cols-2 rounded-full bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("login");
                  setLoginError("");
                }}
                className={`rounded-full py-2 text-xs font-semibold transition-all ${
                  activeTab === "login"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("register");
                  setRegError("");
                }}
                className={`rounded-full py-2 text-xs font-semibold transition-all ${
                  activeTab === "register"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                }`}
              >
                Tạo tài khoản
              </button>
            </div>

            {activeTab === "login" ? (
              <div className="space-y-4">
                <GoogleLoginButton
                  onSuccess={handleGoogleSuccess}
                  onError={(err) => setLoginError(getAuthErrorMessage(err, "google"))}
                />
                <div className="relative flex items-center py-0.5">
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
                  <span className="mx-3 shrink-0 text-[11px] font-medium text-slate-400">
                    hoặc dùng email
                  </span>
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
                </div>

                <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Địa chỉ Email
                    </label>
                    <input
                      type="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-end">
                      <Link
                        to="/forgot-password"
                        onClick={onClose}
                        className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        Quên mật khẩu?
                      </Link>
                    </div>
                    <PasswordInput
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                    />
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    Ghi nhớ đăng nhập
                  </label>

                  {loginError && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-600 dark:border-rose-800/50 dark:bg-rose-950/40 dark:text-rose-300">
                      {loginError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loginLoading}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#172554] px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {loginLoading ? "Đang đăng nhập..." : "Đăng nhập"}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              </div>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Họ và tên
                  </label>
                  <input
                    type="text"
                    value={regFullName}
                    onChange={(e) => setRegFullName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Email
                  </label>
                  <input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <PasswordInput
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Tối thiểu 8 ký tự"
                  />
                  {regPassword && (
                    <div className="mt-2 space-y-1.5">
                      <PasswordStrength password={regPassword} />
                      <PasswordRequirements password={regPassword} />
                    </div>
                  )}
                </div>

                <div>
                  <ConfirmPasswordInput
                    originalPassword={regPassword}
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2 pt-1 text-xs text-slate-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={agreeTerms}
                    onChange={(e) => setAgreeTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                  <span>Tôi đồng ý với Điều khoản sử dụng &amp; Chính sách bảo mật của ADPP.</span>
                </label>

                {regError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-600 dark:border-rose-800/50 dark:bg-rose-950/40 dark:text-rose-300">
                    {regError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={regLoading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-indigo-700 disabled:opacity-60"
                >
                  {regLoading ? "Đang tạo tài khoản..." : "Tạo tài khoản miễn phí"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default AuthModal;
