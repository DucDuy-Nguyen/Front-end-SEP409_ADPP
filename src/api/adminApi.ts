import axiosClient from "./axiosClient";
import {
  ApiResponse,
  PaginatedResponse,
  AdminDashboardStats,
  AdminUserItem,
  AdminRoleItem,
  AdminGetUsersParams,
  AdminCompetitionDetail,
  CompetitionTopicDto,
  AdminCompetitionList,
  AdminCompetitionModeration,
  AdminCompetitionQuery,
  AdminCompetitionReviewDetail,
  AdminCompetitionReviewList,
  AdminReviewStatusFilter,
  CreditPackageAdminItem,
  CreateCreditPackageRequest,
  PatchCreditPackageRequest,
  ServicePackageAdminItem,
  CreateServicePackageRequest,
  PatchServicePackageRequest,
  DeleteServicePackageResponse,
  AuditLogItem,
  MonitoringEventItem,
  AdminGetAuditLogsParams,
  AdminGetMonitoringEventsParams,
} from "../types";

const adminApi = {
  // ── Competition approval ─────────────────────────────────────
  getCompetitionReviews: (params: {
    status?: AdminReviewStatusFilter;
    keyword?: string;
    page?: number;
    pageSize?: number;
  }): Promise<ApiResponse<AdminCompetitionReviewList>> =>
    axiosClient.get("/admin/competition-reviews", {
      params: { status: params.status ?? "Pending", keyword: params.keyword || undefined, page: params.page ?? 1, pageSize: params.pageSize ?? 20 },
    }),

  // ── Competitions: look, block, hide (never edit) ─────────────
  getCompetitions: (query: AdminCompetitionQuery = {}): Promise<ApiResponse<AdminCompetitionList>> =>
    axiosClient.get("/admin/competitions", {
      params: Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== "all")),
    }),

  getCompetition: (id: number | string): Promise<ApiResponse<AdminCompetitionDetail>> =>
    axiosClient.get(`/admin/competitions/${id}`),

  /** Frozen and hidden. The reason is required (up to 1000 characters) and the organizer sees it. */
  blockCompetition: (id: number | string, reason: string): Promise<ApiResponse<AdminCompetitionModeration>> =>
    axiosClient.post(`/admin/competitions/${id}/block`, { reason: reason.trim() }),

  unblockCompetition: (id: number | string): Promise<ApiResponse<AdminCompetitionModeration>> =>
    axiosClient.post(`/admin/competitions/${id}/unblock`),

  /** Gone from the main page only. The reason is optional (up to 500 characters). */
  hideCompetition: (id: number | string, reason?: string): Promise<ApiResponse<AdminCompetitionModeration>> =>
    axiosClient.post(`/admin/competitions/${id}/hide`, { reason: reason?.trim() || undefined }),

  /** Takes one topic of the competition out of use. The reason is required (up to 500 characters). */
  blockTopic: (id: number | string, topicId: number | string, reason: string): Promise<ApiResponse<CompetitionTopicDto>> =>
    axiosClient.post(`/admin/competitions/${id}/topics/${topicId}/block`, { reason: reason.trim() }),

  unblockTopic: (id: number | string, topicId: number | string): Promise<ApiResponse<CompetitionTopicDto>> =>
    axiosClient.post(`/admin/competitions/${id}/topics/${topicId}/unblock`),

  unhideCompetition: (id: number | string): Promise<ApiResponse<AdminCompetitionModeration>> =>
    axiosClient.post(`/admin/competitions/${id}/unhide`),

  getCompetitionReview: (id: number | string): Promise<ApiResponse<AdminCompetitionReviewDetail>> =>
    axiosClient.get(`/admin/competition-reviews/${id}`),

  approveCompetition: (id: number | string, note?: string): Promise<ApiResponse<object>> =>
    axiosClient.post(`/admin/competition-reviews/${id}/approve`, { note: note?.trim() || undefined }),

  /** The note is the reason and is required. */
  rejectCompetition: (id: number | string, note: string): Promise<ApiResponse<object>> =>
    axiosClient.post(`/admin/competition-reviews/${id}/reject`, { note: note.trim() }),


  /**
   * GET /api/admin/dashboard/stats
   * Lấy tổng quan thống kê: TotalUsers, TotalDebateSessions, TotalTopics
   */
  getDashboardStats: (): Promise<ApiResponse<AdminDashboardStats>> =>
    axiosClient.get("/admin/dashboard/stats"),

  /**
   * GET /api/admin/users
   * Lấy danh sách người dùng phân trang và tìm kiếm
   */
  getUsers: (params?: AdminGetUsersParams): Promise<ApiResponse<PaginatedResponse<AdminUserItem>>> =>
    axiosClient.get("/admin/users", { params }),

  /**
   * GET /api/admin/users/{id}
   * Xem chi tiết 1 người dùng theo ID
   */
  getUserById: (id: number | string): Promise<ApiResponse<AdminUserItem>> =>
    axiosClient.get(`/admin/users/${id}`),

  /**
   * PATCH /api/admin/users/{id}/status
   * Khóa hoặc mở khóa tài khoản người dùng
   */
  updateUserStatus: (id: number | string, isActive: boolean): Promise<ApiResponse<object>> =>
    axiosClient.patch(`/admin/users/${id}/status`, { isActive }),

  /**
   * GET /api/admin/roles
   * Lấy danh sách vai trò chuẩn trong hệ thống
   */
  getRoles: (): Promise<ApiResponse<AdminRoleItem[]>> =>
    axiosClient.get("/admin/roles"),

  /**
   * PUT /api/admin/users/{id}/roles
   * Phân quyền vai trò cho người dùng
   */
  assignUserRoles: (id: number | string, roleIds: number[]): Promise<ApiResponse<object>> =>
    axiosClient.put(`/admin/users/${id}/roles`, { roleIds }),

  /**
   * GET /api/admin/credit-packages
   * Lấy danh sách tất cả các gói nạp credit
   */
  getCreditPackages: (): Promise<ApiResponse<CreditPackageAdminItem[]>> =>
    axiosClient.get("/admin/credit-packages"),

  /**
   * POST /api/admin/credit-packages
   * Tạo gói nạp credit mới
   */
  createCreditPackage: (data: CreateCreditPackageRequest): Promise<ApiResponse<CreditPackageAdminItem>> =>
    axiosClient.post("/admin/credit-packages", data),

  /**
   * PATCH /api/admin/credit-packages/{packageId}
   * Cập nhật thông tin hoặc trạng thái gói credit
   */
  patchCreditPackage: (
    packageId: number,
    data: PatchCreditPackageRequest
  ): Promise<ApiResponse<CreditPackageAdminItem>> =>
    axiosClient.patch(`/admin/credit-packages/${packageId}`, data),

  /**
   * GET /api/admin/service-packages
   * Lấy danh sách tất cả các gói dịch vụ (Debater & Organizer)
   */
  getServicePackages: (type?: string): Promise<ApiResponse<ServicePackageAdminItem[]>> =>
    axiosClient.get("/admin/service-packages", {
      params: type ? { type } : undefined,
    }),

  /**
   * POST /api/admin/service-packages
   * Tạo gói dịch vụ mới (Debater hoặc Organizer)
   */
  createServicePackage: (
    data: CreateServicePackageRequest
  ): Promise<ApiResponse<ServicePackageAdminItem>> =>
    axiosClient.post("/admin/service-packages", data),

  /**
   * PATCH /api/admin/service-packages/{packageId}
   * Cập nhật thông tin hoặc trạng thái gói dịch vụ
   */
  patchServicePackage: (
    packageId: number,
    data: PatchServicePackageRequest
  ): Promise<ApiResponse<ServicePackageAdminItem>> =>
    axiosClient.patch(`/admin/service-packages/${packageId}`, data),

  /**
   * DELETE /api/admin/service-packages/{packageId}
   * Xóa gói chưa có giao dịch hoặc tạm ngưng gói đã được mua
   */
  deleteServicePackage: (
    packageId: number
  ): Promise<ApiResponse<DeleteServicePackageResponse>> =>
    axiosClient.delete(`/admin/service-packages/${packageId}`),

  getAuditLogs: (
    params?: AdminGetAuditLogsParams
  ): Promise<ApiResponse<PaginatedResponse<AuditLogItem>>> =>
    axiosClient.get("/admin/audit-logs", { params }),

  getMonitoringEvents: (
    params?: AdminGetMonitoringEventsParams
  ): Promise<ApiResponse<PaginatedResponse<MonitoringEventItem>>> =>
    axiosClient.get("/admin/monitoring-events", { params }),
};

export default adminApi;
