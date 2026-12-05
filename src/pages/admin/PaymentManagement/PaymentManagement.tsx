import React, { useEffect, useState, useCallback } from "react";
import {
  CreditCard,
  Plus,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Edit3,
  Trash2,
  X,
  AlertCircle,
  Sparkles,
  Trophy,
  ToggleLeft,
  ToggleRight,
  Layers,
} from "lucide-react";
import adminApi from "../../../api/adminApi";
import {
  ServicePackageAdminItem,
  CreateServicePackageRequest,
  PatchServicePackageRequest,
  AdminServicePackageType,
  AdminCompetitionScale,
} from "../../../types";

const SCALE_LABELS: Record<string, string> = {
  SMALL: "Quy mô Nhỏ (SMALL)",
  MEDIUM: "Quy mô Vừa (MEDIUM)",
  LARGE: "Quy mô Lớn (LARGE)",
};

const PaymentManagement: React.FC = () => {
  const [packages, setPackages] = useState<ServicePackageAdminItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [successMsg, setSuccessMsg] = useState<string>("");

  // Filters
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [editingPackage, setEditingPackage] = useState<ServicePackageAdminItem | null>(null);
  const [deletingPackage, setDeletingPackage] = useState<ServicePackageAdminItem | null>(null);

  // Form states
  const [formData, setFormData] = useState<{
    packageCode: string;
    packageName: string;
    packageType: AdminServicePackageType;
    priceVnd: number;
    grantedUses: number;
    competitionScale: AdminCompetitionScale;
    isActive: boolean;
  }>({
    packageCode: "",
    packageName: "",
    packageType: "DEBATER",
    priceVnd: 25000,
    grantedUses: 10,
    competitionScale: "SMALL",
    isActive: true,
  });

  // Fetch packages from GET /api/admin/service-packages
  const fetchPackages = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await adminApi.getServicePackages();
      if (res && res.success && res.data) {
        setPackages(res.data);
      } else {
        setErrorMsg(res?.message || "Không thể tải danh sách gói dịch vụ.");
      }
    } catch (err: unknown) {
      const errObj = err as { message?: string };
      setErrorMsg(errObj?.message || "Lỗi khi kết nối đến dịch vụ thanh toán.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPackages();
  }, [fetchPackages]);

  const handleOpenCreateModal = () => {
    setFormData({
      packageCode: "",
      packageName: "",
      packageType: "DEBATER",
      priceVnd: 25000,
      grantedUses: 10,
      competitionScale: "SMALL",
      isActive: true,
    });
    setIsCreateModalOpen(true);
  };

  const handleOpenEditModal = (pkg: ServicePackageAdminItem) => {
    setEditingPackage(pkg);
    const normalizedType: AdminServicePackageType =
      String(pkg.packageType).toUpperCase() === "ORGANIZER" ? "ORGANIZER" : "DEBATER";
    const normalizedScale: AdminCompetitionScale =
      pkg.competitionScale === "MEDIUM" || pkg.competitionScale === "LARGE"
        ? pkg.competitionScale
        : "SMALL";

    setFormData({
      packageCode: pkg.packageCode,
      packageName: pkg.packageName,
      packageType: normalizedType,
      priceVnd: pkg.priceVnd,
      grantedUses: pkg.grantedUses,
      competitionScale: normalizedScale,
      isActive: pkg.isActive,
    });
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const payload: CreateServicePackageRequest = {
        packageCode: formData.packageCode.trim().toUpperCase(),
        packageName: formData.packageName.trim(),
        packageType: formData.packageType,
        priceVnd: Number(formData.priceVnd),
        grantedUses: Number(formData.grantedUses),
        competitionScale: formData.packageType === "ORGANIZER" ? formData.competitionScale : null,
        isActive: formData.isActive,
      };

      const res = await adminApi.createServicePackage(payload);
      if (res && res.success) {
        setSuccessMsg(`Tạo gói dịch vụ "${payload.packageName}" thành công.`);
        setIsCreateModalOpen(false);
        fetchPackages();
      } else {
        setErrorMsg(res?.message || "Tạo gói dịch vụ thất bại.");
      }
    } catch (err: unknown) {
      const errObj = err as { message?: string };
      setErrorMsg(errObj?.message || "Lỗi khi gửi yêu cầu tạo gói dịch vụ.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPackage) return;
    setActionLoading(true);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const payload: PatchServicePackageRequest = {
        packageCode: formData.packageCode.trim().toUpperCase(),
        packageName: formData.packageName.trim(),
        packageType: formData.packageType,
        priceVnd: Number(formData.priceVnd),
        grantedUses: Number(formData.grantedUses),
        competitionScale: formData.packageType === "ORGANIZER" ? formData.competitionScale : null,
        isActive: formData.isActive,
      };

      const res = await adminApi.patchServicePackage(editingPackage.packageId, payload);
      if (res && res.success) {
        setSuccessMsg(`Cập nhật gói dịch vụ "${formData.packageName}" thành công.`);
        setEditingPackage(null);
        fetchPackages();
      } else {
        setErrorMsg(res?.message || "Cập nhật gói dịch vụ thất bại.");
      }
    } catch (err: unknown) {
      const errObj = err as { message?: string };
      setErrorMsg(errObj?.message || "Lỗi khi cập nhật gói dịch vụ.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleStatus = async (pkg: ServicePackageAdminItem) => {
    setActionLoading(true);
    setErrorMsg("");
    setSuccessMsg("");
    const nextStatus = !pkg.isActive;
    try {
      const res = await adminApi.patchServicePackage(pkg.packageId, { isActive: nextStatus });
      if (res && res.success) {
        setSuccessMsg(
          nextStatus
            ? `Đã kích hoạt mở bán gói "${pkg.packageName}".`
            : `Đã tạm ngưng gói "${pkg.packageName}".`
        );
        fetchPackages();
      } else {
        setErrorMsg(res?.message || "Thay đổi trạng thái thất bại.");
      }
    } catch (err: unknown) {
      const errObj = err as { message?: string };
      setErrorMsg(errObj?.message || "Lỗi khi thay đổi trạng thái gói dịch vụ.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingPackage) return;
    setActionLoading(true);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const res = await adminApi.deleteServicePackage(deletingPackage.packageId);
      if (res && res.success) {
        setSuccessMsg(
          res.message ||
            (res.data?.deactivatedOnly
              ? `Gói "${deletingPackage.packageName}" đã có giao dịch nên được chuyển sang Tạm ngưng.`
              : `Đã xóa gói "${deletingPackage.packageName}" thành công.`)
        );
        setDeletingPackage(null);
        fetchPackages();
      } else {
        setErrorMsg(res?.message || "Xóa gói dịch vụ thất bại.");
      }
    } catch (err: unknown) {
      const errObj = err as { message?: string };
      setErrorMsg(errObj?.message || "Lỗi khi xóa gói dịch vụ.");
    } finally {
      setActionLoading(false);
    }
  };

  // Filtered packages
  const filteredPackages = packages.filter((p) => {
    const q = searchTerm.toLowerCase().trim();
    const matchesSearch =
      !q ||
      p.packageName.toLowerCase().includes(q) ||
      p.packageCode.toLowerCase().includes(q);
    const matchesType =
      typeFilter === "ALL" || String(p.packageType).toUpperCase() === typeFilter;
    const matchesStatus =
      statusFilter === "ALL" ||
      (statusFilter === "ACTIVE" && p.isActive) ||
      (statusFilter === "INACTIVE" && !p.isActive);
    return matchesSearch && matchesType && matchesStatus;
  });

  // Metrics
  const activeCount = packages.filter((p) => p.isActive).length;
  const debaterCount = packages.filter((p) => String(p.packageType).toUpperCase() === "DEBATER").length;
  const organizerCount = packages.filter((p) => String(p.packageType).toUpperCase() === "ORGANIZER").length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100 tracking-tight flex items-center gap-2.5">
            <CreditCard className="text-[#0B5ED7]" size={26} />
            <span>Quản lý gói dịch vụ (Người tranh biện &amp; Ban tổ chức)</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Quản lý danh mục gói lượt Tranh biện AI cho học viên và gói quyền tổ chức giải đấu cho Ban tổ chức qua cổng PayOS.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={fetchPackages}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#162032] hover:bg-slate-100 dark:hover:bg-[#1D2B45] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[rgba(148,163,184,0.18)] text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95 disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? "animate-spin text-[#0B5ED7]" : ""} />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95"
          >
            <Plus size={14} />
            <span>Thêm gói dịch vụ</span>
          </button>
        </div>
      </div>

      {/* Alerts */}
      {errorMsg && (
        <div role="alert" className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/40 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="text-rose-500 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg("")} className="text-rose-400 hover:text-rose-600">
            <X size={14} />
          </button>
        </div>
      )}

      {successMsg && (
        <div data-toast="success" className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/40 text-blue-800 dark:text-blue-300 text-xs font-medium flex items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-[#0B5ED7] shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button type="button" onClick={() => setSuccessMsg("")} className="text-blue-500 hover:text-blue-700">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0F1726] p-4.5 rounded-2xl border border-slate-200/80 dark:border-[rgba(148,163,184,0.18)] shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Tổng số gói</p>
            <p className="text-2xl font-black text-slate-800 dark:text-slate-100 mt-0.5">{packages.length}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center">
            <Layers size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-[#0F1726] p-4.5 rounded-2xl border border-slate-200/80 dark:border-[rgba(148,163,184,0.18)] shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Đang mở bán</p>
            <p className="text-2xl font-black text-[#0B5ED7] mt-0.5">{activeCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0B5ED7] flex items-center justify-center">
            <CheckCircle2 size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-[#0F1726] p-4.5 rounded-2xl border border-slate-200/80 dark:border-[rgba(148,163,184,0.18)] shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Gói Người tranh biện</p>
            <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">{debaterCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Sparkles size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-[#0F1726] p-4.5 rounded-2xl border border-slate-200/80 dark:border-[rgba(148,163,184,0.18)] shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Gói Ban tổ chức</p>
            <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-0.5">{organizerCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Trophy size={20} />
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-[#0F1726] p-4 rounded-2xl border border-slate-200/80 dark:border-[rgba(148,163,184,0.18)] shadow-xs flex flex-col lg:flex-row items-center justify-between gap-3">
        <div className="relative w-full lg:w-80">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Tìm theo tên hoặc mã gói... (DEBATER, ORG)"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/20 focus:border-[#0B5ED7] text-slate-800 dark:text-slate-200"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          <div className="flex items-center gap-2">
            <Filter size={13} className="text-slate-400" />
            <span className="text-[11px] font-bold text-slate-500 uppercase">Đối tượng:</span>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/20 focus:border-[#0B5ED7] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <option value="ALL">Tất cả đối tượng</option>
              <option value="DEBATER">Người tranh biện (Lượt Tranh biện AI)</option>
              <option value="ORGANIZER">Ban tổ chức (Tổ chức giải)</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-slate-500 uppercase">Trạng thái:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/20 focus:border-[#0B5ED7] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="ACTIVE">Đang mở bán</option>
              <option value="INACTIVE">Tạm ngưng</option>
            </select>
          </div>
        </div>
      </div>

      {/* Service Packages Grid Cards */}
      {loading ? (
        <div className="p-12 text-center text-xs text-slate-400 bg-white dark:bg-[#0F1726] rounded-3xl border border-slate-200/80 dark:border-[rgba(148,163,184,0.18)]">
          <RefreshCw size={24} className="animate-spin text-[#0B5ED7] mx-auto mb-2" />
          <span>Đang tải danh mục gói dịch vụ từ máy chủ...</span>
        </div>
      ) : filteredPackages.length === 0 ? (
        <div className="p-12 text-center text-slate-400 text-xs bg-white dark:bg-[#0F1726] rounded-3xl border border-slate-200/80 dark:border-[rgba(148,163,184,0.18)]">
          Không tìm thấy gói dịch vụ nào phù hợp với bộ lọc.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredPackages.map((pkg) => {
            const isOrganizer = String(pkg.packageType).toUpperCase() === "ORGANIZER";

            return (
              <div
                key={pkg.packageId}
                className={`bg-white dark:bg-[#0F1726] rounded-3xl border p-5.5 shadow-xs flex flex-col justify-between transition-all hover:border-[#0B5ED7]/50 group relative ${
                  pkg.isActive
                    ? "border-slate-200/80 dark:border-[rgba(148,163,184,0.18)]"
                    : "border-slate-200/60 dark:border-slate-800 opacity-75"
                }`}
              >
                <div className="space-y-4">
                  {/* Top Bar in Card */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isOrganizer
                            ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                            : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                        }`}
                      >
                        {isOrganizer ? <Trophy size={11} /> : <Sparkles size={11} />}
                        {isOrganizer ? "BAN TỔ CHỨC" : "THÍ SINH"}
                      </span>
                      <span className="font-mono text-[11px] font-black px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        #{pkg.packageCode}
                      </span>
                    </div>

                    {pkg.isActive ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2.5 py-0.5 rounded-full">
                        <CheckCircle2 size={12} /> Đang bán
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-full">
                        <XCircle size={12} /> Tạm ngưng
                      </span>
                    )}
                  </div>

                  {/* Package Name & Price */}
                  <div>
                    <h3 className="text-lg font-black text-slate-900 dark:text-slate-100 tracking-tight">
                      {pkg.packageName}
                    </h3>
                    <div className="mt-2 flex items-baseline gap-1.5">
                      <span className="text-2xl font-black text-[#0B5ED7]">
                        {pkg.priceVnd.toLocaleString("vi-VN")}
                      </span>
                      <span className="text-xs font-bold text-slate-400">
                        {pkg.currency || "VND"}
                      </span>
                    </div>
                  </div>

                  {/* Entitlement Details */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#090E19] space-y-2 border border-slate-100 dark:border-slate-800/80 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">
                        {isOrganizer ? "Quyền tạo giải đấu:" : "Số lượt tranh biện AI:"}
                      </span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {pkg.grantedUses.toLocaleString("vi-VN")}{" "}
                        {isOrganizer ? "giải" : "lượt"}
                      </span>
                    </div>

                    {isOrganizer && (
                      <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/60 dark:border-slate-800">
                        <span className="text-slate-500">Quy mô giải áp dụng:</span>
                        <span className="font-bold text-amber-600 dark:text-amber-400">
                          {pkg.competitionScale
                            ? SCALE_LABELS[pkg.competitionScale] || pkg.competitionScale
                            : "—"}
                        </span>
                      </div>
                    )}

                    {!isOrganizer && (
                      <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/60 dark:border-slate-800">
                        <span className="text-slate-500">Đơn giá mỗi lượt:</span>
                        <span className="font-bold text-[#0B5ED7]">
                          {pkg.grantedUses > 0
                            ? `${Math.round(pkg.priceVnd / pkg.grantedUses).toLocaleString("vi-VN")} đ/lượt`
                            : "—"}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="mt-5 pt-3.5 border-t border-slate-100 dark:border-[rgba(148,163,184,0.12)] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(pkg)}
                    disabled={actionLoading}
                    className={`inline-flex items-center gap-1 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                      pkg.isActive
                        ? "text-slate-500 hover:text-rose-600"
                        : "text-[#0B5ED7] hover:text-[#0a4fb4]"
                    }`}
                    title={pkg.isActive ? "Nhấn để tạm ngưng gói" : "Nhấn để mở bán gói"}
                  >
                    {pkg.isActive ? (
                      <>
                        <ToggleRight size={18} className="text-blue-600" />
                        <span>Đang bán</span>
                      </>
                    ) : (
                      <>
                        <ToggleLeft size={18} className="text-slate-400" />
                        <span>Kích hoạt</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(pkg)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 text-[#0B5ED7] dark:text-blue-300 text-xs font-bold transition-all cursor-pointer active:scale-95"
                    >
                      <Edit3 size={13} />
                      <span>Sửa</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingPackage(pkg)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-600 dark:text-rose-300 text-xs font-bold transition-all cursor-pointer active:scale-95"
                      title="Xóa hoặc tạm ngưng gói"
                    >
                      <Trash2 size={13} />
                      <span>Xóa</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Thêm / Chỉnh sửa gói dịch vụ */}
      {(isCreateModalOpen || editingPackage) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white dark:bg-[#0F1726] w-full max-w-lg rounded-3xl border border-slate-200 dark:border-[rgba(148,163,184,0.18)] shadow-2xl p-6 space-y-4 animate-scale-up">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[rgba(148,163,184,0.12)]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0B5ED7] flex items-center justify-center">
                  {editingPackage ? <Edit3 size={16} /> : <CreditCard size={16} />}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {editingPackage
                    ? `Chỉnh sửa gói dịch vụ #${editingPackage.packageId}`
                    : "Thêm gói dịch vụ mới"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCreateModalOpen(false);
                  setEditingPackage(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={editingPackage ? handleEditSubmit : handleCreateSubmit}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Đối tượng áp dụng <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formData.packageType}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      packageType: e.target.value as AdminServicePackageType,
                    })
                  }
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/20 focus:border-[#0B5ED7]"
                >
                  <option value="DEBATER">Người tranh biện — Gói lượt Tranh biện AI</option>
                  <option value="ORGANIZER">Ban tổ chức — Gói quyền tổ chức giải đấu</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Mã định danh gói <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={formData.packageType === "ORGANIZER" ? "VD: ORG_MEDIUM_1" : "VD: DEBATER_10"}
                    value={formData.packageCode}
                    onChange={(e) =>
                      setFormData({ ...formData, packageCode: e.target.value.toUpperCase() })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/20 focus:border-[#0B5ED7]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Giá bán (VNĐ) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={1000}
                    step={1000}
                    value={formData.priceVnd}
                    onChange={(e) => setFormData({ ...formData, priceVnd: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/20 focus:border-[#0B5ED7]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Tên gói hiển thị <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder={
                    formData.packageType === "ORGANIZER"
                      ? "VD: Gói Tổ chức giải Quy mô Vừa"
                      : "VD: Gói 10 lượt Tranh biện AI"
                  }
                  value={formData.packageName}
                  onChange={(e) => setFormData({ ...formData, packageName: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/20 focus:border-[#0B5ED7]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {formData.packageType === "ORGANIZER"
                      ? "Số lượt tạo giải"
                      : "Số lượt Tranh biện AI"}{" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={formData.grantedUses}
                    onChange={(e) =>
                      setFormData({ ...formData, grantedUses: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/20 focus:border-[#0B5ED7]"
                  />
                </div>

                {formData.packageType === "ORGANIZER" && (
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Quy mô giải đấu <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={formData.competitionScale}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          competitionScale: e.target.value as AdminCompetitionScale,
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#090E19] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/20 focus:border-[#0B5ED7]"
                    >
                      <option value="SMALL">Nhỏ</option>
                      <option value="MEDIUM">Trung bình</option>
                      <option value="LARGE">Lớn</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.isActive}
                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                    className="w-4 h-4 accent-[#0B5ED7] rounded cursor-pointer"
                  />
                  <span className="font-bold text-slate-700 dark:text-slate-300">
                    Mở bán gói này ngay trên hệ thống thanh toán PayOS
                  </span>
                </label>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-[rgba(148,163,184,0.12)]">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreateModalOpen(false);
                    setEditingPackage(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition-colors cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-2 rounded-xl bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white font-bold transition-colors shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {actionLoading && <RefreshCw size={13} className="animate-spin" />}
                  <span>{editingPackage ? "Lưu thay đổi" : "Tạo gói dịch vụ"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Xác nhận xóa gói dịch vụ */}
      {deletingPackage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white dark:bg-[#0F1726] w-full max-w-md rounded-3xl border border-slate-200 dark:border-[rgba(148,163,184,0.18)] shadow-2xl p-6 space-y-4 animate-scale-up">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[rgba(148,163,184,0.12)]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center">
                  <Trash2 size={16} />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Xóa gói dịch vụ
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeletingPackage(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <p>
                Bạn có chắc muốn xóa gói{" "}
                <strong className="text-slate-900 dark:text-slate-100">
                  {deletingPackage.packageName} (#{deletingPackage.packageCode})
                </strong>
                ?
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                Nếu gói này đã có người mua hoặc quyền lợi liên kết, hệ thống sẽ tự động chuyển sang
                trạng thái <strong>Tạm ngưng bán</strong> để bảo toàn lịch sử giao dịch.
              </p>
            </div>

            <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-[rgba(148,163,184,0.12)]">
              <button
                type="button"
                onClick={() => setDeletingPackage(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                {actionLoading && <RefreshCw size={13} className="animate-spin" />}
                <span>Xác nhận xóa</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PaymentManagement;
