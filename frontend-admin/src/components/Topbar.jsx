import { useLocation } from "react-router-dom";
import { useEffect, useState, useRef, useContext, useMemo } from "react";
import {
  Bell,
  Calendar as CalendarIcon,
  ChevronDown,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  User,
  BarChart2,
  CheckCircle,
  CreditCard,
  Home,
  MapPin,
  Package,
  Settings,
  Ship,
  Star,
  Ticket,
  Users,
  MessageSquare,
  X,
} from "lucide-react";
import { AdminDataContext } from "../contexts/AdminDataContext";
import { AuthContext } from "../contexts/AuthContext"; // Import AuthContext
import { Link } from "react-router-dom";
import NotificationBell from "./Notifications";
import Profile from "./Profile";
import api from "../api";
import AffiliateMessagesPopover from "./AffiliateMessagesPopover";
// Big Calendar Imports
import { Calendar as BigCalendar, dateFnsLocalizer } from "react-big-calendar";
import format from "date-fns/format";
import parse from "date-fns/parse";
import startOfWeek from "date-fns/startOfWeek";
import getDay from "date-fns/getDay";
import enUS from "date-fns/locale/en-US";
import "react-big-calendar/lib/css/react-big-calendar.css";

const PAGE_DETAILS = {
  dashboard: { title: "Dashboard", icon: Home },
  users: { title: "Users", icon: Users },
  packages: { title: "Packages", icon: Package },
  events: { title: "Events", icon: CalendarIcon },
  bookings: { title: "Bookings", icon: Ticket },
  affiliates: { title: "Affiliates", icon: Users },
  "affiliate-messages": { title: "Affiliate Messages", icon: MessageSquare },
  transport: { title: "Transport", icon: Ship },
  tracking: { title: "Guest Tracking", icon: MapPin },
  permit: { title: "Permit Tracking", icon: CheckCircle },
  ratings: { title: "Ratings", icon: Star },
  reports: { title: "Reports", icon: BarChart2 },
  billing: { title: "Billing", icon: CreditCard },
  fees: { title: "Fees", icon: CreditCard },
  systemsetting: { title: "System Settings", icon: Settings },
  profile: { title: "Profile", icon: User },
};


function DarkModeSwitch() {
  const { user, authTokens, updateDarkMode } = useContext(AuthContext);
  const [toggling, setToggling] = useState(false);

  const isDark = !!user?.darkMode;

  const handleToggle = async () => {
    if (toggling) return;
    setToggling(true);
    await updateDarkMode(!isDark);
    setToggling(false);
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={toggling}
      aria-label="Toggle dark mode"
      className={`relative w-11 h-6 rounded-full transition-colors duration-300 disabled:opacity-60 ${
        isDark ? "bg-[var(--accent)]" : "bg-gray-300"
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow flex items-center justify-center transition-transform duration-300 ${
          isDark ? "translate-x-5" : "translate-x-0"
        }`}
      >
        {isDark ? <Moon size={11} className="text-[var(--accent)]" /> : <Sun size={11} className="text-gray-400" />}
      </span>
    </button>
  );
}


export default function TopBar({
  sidebarExpanded,
  onToggleSidebar,
  onToggleMobileSidebar,
}) {
  const location = useLocation();
  const { adminData, updateItem } = useContext(AdminDataContext);
  const { user, authTokens } = useContext(AuthContext); // user = decoded JWT (minimal), fullProfile = fetched from backend

  const [showNotif, setShowNotif] = useState(false);
  const [showMessages, setShowMessages] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [calendarDate, setCalendarDate] = useState(new Date());
  const [calendarView, setCalendarView] = useState("month");
  const [fullProfile, setFullProfile] = useState(null);

  const notifRef = useRef();
  const messagesRef = useRef();
  const calendarRef = useRef();
  const profileRef = useRef();
  const pageKey = location.pathname.split("/").filter(Boolean)[0] || "dashboard";
  const pageDetails = PAGE_DETAILS[pageKey] || {
    title: pageKey.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
    icon: Home,
  };
  const PageIcon = pageDetails.icon;

  const localizer = dateFnsLocalizer({
    format,
    parse,
    startOfWeek,
    getDay,
    locales: { "en-US": enUS },
  });

  // ✨ FILTER LOGIC: Matches notification.user (ID) with the decoded user.user_id
  const myNotifications = useMemo(() => {
    if (!user || !adminData.notifications) return [];
    const currentUserId = user.user_id || user.id || user.sub;
    return adminData.notifications.filter((n) => {
      return Number(n.user) === Number(currentUserId);
    });
  }, [adminData.notifications, user]);
  const unreadCount = myNotifications.filter((n) => !n.is_read).length;
  const unreadMessageCount = myNotifications.filter(
    (notification) => !notification.is_read && notification.notification_type === "message"
  ).length;

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (notifRef.current && !notifRef.current.contains(event.target)) setShowNotif(false);
      if (messagesRef.current && !messagesRef.current.contains(event.target)) setShowMessages(false);
      if (calendarRef.current && !calendarRef.current.contains(event.target)) setShowCalendar(false);
      if (profileRef.current && !profileRef.current.contains(event.target)) setShowProfileMenu(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Fetch the full user record from the backend — the JWT only carries minimal
  // claims (user_id, is_admin, exp...), not things like profile_picture.
  useEffect(() => {
    if (!authTokens?.access) return;

    api
      .get("api/user/profile/", {
        headers: { Authorization: `Bearer ${authTokens.access}` },
      })
      .then((res) => setFullProfile(res.data))
      .catch((err) => console.error("Failed to fetch profile:", err));
  }, [authTokens?.access]);

  const handleNotifClick = async (notif) => {
    if (!notif.is_read) {
      await updateItem("notifications", notif.id, { is_read: true });
    }
  };

  const events = (adminData.bookings || []).map((b) => ({
    title: b.tourist_name || "Booking",
    start: b.check_in ? new Date(b.check_in) : new Date(),
    end: b.check_out ? new Date(b.check_out) : new Date(),
    allDay: false,
  }));

  // Prefer the fetched profile (has profile_picture); fall back to the decoded JWT
  const username =
    fullProfile?.username || fullProfile?.first_name || user?.username || user?.name || user?.email || "Admin";
  const profilePicture =
    fullProfile?.profile_picture ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(username)}&background=0d9488&color=fff`;

  return (
    <div
      data-html2canvas-ignore="true"
      data-screenshot-exclude="true"
      className="sticky top-0 z-50 bg-white dark:bg-gray-900 px-4 sm:px-6 py-3 flex items-center justify-between shadow-md"
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={sidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
          title={sidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
          className="hidden md:inline-flex rounded-lg p-2 text-[var(--accent)] hover:bg-gray-100 dark:hover:bg-gray-800"
        >
          {sidebarExpanded ? <PanelLeftClose size={20} /> : <PanelLeftOpen size={20} />}
        </button>
        <button
          type="button"
          onClick={onToggleMobileSidebar}
          aria-label="Toggle sidebar"
          className="inline-flex md:hidden rounded-lg p-2 text-[var(--accent)] hover:bg-gray-100 dark:hover:bg-gray-800"
        >
          <Menu size={20} />
        </button>
        <div
          className="inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 font-inter text-sm font-medium leading-none tracking-tight shadow-sm"
          style={{
            backgroundColor: "color-mix(in srgb, var(--accent) 12%, transparent)",
            borderColor: "color-mix(in srgb, var(--accent) 30%, transparent)",
            color: "var(--accent)",
          }}
        >
          <PageIcon aria-hidden="true" size={16} />
          <span className="truncate">{pageDetails.title}</span>
        </div>
      </div>

      <div className="flex items-center space-x-3 sm:space-x-4 relative">
        {/* Calendar */}
        <div className="relative" ref={calendarRef}>
          <button
            onClick={() => setShowCalendar(!showCalendar)}
            className="text-[var(--accent)] hover:text-gray-700 dark:hover:text-gray-300 p-2 rounded-full transition transform hover:scale-110"
          >
            <CalendarIcon size={22} />
          </button>
          {showCalendar && (
            <div className="absolute right-0 mt-2 z-50 w-[90vw] md:w-96 bg-white dark:bg-gray-800 border border-[var(--accent)] rounded-lg shadow-lg p-2 animate-scaleDown">
              <div className="dark:text-gray-100">
                <BigCalendar
                  localizer={localizer}
                  events={events}
                  startAccessor="start"
                  endAccessor="end"
                  date={calendarDate}
                  view={calendarView}
                  onNavigate={setCalendarDate}
                  onView={setCalendarView}
                  views={["month", "week", "day"]}
                  style={{ height: 350 }}
                />
              </div>
            </div>
          )}
        </div>

        <NotificationBell />
        <div className="relative" ref={messagesRef}>
          <button
            type="button"
            onClick={() => setShowMessages((open) => !open)}
            aria-label="Affiliate messages"
            aria-expanded={showMessages}
            aria-haspopup="dialog"
            className="relative rounded-full p-2 text-[var(--accent)] transition hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            {showMessages ? <X size={22} /> : <MessageSquare size={22} />}
            {unreadMessageCount > 0 && (
              <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                {unreadMessageCount > 99 ? "99+" : unreadMessageCount}
              </span>
            )}
          </button>
          {showMessages && (
            <AffiliateMessagesPopover onNavigate={() => setShowMessages(false)} />
          )}
        </div>
        
        {/* Dark mode */}
        <DarkModeSwitch />

        {/* Profile */}
        <div className="relative" ref={profileRef}>
          <button
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="flex items-center gap-1 rounded-full transition transform hover:scale-105"
          >
            <img
              src={profilePicture}
              alt={username}
              className="w-11 h-11 rounded-full object-cover border-2 border-[var(--accent)]"
            />
            <ChevronDown
              size={16}
              className={`text-[var(--accent)] transition-transform ${showProfileMenu ? "rotate-180" : ""}`}
            />
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 mt-2 z-50 w-48 bg-white dark:bg-gray-800 border border-[var(--accent)] rounded-lg shadow-lg py-1 animate-scaleDown">
              <div className="px-4 py-2 border-b border-gray-100 dark:border-gray-700">
                <p className="text-sm font-medium text-gray-700 dark:text-gray-200 truncate">{username}</p>
              </div>

              <button
                onClick={() => {
                  setShowProfileMenu(false);
                  setShowProfileModal(true);
                }}
                className="w-full flex items-center gap-2 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-violet-50 dark:hover:bg-gray-700 hover:text-[var(--accent)] transition"
              >
                <User size={16} />
                Profile
              </button>

            <Link
  to="/logout"
  className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-violet-50 dark:hover:bg-gray-700 hover:text-[var(--accent)] transition"
>
  <LogOut size={16} />
  Sign out
</Link>
            </div>
          )}
        </div>
      </div>

      {showProfileModal && (
        <Profile
          onClose={() => {
            setShowProfileModal(false);
            // refresh topbar avatar/username in case they were just changed
            if (authTokens?.access) {
              api
                .get("api/user/profile/", { headers: { Authorization: `Bearer ${authTokens.access}` } })
                .then((res) => setFullProfile(res.data))
                .catch(() => {});
            }
          }}
        />
      )}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 -left-[3px] right-0 h-[3px]"
        style={{
          background: "linear-gradient(to right, var(--accent), color-mix(in srgb, var(--accent) 30%, transparent))",
        }}
      />

      <style>{`
        @keyframes fadeIn {
          0% { opacity: 0; transform: translateY(-8px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .animate-fadeIn {
          animation: fadeIn 0.15s ease-out forwards;
        }
        @keyframes scaleDown {
          0% { transform: scaleY(0); opacity: 0; }
          100% { transform: scaleY(1); opacity: 1; }
        }
        .animate-scaleDown {
          animation: scaleDown 0.2s ease-out forwards;
          transform-origin: top;
        }
      `}</style>
    </div>
  );
}