import React, { useEffect, useState } from "react";
import { Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import Footer from "./Footer";
import AppLogo from "../common/AppLogo";
import { useAuth } from "../../hooks/useAuth";
import { useTheme } from "../../hooks/useTheme";
import { Menu, Moon, Sun, X } from "lucide-react";
import UserAvatarDropdown from "./UserAvatarDropdown";
import { getAuthenticatedHomePath } from "../../utils/roleRedirect";

interface PublicNavItem {
  label: string;
  path: string;
  hash?: string;
  isPrimaryHome?: boolean;
}

const SECTION_LINKS: PublicNavItem[] = [
  { label: "Tranh biện là gì?", path: "/#tranh-bien-la-gi", hash: "tranh-bien-la-gi" },
  { label: "Demo AI", path: "/#demo-tranh-bien", hash: "demo-tranh-bien" },
  { label: "Khám phá ADPP", path: "/#kham-pha-adpp", hash: "kham-pha-adpp" },
  { label: "Kho đề tài", path: "/debater/topics" },
];

const PublicLayout: React.FC = () => {
  const { isAuthenticated, user, role, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { resolvedTheme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeHash, setActiveHash] = useState<string>("");

  const homeTarget = isAuthenticated ? getAuthenticatedHomePath(user, role) : "/";
  const homeLabel = isAuthenticated ? "Bảng điều khiển" : "Trang chủ";
  const navLinks: PublicNavItem[] = [
    { label: homeLabel, path: homeTarget, isPrimaryHome: true },
    ...SECTION_LINKS,
  ];

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 14);
      if (window.scrollY < 240 && location.pathname === "/") {
        setActiveHash("");
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname !== "/") {
      setActiveHash("");
      return;
    }

    const sectionIds = ["tranh-bien-la-gi", "demo-tranh-bien", "kham-pha-adpp"];
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (elements.length === 0 || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveHash(visible[0].target.id);
        }
      },
      { rootMargin: "-25% 0px -55% 0px", threshold: [0.1, 0.35] }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [location.pathname]);

  const handleNavClick = (e: React.MouseEvent, item: PublicNavItem) => {
    setMobileMenuOpen(false);
    if (item.isPrimaryHome && loading && !isAuthenticated) {
      e.preventDefault();
      return;
    }
    if (item.hash) {
      if (location.pathname === "/") {
        e.preventDefault();
        const targetEl = document.getElementById(item.hash);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
          setActiveHash(item.hash);
        }
      } else {
        navigate(`/#${item.hash}`);
      }
    } else if (item.path === "/" && location.pathname === "/") {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
      setActiveHash("");
    }
  };

  const handleLogoClick = (e: React.MouseEvent) => {
    if (loading && !isAuthenticated) {
      e.preventDefault();
    }
  };

  return (
    <div className="min-h-screen flex flex-col font-sans selection:bg-[#4F46E5] selection:text-white bg-[#F8FAFC] dark:bg-[#050A13] text-[#0F172A] dark:text-[#F8FAFC] transition-colors duration-200">
      {/* Sticky Navigation Bar with Glass Effect on Scroll */}
      <header
        className={`h-16 sm:h-18 px-4 sm:px-8 lg:px-12 sticky top-0 z-50 transition-all duration-200 ${
          scrolled
            ? "bg-white/85 dark:bg-[rgba(6,11,20,0.85)] backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80 shadow-sm"
            : "bg-white/70 dark:bg-[rgba(6,11,20,0.72)] backdrop-blur-md border-b border-slate-200/50 dark:border-slate-800/50"
        }`}
      >
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-3">
          {/* Brand */}
          <Link
            to={homeTarget}
            onClick={handleLogoClick}
            data-testid="public-logo-link"
            className="flex items-center gap-2.5 sm:gap-3 group shrink-0"
          >
            <AppLogo size={34} className="transition-transform duration-300 group-hover:scale-105" />
            <div className="flex flex-col">
              <span className="tracking-tight font-bold text-lg text-[#172554] dark:text-[#F8FAFC] leading-tight group-hover:text-[#4F46E5] dark:group-hover:text-[#22D3EE] transition-colors">
                ADPP
              </span>
              <span className="text-[10px] font-semibold text-[#4F46E5] dark:text-[#22D3EE] uppercase tracking-wider leading-none">
                NỀN TẢNG TRANH BIỆN AI
              </span>
            </div>
          </Link>

          {/* Desktop Links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold">
            {navLinks.map((item) => {
              const isHomeActive =
                item.isPrimaryHome && location.pathname === item.path && !activeHash;
              const isHashActive = Boolean(
                item.hash && location.pathname === "/" && activeHash === item.hash
              );
              const isRouteActive =
                !item.isPrimaryHome && !item.hash && location.pathname === item.path;
              const isActive = isHomeActive || isHashActive || isRouteActive;

              return (
                <Link
                  key={item.label}
                  to={item.path}
                  onClick={(e) => handleNavClick(e, item)}
                  className={`relative py-2 transition-colors duration-200 flex items-center gap-1.5 cursor-pointer ${
                    isActive
                      ? "text-[#4F46E5] dark:text-[#22D3EE]"
                      : "text-slate-600 dark:text-slate-300 hover:text-[#172554] dark:hover:text-white"
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#4F46E5] dark:bg-[#22D3EE] rounded-full" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white dark:bg-[#0D1422] hover:bg-slate-50 dark:hover:bg-[#131D30] border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-amber-400 transition-all duration-200 shadow-xs cursor-pointer active:scale-95"
              title={resolvedTheme === "dark" ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối"}
              aria-label={resolvedTheme === "dark" ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối"}
            >
              {resolvedTheme === "dark" ? (
                <Sun size={17} className="text-amber-400" />
              ) : (
                <Moon size={17} className="text-slate-600" />
              )}
            </button>

            {isAuthenticated ? (
              <UserAvatarDropdown />
            ) : (
              <div className="hidden sm:flex items-center gap-2.5">
                <Link
                  to="/login"
                  className="px-4 py-2 text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] hover:text-[#4F46E5] dark:hover:text-[#22D3EE] bg-white dark:bg-[#0D1422] hover:bg-slate-50 dark:hover:bg-[#131D30] border border-slate-200 dark:border-slate-700 rounded-full transition-all shadow-xs"
                >
                  Đăng nhập
                </Link>

                <Link
                  to="/register"
                  className="px-5 py-2 text-sm font-semibold bg-[#172554] hover:bg-[#4F46E5] dark:bg-[#4F46E5] dark:hover:bg-[#6366F1] text-white rounded-full transition-all shadow-md shadow-[#172554]/20 flex items-center gap-1.5"
                >
                  Bắt đầu ngay
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="lg:hidden w-9 h-9 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
              aria-label={mobileMenuOpen ? "Đóng menu điều hướng" : "Mở menu điều hướng"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden absolute left-0 right-0 top-full bg-white/95 dark:bg-[#0C131F]/95 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800 px-5 py-4 shadow-xl space-y-1.5">
            {navLinks.map((item) => (
              <Link
                key={item.label}
                to={item.path}
                onClick={(e) => handleNavClick(e, item)}
                className="block rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {item.label}
              </Link>
            ))}
            {!isAuthenticated && (
              <div className="pt-3 mt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2.5">
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2.5 text-center rounded-full border border-slate-200 dark:border-slate-700 text-sm font-semibold"
                >
                  Đăng nhập
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2.5 text-center rounded-full bg-[#172554] dark:bg-[#4F46E5] text-white text-sm font-semibold"
                >
                  Bắt đầu ngay
                </Link>
              </div>
            )}
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <Footer />
    </div>
  );
};

export default PublicLayout;
