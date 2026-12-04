export interface AdminDashboardStats {
  totalUsers: number;
  totalDebateSessions: number;
  totalTopics: number;
}

export interface AdminUserItem {
  userId: number;
  /** Public 5-character user ID (e.g. "47th5"): the only ID shown to people. */
  userCode?: string | null;
  fullName: string;
  email: string;
  phoneNumber?: string | null;
  avatarUrl?: string | null;
  isEmailVerified: boolean;
  isActive: boolean;
  createdAt: string;
  roles: string[];
}

export interface AdminRoleItem {
  roleId: number;
  roleName: string;
  description?: string | null;
}

export interface AdminGetUsersParams {
  searchTerm?: string;
  pageNumber?: number;
  pageSize?: number;
}

export interface UpdateUserStatusRequest {
  isActive: boolean;
}

export interface AssignRolesRequest {
  roleIds: number[];
}

export interface CreditPackageAdminItem {
  packageId: number;
  packageCode: string;
  packageName: string;
  price: number;
  currency: string;
  creditAmount: number;
  bonusCredit: number;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string | null;
}

export interface CreateCreditPackageRequest {
  packageCode: string;
  packageName: string;
  price: number;
  currency?: string;
  creditAmount: number;
  bonusCredit?: number;
  isActive?: boolean;
}

export interface PatchCreditPackageRequest {
  packageCode?: string;
  packageName?: string;
  price?: number;
  currency?: string;
  creditAmount?: number;
  bonusCredit?: number;
  isActive?: boolean;
}

export type AdminServicePackageType = "DEBATER" | "ORGANIZER";
export type AdminCompetitionScale = "SMALL" | "MEDIUM" | "LARGE";

export interface ServicePackageAdminItem {
  packageId: number;
  packageCode: string;
  packageName: string;
  packageType: AdminServicePackageType | string;
  priceVnd: number;
  currency: string;
  grantedUses: number;
  competitionScale?: AdminCompetitionScale | string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string | null;
}

export interface CreateServicePackageRequest {
  packageCode: string;
  packageName: string;
  packageType: AdminServicePackageType;
  priceVnd: number;
  grantedUses: number;
  competitionScale?: AdminCompetitionScale | null;
  isActive?: boolean;
}

export interface PatchServicePackageRequest {
  packageCode?: string;
  packageName?: string;
  packageType?: AdminServicePackageType;
  priceVnd?: number;
  grantedUses?: number;
  competitionScale?: AdminCompetitionScale | null;
  isActive?: boolean;
}

export interface DeleteServicePackageResponse {
  packageId: number;
  packageCode: string;
  deleted: boolean;
  deactivatedOnly: boolean;
}

export interface AuditLogItem {
  auditLogId: number;
  actorUserId?: number | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  detailsJson?: string | null;
  createdAt: string;
}

export interface MonitoringEventItem {
  monitoringEventId: number;
  source: string;
  eventType: string;
  errorCode: string;
  httpStatus?: number | null;
  correlationId?: string | null;
  message: string;
  createdAt: string;
}

export interface AdminGetAuditLogsParams {
  pageNumber?: number;
  pageSize?: number;
  action?: string;
}

export interface AdminGetMonitoringEventsParams {
  pageNumber?: number;
  pageSize?: number;
  source?: string;
}
