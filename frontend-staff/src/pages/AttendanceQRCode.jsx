import { useEffect, useState } from "react";
import api from "../api";

export default function AttendanceQRCode() {
  const [qr, setQr] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("api/affiliate/attendance-qr/")
      .then((response) => setQr(response.data))
      .catch((requestError) => {
        console.error("Failed to load attendance QR:", requestError);
        setError(requestError.response?.data?.detail || "Could not load your attendance QR code.");
      });
  }, []);

  return (
    <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-gray-50 p-5 text-gray-900 dark:bg-gray-900 dark:text-gray-100">
      <section className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <h1 className="text-2xl font-bold">Attendance QR</h1>
        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">Show this code to assigned station staff when checking in or out.</p>
        {error && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        {qr && (
          <>
            <img src={qr.qr_data_uri} alt={`Attendance QR for ${qr.employee}`} className="mx-auto mt-5 aspect-square w-64 rounded-xl bg-white p-3" />
            <p className="mt-3 font-semibold">{qr.employee}</p>
          </>
        )}
      </section>
    </main>
  );
}
