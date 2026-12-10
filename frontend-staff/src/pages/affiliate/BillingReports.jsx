import { useEffect, useState } from "react";
import api from "../../api";

const money = (value) => Number(value || 0).toLocaleString(undefined, {
  style: "currency",
  currency: "PHP",
});

export default function AffiliateBillingReports() {
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("api/affiliate/billing-summary/")
      .then((response) => setReport(response.data))
      .catch((requestError) => {
        console.error("Failed to load affiliate billing summary:", requestError);
        setError("Could not load your billing report.");
      });
  }, []);

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-gray-50 p-5 text-gray-900 dark:bg-gray-900 dark:text-gray-100 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header>
          <h1 className="text-2xl font-bold">Billing reports</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Read-only commission summary for your affiliate.</p>
        </header>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        {!report ? <p className="text-sm text-gray-500 dark:text-gray-400">Loading report...</p> : (
          <>
            <section className="grid gap-4 sm:grid-cols-3">
              {[
                ["Commission total", money(report.commission_total)],
                ["Bill items", report.item_count],
                ["Bills", report.bill_count],
              ].map(([label, value]) => (
                <article key={label} className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                  <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
                  <p className="mt-2 text-2xl font-bold">{value}</p>
                </article>
              ))}
            </section>
            <section className="rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
              <h2 className="border-b border-gray-200 p-4 font-bold dark:border-gray-800">Commission by bill status</h2>
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {report.by_bill_status.map((row) => (
                  <div key={row.bill__status} className="flex items-center justify-between p-4 text-sm">
                    <span className="capitalize">{row.bill__status}</span>
                    <span>{row.item_count} items · {money(row.commission_total)}</span>
                  </div>
                ))}
                {report.by_bill_status.length === 0 && <p className="p-5 text-sm text-gray-500 dark:text-gray-400">No billing activity yet.</p>}
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
