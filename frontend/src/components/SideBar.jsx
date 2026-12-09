import { createElement, useContext, useEffect, useState, useCallback } from "react";
import { NavLink, Link } from "react-router-dom";
import { AuthContext } from "./Auth";
import api from "../api";
import { setIfChanged, useLiveRefresh } from "../hooks/useLiveRefresh";
import {
  LayoutDashboard,
  Package,
  CalendarCheck,
  Users,
  Info,
  Plane,
  BadgeCheck,
  Home,
  Palmtree,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: Home },
  { to: "/packages", label: "Packages", icon: LayoutDashboard },
  { to: "/booking/my/", label: "My Bookings", icon: CalendarCheck, authRequired: true },
  { to: "/guests/", label: "Guests", icon: Users, authRequired: true },
  { to: "/permit/", label: "Permit", icon: BadgeCheck, authRequired: true },
  { to: "/information", label: "Information", icon: Info },
  { to: "/travel", label: "Travel", icon: Plane },
];

export default function Sidebar({ collapsed, mobileOpen, onCloseMobile }) {
  const { theme, isAuthenticated } = useContext(AuthContext);
  const accent = theme?.themeColor || "#3b82f6";
  const [config, setConfig] = useState(null);

  const fetchConfig = useCallback(async (background = false) => {
    try {
      const res = await api.get(
        "/api/site-info/",
        background ? { suppressGlobalApiError: true } : undefined
      );
      setIfChanged(setConfig, res.data);
    } catch (err) {
      if (!background) console.error("Info config error:", err);
      else console.warn("Sidebar site-info live refresh failed:", err);
    }
  }, []);

  useEffect(() => {
    fetchConfig();
  }, [fetchConfig]);

  useLiveRefresh(() => fetchConfig(true), { interval: 60_000 });

  useEffect(() => {
    if (!mobileOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") onCloseMobile();
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.authRequired || isAuthenticated
  );

  const renderNavItems = (isMobile = false) =>
    visibleNavItems.map(({ to, label, icon }) => (
      <NavLink
        key={to}
        to={to}
        title={!isMobile && collapsed ? label : undefined}
        onClick={isMobile ? onCloseMobile : undefined}
        className={({ isActive }) =>
          `flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors duration-200 ${
            !isMobile && collapsed ? "justify-center" : ""
          } ${
            isActive
              ? "font-medium"
              : "font-normal text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-gray-800"
          }`
        }
        style={({ isActive }) =>
          isActive
            ? {
                backgroundColor: `color-mix(in srgb, ${accent} 14%, transparent)`,
                color: accent,
              }
            : undefined
        }
      >
        {createElement(icon, { className: "w-4 h-4 shrink-0", strokeWidth: 2 })}
        <span
          className={`truncate transition-all duration-300 ease-in-out overflow-hidden ${
            !isMobile && collapsed ? "w-0 opacity-0" : "w-auto opacity-100"
          }`}
        >
          {label}
        </span>
      </NavLink>
    ));

  return (
    <>
      <aside
        className={`relative hidden h-screen shrink-0 flex-col overflow-hidden bg-white shadow-lg transition-[width] duration-300 ease-in-out dark:bg-gray-900 md:flex ${
          collapsed ? "w-[68px]" : "w-64"
        }`}
      >
        <div
          className="absolute right-0 top-0 h-full w-[3px]"
          style={{
            background: `linear-gradient(to bottom, ${accent}, color-mix(in srgb, ${accent} 30%, transparent))`,
          }}
        />

        <div
          className={`relative flex min-h-[4rem] shrink-0 items-center transition-[padding] duration-300 ease-in-out ${
            collapsed ? "justify-center px-0" : "gap-2.5 px-4"
          }`}
        >
          <Link
            to="/"
            aria-label={config?.website_name || "Website Name"}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform hover:scale-105"
            style={{ backgroundColor: accent }}
          >
            <Palmtree aria-hidden="true" className="h-5 w-5 text-white" strokeWidth={1.5} />
          </Link>
          {!collapsed && (
            <span className="w-[10.5rem] flex-none whitespace-normal break-words font-inter text-base font-normal leading-tight tracking-tight text-neutral-900 dark:text-neutral-100">
              {config?.website_name || "Website Name"}
            </span>
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 -right-[3px] h-[3px]"
            style={{
              background: `linear-gradient(to left, ${accent}, color-mix(in srgb, ${accent} 30%, transparent))`,
            }}
          />
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-2">
          {renderNavItems()}
        </nav>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            aria-label="Close sidebar"
            className="absolute inset-0 h-full w-full bg-black/40"
            onClick={onCloseMobile}
          />
          <aside
            id="mobile-sidebar"
            className="absolute bottom-0 left-0 top-16 flex w-64 flex-col overflow-y-auto bg-white p-4 shadow-lg dark:bg-gray-900"
          >
            <div className="mb-6 flex items-center justify-between gap-3">
              <Link
                to="/"
                onClick={onCloseMobile}
                className="flex min-w-0 flex-1 items-center gap-3"
              >
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform hover:scale-105"
                  style={{ backgroundColor: accent }}
                >
                  <Palmtree aria-hidden="true" className="h-5 w-5 text-white" strokeWidth={1.5} />
                </span>
                <span className="min-w-0 flex-1 whitespace-normal break-words font-inter text-base font-normal leading-tight tracking-tight text-neutral-900 dark:text-neutral-100">
                  {config?.website_name || "Website Name"}
                </span>
              </Link>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close sidebar"
                className="shrink-0 rounded-lg p-1 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-gray-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-0.5">{renderNavItems(true)}</nav>
          </aside>
        </div>
      )}
    </>
  );
}