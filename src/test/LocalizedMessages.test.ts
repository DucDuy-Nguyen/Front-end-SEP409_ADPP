import { describe, it, expect } from "vitest";
import {
  extractErrorCode,
  getHttpStatusMessage,
  localizeApiMessage,
  PACKAGE_LABELS_VI,
  PAYMENT_STATUS_LABELS_VI,
  ROLE_LABELS_VI,
} from "../utils/localizedMessages";

describe("Centralized Vietnamese Localization (localizedMessages.ts)", () => {
  it("maps Auth & OTP error codes accurately", () => {
    expect(localizeApiMessage("Invalid credentials", { code: "INVALID_CREDENTIALS" })).toBe(
      "Email hoặc mật khẩu không chính xác."
    );
    expect(localizeApiMessage("", { code: "EMAIL_ALREADY_EXISTS" })).toBe("Email này đã được sử dụng.");
    expect(localizeApiMessage("", { code: "OTP_INVALID" })).toBe("Mã OTP không chính xác. Vui lòng kiểm tra lại.");
    expect(localizeApiMessage("", { code: "OTP_EXPIRED" })).toBe("Mã OTP đã hết hạn. Vui lòng yêu cầu mã mới.");
    expect(localizeApiMessage("", { code: "OTP_TOO_MANY_REQUESTS" })).toBe(
      "Bạn đã yêu cầu mã OTP quá nhiều lần. Vui lòng thử lại sau."
    );
    expect(localizeApiMessage("", { code: "ACCOUNT_LOCKED" })).toBe(
      "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên."
    );
    expect(localizeApiMessage("", { code: "SESSION_EXPIRED" })).toBe(
      "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."
    );
  });

  it("maps Payment, Entitlement & Debate error codes accurately", () => {
    expect(localizeApiMessage("", { code: "INSUFFICIENT_DEBATE_PASSES" })).toBe(
      "Bạn không còn lượt tranh biện AI. Vui lòng mua thêm lượt."
    );
    expect(localizeApiMessage("", { code: "INSUFFICIENT_ORGANIZER_ENTITLEMENT" })).toBe(
      "Bạn không có quyền tổ chức phù hợp với quy mô cuộc thi này."
    );
    expect(localizeApiMessage("", { code: "FORBIDDEN_PACKAGE_WORKSPACE" })).toBe(
      "Gói dịch vụ này không phù hợp với vai trò của bạn."
    );
    expect(localizeApiMessage("", { code: "PAYMENT_CANCELLED" })).toBe("Bạn đã hủy thanh toán.");
    expect(localizeApiMessage("", { code: "SESSION_NOT_FOUND" })).toBe("Không tìm thấy phiên tranh biện.");
  });

  it("translates dynamic parameterized OTP & Auth messages while preserving email and expiry", () => {
    expect(
      localizeApiMessage("OTP code sent successfully to philong@fpt.edu.vn. Valid for 5 minutes.")
    ).toBe("Đã gửi mã OTP thành công đến philong@fpt.edu.vn. Mã có hiệu lực trong 5 phút.");

    expect(localizeApiMessage("Invalid or expired OTP code.", { status: 400 })).toBe(
      "Mã OTP không chính xác hoặc đã hết hạn. Vui lòng kiểm tra lại hoặc yêu cầu mã mới."
    );
    expect(localizeApiMessage("Password reset successfully.", { status: 200 })).toBe(
      "Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới."
    );
    expect(localizeApiMessage("Invalid email or password.", { status: 401 })).toBe(
      "Email hoặc mật khẩu không chính xác."
    );
  });

  it("provides clean Vietnamese HTTP 400-504, Network Error, and Timeout fallbacks", () => {
    expect(getHttpStatusMessage(400)).toBe("Thông tin không hợp lệ. Vui lòng kiểm tra lại.");
    expect(getHttpStatusMessage(401)).toBe("Vui lòng đăng nhập để tiếp tục.");
    expect(getHttpStatusMessage(403)).toBe("Bạn không có quyền thực hiện thao tác này.");
    expect(getHttpStatusMessage(404)).toBe("Không tìm thấy nội dung yêu cầu.");
    expect(getHttpStatusMessage(409)).toBe("Thao tác không thể thực hiện do dữ liệu hoặc trạng thái đã thay đổi.");
    expect(getHttpStatusMessage(422)).toBe("Dữ liệu chưa đáp ứng yêu cầu. Vui lòng kiểm tra lại.");
    expect(getHttpStatusMessage(429)).toBe("Bạn thao tác quá nhanh. Vui lòng thử lại sau.");
    expect(getHttpStatusMessage(500)).toBe("Hệ thống đang gặp sự cố. Vui lòng thử lại sau.");
    expect(getHttpStatusMessage(503)).toBe("Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.");
    expect(localizeApiMessage("Network Error", { isNetworkError: true })).toBe(
      "Không thể kết nối đến hệ thống. Vui lòng kiểm tra kết nối mạng."
    );
    expect(localizeApiMessage("timeout of 10000ms exceeded", { isTimeout: true })).toBe(
      "Yêu cầu mất quá nhiều thời gian xử lý. Vui lòng thử lại."
    );
  });

  it("sanitizes SQL exceptions, stack traces, and unmapped English errors on HTTP >= 400", () => {
    expect(localizeApiMessage("Invalid column name 'DataJson'.", { status: 500 })).toBe(
      "Hệ thống đang gặp sự cố. Vui lòng thử lại sau."
    );
    expect(localizeApiMessage("Request failed with status code 502", { status: 502 })).toBe(
      "Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau."
    );
    expect(localizeApiMessage("Some unexpected English error from library", { status: 400 })).toBe(
      "Thông tin không hợp lệ. Vui lòng kiểm tra lại."
    );
  });

  it("preserves already-Vietnamese messages and extracts error codes from nested shapes", () => {
    expect(localizeApiMessage("Giải đấu Longgggg đã được duyệt thành công.")).toBe(
      "Giải đấu Longgggg đã được duyệt thành công."
    );
    expect(extractErrorCode({ errors: { code: "NOT_PARTICIPANT" } })).toBe("NOT_PARTICIPANT");
    expect(extractErrorCode({ code: "OTP_EXPIRED" })).toBe("OTP_EXPIRED");
  });

  it("exports standardized Vietnamese labels for packages, payment statuses, and roles", () => {
    expect(PACKAGE_LABELS_VI.DEBATER_BASIC).toBe("Gói tranh biện cơ bản");
    expect(PACKAGE_LABELS_VI.ORGANIZER_LARGE).toBe("Quyền tổ chức giải lớn");
    expect(PAYMENT_STATUS_LABELS_VI.PENDING).toBe("Chờ thanh toán");
    expect(PAYMENT_STATUS_LABELS_VI.PAID).toBe("Đã thanh toán");
    expect(ROLE_LABELS_VI.DEBATER).toBe("Học viên");
    expect(ROLE_LABELS_VI.ORGANIZER).toBe("Ban tổ chức");
    expect(ROLE_LABELS_VI.ADMIN).toBe("Quản trị viên");
  });
});
