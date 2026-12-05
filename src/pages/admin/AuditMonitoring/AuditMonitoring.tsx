import React, { useCallback, useEffect, useState } from "react";
import { Activity, ChevronLeft, ChevronRight, RefreshCw, ShieldCheck } from "lucide-react";
import adminApi from "../../../api/adminApi";
import { AuditLogItem, MonitoringEventItem } from "../../../types";

type ActiveTab = "audit" | "monitoring";

const PAGE_SIZE = 10;

function formatVnTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour12: false,
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

const ROLE_LABELS: Record<string, string> = {
  Admin: "Quản trị viên",
  Administrator: "Quản trị viên",
  Organizer: "Ban tổ chức",
  Judge: "Giám khảo",
  Debater: "Thí sinh",
};

const ACTION_LABELS: Record<string, { label: string; tone: string }> = {
  USER_ROLE_UPDATED: { label: "Đổi vai trò người dùng", tone: "bg-blue-50 text-blue-700 border-blue-200" },
  MATCH_RESULT_OVERRIDDEN: { label: "Ghi đè kết quả trận", tone: "bg-amber-50 text-amber-800 border-amber-200" },
  ORGANIZER_VERIFICATION_APPROVED: { label: "Duyệt xác minh BTC", tone: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  ORGANIZER_VERIFICATION_NEED_REVISION: { label: "Yêu cầu bổ sung hồ sơ BTC", tone: "bg-amber-50 text-amber-800 border-amber-200" },
  ORGANIZER_VERIFICATION_REJECTED: { label: "Từ chối hồ sơ BTC", tone: "bg-rose-50 text-rose-700 border-rose-200" },
  ORGANIZER_VERIFICATION_REVOKED: { label: "Thu hồi xác minh BTC", tone: "bg-rose-50 text-rose-700 border-rose-200" },
};

const ENTITY_LABELS: Record<string, string> = {
  OrganizerVerification: "Hồ sơ xác minh BTC",
  User: "Người dùng",
  CompetitionMatch: "Trận đấu",
  Competition: "Giải đấu",
  ServicePackage: "Gói dịch vụ",
  Topic: "Chủ đề",
};

const SOURCE_LABELS: Record<string, string> = {
  AI_OPPONENT: "Đối thủ AI",
  AI_EVALUATOR: "Chấm điểm AI",
  PAYOS: "PayOS",
};

const formatRole = (role?: string | null) =>
  (role && ROLE_LABELS[role]) || role || "";

const formatRolesList = (roles: unknown): string => {
  if (!Array.isArray(roles)) return "";
  return roles.map((r) => formatRole(String(r))).join(", ");
};

const formatEntity = (entityType: string, entityId: string): string => {
  const label = ENTITY_LABELS[entityType] || entityType;
  if (entityType === "OrganizerVerification") return label;
  return entityId ? `${label} #${entityId}` : label;
};

const formatSide = (side: unknown): string => {
  const s = String(side ?? "").toUpperCase();
  if (s === "PRO") return "Ủng hộ (PRO)";
  if (s === "CON") return "Phản đối (CON)";
  if (s === "TIE") return "Hòa";
  return s || "Chưa rõ";
};

function renderAuditDetails(item: AuditLogItem): string {
  if (!item.detailsJson) return item.summary;
  try {
    const d = JSON.parse(item.detailsJson) as Record<string, unknown>;
    if (item.action === "USER_ROLE_UPDATED") {
      const before = formatRolesList(d.beforeRoles);
      const after = formatRolesList(d.afterRoles);
      return `Tài khoản: ${String(d.targetEmail ?? item.entityId)} | Trước: [${before}] → Sau: [${after}]`;
    }
    if (item.action === "MATCH_RESULT_OVERRIDDEN") {
      const aiSide = formatSide(d.aiSuggestedWinnerSide);
      const officialSide = formatSide(d.officialWinnerSide);
      const reason = String(d.reason ?? "");
      return `Trận #${String(d.matchId ?? item.entityId)} | Đề xuất AI: ${aiSide} (${String(d.aiProScore ?? "-")} - ${String(d.aiConScore ?? "-")}) | Chính thức: ${officialSide} (${String(d.officialProScore ?? "-")} - ${String(d.officialConScore ?? "-")}) | Lý do: ${reason}`;
    }
    if (item.action === "ORGANIZER_VERIFICATION_APPROVED") {
      const email = String(d.email ?? d.Email ?? "");
      const grantJudging = Boolean(d.grantJudging);
      const note = d.reviewNote ?? d.ReviewNote;
      const tierText = grantJudging ? "Bậc 1 + Bậc 2 (Giám khảo)" : "Bậc 1 (Tổ chức giải)";
      return `Đã phê duyệt hồ sơ của ${email || "Ban tổ chức"} (${tierText})${note ? ` | Ghi chú: ${String(note)}` : ""}`;
    }
    if (item.action === "ORGANIZER_VERIFICATION_NEED_REVISION") {
      const email = String(d.email ?? d.Email ?? "");
      const note = d.reviewNote ?? d.ReviewNote;
      return `Yêu cầu bổ sung hồ sơ${email ? ` của ${email}` : ""}${note ? ` | Ghi chú: ${String(note)}` : ""}`;
    }
    if (item.action === "ORGANIZER_VERIFICATION_REJECTED") {
      const email = String(d.email ?? d.Email ?? "");
      const note = d.reviewNote ?? d.ReviewNote;
      return `Từ chối hồ sơ xác minh${email ? ` của ${email}` : ""}${note ? ` | Lý do: ${String(note)}` : ""}`;
    }
    if (item.action === "ORGANIZER_VERIFICATION_REVOKED") {
      const email = String(d.email ?? d.Email ?? "");
      const reason = d.reason ?? d.Reason;
      return `Thu hồi xác minh${email ? ` của ${email}` : ""}${reason ? ` | Lý do: ${String(reason)}` : ""}`;
    }
    return item.summary;
  } catch {
    return item.summary;
  }
}

const AuditMonitoring: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>("audit");

  const [auditItems, setAuditItems] = useState<AuditLogItem[]>([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditActionFilter, setAuditActionFilter] = useState("");
  const [auditLoading, setAuditLoading] = useState(false);

  const [monitoringItems, setMonitoringItems] = useState<MonitoringEventItem[]>([]);
  const [monitoringPage, setMonitoringPage] = useState(1);
  const [monitoringTotal, setMonitoringTotal] = useState(0);
  const [monitoringSourceFilter, setMonitoringSourceFilter] = useState("");
  const [monitoringLoading, setMonitoringLoading] = useState(false);

  const [errorMsg, setErrorMsg] = useState("");

  const fetchAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    setErrorMsg("");
    try {
      const res = await adminApi.getAuditLogs({
        pageNumber: auditPage,
        pageSize: PAGE_SIZE,
        action: auditActionFilter || undefined,
      });
      if (res.success && res.data) {
        setAuditItems(res.data.items ?? []);
        setAuditTotal(res.data.totalCount ?? 0);
      } else {
        setErrorMsg(res.message || "Không tải được Audit Log.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Lỗi khi tải Audit Log.";
      setErrorMsg(msg);
    } finally {
      setAuditLoading(false);
    }
  }, [auditPage, auditActionFilter]);

  const fetchMonitoringEvents = useCallback(async () => {
    setMonitoringLoading(true);
    setErrorMsg("");
    try {
      const res = await adminApi.getMonitoringEvents({
        pageNumber: monitoringPage,
        pageSize: PAGE_SIZE,
        source: monitoringSourceFilter || undefined,
      });
      if (res.success && res.data) {
        setMonitoringItems(res.data.items ?? []);
        setMonitoringTotal(res.data.totalCount ?? 0);
      } else {
        setErrorMsg(res.message || "Không tải được Monitoring Events.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Lỗi khi tải Monitoring Events.";
      setErrorMsg(msg);
    } finally {
      setMonitoringLoading(false);
    }
  }, [monitoringPage, monitoringSourceFilter]);

  useEffect(() => {
    if (activeTab === "audit") {
      void fetchAuditLogs();
    } else {
      void fetchMonitoringEvents();
    }
  }, [activeTab, fetchAuditLogs, fetchMonitoringEvents]);

  const auditTotalPages = Math.max(1, Math.ceil(auditTotal / PAGE_SIZE));
  const monitoringTotalPages = Math.max(1, Math.ceil(monitoringTotal / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Nhật ký &amp; Giám sát</h1>
          <p className="text-sm text-slate-500 mt-1">
            Theo dõi nhật ký thay đổi quan trọng và sự kiện lỗi hệ thống AI / thanh toán.
          </p>
        </div>

        <button
          type="button"
          onClick={() => (activeTab === "audit" ? void fetchAuditLogs() : void fetchMonitoringEvents())}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw size={16} />
          <span>Tải lại</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab("audit")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === "audit"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-slate-500 hover:text-slate-700"
          }`}
        >
          <ShieldCheck size={16} />
          <span>Nhật ký hệ thống</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("monitoring")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === "monitoring"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-slate-500 hover:text-slate-700"
          }`}
        >
          <Activity size={16} />
          <span>Giám sát dịch vụ</span>
        </button>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {errorMsg}
        </div>
      )}

      {activeTab === "audit" ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="audit-action-filter" className="text-xs font-medium text-slate-500">
                Loại hành động:
              </label>
              <select
                id="audit-action-filter"
                value={auditActionFilter}
                onChange={(e) => {
                  setAuditPage(1);
                  setAuditActionFilter(e.target.value);
                }}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 bg-white"
              >
                <option value="">Tất cả</option>
                <option value="USER_ROLE_UPDATED">Đổi vai trò người dùng</option>
                <option value="MATCH_RESULT_OVERRIDDEN">Ghi đè kết quả trận</option>
                <option value="ORGANIZER_VERIFICATION_APPROVED">Duyệt xác minh BTC</option>
                <option value="ORGANIZER_VERIFICATION_NEED_REVISION">Yêu cầu bổ sung hồ sơ BTC</option>
                <option value="ORGANIZER_VERIFICATION_REJECTED">Từ chối hồ sơ BTC</option>
                <option value="ORGANIZER_VERIFICATION_REVOKED">Thu hồi xác minh BTC</option>
              </select>
            </div>
            <span className="text-xs text-slate-500">Tổng số: {auditTotal} bản ghi</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Thời điểm</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Người thực hiện</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Hành động</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Đối tượng</th>
                  <th className="px-4 py-3 font-semibold">Nội dung thay đổi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLoading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Đang tải dữ liệu nhật ký hệ thống...
                    </td>
                  </tr>
                ) : auditItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Chưa có bản ghi nhật ký nào.
                    </td>
                  </tr>
                ) : (
                  auditItems.map((item) => {
                    const actionMeta = ACTION_LABELS[item.action] ?? {
                      label: item.action,
                      tone: "bg-blue-50 text-blue-700 border-blue-200",
                    };
                    return (
                    <tr key={item.auditLogId} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600 font-mono">
                        {formatVnTime(item.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-slate-800 whitespace-nowrap">
                        <div className="font-medium">
                          {item.actorEmail || (item.actorRole === "Admin" ? "Quản trị viên" : "Hệ thống")}
                        </div>
                        {item.actorRole && <div className="text-xs text-slate-500">{formatRole(item.actorRole)}</div>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${actionMeta.tone}`}>
                          {actionMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600">
                        {formatEntity(item.entityType, item.entityId)}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div className="font-medium">{renderAuditDetails(item)}</div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>
              Trang {auditPage} / {auditTotalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={auditPage <= 1}
                onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40"
              >
                <ChevronLeft size={14} /> Trước
              </button>
              <button
                type="button"
                disabled={auditPage >= auditTotalPages}
                onClick={() => setAuditPage((p) => Math.min(auditTotalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40"
              >
                Sau <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="monitoring-source-filter" className="text-xs font-medium text-slate-500">
                Nguồn sự kiện:
              </label>
              <select
                id="monitoring-source-filter"
                value={monitoringSourceFilter}
                onChange={(e) => {
                  setMonitoringPage(1);
                  setMonitoringSourceFilter(e.target.value);
                }}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 bg-white"
              >
                <option value="">Tất cả</option>
                <option value="AI_OPPONENT">Đối thủ AI</option>
                <option value="AI_EVALUATOR">Chấm điểm AI</option>
                <option value="PAYOS">PayOS</option>
              </select>
            </div>
            <span className="text-xs text-slate-500">Tổng số: {monitoringTotal} sự kiện</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Thời điểm</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Nguồn</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Mã lỗi</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">HTTP</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Mã truy vết</th>
                  <th className="px-4 py-3 font-semibold">Mô tả</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monitoringLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Đang tải dữ liệu giám sát...
                    </td>
                  </tr>
                ) : monitoringItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Chưa ghi nhận sự kiện lỗi nào.
                    </td>
                  </tr>
                ) : (
                  monitoringItems.map((ev) => (
                    <tr key={ev.monitoringEventId} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600 font-mono">
                        {formatVnTime(ev.createdAt)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
                          {SOURCE_LABELS[ev.source] || ev.source}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-xs text-rose-700 font-semibold">
                        {ev.errorCode}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs font-mono text-slate-700">
                        {ev.httpStatus ?? "-"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs font-mono text-slate-500">
                        {ev.correlationId || "-"}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{ev.message}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>
              Trang {monitoringPage} / {monitoringTotalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={monitoringPage <= 1}
                onClick={() => setMonitoringPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40"
              >
                <ChevronLeft size={14} /> Trước
              </button>
              <button
                type="button"
                disabled={monitoringPage >= monitoringTotalPages}
                onClick={() => setMonitoringPage((p) => Math.min(monitoringTotalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40"
              >
                Sau <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AuditMonitoring;
