import { useContext, useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  Home,
  Users,
  MessageSquare,
  Clipboard,
  Ticket,
  Calendar,
  Star,
  Settings,
  CreditCard,
  MapPin,
  BarChart2,
  X,
  Ship,
  CheckCircle,
  Palmtree,
  ChevronDown,
} from "lucide-react";
import { AdminDataContext } from "../contexts/AdminDataContext";

const sections = [
  {
    title: "General",
    icon: Home,
    links: [
      { name: "Dashboard", to: "/dashboard", icon: Home },
      { name: "Users", to: "/users", icon: Users },
      { name: "Affiliate Messages", to: "/affiliate-messages", icon: MessageSquare },
    ],
  },
  {
    title: "Management",
    icon: Clipboard,
    links: [
      { name: "Packages", to: "/packages", icon: Clipboard },
      { name: "Events", to: "/events", icon: Calendar },
      { name: "Bookings", to: "/bookings", icon: Ticket },
      { name: "Affiliates", to: "/affiliates", icon: Users },
      { name: "Transport", to: "/transport", icon: Ship },
    ],
  },
  {
    title: "Tracking",
    icon: MapPin,
    links: [
      { name: "Guest Tracking", to: "/tracking", icon: MapPin },
      { name: "Permit Tracking", to: "/permit", icon: CheckCircle },
    ],
  
  },
  {
    title: "Reports",
    icon: BarChart2,
    links: [
      { name: "Ratings", to: "/ratings", icon: Star },
      { name: "Reports", to: "/reports", icon: BarChart2 },
      { name: "Billing", to: "/billing", icon: CreditCard },
      { name: "System Settings", to: "/systemsetting", icon: Settings },
    ],
  },
];

export default function Sidebar({
  open,
  mobileOpen,
  onCloseMobile,
}) {
  const { adminData } = useContext(AdminDataContext);
  const location = useLocation();
  const [expandedSections, setExpandedSections] = useState({
    General: true,
    Management: true,
    Tracking: false,
    Reports: true,
  });
  const siteName = adminData.site_configuration?.[0]?.website_name || "Website Name";
  const activeSectionTitle = sections.find((section) => section.links.some(({ to }) => (
    location.pathname === to || location.pathname.startsWith(`${to}/`)
  )))?.title;

  useEffect(() => {
    if (activeSectionTitle) {
      setExpandedSections((expanded) => (
        expanded[activeSectionTitle] ? expanded : { ...expanded, [activeSectionTitle]: true }
      ));
    }
  }, [activeSectionTitle]);

  const toggleSection = (title) => {
    setExpandedSections((expanded) => ({ ...expanded, [title]: !expanded[title] }));
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`relative h-full bg-white dark:bg-gray-900 shadow-lg transition-all duration-300 hidden md:flex flex-col flex-shrink-0 ${
          open ? "w-64" : "w-16"
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-0 h-full w-[3px]"
          style={{
            background: "linear-gradient(to bottom, var(--accent), color-mix(in srgb, var(--accent) 30%, transparent))",
          }}
        />
        <Link
          to="/dashboard"
          aria-label={siteName}
          title={!open ? siteName : undefined}
          className={`relative flex min-h-[68px] shrink-0 items-center ${
            open ? "gap-3 px-4" : "justify-center px-0"
          }`}
        >
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: "var(--accent)" }}
          >
            <Palmtree aria-hidden="true" className="h-5 w-5 text-white" strokeWidth={1.5} />
          </span>
          {open && (
            <span className="w-[10.5rem] flex-none whitespace-normal break-words font-inter text-base font-normal leading-tight tracking-tight text-gray-900 dark:text-gray-100">
              {siteName}
            </span>
          )}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 -right-[3px] h-[3px]"
            style={{
              background: "linear-gradient(to left, var(--accent), color-mix(in srgb, var(--accent) 30%, transparent))",
            }}
          />
        </Link>

        <nav className="no-scrollbar flex-1 overflow-y-auto p-2 space-y-4">
          {sections.map((section) => (
            <div key={section.title}>
              <button
                type="button"
                title={!open ? section.title : undefined}
                aria-expanded={expandedSections[section.title]}
                aria-controls={`admin-${section.title.toLowerCase()}-links`}
                onClick={() => toggleSection(section.title)}
                className={`flex w-full items-center rounded-lg px-2 py-1.5 text-sm transition-colors duration-200 ${
                  open ? "gap-3" : "justify-center"
                } ${
                  activeSectionTitle === section.title
                    ? "font-medium"
                    : "font-normal text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-gray-800"
                }`}
                style={activeSectionTitle === section.title
                  ? {
                      backgroundColor: "color-mix(in srgb, var(--accent) 14%, transparent)",
                      color: "var(--accent)",
                    }
                  : undefined}
              >
                <section.icon className="h-[18px] w-[18px] shrink-0" />
                {open && (
                  <>
                    <span className="flex-1 text-left">{section.title}</span>
                    <ChevronDown
                      aria-hidden="true"
                      className={`h-4 w-4 transition-transform ${expandedSections[section.title] ? "rotate-180" : ""}`}
                    />
                  </>
                )}
              </button>
              <div
                id={`admin-${section.title.toLowerCase()}-links`}
                className="mt-1 space-y-1"
              >
                {expandedSections[section.title] && section.links.map((link) => {
                  const Icon = link.icon;
                  return (
                    <NavLink
                      key={link.to}
                      to={link.to}
                      title={!open ? link.name : undefined}
                      className={({ isActive }) =>
                        `group flex items-center gap-3 rounded-lg p-2 transition-colors duration-200 ${
                        !open ? "justify-center" : ""
                        } ${
                        open ? "ml-4" : ""
                        } ${
                          isActive
                            ? "font-medium"
                            : "text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-gray-800"
                        }`
                      }
                      style={({ isActive }) =>
                        isActive
                          ? {
                              backgroundColor: "color-mix(in srgb, var(--accent) 14%, transparent)",
                              color: "var(--accent)",
                            }
                          : undefined
                      }
                    >
                      {() => (
                        <>
                          <Icon className="h-[18px] w-[18px] flex-shrink-0" />
                          {open && <span className="truncate">{link.name}</span>}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      {/* Mobile Sidebar */}
      {mobileOpen && (
        <aside className="no-scrollbar fixed inset-x-0 top-[68px] bottom-0 z-50 bg-white dark:bg-gray-900 shadow-lg flex flex-col p-4 overflow-y-auto animate-slideInLeft">
          <div className="flex items-center justify-between mb-6">
            <Link
              to="/dashboard"
              onClick={onCloseMobile}
              className="flex min-w-0 flex-1 items-center gap-3"
              aria-label={siteName}
            >
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: "var(--accent)" }}
              >
                <Palmtree aria-hidden="true" className="h-5 w-5 text-white" strokeWidth={1.5} />
              </span>
              <span className="min-w-0 flex-1 whitespace-normal break-words font-inter text-base font-normal leading-tight tracking-tight text-gray-900 dark:text-gray-100">
                {siteName}
              </span>
            </Link>
            <button onClick={onCloseMobile} aria-label="Close sidebar">
              <X className="w-6 h-6 text-gray-700 dark:text-gray-300" />
            </button>
          </div>

          <nav className="flex-1 space-y-4">
            {sections.map((section) => (
              <div key={section.title}>
                <button
                  type="button"
                  aria-expanded={expandedSections[section.title]}
                  aria-controls={`admin-mobile-${section.title.toLowerCase()}-links`}
                  onClick={() => toggleSection(section.title)}
                  className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-sm transition-colors duration-200 ${
                    activeSectionTitle === section.title
                      ? "font-medium"
                      : "font-normal text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-gray-800"
                  }`}
                  style={activeSectionTitle === section.title
                    ? {
                        backgroundColor: "color-mix(in srgb, var(--accent) 14%, transparent)",
                        color: "var(--accent)",
                      }
                    : undefined}
                >
                  <section.icon className="h-[18px] w-[18px] shrink-0" />
                  <span className="flex-1 text-left">{section.title}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`h-4 w-4 transition-transform ${expandedSections[section.title] ? "rotate-180" : ""}`}
                  />
                </button>
                <div
                  id={`admin-mobile-${section.title.toLowerCase()}-links`}
                  className="mt-1 space-y-1"
                >
                  {expandedSections[section.title] && section.links.map((link) => {
                    const Icon = link.icon;
                    return (
                      <NavLink
                        key={link.to}
                        to={link.to}
                        onClick={onCloseMobile}
                        className={({ isActive }) =>
                          `group flex items-center gap-3 p-2 rounded-lg transition-colors duration-200 ${
                            "ml-4"
                          } ${
                            isActive
                              ? "font-medium"
                              : "text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-gray-800"
                          }`
                        }
                        style={({ isActive }) =>
                          isActive
                            ? {
                                backgroundColor: "color-mix(in srgb, var(--accent) 14%, transparent)",
                                color: "var(--accent)",
                              }
                            : undefined
                        }
                      >
                        {() => (
                          <>
                            <Icon className="h-[18px] w-[18px] flex-shrink-0" />
                            <span className="truncate">{link.name}</span>
                          </>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </aside>
      )}
    </>
  );
}