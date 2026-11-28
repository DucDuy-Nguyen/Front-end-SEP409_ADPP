import React, { ReactNode } from "react";
import AppleAuthShell, { AuthShellVariant } from "./AppleAuthShell";

export interface AuthLayoutProps {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  badge?: string;
  showVisualSidebar?: boolean;
  variant?: AuthShellVariant;
}

/**
 * Unified ADPP V4 AuthLayout delegating to AppleAuthShell
 * so ForgotPassword, ResetPassword, and VerifyOtp share the exact same
 * Navy-Indigo-Cyan Split-Screen 3D + Mascot design system.
 */
const AuthLayout: React.FC<AuthLayoutProps> = ({
  children,
  title = "Xác thực tài khoản",
  subtitle,
  variant = "recovery",
}) => {
  return (
    <AppleAuthShell title={title} subtitle={subtitle} variant={variant}>
      {children}
    </AppleAuthShell>
  );
};

export default AuthLayout;
