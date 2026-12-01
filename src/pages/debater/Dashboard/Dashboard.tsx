import React, { useState, useEffect, useMemo } from "react";
import CompetitionTime from "../../../components/competition/common/CompetitionTime";
import { Link } from "react-router-dom";
import {
  BarChart2,
  Flame,
  ArrowRight,
  ChevronRight,
  Trophy,
  CalendarDays,
  User,
  Settings,
  Swords,
  Bot,
  Users,
  BookOpen,
  Wallet,
} from "lucide-react";
import CompetitionStatusBadge from "../../../components/competition/CompetitionStatusBadge";
import CompetitionTypeBadge from "../../../components/competition/CompetitionTypeBadge";
import { useAuth } from "../../../hooks/useAuth";
import { readActiveDebateSession } from "../../../hooks/useDebateNavigationGuard";
import competitionApi from "../../../api/competitionApi";
import { visibleToLearners } from "../../../utils/competitionVisibility";
import { debateApi } from "../../../api";
import { CompetitionListItem } from "../../../types";
import { countCompletedDebates } from "../../../utils/debateStats";
import { motion } from "framer-motion";
import learningProgress3D from "../../../assets/images/learning-progress-3d.webp";
import emptyState3D from "../../../assets/images/empty-state-3d.webp";
import aiOpponent3D from "../../../assets/images/ai-opponent-3d.webp";
import AdppMascot from "../../../components/common/AdppMascot";
import { matchesTabPath } from "../../../constants/matchesRoutes";
import AccountResourceOverview from "../../../components/payment/AccountResourceOverview";


type DashboardTab = "practice" | "competitions" | "account";

const DebaterDashboard: React.FC = () => {
  const { user } = useAuth();
  const [competitions, setCompetitions] = useState<CompetitionListItem[]>([]);
  const [debateCount, setDebateCount] = useState<number>(0);
  const [streakDays, setStreakDays] = useState<number>(0);
  const [loadingComps, setLoadingComps] = useState(false);
  const [tab, setTab] = useState<DashboardTab>("practice");

  useEffect(() => {
    const loadCompetitions = async () => {
      setLoadingComps(true);
      try {
        const res = await competitionApi.getCompetitions();
        if (res.success && res.data) {
          setCompetitions(visibleToLearners(res.data).slice(0, 6));
        }
      } catch {
        // Fallback silently if offline
      } finally {
        setLoadingComps(false);
      }
    };

    const loadDebateStats = async () => {
      try {
        const historyRes = await debateApi.getUserHistory();
        if (historyRes.success && Array.isArray(historyRes.data)) {
          setDebateCount(countCompletedDebates(historyRes.data));

          // Compute consecutive practice days streak from history dates
          const uniqueDays = Array.from(
            new Set(
              historyRes.data
                .filter((item) => item.createdAt)
                .map((item) => new Date(item.createdAt).toISOString().slice(0, 10))
            )
          ).sort((a, b) => (a > b ? -1 : 1));

          if (uniqueDays.length > 0) {
            let streak = 1;
            for (let i = 1; i < uniqueDays.length; i++) {
              const prevDate = new Date(uniqueDays[i - 1]);
              const currDate = new Date(uniqueDays[i]);
              const diffDays = Math.round((prevDate.getTime() - currDate.getTime()) / (1000 * 60 * 60 * 24));
              if (diffDays === 1) {
                streak += 1;
              } else {
                break;
              }
            }
            setStreakDays(streak);
          } else {
            setStreakDays(0);
          }
        }
      } catch {
        // Fallback silently
      }
    };

    loadCompetitions();
    loadDebateStats();
  }, []);

  const displayName = user?.fullName || user?.email?.split("@")[0] || "bạn";
  const activeDebateSession = useMemo(() => readActiveDebateSession(), []);

  const stats = [
    { value: competitions.length, label: "Giải đấu trên hệ thống", icon: Trophy },
    { value: debateCount, label: "Phiên tranh biện đã hoàn thành", icon: BarChart2 },
    { value: streakDays, label: "Ngày luyện tập liên tiếp", icon: Flame },
  ];

  // The first tile is the one thing to do; the others are the ways around it
  const practice = [
    { to: matchesTabPath("1v1"), title: "Tranh biện 1 vs 1", text: "Đấu với một người học khác theo luật WSDC.", icon: Swords },
    { to: matchesTabPath("2v2"), title: "Tranh biện 2 vs 2", text: "Phối hợp cùng đồng đội, gọi tiếng trong phút chuẩn bị.", icon: Users },
    { to: "/debater/topics", title: "Kho chủ đề", text: "Chọn kiến nghị và phe để bắt đầu.", icon: BookOpen },
    { to: "/debater/events", title: "Sự kiện học tập", text: "Hội thảo và buổi huấn luyện sắp tới.", icon: CalendarDays },
  ];

  const account = [
    { to: "/debater/profile", title: "Hồ sơ học viên", text: "Thông tin và kết quả của bạn", icon: User },
    { to: "/debater/payments", title: "Gói lượt & Thanh toán", text: "Quản lý lượt AI, quyền giải đấu và lịch sử PayOS", icon: Wallet },
    { to: "/debater/settings", title: "Cài đặt & Bảo mật", text: "Đổi mật khẩu và giao diện", icon: Settings },
  ];

  const tabs: { id: DashboardTab; label: string; count?: number }[] = [
    { id: "practice", label: "Luyện tập" },
    { id: "competitions", label: "Giải đấu", count: competitions.length },
    { id: "account", label: "Tài khoản" },
  ];

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    if (next >= 0) {
      event.preventDefault();
      setTab(tabs[next].id);
      document.getElementById(`dash-tab-${tabs[next].id}`)?.focus();
    }
  };

  const tile =
    "group flex flex-col justify-between gap-(--s-5) rounded-ap-xl p-(--s-6) shadow-ap-sm transition-[transform,box-shadow] duration-(--t-base) ease-ap hover:-translate-y-0.5 hover:shadow-ap-md motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30";
  const iconTile = "flex h-12 w-12 shrink-0 items-center justify-center rounded-ap-md bg-accent-soft text-accent";
  const learnMore =
    "inline-flex items-center gap-1 text-(length:--text-callout) font-medium text-accent";

  return (
    <div className="space-y-(--s-8)">
      {/* 1. Welcome Banner: clean EdTech hierarchy with real 3D illustration */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-gradient-to-br from-[#172554] via-[#1E3A8A] to-[#0E7490] p-6 sm:p-8 text-white shadow-xl"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-cyan-400/20 blur-3xl"
        />
        <div className="relative z-10 grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">Chào mừng trở lại</p>
              <h1 className="text-2xl sm:text-4xl font-bold leading-tight tracking-tight text-balance">
                Xin chào, {displayName}
              </h1>
              <p className="max-w-xl text-sm sm:text-base leading-relaxed text-slate-200">
                Sẵn sàng cho trận tranh biện tiếp theo? Vào thẳng với AI, hoặc chọn một cách luyện khác bên dưới.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/debater/debate"
                className="group inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm sm:text-base font-bold text-[#172554] shadow-md transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98]"
              >
                <span>Bắt đầu trận với AI</span>
                <ArrowRight size={18} className="transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transform-none" aria-hidden="true" />
              </Link>
              <Link
                to="/debater/competitions"
                className="inline-flex h-12 items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-5 text-sm font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/20"
              >
                Khám phá giải đấu <ChevronRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="hidden lg:col-span-5 lg:flex lg:items-center lg:justify-end gap-4">
            <AdppMascot mood="welcome" size="sm" />
            <img
              src={learningProgress3D}
              alt="Minh họa 3D tiến trình luyện tập tranh biện"
              className="h-44 w-auto rounded-ap-lg object-contain drop-shadow-[0_18px_28px_rgba(0,0,0,0.3)]"
            />
          </div>
        </div>
      </motion.div>

      {/* A debate that was left open comes first */}
      {activeDebateSession && (
        <div
          data-testid="dashboard-resume-banner"
          className="flex flex-col gap-(--s-3) rounded-ap-lg bg-accent-soft p-(--s-4) sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0">
            <p className="text-(length:--text-callout) font-semibold text-accent">Bạn đang có một phiên tranh biện chưa kết thúc</p>
            <p className="truncate text-(length:--text-callout) text-label-secondary">&ldquo;{activeDebateSession.topicTitle}&rdquo;</p>
          </div>
          <Link
            to={activeDebateSession.url}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-5) text-(length:--text-callout) font-medium text-accent-contrast transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40"
          >
            <span>Tiếp tục</span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* 2. Tài nguyên của bạn: đồng bộ từ CreditContext */}
      <AccountResourceOverview variant="dashboard" />

      {/* 3. Numbers: one surface, three columns, hairlines between */}
      <section aria-label="Thống kê của bạn" className="rounded-ap-xl border border-slate-200/70 dark:border-slate-800 bg-elevated shadow-ap-sm">
        <div className="grid grid-cols-1 divide-y divide-separator sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {stats.map(({ value, label, icon: Icon }) => (
            <div key={label} className="flex items-center justify-between gap-(--s-4) p-(--s-6)">
              <div>
                <div className="text-(length:--text-section) font-semibold leading-none tracking-(--tracking-display) tabular-nums text-[#172554] dark:text-white">{value}</div>
                <span className="mt-(--s-2) inline-block text-(length:--text-callout) text-label-secondary">{label}</span>
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-[#4F46E5] dark:text-[#22D3EE]">
                <Icon size={20} aria-hidden="true" />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Tabs */}
      <section className="space-y-(--s-6)">
        <div
          role="tablist"
          aria-label="Các mục của trang tổng quan"
          className="inline-flex max-w-full gap-1 overflow-x-auto rounded-ap-pill bg-canvas-secondary p-1"
        >
          {tabs.map((item, index) => (
            <button
              key={item.id}
              id={`dash-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              aria-controls={`dash-panel-${item.id}`}
              tabIndex={tab === item.id ? 0 : -1}
              onClick={() => setTab(item.id)}
              onKeyDown={(e) => onTabKeyDown(e, index)}
              className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-(--s-2) rounded-ap-pill px-(--s-5) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                tab === item.id ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
              }`}
            >
              <span>{item.label}</span>
              {item.count !== undefined && item.count > 0 && (
                <span className="rounded-full bg-accent-soft px-2 text-(length:--text-caption) text-accent">{item.count}</span>
              )}
            </button>
          ))}
        </div>

        {/* Luyện tập: a bento, one big tile and four small ones */}
        {tab === "practice" && (
          <div id="dash-panel-practice" role="tabpanel" aria-labelledby="dash-tab-practice" className="grid grid-cols-1 gap-(--s-4) md:grid-cols-2 lg:grid-cols-4">
            <Link
              to="/debater/debate"
              className={`${tile} bg-indigo-50/85 dark:bg-indigo-950/35 border border-indigo-200/70 dark:border-indigo-800/50 md:col-span-2 lg:row-span-2 lg:col-span-2`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#4F46E5] text-white shadow-sm">
                  <Bot size={24} aria-hidden="true" />
                </div>
                <img
                  src={aiOpponent3D}
                  alt="Tranh biện với AI"
                  className="h-28 w-auto object-contain drop-shadow-[0_10px_16px_rgba(79,70,229,0.2)] transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="space-y-(--s-2)">
                <h3 className="text-(length:--text-title) font-semibold leading-(--leading-tight) tracking-(--tracking-display)">Tranh biện với AI</h3>
                <p className="max-w-[420px] text-(length:--text-body) leading-(--leading-body) text-label-secondary">
                  Luyện một mình với đối thủ AI, chọn phe và độ khó, nhận điểm Rubric ngay sau mỗi lượt.
                </p>
                <span className={learnMore}>
                  Bắt đầu <ChevronRight size={16} className="transition-transform duration-(--t-base) group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
                </span>
              </div>
            </Link>

            {practice.map(({ to, title, text, icon: Icon }) => (
              <Link key={to} to={to} className={`${tile} bg-elevated`}>
                <div className={iconTile}>
                  <Icon size={22} aria-hidden="true" />
                </div>
                <div className="space-y-(--s-1)">
                  <h3 className="text-(length:--text-headline) font-semibold leading-(--leading-snug)">{title}</h3>
                  <p className="text-(length:--text-callout) leading-(--leading-body) text-label-secondary">{text}</p>
                </div>
              </Link>
            ))}
          </div>
        )}

        {tab === "competitions" && (
          <div id="dash-panel-competitions" role="tabpanel" aria-labelledby="dash-tab-competitions" className="space-y-(--s-5)">
            {loadingComps ? (
              <div role="status" aria-label="Đang tải dữ liệu giải đấu từ máy chủ" className="grid grid-cols-1 gap-(--s-4) md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="rounded-ap-xl bg-elevated p-(--s-6) shadow-ap-sm space-y-4">
                    <div className="h-5 w-28 rounded-full animate-adpp-shimmer" />
                    <div className="h-6 w-3/4 rounded-lg animate-adpp-shimmer" />
                    <div className="h-4 w-1/2 rounded-lg animate-adpp-shimmer" />
                  </div>
                ))}
              </div>
            ) : competitions.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-4 rounded-ap-xl bg-elevated p-(--s-8) text-center text-(length:--text-callout) text-label-secondary shadow-ap-sm">
                <img
                  src={emptyState3D}
                  alt="Chưa có giải đấu nào"
                  className="h-36 w-auto rounded-2xl object-cover shadow-sm"
                />
                <p className="max-w-md text-sm text-slate-600 dark:text-slate-300">
                  Hiện chưa có giải đấu nào được công bố. Hãy luyện tập trước với AI để sẵn sàng cho mùa giải sắp tới.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-(--s-4) md:grid-cols-2 lg:grid-cols-3">
                  {competitions.map((comp) => (
                    <article
                      key={comp.competitionId}
                      className="flex flex-col justify-between rounded-ap-xl bg-elevated p-(--s-6) shadow-ap-sm transition-[transform,box-shadow] duration-(--t-base) ease-ap hover:-translate-y-0.5 hover:shadow-ap-md motion-reduce:transform-none"
                    >
                      <div className="space-y-(--s-3)">
                        <div className="flex items-center justify-between gap-(--s-2)">
                          <CompetitionTypeBadge type={comp.competitionType} />
                          <CompetitionStatusBadge status={comp.status} />
                        </div>
                        <h3 className="line-clamp-2 text-(length:--text-headline) font-semibold leading-(--leading-snug)">{comp.title}</h3>
                        <CompetitionTime times={comp} className="text-(length:--text-callout) text-label-secondary" />
                      </div>
                      <div className="mt-(--s-5)">
                        <Link
                          to="/debater/competitions"
                          className={`${learnMore} min-h-10 hover:underline focus-visible:outline-none focus-visible:underline`}
                        >
                          Chi tiết giải đấu <ChevronRight size={16} aria-hidden="true" />
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
                <div>
                  <Link to="/debater/competitions" className={`${learnMore} min-h-10 hover:underline focus-visible:outline-none focus-visible:underline`}>
                    Xem tất cả ({competitions.length}) <ChevronRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              </>
            )}
          </div>
        )}

        {tab === "account" && (
          <div id="dash-panel-account" role="tabpanel" aria-labelledby="dash-tab-account" className="grid grid-cols-1 gap-(--s-4) sm:grid-cols-3">
            {account.map(({ to, title, text, icon: Icon }) => (
              <Link key={to} to={to} className={`${tile} bg-elevated`}>
                <div className={iconTile}>
                  <Icon size={22} aria-hidden="true" />
                </div>
                <div className="space-y-(--s-1)">
                  <h3 className="text-(length:--text-headline) font-semibold leading-(--leading-snug)">{title}</h3>
                  <p className="text-(length:--text-callout) leading-(--leading-body) text-label-secondary">{text}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default DebaterDashboard;
