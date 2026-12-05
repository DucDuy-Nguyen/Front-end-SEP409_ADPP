import { createContext, useState, useEffect, useCallback, ReactNode } from "react";
import { User, LoginRequest, GoogleLoginRequest, UpgradeToOrganizerRequest, AuthContextType, RoleType } from "../types";
import { getToken, setToken, getRefreshToken, setRefreshToken, getUserData, setUserData, clearAuthStorage } from "../utils/token";
import { clearActiveWorkspace } from "../utils/roleRedirect";
import { getAuthErrorMessage } from "../utils/authError";
import authApi from "../api/authApi";
import userApi from "../api/userApi";

const mapRoleFromRoles = (roles: string[] = []): RoleType => {
  const lowerRoles = roles.map((r) => r.toLowerCase());
  if (lowerRoles.includes("admin") || lowerRoles.includes("administrator")) {
    return "Administrator";
  } else if (
    lowerRoles.includes("organizer") ||
    lowerRoles.includes("educator") ||
    lowerRoles.includes("lecturer")
  ) {
    return "Organizer";
  }
  return "Debater";
};

const normalizeUser = (u: User | null): User | null => {
  if (!u) return null;
  const normalizedRole = mapRoleFromRoles(
    u.roles && u.roles.length > 0 ? u.roles : u.role ? [String(u.role)] : []
  );
  return { ...u, role: normalizedRole };
};

export const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [tokenState, setTokenState] = useState<string | null>(getToken());
  const [user, setUser] = useState<User | null>(() => normalizeUser(getUserData()));
  const [loading, setLoading] = useState<boolean>(true);

  const role: RoleType | null = user?.role || null;
  const isAuthenticated = Boolean(tokenState && user);

  useEffect(() => {
    let isMounted = true;

    const initializeAuth = async () => {
      const currentToken = getToken();
      const currentUser = normalizeUser(getUserData());

      if (!currentToken) {
        clearAuthStorage();
        if (isMounted) {
          setTokenState(null);
          setUser(null);
          setLoading(false);
        }
        return;
      }

      // Optimistically restore cached session for fast UI rendering
      if (currentUser && currentUser.email) {
        if (isMounted) {
          setTokenState(currentToken);
          setUser(currentUser);
        }
      }

      try {
        // Source of truth: fetch latest profile & roles directly from backend database
        const profileRes = await userApi.getMyProfile();
        if (!isMounted) return;

        if (profileRes && profileRes.success && profileRes.data) {
          const profile = profileRes.data;
          const freshRoles = profile.roles || [];
          const mappedRole = mapRoleFromRoles(freshRoles);

          const syncedUser: User = {
            id: String(profile.userId),
            userId: profile.userId,
            userCode: profile.userCode ?? null,
            email: profile.email,
            fullName: profile.fullName,
            role: mappedRole,
            roles: freshRoles,
            avatarUrl: profile.avatarUrl,
            phoneNumber: profile.phoneNumber,
            organizationName: profile.organizationName ?? null,
            organizationType: profile.organizationType ?? null,
            organizerVerificationStatus: profile.organizerVerificationStatus,
            organizerVerifiedAt: profile.organizerVerifiedAt ?? null,
            canJudgeMatches: Boolean(profile.canJudgeMatches),
            isActive: profile.isActive,
            createdAt: profile.createdAt || new Date().toISOString(),
          };

          setTokenState(currentToken);
          setUser(syncedUser);
          setUserData(syncedUser);
        } else {
          clearAuthStorage();
          setTokenState(null);
          setUser(null);
        }
      } catch (error) {
        console.warn("Auth sync error:", error);
        const errObj = error as { status?: number; response?: { status?: number } };
        const statusCode = errObj?.status || errObj?.response?.status;
        if (statusCode === 401 || statusCode === 403) {
          clearAuthStorage();
          if (isMounted) {
            setTokenState(null);
            setUser(null);
          }
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    initializeAuth();

    return () => {
      isMounted = false;
    };
  }, []);

  const applyLoginResponse = useCallback(
    (data: { accessToken: string; refreshToken?: string; user: { userId: number; userCode?: string | null; email: string; fullName: string; avatarUrl?: string | null; phoneNumber?: string | null; organizationName?: string | null; organizationType?: string | null; organizerVerificationStatus?: string; canJudgeMatches?: boolean; roles?: string[] } }): User => {
      const roles = data.user?.roles || [];
      const mappedRole = mapRoleFromRoles(roles);

      const authenticatedUser: User = {
        id: String(data.user.userId),
        userId: data.user.userId,
        userCode: data.user.userCode ?? null,
        email: data.user.email,
        fullName: data.user.fullName,
        avatarUrl: data.user.avatarUrl ?? undefined,
        phoneNumber: data.user.phoneNumber ?? undefined,
        organizationName: data.user.organizationName ?? null,
        organizationType: data.user.organizationType ?? null,
        organizerVerificationStatus: data.user.organizerVerificationStatus,
        canJudgeMatches: Boolean(data.user.canJudgeMatches),
        role: mappedRole,
        roles,
        isActive: true,
        createdAt: new Date().toISOString(),
      };

      setToken(data.accessToken);
      if (data.refreshToken) {
        setRefreshToken(data.refreshToken);
      }
      setUserData(authenticatedUser);
      setTokenState(data.accessToken);
      setUser(authenticatedUser);
      return authenticatedUser;
    },
    []
  );

  // `loading` is only the start-up session check: setting it here would make GuestRoute swap /login for its
  // full-screen loader, so the page would remount and lose the error of a failed sign-in (the page has its own spinner)
  const login = useCallback(async (credentials: LoginRequest) => {
    try {
      const res = await authApi.login({
        email: (credentials.email || "").trim(),
        password: credentials.password,
      });

      if (res && res.success && res.data?.accessToken) {
        const authenticatedUser = applyLoginResponse(res.data);
        return { success: true, user: authenticatedUser };
      }

      return {
        success: false,
        message: getAuthErrorMessage(res, "Email hoặc mật khẩu không chính xác."),
      };
    } catch (apiError: unknown) {
      return {
        success: false,
        message: getAuthErrorMessage(apiError, "Email hoặc mật khẩu không chính xác."),
      };
    }
  }, [applyLoginResponse]);

  const googleLogin = useCallback(async (idToken: string, options?: Omit<GoogleLoginRequest, "idToken">) => {
    try {
      const res = await authApi.googleLogin({ idToken, ...options });

      if (res && res.success && res.data?.accessToken) {
        const authenticatedUser = applyLoginResponse(res.data);
        return { success: true, user: authenticatedUser };
      }

      return {
        success: false,
        message: getAuthErrorMessage(res, "Xác thực tài khoản Google không thành công."),
      };
    } catch (apiError: unknown) {
      return {
        success: false,
        message: getAuthErrorMessage(apiError, "Không thể xác thực tài khoản Google với máy chủ."),
      };
    }
  }, [applyLoginResponse]);

  const upgradeToOrganizer = useCallback(async (data: UpgradeToOrganizerRequest) => {
    try {
      const res = await authApi.upgradeToOrganizer(data);
      if (res && res.success && res.data?.accessToken) {
        const authenticatedUser = applyLoginResponse(res.data);
        return { success: true, user: authenticatedUser };
      }
      return {
        success: false,
        message: getAuthErrorMessage(res, "Không thể đăng ký thêm quyền Người tổ chức."),
      };
    } catch (apiError: unknown) {
      return {
        success: false,
        message: getAuthErrorMessage(apiError, "Không thể đăng ký thêm quyền Người tổ chức."),
      };
    }
  }, [applyLoginResponse]);

  const logout = useCallback(async () => {
    try {
      const currentRefreshToken = getRefreshToken();
      if (currentRefreshToken) {
        try {
          await authApi.revokeToken({ refreshToken: currentRefreshToken });
        } catch {
          // Ignore revoke error on logout
        }
      }
    } catch (error) {
      console.error("Error during logout:", error);
    } finally {
      // Clear all stored authentication keys unconditionally
      clearAuthStorage();
      clearActiveWorkspace();
      setTokenState(null);
      setUser(null);
    }
  }, []);

  const value: AuthContextType = {
    user,
    token: tokenState,
    role,
    isAuthenticated,
    loading,
    login,
    googleLogin,
    upgradeToOrganizer,
    logout,
    setUser: (updatedUser: User | null) => {
      setUser(updatedUser);
      setUserData(updatedUser);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

