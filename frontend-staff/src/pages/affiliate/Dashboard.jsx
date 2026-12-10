import { useEffect, useState } from "react";
import api from "../../api";

const money = (value) => Number(value || 0).toLocaleString(undefined, {
  style: "currency",
  currency: "PHP",
});

export default function AffiliateDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("api/affiliate/dashboard/")
      .then((response) => setData(response.data))
      .catch((requestError) => {
        console.error("Failed to load affiliate dashboard:", requestError);
        setError("Could not load your dashboard.");
      });
  }, []);

  const card = (label, value) => (
    <article key={label} className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
      <p className="mt-2 text-2xl font-bold text-gray-900 dark:text-gray-100">{value}</p>
    </article>
  );

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-gray-50 p-5 text-gray-900 dark:bg-gray-900 dark:text-gray-100 sm:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header>
          <h1 className="text-2xl font-bold">{data?.affiliate_name || "Affiliate dashboard"}</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Your assigned employees, attendance, and billing overview.</p>
        </header>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        {!data ? <p className="text-sm text-gray-500 dark:text-gray-400">Loading dashboard...</p> : (
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {card("Employees", data.employee_count)}
            {card("Active assignments", data.assignment_count)}
            {card("Attendance records today", data.attendance_today_count)}
            {card("Commission total", money(data.billing.commission_total))}
          </section>
        )}
      </div>
    </main>
  );
}
