import React, { useCallback, useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { resolveAvatarUrl } from "../../utils/avatarImage";
import { useAuth } from "../../hooks/useAuth";
import { isJudgeOnly, JUDGE_HOME } from "../../utils/judgeOnly";
import { JUDGE_COMPETITIONS_PATH } from "../../pages/judge/judgeLogic";
import { ROLES } from "../../utils/constants";
import {
  ACTIVE_DEBATE_CHANGED_EVENT,
  readActiveDebateSession,
} from "../../hooks/useDebateNavigationGuard";
import AppLogo from "../common/AppLogo";
import { UserCodeTag } from "../common/UserCode";
import { getAvailableWorkspaces, resolveActiveWorkspace } from "../../utils/roleRedirect";
import organizerApi from "../../api/organizerApi";
import adminApi from "../../api/adminApi";
import { useNotificationCreated } from "../../hooks/useNotificationCreated";
import { MATCHES_PATH, matchesTabPath, parseMatchTab } from "../../constants/matchesRoutes";
import {
  LayoutDashboard,
  BookOpen,
  Bot,
  Swords,
  User as UserIcon,
  Settings,
  Calendar,
  Trophy,
  Award,
  ClipboardCheck,
  Users,
  CreditCard,
  Sliders,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Database,
  Gavel,
  ShieldCheck,
  ChevronDown,
  Library,
  Activity,
  LucideIcon,
} from "lucide-react";

export interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  /** A group: the header opens/closes these links. */
  children?: { label: string; path: string }[];
  /** A count next to the label (red when something is overdue) */
  badge?: { count: number; urgent: boolean };
}

const OPEN_GROUPS_KEY = "adpp_sidebar_open_groups";
const readOpenGroups = (): Record<string, boolean> => {
  try {
    const saved = JSON.parse(localStorage.getItem(OPEN_GROUPS_KEY) || "{}");
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
};

interface NavSection {
  title?: string;
  items: NavItem[];
}

const DESKTOP_QUERY = "(min-width: 1024px)";
/** lg and up: where the icon-only sidebar exists (on a phone the menu is a drawer, always labelled). */
const useIsDesktop = () => {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window === "undefined" || typeof window.matchMedia !== "function" ? true : window.matchMedia(DESKTOP_QUERY).matches
  );
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => setIsDesktop(mq.matches);
    onChange();
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return isDesktop;
};

const Sidebar: React.FC<SidebarProps> = ({
  isOpen = false,
  onClose,
  isCollapsed: collapsedChoice = false,
  onToggleCollapse,
}) => {
  const isDesktop = useIsDesktop();
  // The mobile drawer always shows the names (and its close button), whatever was chosen on a desktop
  const isCollapsed = collapsedChoice && isDesktop;
  const { user, role } = useAuth();
  const location = useLocation();
  const [activeDebateVersion, setActiveDebateVersion] = useState(0);
  const availableWorkspaces = getAvailableWorkspaces(user);
  const activeWorkspace = resolveActiveWorkspace(location.pathname, user, role);
  const hasDualWorkspace =
    availableWorkspaces.includes("Debater") && availableWorkspaces.includes("Organizer");
  // A debater sees the organizer links once they own or judge a competition
  const isDebater = activeWorkspace === "Debater";
  const [organizesSomething, setOrganizesSomething] = useState(false);

  useEffect(() => {
    if (!user || !isDebater) return;
    let cancelled = false;
    organizerApi
      .getMyCompetitions()
      .then((res) => {
        if (!cancelled) setOrganizesSomething(Boolean(res?.success && Array.isArray(res.data) && res.data.length > 0));
      })
      .catch(() => {
        if (!cancelled) setOrganizesSomething(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, isDebater]);
  // Admin: how many competitions wait for approval (and whether one is overdue), kept fresh by notifications
  const isAdmin = role === ROLES.ADMIN;
  const [reviewQueue, setReviewQueue] = useState({ pending: 0, overdue: 0 });
  const refreshReviewQueue = useCallback(() => {
    if (!user || !isAdmin) return;
    adminApi
      .getCompetitionReviews({ status: "Pending", page: 1, pageSize: 1 })
      .then((res) => {
        if (res?.success && res.data) setReviewQueue({ pending: res.data.pendingCount ?? 0, overdue: res.data.overdueCount ?? 0 });
      })
      .catch(() => {});
  }, [user, isAdmin]);
  useEffect(() => {
    refreshReviewQueue();
  }, [refreshReviewQueue, location.pathname]);
  useNotificationCreated((n) => {
    if (n.type === "COMPETITION_REVIEW_SUBMITTED") refreshReviewQueue();
  });

  const organizerItems: NavItem[] = [
    // Two places: each competition (its tabs run the matches) and grading (waiting + history)
    { label: "Quản lý giải đấu", path: "/organizer/competitions", icon: Trophy },
    { label: "Chấm điểm", path: "/organizer/judging", icon: Gavel },
  ];

  useEffect(() => {
    const onActiveDebateChanged = () => setActiveDebateVersion((v) => v + 1);
    window.addEventListener(ACTIVE_DEBATE_CHANGED_EVENT, onActiveDebateChanged);
    return () => window.removeEventListener(ACTIVE_DEBATE_CHANGED_EVENT, onActiveDebateChanged);
  }, []);

  // All debate rooms share `/debater/debate/:sessionId`, so resolve the real sidebar tab from query ?mode= or active session metadata
  const debateRoomMatch = location.pathname.match(/^\/debater\/debate\/([^/]+)/);
  const overrideDebateActivePath = (() => {
    void activeDebateVersion;
    if (!debateRoomMatch) return null;
    const roomSessionId = debateRoomMatch[1];
    const queryMode = new URLSearchParams(location.search).get("mode")?.toLowerCase();
    const storedMeta = readActiveDebateSession();
    const resolvedMode =
      queryMode ||
      (storedMeta && storedMeta.sessionId === roomSessionId ? storedMeta.mode : null);

    if (resolvedMode === "1v1" || resolvedMode === "p2p") return matchesTabPath("1v1");
    if (resolvedMode === "2v2" || resolvedMode === "team") return matchesTabPath("2v2");
    if (resolvedMode === "competition") return "/debater/competitions";
    return "/debater/debate";
  })();

  const getSections = (): NavSection[] => {
    if (activeWorkspace === "Admin") {
      return [
        {
          title: "TỔNG QUAN & QUẢN TRỊ",
          items: [
            { label: "Bảng điều khiển", path: "/admin/dashboard", icon: LayoutDashboard },
            { label: "Quản lý người dùng", path: "/admin/users", icon: Users },
            { label: "Quản lý chủ đề", path: "/admin/topics", icon: BookOpen },
            { label: "Kho tri thức & Dẫn chứng", path: "/admin/knowledge-base", icon: Database },
          ],
        },
        {
          title: "HOẠT ĐỘNG & TÀI CHÍNH",
          items: [
            { label: "Quản lý sự kiện", path: "/admin/events", icon: Calendar },
            { label: "Quản lý cuộc thi", path: "/admin/competitions", icon: Trophy },
            {
              label: "Duyệt giải đấu",
              path: "/admin/competition-reviews",
              icon: ClipboardCheck,
              badge: reviewQueue.pending > 0 ? { count: reviewQueue.pending, urgent: reviewQueue.overdue > 0 } : undefined,
            },
            { label: "Quản lý chứng nhận", path: "/admin/certificates", icon: Award },
            { label: "Quản lý giao dịch", path: "/admin/payments", icon: CreditCard },
            { label: "Nhật ký & Giám sát", path: "/admin/audit-monitoring", icon: Activity },
            { label: "Cấu hình hệ thống", path: "/admin/system", icon: Sliders },
          ],
        },
      ];
    }

    // A judge-only account (created by a judge invitation): its assigned matches and its profile, nothing else
    if (activeWorkspace === "Organizer" && isJudgeOnly(user)) {
      return [
        {
          title: "GIÁM KHẢO",
          items: [
            { label: "Giải đấu", path: JUDGE_COMPETITIONS_PATH, icon: Trophy },
            { label: "Trận được phân công", path: JUDGE_HOME, icon: Gavel },
            { label: "Hồ sơ cá nhân", path: "/organizer/profile", icon: UserIcon },
          ],
        },
      ];
    }

    if (activeWorkspace === "Organizer") {
      return [
        {
          title: "BAN TỔ CHỨC",
          items: [
            { label: "Tổng quan", path: "/organizer/dashboard", icon: LayoutDashboard },
            { label: "Xác minh hồ sơ", path: "/organizer/verification", icon: ShieldCheck },
            ...organizerItems,
            { label: "Kho tri thức & Dẫn chứng", path: "/organizer/knowledge-base", icon: Database },
            { label: "Gói tổ chức & Thanh toán", path: "/organizer/payments", icon: CreditCard },
          ],
        },
      ];
    }

    // Default Debater
    return [
      {
        title: "LUYỆN TẬP & THI ĐẤU",
        items: [
          { label: "Bảng điều khiển", path: "/debater/dashboard", icon: LayoutDashboard },
          { label: "Chủ đề tranh biện", path: "/debater/topics", icon: BookOpen },
          { label: "Ngân hàng dẫn chứng", path: "/debater/evidence", icon: Library },
          { label: "Tranh biện với AI", path: "/debater/debate", icon: Bot },
          {
            label: "Thi đấu trực tuyến",
            path: MATCHES_PATH,
            icon: Swords,
            children: [
              { label: "Danh sách các trận đấu", path: matchesTabPath("rooms") },
              { label: "Tranh biện 1 vs 1", path: matchesTabPath("1v1") },
              { label: "Tranh biện 2 vs 2", path: matchesTabPath("2v2") },
            ],
          },
          { label: "Giải đấu & Cuộc thi", path: "/debater/competitions", icon: Trophy },
          { label: "Chứng nhận của tôi", path: "/debater/certificates", icon: Award },
          { label: "Sự kiện học tập", path: "/debater/events", icon: Calendar },
        ],
      },
      {
        title: "TÀI CHÍNH & CÁ NHÂN",
        items: [
          { label: "Gói lượt & Quyền", path: "/debater/payments", icon: CreditCard },
          { label: "Hồ sơ cá nhân", path: "/debater/profile", icon: UserIcon },
          { label: "Cài đặt & Tùy chọn", path: "/debater/settings", icon: Settings },
        ],
      },
      ...(organizesSomething ? [{ title: "BAN TỔ CHỨC", items: organizerItems }] : []),
    ];
  };

  const sections = getSections();

  // ── A group (e.g. "Thi đấu trực tuyến"): a header that opens/closes its links ──
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(readOpenGroups);
  const currentMatchPath =
    location.pathname === MATCHES_PATH
      ? matchesTabPath(parseMatchTab(new URLSearchParams(location.search).get("tab")))
      : null;
  const activeChildPath = overrideDebateActivePath ?? currentMatchPath;

  const toggleGroup = (path: string, open: boolean) =>
    setOpenGroups((prev) => {
      const next = { ...prev, [path]: open };
      try {
        localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify(next));
      } catch {
        /* the choice is just not remembered */
      }
      return next;
    });

  const renderGroup = (item: NavItem) => {
    const Icon = item.icon;
    const children = item.children ?? [];
    const groupActive = children.some((c) => c.path === activeChildPath);
    // Open by default while one of its pages is open
    const open = openGroups[item.path] ?? groupActive;
    const listId = `sidebar-group-${item.path.replace(/\W+/g, "-")}`;

    // Icon-only sidebar: the header is a link to the page, its name in the tooltip
    if (isCollapsed) {
      return (
        <Link
          key={item.path}
          to={item.path}
          title={item.label}
          aria-current={groupActive ? "page" : undefined}
          onClick={() => onClose?.()}
          className={`group relative flex h-11 w-full cursor-pointer items-center justify-center rounded-ap-md transition-colors duration-(--t-fast) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
            groupActive ? "bg-accent-soft font-medium text-accent" : "text-label-secondary hover:bg-canvas-secondary hover:text-label"
          }`}
        >
          <Icon size={19} className="shrink-0" aria-hidden="true" />
          <span className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-ap-sm bg-slate-900 px-3 py-1.5 text-(length:--text-caption) font-medium text-white opacity-0 shadow-ap-md transition-opacity duration-(--t-fast) group-hover:opacity-100">
            {item.label}
          </span>
        </Link>
      );
    }

    return (
      <div key={item.path}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          onClick={() => toggleGroup(item.path, !open)}
          className={`relative flex h-11 w-full cursor-pointer items-center rounded-ap-md px-(--s-3) text-left transition-colors duration-(--t-fast) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
            groupActive && !open
              ? "bg-accent-soft font-medium text-accent"
              : groupActive
                ? "font-medium text-label hover:bg-canvas-secondary"
                : "text-label-secondary hover:bg-canvas-secondary hover:text-label"
          }`}
        >
          {groupActive && !open && (
            <span aria-hidden="true" className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-full bg-accent" />
          )}
          <Icon size={19} className="shrink-0" aria-hidden="true" />
          <span className="ml-(--s-3) flex-1 truncate text-(length:--text-callout)">{item.label}</span>
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={`shrink-0 text-label-tertiary transition-transform duration-(--t-base) ease-ap motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
          />
        </button>

        {open && (
          <ul id={listId} className="ml-[21px] mt-1 space-y-0.5 border-l border-separator pl-(--s-2)">
            {children.map((child) => {
              const active = child.path === activeChildPath;
              return (
                <li key={child.path}>
                  <Link
                    to={child.path}
                    aria-current={active ? "page" : undefined}
                    onClick={() => onClose?.()}
                    className={`flex min-h-10 cursor-pointer items-center rounded-ap-md px-(--s-3) text-(length:--text-callout) transition-colors duration-(--t-fast) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                      active ? "bg-accent-soft font-medium text-accent" : "text-label-secondary hover:bg-canvas-secondary hover:text-label"
                    }`}
                  >
                    <span className="truncate">{child.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  };

  const renderLink = (item: NavItem) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.path}
        to={item.path}
        title={item.label}
        onClick={() => onClose?.()}
        className={({ isActive }) => {
          const effectiveActive = overrideDebateActivePath
            ? item.path === overrideDebateActivePath
            : isActive;
          return `group relative flex h-11 cursor-pointer items-center rounded-ap-md transition-colors duration-(--t-fast) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
            isCollapsed ? "w-full justify-center" : "px-(--s-3)"
          } ${
            effectiveActive
              ? "bg-accent-soft font-medium text-accent"
              : "text-label-secondary hover:bg-canvas-secondary hover:text-label"
          }`;
        }}
      >
        {({ isActive }) => {
          const effectiveActive = overrideDebateActivePath
            ? item.path === overrideDebateActivePath
            : isActive;
          return (
            <>
              {/* The mark of the open tab */}
              {effectiveActive && !isCollapsed && (
                <span aria-hidden="true" className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-full bg-accent" />
              )}
              <Icon size={19} className="shrink-0" aria-hidden="true" />
              {!isCollapsed && <span className="ml-(--s-3) truncate text-(length:--text-callout)">{item.label}</span>}
              {item.badge && (
                <span
                  data-testid="nav-badge"
                  data-urgent={item.badge.urgent ? "true" : "false"}
                  aria-label={`${item.badge.count} đang chờ${item.badge.urgent ? ", có giải quá hạn" : ""}`}
                  className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-(length:--text-caption) font-semibold tabular-nums text-white ${
                    isCollapsed ? "absolute right-1.5 top-1.5" : "ml-auto"
                  } ${item.badge.urgent ? "bg-ap-danger" : "bg-accent"}`}
                >
                  {item.badge.count > 99 ? "99+" : item.badge.count}
                </span>
              )}

              {isCollapsed && (
                <span className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-ap-sm bg-slate-900 px-3 py-1.5 text-(length:--text-caption) font-medium text-white opacity-0 shadow-ap-md transition-opacity duration-(--t-fast) group-hover:opacity-100">
                  {item.label}
                </span>
              )}
            </>
          );
        }}
      </NavLink>
    );
  };

  const getProfilePath = () => {
    if (activeWorkspace === "Admin") return "/admin/profile";
    if (activeWorkspace === "Organizer") return "/organizer/profile";
    return "/debater/profile";
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-(--scrim) backdrop-blur-xs lg:hidden animate-fade-in motion-reduce:animate-none"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Main Sidebar */}
      <aside
        aria-label="Điều hướng chính"
        className={`fixed top-0 bottom-0 left-0 z-50 flex select-none flex-col justify-between border-r border-separator bg-elevated transition-[transform,width] duration-(--t-slow) ease-ap ${
          isOpen ? "translate-x-0 w-[264px]" : "-translate-x-full lg:translate-x-0"
        } ${isCollapsed ? "lg:w-[76px]" : "lg:w-[264px]"}`}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Brand header */}
          <div
            className={`flex shrink-0 items-center ${isCollapsed ? "flex-col gap-0.5 px-2 py-(--s-2)" : "h-16 justify-between px-(--s-5)"}`}
          >
            {isCollapsed ? (
              <>
                <NavLink
                  to="/"
                  aria-label="ADPP – Trang chủ"
                  className="flex h-10 w-10 items-center justify-center rounded-ap-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
                >
                  <AppLogo size={22} />
                </NavLink>
                {/* Always visible: the way back to the labelled sidebar */}
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  aria-label="Mở rộng thanh bên"
                  className="group relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-ap-md text-label-secondary transition-colors duration-(--t-fast) hover:bg-canvas-secondary hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40"
                >
                  <PanelLeftOpen size={18} aria-hidden="true" />
                  <span className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-ap-sm bg-slate-900 px-2.5 py-1.5 text-(length:--text-caption) font-medium text-white opacity-0 shadow-ap-md transition-opacity duration-(--t-fast) group-hover:opacity-100 group-focus-visible:opacity-100">
                    Mở rộng thanh bên
                  </span>
                </button>
              </>
            ) : (
              <>
                <NavLink
                  to="/"
                  className="flex min-w-0 items-center gap-(--s-3) rounded-ap-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
                >
                  <AppLogo size={28} className="shrink-0" />
                  <div className="flex min-w-0 flex-col">
                    <span className="text-(length:--text-callout) font-semibold leading-tight tracking-tight">ADPP</span>
                    <span className="text-[11px] leading-none text-label-tertiary">Tranh biện AI</span>
                  </div>
                </NavLink>

                <div className="flex items-center gap-1">
                  {onToggleCollapse && (
                    <button
                      type="button"
                      onClick={onToggleCollapse}
                      aria-label="Thu gọn thanh bên"
                      title="Thu gọn thanh bên"
                      className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full text-label-tertiary transition-colors hover:bg-canvas-secondary hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 lg:flex"
                    >
                      <PanelLeftClose size={17} aria-hidden="true" />
                    </button>
                  )}
                  {onClose && (
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Đóng menu"
                      title="Đóng menu"
                      className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-label-tertiary hover:bg-canvas-secondary hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 lg:hidden"
                    >
                      <X size={18} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Navigation: each entry is a tab of the app */}
          <nav className={`sidebar-scroll flex-1 space-y-(--s-5) py-(--s-3) ${isCollapsed ? "px-2" : "px-(--s-3)"}`}>
            {sections.map((sec, secIdx) => (
              <div key={secIdx} className="space-y-1">
                {!isCollapsed && sec.title && (
                  <div className="px-(--s-3) pb-(--s-2) text-[11px] font-medium uppercase tracking-wider text-label-tertiary">
                    {sec.title}
                  </div>
                )}

                {sec.items.map((item) => (item.children ? renderGroup(item) : renderLink(item)))}
              </div>
            ))}
          </nav>
        </div>

        {/* Bottom: workspace switcher (dual role) + user */}
        {hasDualWorkspace && !isCollapsed && (
          <div className="shrink-0 border-t border-separator px-(--s-3) py-2" data-testid="workspace-switcher">
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-label-tertiary">
              Không gian làm việc
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-ap-md bg-canvas-secondary p-1">
              <Link
                to="/debater/dashboard"
                onClick={onClose}
                className={`rounded-ap-sm px-2 py-1.5 text-center text-[11px] font-medium transition-colors ${
                  activeWorkspace === "Debater"
                    ? "bg-elevated text-accent shadow-xs"
                    : "text-label-secondary hover:text-label"
                }`}
              >
                Người tranh biện
              </Link>
              <Link
                to="/organizer/dashboard"
                onClick={onClose}
                className={`rounded-ap-sm px-2 py-1.5 text-center text-[11px] font-medium transition-colors ${
                  activeWorkspace === "Organizer"
                    ? "bg-elevated text-accent shadow-xs"
                    : "text-label-secondary hover:text-label"
                }`}
              >
                Người tổ chức
              </Link>
            </div>
          </div>
        )}

        <div className={`shrink-0 border-t border-separator ${isCollapsed ? "p-2" : "p-(--s-3)"}`}>
          {(() => {
            const effectiveAvatar =
              resolveAvatarUrl(user?.avatarUrl) ||
              resolveAvatarUrl(user?.email ? localStorage.getItem(`adpp_user_avatar_${user.email}`) : null);
            const displayName = user?.fullName || user?.email?.split("@")[0] || "Người dùng";

            return (
              <NavLink
                to={getProfilePath()}
                title={displayName}
                className={`group relative flex min-h-11 cursor-pointer items-center rounded-ap-md bg-canvas-secondary transition-colors duration-(--t-fast) hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                  isCollapsed ? "justify-center p-1.5" : "gap-(--s-3) p-(--s-2)"
                }`}
              >
                {effectiveAvatar ? (
                  <img src={effectiveAvatar} alt={displayName} className="h-9 w-9 shrink-0 rounded-full object-cover" />
                ) : (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-(--accent) to-(--accent-2) text-(length:--text-callout) font-semibold text-accent-contrast">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                )}

                {!isCollapsed && (
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-(length:--text-callout) font-medium leading-tight">{displayName}</p>
                    <p className="truncate text-(length:--text-caption) text-label-secondary">{user?.email || ""}</p>
                    {/* Not copyable here: the whole card is a link to the profile (the profile has the copy button) */}
                    <div className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-(length:--text-caption) text-label-secondary">
                      <UserCodeTag code={user?.userCode} />
                    </div>
                  </div>
                )}

                {isCollapsed && (
                  <span className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-ap-sm bg-slate-900 px-3 py-2 text-(length:--text-caption) text-white opacity-0 shadow-ap-md transition-opacity duration-(--t-fast) group-hover:opacity-100">
                    <span className="block font-medium">{displayName}</span>
                    <span className="block text-slate-300">{user?.email || ""}</span>
                    <span className="block text-slate-300">
                      <UserCodeTag code={user?.userCode} />
                    </span>
                  </span>
                )}
              </NavLink>
            );
          })()}
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
