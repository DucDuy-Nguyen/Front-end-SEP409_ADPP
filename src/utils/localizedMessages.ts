/**
 * Centralized Vietnamese localization for all user-facing ADPP API messages,
 * error codes, HTTP status fallbacks, payment/entitlement labels, and roles.
 *
 * Rules:
 * - Never mutates internal error codes, enums, JWT roles, or user/AI content.
 * - Priority: ErrorCode -> Dynamic Pattern -> Vietnamese pass-through -> Technical sanitizer / HTTP fallback.
 */

export interface LocalizeMessageOptions {
  code?: string | null;
  status?: number | null;
  isNetworkError?: boolean;
  isTimeout?: boolean;
  params?: Record<string, string | number | null | undefined>;
  fallback?: string;
}

const VIETNAMESE_DIACRITICS_REGEX =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/;

const TECHNICAL_LEAK_REGEX =
  /(SqlException|Invalid column name|Invalid object name|NullReferenceException|System\.[A-Z]|Microsoft\.EntityFrameworkCore|at\s+[\w.]+\(|StackTrace|Request failed with status code \d+|ECONNREFUSED|ETIMEDOUT|ERR_BAD_RESPONSE|ERR_BAD_REQUEST|SyntaxError|TypeError)/i;

/** Canonical ErrorCode -> Vietnamese message mapping. */
export const ERROR_CODE_MESSAGES: Record<
  string,
  string | ((params?: Record<string, string | number | null | undefined>) => string)
> = {
  // Authentication & OTP
  INVALID_CREDENTIALS: "Email hoặc mật khẩu không chính xác.",
  EMAIL_ALREADY_EXISTS: "Email này đã được sử dụng.",
  EMAIL_NOT_VERIFIED: "Email chưa được xác thực. Vui lòng kiểm tra hộp thư để nhập mã OTP.",
  OTP_INVALID: "Mã OTP không chính xác. Vui lòng kiểm tra lại.",
  OTP_EXPIRED: "Mã OTP đã hết hạn. Vui lòng yêu cầu mã mới.",
  OTP_TOO_MANY_REQUESTS: "Bạn đã yêu cầu mã OTP quá nhiều lần. Vui lòng thử lại sau.",
  ACCOUNT_LOCKED: "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.",
  ACCOUNT_INACTIVE: "Tài khoản của bạn đang tạm ngưng hoạt động. Vui lòng liên hệ quản trị viên.",
  SESSION_EXPIRED: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  UNAUTHORIZED: "Vui lòng đăng nhập để tiếp tục.",
  FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",

  // Payment & Entitlements (WF-04)
  INSUFFICIENT_DEBATE_PASSES: "Bạn không còn lượt tranh biện AI. Vui lòng mua thêm lượt.",
  INSUFFICIENT_ORGANIZER_ENTITLEMENT: "Bạn không có quyền tổ chức phù hợp với quy mô cuộc thi này.",
  FORBIDDEN_PACKAGE_WORKSPACE: "Gói dịch vụ này không phù hợp với vai trò của bạn.",
  PAYMENT_CANCELLED: "Bạn đã hủy thanh toán.",
  PAYMENT_FAILED: "Thanh toán thất bại. Vui lòng thử lại.",
  INSUFFICIENT_REWARD_POINTS: "Bạn chưa đủ điểm thưởng để thực hiện giao dịch này.",

  // Debate & Competition
  SESSION_NOT_FOUND: "Không tìm thấy phiên tranh biện.",
  NOT_PARTICIPANT: "Bạn không có quyền truy cập vào phiên tranh biện này.",
  SESSION_COMPLETED: "Phiên tranh biện đã kết thúc.",
  SESSION_CANCELLED: "Phiên tranh biện đã bị hủy.",
  PREPARATION_IN_PROGRESS: "Đang trong thời gian chuẩn bị. Vui lòng chờ đến khi bắt đầu lượt nói.",
  COMPETITION_NOT_FOUND: "Không tìm thấy cuộc thi.",
  COMPETITION_BLOCKED: "Cuộc thi đang bị quản trị viên khóa.",
  ORGANIZER_TERMS_REQUIRED: "Vui lòng đọc và xác nhận Quy định dành cho Ban tổ chức trước khi tiếp tục.",

  // Generic
  BAD_REQUEST: "Thông tin không hợp lệ. Vui lòng kiểm tra lại.",
  NOT_FOUND: "Không tìm thấy nội dung yêu cầu.",
  CONFLICT: "Thao tác không thể thực hiện do dữ liệu hoặc trạng thái đã thay đổi.",
  RATE_LIMITED: "Bạn thao tác quá nhanh. Vui lòng thử lại sau.",
  INTERNAL_SERVER_ERROR: "Hệ thống đang gặp sự cố. Vui lòng thử lại sau.",
};

/** Parameterized English backend message patterns -> natural Vietnamese. */
const DYNAMIC_MESSAGE_PATTERNS: Array<{
  pattern: RegExp;
  render: (match: RegExpMatchArray) => string;
}> = [
  // OTP & Authentication
  {
    pattern: /^OTP code sent successfully to ([^\s]+@[^\s]+?)\.?\s+Valid for (\d+) minutes?\.?$/i,
    render: (m) => `Đã gửi mã OTP thành công đến ${m[1]}. Mã có hiệu lực trong ${m[2]} phút.`,
  },
  {
    pattern: /^OTP code sent successfully/i,
    render: () => "Đã gửi mã OTP thành công. Vui lòng kiểm tra hộp thư email của bạn.",
  },
  {
    pattern: /^OTP code is valid\.?$/i,
    render: () => "Mã OTP hợp lệ.",
  },
  {
    pattern: /^Invalid or expired OTP code\.?$/i,
    render: () => "Mã OTP không chính xác hoặc đã hết hạn. Vui lòng kiểm tra lại hoặc yêu cầu mã mới.",
  },
  {
    pattern: /^Invalid OTP code\.?$/i,
    render: () => "Mã OTP không chính xác. Vui lòng kiểm tra lại.",
  },
  {
    pattern: /^OTP (code )?has expired\.?$/i,
    render: () => "Mã OTP đã hết hạn. Vui lòng yêu cầu mã mới.",
  },
  {
    pattern: /^Too many OTP requests/i,
    render: () => "Bạn đã yêu cầu mã OTP quá nhiều lần. Vui lòng thử lại sau.",
  },
  {
    pattern: /^User with this email does not exist\.?$/i,
    render: () => "Không tìm thấy tài khoản với địa chỉ email này.",
  },
  {
    pattern: /^Email is already registered and verified\.?$/i,
    render: () => "Email này đã được đăng ký và xác thực.",
  },
  {
    pattern: /^Email is already registered\.?$/i,
    render: () => "Email này đã được sử dụng.",
  },
  {
    pattern: /^Email is already verified\.?$/i,
    render: () => "Email này đã được xác thực trước đó.",
  },
  {
    pattern: /^Email is not verified/i,
    render: () => "Email chưa được xác thực. Vui lòng kiểm tra hộp thư để nhập mã OTP.",
  },
  {
    pattern: /^Registration successful/i,
    render: () => "Đăng ký thành công. Vui lòng kiểm tra email để nhận mã OTP xác thực.",
  },
  {
    pattern: /^Email verified successfully/i,
    render: () => "Xác thực email thành công. Bạn có thể đăng nhập ngay.",
  },
  {
    pattern: /^Invalid email or password\.?$/i,
    render: () => "Email hoặc mật khẩu không chính xác.",
  },
  {
    pattern: /^User account is inactive/i,
    render: () => "Tài khoản của bạn đã bị khóa hoặc tạm ngưng. Vui lòng liên hệ quản trị viên.",
  },
  {
    pattern: /^Login successful\.?$/i,
    render: () => "Đăng nhập thành công.",
  },
  {
    pattern: /^Google login successful\.?$/i,
    render: () => "Đăng nhập bằng Google thành công.",
  },
  {
    pattern: /^Invalid Google token/i,
    render: () => "Phiên đăng nhập Google không hợp lệ. Vui lòng thử lại.",
  },
  {
    pattern: /^Unable to retrieve email from Google/i,
    render: () => "Không thể lấy địa chỉ email từ tài khoản Google. Vui lòng thử lại.",
  },
  {
    pattern: /^Password reset successfully/i,
    render: () => "Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.",
  },
  {
    pattern: /^Password changed successfully/i,
    render: () => "Đổi mật khẩu thành công.",
  },
  {
    pattern: /^Current password is incorrect/i,
    render: () => "Mật khẩu hiện tại không chính xác.",
  },
  {
    pattern: /^Invalid account type/i,
    render: () => "Loại tài khoản không hợp lệ. Vui lòng chọn Học viên hoặc Ban tổ chức.",
  },
  {
    pattern: /^Invalid organization type/i,
    render: () => "Loại hình tổ chức không hợp lệ. Vui lòng kiểm tra lại.",
  },
  {
    pattern: /^Invalid OTP type/i,
    render: () => "Loại yêu cầu OTP không hợp lệ.",
  },
  {
    pattern: /^Organizer role enabled/i,
    render: () => "Đã kích hoạt vai trò Ban tổ chức thành công.",
  },
  {
    pattern: /^Refresh token (is )?invalid|expired/i,
    render: () => "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  },
  {
    pattern: /^Unauthorized( access)?\.?$/i,
    render: () => "Vui lòng đăng nhập để tiếp tục.",
  },

  // Debate & Competition
  {
    pattern: /^Debate session not found\.?$/i,
    render: () => "Không tìm thấy phiên tranh biện.",
  },
  {
    pattern: /^You are not a participant in this debate session\.?$/i,
    render: () => "Bạn không có quyền truy cập vào phiên tranh biện này.",
  },
  {
    pattern: /^Debate session is already completed/i,
    render: () => "Phiên tranh biện đã kết thúc.",
  },
  {
    pattern: /^Debate session was already cancelled\.?$/i,
    render: () => "Phiên tranh biện đã bị hủy trước đó.",
  },
  {
    pattern: /^User debate history retrieved successfully\.?$/i,
    render: () => "Tải lịch sử tranh biện thành công.",
  },
  {
    pattern: /^Competition not found\.?$/i,
    render: () => "Không tìm thấy cuộc thi.",
  },
  {
    pattern: /^Competition created successfully\.?$/i,
    render: () => "Tạo cuộc thi thành công.",
  },
  {
    pattern: /^Competition updated successfully\.?$/i,
    render: () => "Cập nhật cuộc thi thành công.",
  },
  {
    pattern: /^RegistrationEnd must be after RegistrationStart\.?$/i,
    render: () => "Thời gian kết thúc đăng ký phải sau thời gian bắt đầu đăng ký.",
  },
  {
    pattern: /^StartDate must be on or after RegistrationEnd\.?$/i,
    render: () => "Ngày bắt đầu cuộc thi phải từ thời điểm kết thúc đăng ký trở về sau.",
  },
  {
    pattern: /^EndDate must be on or after StartDate\.?$/i,
    render: () => "Ngày kết thúc cuộc thi phải từ ngày bắt đầu trở về sau.",
  },
  {
    pattern: /^User not found\.?$/i,
    render: () => "Không tìm thấy thông tin người dùng.",
  },

  // Network & Timeout
  {
    pattern: /^Network Error$/i,
    render: () => "Không thể kết nối đến hệ thống. Vui lòng kiểm tra kết nối mạng.",
  },
  {
    pattern: /^timeout of \d+ms exceeded$/i,
    render: () => "Yêu cầu mất quá nhiều thời gian xử lý. Vui lòng thử lại.",
  },
];

/** Standard HTTP status fallback messages (Vietnamese). */
export function getHttpStatusMessage(
  status?: number | null,
  opts?: { isNetworkError?: boolean; isTimeout?: boolean }
): string {
  if (opts?.isTimeout) {
    return "Yêu cầu mất quá nhiều thời gian xử lý. Vui lòng thử lại.";
  }
  if (opts?.isNetworkError || status === 0) {
    return "Không thể kết nối đến hệ thống. Vui lòng kiểm tra kết nối mạng.";
  }
  switch (status) {
    case 400:
      return "Thông tin không hợp lệ. Vui lòng kiểm tra lại.";
    case 401:
      return "Vui lòng đăng nhập để tiếp tục.";
    case 403:
      return "Bạn không có quyền thực hiện thao tác này.";
    case 404:
      return "Không tìm thấy nội dung yêu cầu.";
    case 409:
      return "Thao tác không thể thực hiện do dữ liệu hoặc trạng thái đã thay đổi.";
    case 422:
      return "Dữ liệu chưa đáp ứng yêu cầu. Vui lòng kiểm tra lại.";
    case 429:
      return "Bạn thao tác quá nhanh. Vui lòng thử lại sau.";
    case 502:
    case 503:
    case 504:
      return "Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.";
    case 500:
    default:
      if (status && status >= 500) {
        return "Hệ thống đang gặp sự cố. Vui lòng thử lại sau.";
      }
      return "Đã xảy ra lỗi. Vui lòng thử lại.";
  }
}

/**
 * Localizes any API message (success or error) into natural Vietnamese.
 * Preserves already-Vietnamese messages and sanitizes technical/SQL/stack-trace leaks.
 */
export function localizeApiMessage(
  rawMessage?: string | null,
  options: LocalizeMessageOptions = {}
): string {
  const { code, status, isNetworkError, isTimeout, params, fallback } = options;

  // 1. Explicit error code mapping takes highest priority
  if (code) {
    const normalizedCode = String(code).trim().toUpperCase();
    const mapped = ERROR_CODE_MESSAGES[normalizedCode];
    if (mapped) {
      return typeof mapped === "function" ? mapped(params) : mapped;
    }
  }

  const trimmed = (rawMessage ?? "").trim();

  // 2. Network / Timeout errors
  if (isTimeout || /^timeout of \d+ms exceeded$/i.test(trimmed)) {
    return getHttpStatusMessage(status, { isTimeout: true });
  }
  if (isNetworkError || /^Network Error$/i.test(trimmed)) {
    return getHttpStatusMessage(0, { isNetworkError: true });
  }

  // 3. Dynamic English pattern matching
  if (trimmed) {
    for (const { pattern, render } of DYNAMIC_MESSAGE_PATTERNS) {
      const match = trimmed.match(pattern);
      if (match) return render(match);
    }

    // 4. Sanitize technical / SQL / stacktrace / raw Axios error leaks
    if (TECHNICAL_LEAK_REGEX.test(trimmed)) {
      return getHttpStatusMessage(status ?? 500);
    }

    // 5. Already Vietnamese: preserve as-is
    if (VIETNAMESE_DIACRITICS_REGEX.test(trimmed)) {
      return trimmed;
    }
  }

  // 6. Fallback by HTTP status (for unknown English error strings) or caller fallback
  if (status && status >= 400) {
    return fallback || getHttpStatusMessage(status);
  }

  return trimmed || fallback || "";
}

/** Extracts an error code from various API / Axios error shapes. */
export function extractErrorCode(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const obj = payload as {
    code?: unknown;
    errors?: unknown;
    error?: unknown;
    data?: { code?: unknown };
  };
  if (typeof obj.code === "string" && obj.code.trim()) return obj.code.trim();
  if (obj.errors && typeof obj.errors === "object" && typeof (obj.errors as { code?: unknown }).code === "string") {
    return ((obj.errors as { code: string }).code).trim();
  }
  if (typeof obj.errors === "string" && /^[A-Z0-9_]+$/.test(obj.errors.trim())) {
    return obj.errors.trim();
  }
  if (typeof obj.error === "string" && /^[A-Z0-9_]+$/.test(obj.error.trim())) {
    return obj.error.trim();
  }
  if (obj.data && typeof obj.data.code === "string" && obj.data.code.trim()) {
    return obj.data.code.trim();
  }
  return null;
}

/** Standardized Vietnamese labels for packages, entitlements, payment statuses, and roles. */
export const PACKAGE_LABELS_VI: Record<string, string> = {
  DEBATER_BASIC: "Gói tranh biện cơ bản",
  DEBATER_STANDARD: "Gói tranh biện tiêu chuẩn",
  DEBATER_PREMIUM: "Gói tranh biện cao cấp",
  ORGANIZER_SMALL: "Quyền tổ chức giải nhỏ",
  ORGANIZER_MEDIUM: "Quyền tổ chức giải trung bình",
  ORGANIZER_LARGE: "Quyền tổ chức giải lớn",
  DEBATE_PASS: "Lượt tranh biện AI",
  ORGANIZER_RIGHT: "Quyền tổ chức",
  REWARD_POINTS: "Điểm thưởng",
};

export const PAYMENT_STATUS_LABELS_VI: Record<string, string> = {
  PENDING: "Chờ thanh toán",
  PAID: "Đã thanh toán",
  CANCELLED: "Đã hủy",
  FAILED: "Thất bại",
  EXPIRED: "Hết hạn",
  CONSUMED: "Đã sử dụng",
  REFUNDED: "Đã hoàn lại",
  ADMIN_GRANT: "Quản trị viên cấp",
  WELCOME_BONUS: "Quà chào mừng",
  REWARD_REDEEM: "Đổi điểm thưởng",
};

export const ROLE_LABELS_VI: Record<string, string> = {
  DEBATER: "Học viên",
  LEARNER: "Học viên",
  MEMBER: "Học viên",
  ORGANIZER: "Ban tổ chức",
  LECTURER: "Ban tổ chức",
  EDUCATOR: "Ban tổ chức",
  ADMIN: "Quản trị viên",
  GUEST: "Khách",
};
