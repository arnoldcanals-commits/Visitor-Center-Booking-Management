import { useEffect, useState } from "react";
import api from "../../api";

export default function AffiliateAttendance() {
  const [records, setRecords] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("api/affiliate/attendance/")
      .then((response) => setRecords(response.data || []))
      .catch((requestError) => {
        console.error("Failed to load affiliate attendance:", requestError);
        setError("Could not load attendance records.");
      });
  }, []);

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-gray-50 p-5 text-gray-900 dark:bg-gray-900 dark:text-gray-100 sm:p-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header>
          <h1 className="text-2xl font-bold">Employee attendance</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Only attendance for your affiliate is shown.</p>
        </header>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
          <table className="w-full min-w-[650px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500 dark:bg-gray-800 dark:text-gray-400">
              <tr><th className="p-3">Employee</th><th className="p-3">Assignment</th><th className="p-3">Date</th><th className="p-3">In</th><th className="p-3">Out</th></tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {records.map((record) => (
                <tr key={record.id}>
                  <td className="p-3 font-medium">{record.employee_name}</td>
                  <td className="p-3">{record.assignment_name}</td>
                  <td className="p-3">{record.work_date}</td>
                  <td className="p-3">{record.checked_in_at ? new Date(record.checked_in_at).toLocaleTimeString() : "—"}</td>
                  <td className="p-3">{record.checked_out_at ? new Date(record.checked_out_at).toLocaleTimeString() : "—"}</td>
                </tr>
              ))}
              {records.length === 0 && <tr><td className="p-6 text-center text-gray-500 dark:text-gray-400" colSpan={5}>No attendance records yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
