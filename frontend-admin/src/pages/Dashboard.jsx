import { createElement, useContext, useEffect, useMemo, useState } from "react";
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from "chart.js";
import { Bar, Doughnut, Line } from "react-chartjs-2";
import { Link } from "react-router-dom";
import {
  Activity,
  Banknote,
  CalendarCheck,
  CalendarDays,
  Clock3,
  MapPin,
  Star,
  TicketCheck,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import api from "../api";
import { AuthContext } from "../contexts/AuthContext";
import { AdminDataContext } from "../contexts/AdminDataContext";
import WelcomeTransition from "../components/WelcomeAnimation";
import useWelcomeOnLogin from "../hooks/Usewelcomeonlogin";

ChartJS.register(
  ArcElement,
  BarElement,
  CategoryScale,
  Filler,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  Legend
);

const PERIODS = [
  { id: "today", label: "Today" },
  { id: "month", label: "This month" },
  { id: "year", label: "This year" },
  { id: "all", label: "All time" },
];

const STATUS_COLORS = {
  pending: "#f59e0b",
  approved: "#10b981",
  active: "#0ea5e9",
  completed: "#8b5cf6",
  rejected: "#f43f5e",
  cancelled: "#94a3b8",
};

const BILL_COLORS = {
  draft: "#94a3b8",
  issued: "#f59e0b",
  paid: "#10b981",
  rejected: "#f43f5e",
  other: "#64748b",
};

const PERIOD_LABELS = {
  today: "today",
  month: "this month",
  year: "this year",
  all: "all time",
};

const TONE_CLASSES = {
  violet: "bg-violet-100 text-violet-600 dark:bg-violet-900/40 dark:text-violet-300",
  sky: "bg-sky-100 text-sky-600 dark:bg-sky-900/40 dark:text-sky-300",
  emerald: "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300",
  amber: "bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300",
  orange: "bg-orange-100 text-orange-600 dark:bg-orange-900/40 dark:text-orange-300",
  teal: "bg-teal-100 text-teal-600 dark:bg-teal-900/40 dark:text-teal-300",
  blue: "bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300",
  rose: "bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300",
  indigo: "bg-indigo-100 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300",
  fuchsia: "bg-fuchsia-100 text-fuchsia-600 dark:bg-fuchsia-900/40 dark:text-fuchsia-300",
};

const getDate = (value) => {
  if (!value) return null;
  const raw = String(value);
  const dateOnly = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
};

const isInPeriod = (value, period, now) => {
  if (period === "all") return true;
  const date = getDate(value);
  if (!date) return false;
  if (period === "today") return date.toDateString() === now.toDateString();
  if (period === "month") {
    return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  }
  return date.getFullYear() === now.getFullYear();
};

const getBookingDate = (booking) => booking.booking_date || booking.created_at;
const getGuestCount = (booking) => (Array.isArray(booking.guests) ? booking.guests.length : 0);
const toAmount = (value) => Number.parseFloat(value) || 0;
const formatNumber = (value) => Number(value || 0).toLocaleString();
const formatCurrency = (value) =>
  Number(value || 0).toLocaleString(undefined, {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: 0,
  });

function DashboardContent() {
  const { user } = useContext(AuthContext);
  const { adminData, loading: adminDataLoading } = useContext(AdminDataContext);
  const [showWelcome, dismissWelcome] = useWelcomeOnLogin();
  const [period, setPeriod] = useState("month");
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState(false);

  useEffect(() => {
    let active = true;
    api.get("/api/site_admin/dashboard-summary/")
      .then((response) => {
        if (active) setSummary(response.data);
      })
      .catch((error) => {
        console.error("Dashboard summary error:", error);
        if (active) setSummaryError(true);
      })
      .finally(() => {
        if (active) setSummaryLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayStamp = today.getTime();

  const sourceData = useMemo(() => {
    const now = new Date(todayStamp);
    const bookings = (adminData.bookings || []).filter((booking) =>
      isInPeriod(getBookingDate(booking), period, now)
    );
    const billsByBooking = new Map(
      (adminData.bills || []).map((bill) => [
        String(bill.booking_id ?? bill.booking),
        bill,
      ])
    );
    const revenueBookings = bookings.filter((booking) =>
      ["approved", "active", "completed"].includes(booking.status)
    );
    const revenue = revenueBookings.reduce(
      (total, booking) => total + toAmount(billsByBooking.get(String(booking.id))?.total_amount),
      0
    );
    const paymentBills = bookings
      .map((booking) => billsByBooking.get(String(booking.id)))
      .filter(Boolean);
    const paymentStatusCounts = paymentBills.reduce((counts, bill) => {
      const status = bill.status === "verified" ? "paid" : bill.status;
      const key = ["draft", "issued", "paid", "rejected"].includes(status) ? status : "other";
      counts[key] = (counts[key] || 0) + 1;
      return counts;
    }, {});
    const paidRevenue = paymentBills
      .filter((bill) => ["paid", "verified"].includes(bill.status))
      .reduce((total, bill) => total + toAmount(bill.total_amount), 0);
    const outstandingRevenue = paymentBills
      .filter((bill) => bill.status === "issued")
      .reduce((total, bill) => total + toAmount(bill.total_amount), 0);
    const guests = bookings.reduce((total, booking) => total + getGuestCount(booking), 0);
    const statusCounts = bookings.reduce((counts, booking) => {
      const status = booking.status || "unknown";
      counts[status] = (counts[status] || 0) + 1;
      return counts;
    }, {});
    const packageCounts = bookings.reduce((counts, booking) => {
      const name = booking.package_name || "Other";
      counts[name] = (counts[name] || 0) + 1;
      return counts;
    }, {});

    const dateMatches = (item, dateField) => isInPeriod(item[dateField], period, now);
    const checkIns = (adminData.event_station_guest_checks || []).filter((check) =>
      dateMatches(check, "checked_at")
    );
    const genderCounts = { Male: 0, Female: 0, "Other / unspecified": 0 };
    const originCounts = { Local: 0, International: 0, Unspecified: 0 };
    const ageBandCounts = {
      "Under 18": 0,
      "18-29": 0,
      "30-44": 0,
      "45-59": 0,
      "60+": 0,
      Unspecified: 0,
    };
    const stationCounts = {};
    checkIns.forEach((check) => {
      const gender = String(check.gender || "").toLowerCase();
      if (gender === "male") genderCounts.Male += 1;
      else if (gender === "female") genderCounts.Female += 1;
      else genderCounts["Other / unspecified"] += 1;

      if (check.is_local === true) originCounts.Local += 1;
      else if (check.is_local === false) originCounts.International += 1;
      else originCounts.Unspecified += 1;

      const age = Number(check.age);
      if (
        check.age === null ||
        check.age === undefined ||
        String(check.age).trim() === "" ||
        !Number.isFinite(age)
      ) {
        ageBandCounts.Unspecified += 1;
      } else if (age < 18) ageBandCounts["Under 18"] += 1;
      else if (age < 30) ageBandCounts["18-29"] += 1;
      else if (age < 45) ageBandCounts["30-44"] += 1;
      else if (age < 60) ageBandCounts["45-59"] += 1;
      else ageBandCounts["60+"] += 1;

      const station = check.station_name || "Unknown station";
      stationCounts[station] = (stationCounts[station] || 0) + 1;
    });
    const users = (adminData.users || []).filter((item) => dateMatches(item, "created_at"));
    const permits = (adminData.permits || []).filter((item) => dateMatches(item, "created_at"));
    const reviews = (adminData.reviews || []).filter((item) => dateMatches(item, "created_at"));
    const ratings = reviews
      .map((review) => Number(review.rating))
      .filter((rating) => Number.isFinite(rating) && rating > 0);
    const averageRating = ratings.length
      ? ratings.reduce((total, rating) => total + rating, 0) / ratings.length
      : 0;
    const events = (adminData.events || []).filter((event) =>
      isInPeriod(event.start_date || event.created_at, period, now)
    );
    const activeEvents = (adminData.events || []).filter((event) => {
      const start = getDate(event.start_date);
      const end = getDate(event.end_date);
      return start && end && start <= now && end >= now;
    });

    return {
      bookings,
      revenue,
      revenueBookings,
      paidRevenue,
      outstandingRevenue,
      paymentStatusCounts,
      billsByBooking,
      guests,
      statusCounts,
      packageCounts,
      checkIns,
      genderCounts,
      originCounts,
      ageBandCounts,
      stationCounts,
      users,
      permits,
      reviews,
      averageRating,
      events,
      activeEvents,
    };
  }, [adminData, period, todayStamp]);

  const trend = useMemo(() => {
    const now = new Date(todayStamp);
    const bookings = sourceData.bookings;
    let keys = [];
    let labels = [];
    let getKey;

    if (period === "today") {
      keys = Array.from({ length: 24 }, (_, hour) => String(hour));
      labels = keys.map((hour) =>
        new Date(2000, 0, 1, Number(hour)).toLocaleTimeString([], { hour: "numeric" })
      );
      getKey = (date) => String(date.getHours());
    } else if (period === "month") {
      const dayCount = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      keys = Array.from({ length: dayCount }, (_, day) => String(day + 1));
      labels = keys;
      getKey = (date) => String(date.getDate());
    } else if (period === "year") {
      keys = Array.from({ length: 12 }, (_, month) => String(month));
      labels = keys.map((month) =>
        new Date(now.getFullYear(), Number(month), 1).toLocaleDateString([], { month: "short" })
      );
      getKey = (date) => String(date.getMonth());
    } else {
      keys = [...new Set(bookings.map((booking) => getDate(getBookingDate(booking))?.getFullYear()).filter(Boolean))]
        .sort((a, b) => a - b)
        .map(String);
      labels = keys;
      getKey = (date) => String(date.getFullYear());
    }

    const counts = Object.fromEntries(keys.map((key) => [key, 0]));
    const revenueByBucket = Object.fromEntries(keys.map((key) => [key, 0]));
    bookings.forEach((booking) => {
      const date = getDate(getBookingDate(booking));
      if (!date) return;
      const key = getKey(date);
      if (!(key in counts)) return;
      counts[key] += 1;
      if (["approved", "active", "completed"].includes(booking.status)) {
        const bill = sourceData.billsByBooking.get(String(booking.id));
        revenueByBucket[key] += toAmount(bill?.total_amount);
      }
    });

    return {
      labels,
      values: keys.map((key) => counts[key]),
      revenueValues: keys.map((key) => revenueByBucket[key]),
    };
  }, [period, sourceData.bookings, sourceData.billsByBooking, todayStamp]);

  const packageEntries = Object.entries(sourceData.packageCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const statusEntries = Object.entries(sourceData.statusCounts).sort((a, b) => b[1] - a[1]);
  const statusFallback = period === "all" && !statusEntries.length
    ? (summary?.status_counts || []).map(({ status, count }) => [status, count])
    : statusEntries;
  const paymentEntries = Object.entries(sourceData.paymentStatusCounts).sort((a, b) => b[1] - a[1]);
  const genderEntries = Object.entries(sourceData.genderCounts).filter(([, count]) => count > 0);
  const originEntries = Object.entries(sourceData.originCounts).filter(([, count]) => count > 0);
  const ageEntries = Object.entries(sourceData.ageBandCounts).filter(([, count]) => count > 0);
  const stationEntries = Object.entries(sourceData.stationCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
  const activeEventCount = sourceData.activeEvents.length || summary?.active_events || 0;
  const checkInCount = sourceData.checkIns.length ||
    (period === "today" ? summary?.qr_checks_today : 0) || 0;
  const pendingReviewCount = sourceData.reviews.length
    ? sourceData.reviews.filter((review) => !review.rating).length
    : summary?.pending_reviews || 0;
  const confirmedCount = ["approved", "active", "completed"].reduce(
    (total, status) => total + (sourceData.statusCounts[status] || 0),
    0
  );
  const cancelledCount = (sourceData.statusCounts.cancelled || 0) +
    (sourceData.statusCounts.rejected || 0);
  const bookingCount = sourceData.bookings.length;
  const completionRate = bookingCount
    ? ((sourceData.statusCounts.completed || 0) / bookingCount) * 100
    : 0;
  const cancellationRate = bookingCount ? (cancelledCount / bookingCount) * 100 : 0;
  const averagePartySize = bookingCount ? sourceData.guests / bookingCount : 0;

  const stats = [
    {
      label: `Bookings ${PERIOD_LABELS[period]}`,
      value: sourceData.bookings.length,
      icon: CalendarDays,
      tone: "violet",
      to: "/bookings",
    },
    {
      label: `Visitors ${PERIOD_LABELS[period]}`,
      value: sourceData.guests,
      icon: Users,
      tone: "sky",
      to: "/bookings",
    },
    {
      label: `Revenue ${PERIOD_LABELS[period]}`,
      value: formatCurrency(sourceData.revenue),
      icon: Banknote,
      tone: "emerald",
      to: "/billing",
    },
    {
      label: "Average booking value",
      value: formatCurrency(sourceData.revenueBookings.length
        ? sourceData.revenue / sourceData.revenueBookings.length
        : 0),
      icon: TrendingUp,
      tone: "amber",
      to: "/billing",
    },
    {
      label: "Pending bookings",
      value: sourceData.statusCounts.pending || 0,
      icon: Clock3,
      tone: "orange",
      to: "/bookings",
    },
    {
      label: "Confirmed / completed",
      value: confirmedCount,
      icon: TicketCheck,
      tone: "teal",
      to: "/bookings",
    },
    {
      label: `Check-ins ${PERIOD_LABELS[period]}`,
      value: checkInCount,
      icon: UserCheck,
      tone: "blue",
      to: "/tracking",
    },
    {
      label: "Active events now",
      value: activeEventCount,
      icon: CalendarCheck,
      tone: "rose",
      to: "/events",
    },
    {
      label: `New accounts ${PERIOD_LABELS[period]}`,
      value: sourceData.users.length,
      icon: Activity,
      tone: "indigo",
      to: "/users",
    },
    {
      label: `Permits ${PERIOD_LABELS[period]}`,
      value: sourceData.permits.length,
      icon: Star,
      tone: "fuchsia",
      to: "/permit",
    },
    {
      label: `Paid / verified ${PERIOD_LABELS[period]}`,
      value: formatCurrency(sourceData.paidRevenue),
      icon: Banknote,
      tone: "emerald",
      to: "/billing",
    },
    {
      label: "Outstanding invoices",
      value: formatCurrency(sourceData.outstandingRevenue),
      icon: Clock3,
      tone: "orange",
      to: "/billing",
    },
    {
      label: "Completion rate",
      value: `${completionRate.toFixed(1)}%`,
      icon: TicketCheck,
      tone: "teal",
      to: "/bookings",
    },
    {
      label: "Cancel / reject rate",
      value: `${cancellationRate.toFixed(1)}%`,
      icon: Activity,
      tone: "rose",
      to: "/bookings",
    },
    {
      label: "Average party size",
      value: averagePartySize.toFixed(1),
      icon: Users,
      tone: "blue",
      to: "/bookings",
    },
    {
      label: "Average review rating",
      value: sourceData.averageRating ? `${sourceData.averageRating.toFixed(1)} / 5` : "N/A",
      icon: Star,
      tone: "amber",
      to: "/ratings",
    },
    {
      label: `Reviews ${PERIOD_LABELS[period]}`,
      value: sourceData.reviews.length,
      icon: Star,
      tone: "indigo",
      to: "/ratings",
    },
  ];

  const trendChartData = {
    labels: trend.labels,
    datasets: [
      {
        label: "Bookings",
        data: trend.values,
        backgroundColor: "rgba(124, 58, 237, 0.78)",
        hoverBackgroundColor: "#6d28d9",
        borderRadius: 6,
        maxBarThickness: 26,
      },
    ],
  };
  const statusChartData = {
    labels: statusFallback.map(([status]) => status.replaceAll("_", " ")),
    datasets: [
      {
        data: statusFallback.map(([, count]) => count),
        backgroundColor: statusFallback.map(([status]) => STATUS_COLORS[status] || "#64748b"),
        borderWidth: 0,
        hoverOffset: 6,
      },
    ],
  };
  const packageChartData = {
    labels: packageEntries.map(([name]) => name),
    datasets: [
      {
        label: "Bookings",
        data: packageEntries.map(([, count]) => count),
        backgroundColor: ["#8b5cf6", "#06b6d4", "#f59e0b", "#10b981", "#f43f5e", "#3b82f6"],
        borderRadius: 5,
        barThickness: 20,
      },
    ],
  };
  const revenueChartData = {
    labels: trend.labels,
    datasets: [
      {
        label: "Revenue",
        data: trend.revenueValues,
        borderColor: "#10b981",
        backgroundColor: "rgba(16, 185, 129, 0.14)",
        pointBackgroundColor: "#10b981",
        pointRadius: 2,
        pointHoverRadius: 5,
        borderWidth: 3,
        fill: true,
        tension: 0.35,
      },
    ],
  };
  const paymentChartData = {
    labels: paymentEntries.map(([status]) => status),
    datasets: [
      {
        data: paymentEntries.map(([, count]) => count),
        backgroundColor: paymentEntries.map(([status]) => BILL_COLORS[status] || BILL_COLORS.other),
        borderWidth: 0,
        hoverOffset: 6,
      },
    ],
  };
  const genderChartData = {
    labels: genderEntries.map(([label]) => label),
    datasets: [
      {
        data: genderEntries.map(([, count]) => count),
        backgroundColor: ["#8b5cf6", "#ec4899", "#94a3b8"],
        borderWidth: 0,
        hoverOffset: 6,
      },
    ],
  };
  const originChartData = {
    labels: originEntries.map(([label]) => label),
    datasets: [
      {
        data: originEntries.map(([, count]) => count),
        backgroundColor: ["#06b6d4", "#f59e0b", "#94a3b8"],
        borderWidth: 0,
        hoverOffset: 6,
      },
    ],
  };
  const ageChartData = {
    labels: ageEntries.map(([label]) => label),
    datasets: [
      {
        label: "Check-ins",
        data: ageEntries.map(([, count]) => count),
        backgroundColor: ["#8b5cf6", "#6366f1", "#3b82f6", "#06b6d4", "#10b981", "#94a3b8"],
        borderRadius: 5,
        maxBarThickness: 34,
      },
    ],
  };
  const stationChartData = {
    labels: stationEntries.map(([station]) => station),
    datasets: [
      {
        label: "Check-ins",
        data: stationEntries.map(([, count]) => count),
        backgroundColor: ["#06b6d4", "#0ea5e9", "#3b82f6", "#6366f1", "#8b5cf6", "#a855f7", "#d946ef", "#ec4899"],
        borderRadius: 5,
        barThickness: 20,
      },
    ],
  };

  const chartTextColor = document.documentElement.classList.contains("dark") ? "#cbd5e1" : "#64748b";
  const chartGridColor = document.documentElement.classList.contains("dark")
    ? "rgba(148, 163, 184, 0.12)"
    : "rgba(148, 163, 184, 0.18)";
  const barOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: { displayColors: false },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: chartTextColor, maxRotation: 0, autoSkip: true, maxTicksLimit: 12 },
      },
      y: {
        beginAtZero: true,
        ticks: { color: chartTextColor, precision: 0 },
        grid: { color: chartGridColor },
      },
    },
  };
  const packageOptions = {
    ...barOptions,
    indexAxis: "y",
    scales: {
      x: {
        beginAtZero: true,
        ticks: { color: chartTextColor, precision: 0 },
        grid: { color: chartGridColor },
      },
      y: {
        grid: { display: false },
        ticks: { color: chartTextColor },
      },
    },
  };
  const stationOptions = {
    ...packageOptions,
    scales: {
      ...packageOptions.scales,
      y: {
        ...packageOptions.scales.y,
        ticks: { color: chartTextColor, autoSkip: false },
      },
    },
  };
  const revenueOptions = {
    ...barOptions,
    interaction: { intersect: false, mode: "index" },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: chartTextColor, maxRotation: 0, autoSkip: true, maxTicksLimit: 12 },
      },
      y: {
        beginAtZero: true,
        ticks: {
          color: chartTextColor,
          callback: (value) => `₱${Number(value).toLocaleString()}`,
        },
        grid: { color: chartGridColor },
      },
    },
  };
  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "68%",
    plugins: {
      legend: {
        position: "bottom",
        labels: { color: chartTextColor, usePointStyle: true, padding: 18 },
      },
    },
  };

  const welcomeOverlay = showWelcome && (
    <WelcomeTransition name={user?.username} onFinished={dismissWelcome} duration={4000} />
  );

  if (adminDataLoading || summaryLoading) {
    return (
      <>
        {welcomeOverlay}
        <div className="p-6 text-gray-700 dark:text-gray-300">Loading dashboard...</div>
      </>
    );
  }

  return (
    <>
      {welcomeOverlay}
      <div className="min-h-full space-y-6 bg-gray-50 p-4 text-gray-850 transition-colors duration-300 dark:bg-gray-900 dark:text-gray-100 sm:p-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium text-violet-600 dark:text-violet-300">Visitor Center overview</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-gray-900 dark:text-white">
              Admin dashboard
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              A live snapshot of bookings, visitors and operations.
            </p>
          </div>
          <div className="inline-flex w-fit flex-wrap rounded-xl border border-gray-200 bg-white p-1 shadow-sm dark:border-gray-700 dark:bg-gray-800">
            {PERIODS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setPeriod(option.id)}
                aria-pressed={period === option.id}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                  period === option.id
                    ? "bg-violet-600 text-white shadow-sm"
                    : "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </header>

        {summaryError && (
          <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
            Some live summary values could not be refreshed. Dashboard statistics are shown from the loaded records.
          </div>
        )}

        <section aria-label={`Dashboard statistics for ${PERIOD_LABELS[period]}`} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {stats.map(({ label, value, icon: Icon, tone, to }) => (
            <Link
              to={to}
              key={label}
              className="group block rounded-2xl border border-gray-100 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-gray-700/70 dark:bg-gray-800"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{label}</p>
                  <p className="mt-3 text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                    {typeof value === "number" ? formatNumber(value) : value}
                  </p>
                </div>
                <span className={`rounded-xl p-3 ${TONE_CLASSES[tone]}`}>
                  {createElement(Icon, { "aria-hidden": true, size: 21 })}
                </span>
              </div>
            </Link>
          ))}
        </section>

        <section className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <DashboardLinkCard to="/bookings" className="xl:col-span-2">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 transition-colors group-hover:text-violet-600 dark:text-white dark:group-hover:text-violet-300">Booking trend</h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  {period === "today" ? "By hour" : period === "month" ? "By day of the month" : period === "year" ? "By month" : "By year"}
                </p>
              </div>
              <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                {formatNumber(sourceData.bookings.length)} bookings
              </span>
            </div>
            <div className="h-72">
              {sourceData.bookings.length
                ? <Bar data={trendChartData} options={barOptions} />
                : <EmptyState message={`No bookings ${PERIOD_LABELS[period]}.`} />}
            </div>
          </DashboardLinkCard>

          <DashboardLinkCard to="/bookings">
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-gray-900 transition-colors group-hover:text-violet-600 dark:text-white dark:group-hover:text-violet-300">Booking status</h2>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Distribution for {PERIOD_LABELS[period]}</p>
            </div>
            <div className="h-72">
              {statusFallback.some(([, count]) => count > 0)
                ? <Doughnut data={statusChartData} options={doughnutOptions} />
                : <EmptyState message="No booking statuses to show." />}
            </div>
          </DashboardLinkCard>
        </section>

        <section className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <DashboardLinkCard to="/packages" className="xl:col-span-2">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 transition-colors group-hover:text-violet-600 dark:text-white dark:group-hover:text-violet-300">Popular packages</h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Most booked for {PERIOD_LABELS[period]}</p>
              </div>
              <span className="rounded-xl bg-cyan-50 p-2.5 text-cyan-600 dark:bg-cyan-900/30 dark:text-cyan-300">
                <TrendingUp aria-hidden="true" size={20} />
              </span>
            </div>
            <div className="h-64">
              {packageEntries.length
                ? <Bar data={packageChartData} options={packageOptions} />
                : <EmptyState message="No package bookings for this period." />}
            </div>
          </DashboardLinkCard>

          <article className="rounded-2xl border border-white/10 bg-gradient-to-br from-violet-600 to-indigo-700 p-6 text-white shadow-sm">
            <Link
              to="/ratings"
              className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
            >
              <div className="flex items-center justify-between">
                <div className="rounded-xl bg-white/15 p-3">
                  <Star aria-hidden="true" size={22} />
                </div>
                <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                  {PERIOD_LABELS[period]}
                </span>
              </div>
              <p className="mt-6 text-sm font-medium text-violet-100">Pending reviews</p>
              <p className="mt-1 text-4xl font-bold">{formatNumber(pendingReviewCount)}</p>
              <p className="mt-3 text-sm leading-6 text-violet-100">
                Reviews awaiting a rating or follow-up, based on the records available to the admin dashboard.
              </p>
            </Link>
            <Link
              to="/events"
              className="group mt-6 flex items-center gap-2 rounded-xl border-t border-white/20 pt-4 text-sm text-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
            >
              <CalendarCheck aria-hidden="true" size={16} />
              <span className="transition-colors group-hover:text-white">
                {formatNumber(sourceData.events.length)} events in selected period
              </span>
            </Link>
          </article>
        </section>

        <section className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <DashboardLinkCard to="/billing" className="xl:col-span-2">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 transition-colors group-hover:text-violet-600 dark:text-white dark:group-hover:text-violet-300">Revenue trend</h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  Billed revenue from confirmed and completed bookings, {PERIOD_LABELS[period]}.
                </p>
              </div>
              <span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-300">
                <Banknote aria-hidden="true" size={20} />
              </span>
            </div>
            <div className="h-72">
              {trend.revenueValues.some((value) => value > 0)
                ? <Line data={revenueChartData} options={revenueOptions} />
                : <EmptyState message="No billed revenue for this period." />}
            </div>
          </DashboardLinkCard>

          <DashboardLinkCard to="/billing">
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-gray-900 transition-colors group-hover:text-violet-600 dark:text-white dark:group-hover:text-violet-300">Payment status</h2>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Invoices attached to bookings {PERIOD_LABELS[period]}.</p>
            </div>
            <div className="h-72">
              {paymentEntries.length
                ? <Doughnut data={paymentChartData} options={doughnutOptions} />
                : <EmptyState message="No invoices for this period." />}
            </div>
          </DashboardLinkCard>
        </section>

        <section>
          <div className="mb-4">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">Visitor insights</h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Demographic snapshots from recorded station check-ins for {PERIOD_LABELS[period]}.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            <DashboardLinkCard to="/tracking">
              <h3 className="font-semibold text-gray-900 transition-colors group-hover:text-violet-600 dark:text-white dark:group-hover:text-violet-300">Check-ins by gender</h3>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Recorded visitor profile</p>
              <div className="mt-4 h-64">
                {genderEntries.length
                  ? <Doughnut data={genderChartData} options={doughnutOptions} />
                  : <EmptyState message="No demographic check-ins for this period." />}
              </div>
            </DashboardLinkCard>

            <DashboardLinkCard to="/tracking">
              <h3 className="font-semibold text-gray-900 transition-colors group-hover:text-violet-600 dark:text-white dark:group-hover:text-violet-300">Visitor origin</h3>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Local vs. international check-ins</p>
              <div className="mt-4 h-64">
                {originEntries.length
                  ? <Doughnut data={originChartData} options={doughnutOptions} />
                  : <EmptyState message="No origin data for this period." />}
              </div>
            </DashboardLinkCard>

            <DashboardLinkCard to="/tracking">
              <h3 className="font-semibold text-gray-900 transition-colors group-hover:text-violet-600 dark:text-white dark:group-hover:text-violet-300">Visitor age groups</h3>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Age distribution from check-ins</p>
              <div className="mt-4 h-64">
                {ageEntries.length
                  ? <Bar data={ageChartData} options={barOptions} />
                  : <EmptyState message="No age data for this period." />}
              </div>
            </DashboardLinkCard>

            <DashboardLinkCard to="/tracking" className="xl:col-span-2">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-gray-900 transition-colors group-hover:text-violet-600 dark:text-white dark:group-hover:text-violet-300">Busiest stations</h3>
                  <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Check-ins grouped by station</p>
                </div>
                <MapPin aria-hidden="true" className="text-cyan-600 dark:text-cyan-300" size={20} />
              </div>
              <div className="h-72">
                {stationEntries.length
                  ? <Bar data={stationChartData} options={stationOptions} />
                  : <EmptyState message="No station check-ins for this period." />}
              </div>
              <p className="mt-3 text-xs text-gray-400 dark:text-gray-500">
                A visitor can be counted more than once if they check in at multiple stations.
              </p>
            </DashboardLinkCard>

            <DashboardLinkCard to="/tracking" className="flex flex-col justify-between border-cyan-100 bg-gradient-to-br from-cyan-50 to-white p-6 dark:border-cyan-900/60 dark:from-cyan-950/50 dark:to-gray-800">
              <div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-100 text-cyan-700 dark:bg-cyan-900/60 dark:text-cyan-300">
                  <Users aria-hidden="true" size={21} />
                </div>
                <p className="mt-5 text-sm font-medium text-gray-500 dark:text-gray-400">Recorded check-ins</p>
                <p className="mt-1 text-4xl font-bold tracking-tight text-gray-900 dark:text-white">
                  {formatNumber(sourceData.checkIns.length)}
                </p>
              </div>
              <p className="mt-5 text-sm leading-6 text-gray-500 dark:text-gray-400">
                Use this alongside the visitor profile charts to understand how guests move through the center.
              </p>
            </DashboardLinkCard>
          </div>
        </section>
      </div>
    </>
  );
}

function DashboardLinkCard({ to, children, className = "" }) {
  return (
    <Link
      to={to}
      className={`group block rounded-2xl border border-gray-100 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-gray-700/70 dark:bg-gray-800 ${className}`}
    >
      {children}
    </Link>
  );
}

function EmptyState({ message }) {
  return (
    <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
      {message}
    </div>
  );
}

export default function Dashboard() {
  return <DashboardContent />;
}
