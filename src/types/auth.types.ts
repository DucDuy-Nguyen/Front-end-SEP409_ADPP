export type RoleType =
  | "Debater"
  | "Organizer"
  | "Administrator"
  | "Learner"
  | "Educator"
  | "Lecturer"
  | "Member"
  | "Admin";

export interface UserInfoDto {
  userId: number;
  /** Public 5-character user ID (e.g. "47th5"): the only ID shown to people. */
  userCode?: string | null;
  fullName: string;
  email: string;
  roles: string[];
}

export interface User {
  id?: string | number;
  userId?: number;
  /** Public 5-character user ID (e.g. "47th5"): the only ID shown to people. */
  userCode?: string | null;
  email: string;
  fullName: string;
  role: RoleType;
  roles?: string[];
  avatarUrl?: string;
  dateOfBirth?: string;
  gender?: string;
  phoneNumber?: string;
  isEmailVerified?: boolean;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  role?: RoleType;
}

export interface GoogleLoginRequest {
  idToken: string;
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  password: string;
  confirmPassword?: string;
  role?: "Debater" | "Organizer" | "Learner" | "Educator" | "Lecturer" | "Member" | "Administrator" | "Admin";
}

export interface VerifyRegisterOtpRequest {
  email: string;
  otpCode: string;
}

export interface SendOtpRequest {
  email: string;
  type: string;
}

export interface VerifyOtpRequest {
  email: string;
  code: string;
  type: string;
}

export interface ResetPasswordRequest {
  email: string;
  otpCode: string;
  newPassword: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface UserProfileResponse {
  userId: number;
  /** Public 5-character user ID (e.g. "47th5"): the only ID shown to people. */
  userCode?: string | null;
  fullName: string;
  email: string;
  avatarUrl?: string;
  dateOfBirth?: string;
  gender?: string;
  phoneNumber?: string;
  isEmailVerified: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
  roles: string[];
}

export interface UpdateProfileRequest {
  fullName: string;
  avatarUrl?: string;
  dateOfBirth?: string;
  gender?: string;
  phoneNumber?: string;
}

export interface RefreshTokenRequest {
  refreshToken: string;
}

export interface LoginResponse {
  accessToken: string;
  expiresAt: string;
  refreshToken?: string;
  refreshTokenExpiresAt?: string;
  user: UserInfoDto;
}

export interface AuthResponse {
  token: string;
  refreshToken?: string;
  user: User;
}

export interface AuthContextType {
  user: User | null;
  token: string | null;
  role: RoleType | null;
  isAuthenticated: boolean;
  loading: boolean;
  login: (credentials: LoginRequest) => Promise<{ success: boolean; message?: string; user?: User }>;
  googleLogin: (idToken: string) => Promise<{ success: boolean; message?: string; user?: User }>;
  logout: () => Promise<void>;
  setUser: (user: User | null) => void;
}

