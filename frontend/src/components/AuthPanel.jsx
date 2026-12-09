import { useEffect, useState } from "react";
import { FaCompass, FaInfoCircle } from "react-icons/fa";
import api from "../api";
import Form from "./Form.jsx";

export default function AuthPanel({ defaultMode = "login", closePanel, onLoginSuccess }) {
  const [mode, setMode] = useState(defaultMode);
  const [websiteName, setWebsiteName] = useState("Website Name");
  const isLogin = mode === "login";

  useEffect(() => {
    let active = true;
    api.get("/api/site-info/")
      .then(({ data }) => {
        if (active && typeof data.website_name === "string" && data.website_name.trim()) {
          setWebsiteName(data.website_name);
        }
      })
      .catch((requestError) => {
        console.error("Auth panel site-info error:", requestError);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-md sm:p-6"
      onClick={closePanel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-panel-heading"
        className="relative grid max-h-[94vh] w-full max-w-5xl overflow-y-auto rounded-3xl bg-white shadow-2xl shadow-slate-950/30 md:grid-cols-[0.86fr_1.14fr] dark:bg-slate-900"
        onClick={(event) => event.stopPropagation()}
      >
        <aside className="relative hidden min-h-[620px] flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-950 via-teal-950 to-cyan-900 p-10 text-white md:flex">
          <div className="absolute -right-24 -top-20 h-80 w-80 rounded-full border border-white/10" />
          <div className="absolute -right-8 -top-4 h-48 w-48 rounded-full border border-white/10" />
          <div className="absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-teal-400/10 blur-2xl" />

          <div className="relative">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-cyan-200 ring-1 ring-white/15">
                <FaCompass aria-hidden="true" size={19} />
              </span>
              <div>
                <p className="font-bold tracking-wide">{websiteName}</p>
                <p className="text-xs text-teal-100/70">Plan your next visit</p>
              </div>
            </div>
          </div>

          <div className="relative py-10">
            <p className="mb-4 text-xs font-bold uppercase tracking-[0.22em] text-cyan-200">
              Discover more
            </p>
            <h2 className="max-w-sm text-4xl font-bold leading-tight tracking-tight">
              Your next great visit starts here.
            </h2>
            <p className="mt-5 max-w-sm text-sm leading-7 text-teal-50/75">
              Keep your bookings and travel plans together, and spend more time enjoying the destination.
            </p>

            <div className="mt-9 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur-sm">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-300/15 text-cyan-200">
                <FaInfoCircle aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold">Simple, secure access</p>
                <p className="mt-0.5 text-xs text-teal-50/65">One account for your visitor experience</p>
              </div>
            </div>
          </div>

          <p className="relative text-xs text-teal-50/50">Explore. Plan. Enjoy.</p>
        </aside>

        <section className="relative flex min-w-0 items-center p-5 sm:p-9 lg:p-12">
          <button
            type="button"
            onClick={closePanel}
            aria-label="Close sign in panel"
            className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-4 focus:ring-teal-500/20 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <span aria-hidden="true" className="text-2xl leading-none">×</span>
          </button>

          <div className="mx-auto w-full max-w-lg">
            <Form
              key={mode}
              route={isLogin ? "/api/login/" : "/api/user/register/"}
              method={mode}
              variant="embedded"
              titleId="auth-panel-heading"
              websiteName={websiteName}
              onAuthSuccess={isLogin ? () => {
                onLoginSuccess?.();
                closePanel();
              } : undefined}
            />

            <div className="mt-7 border-t border-slate-100 pt-5 text-center dark:border-slate-800">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {isLogin ? `New to ${websiteName}?` : "Already have an account?"}{" "}
                <button
                  type="button"
                  className="font-bold text-teal-700 transition hover:text-teal-900 hover:underline dark:text-teal-300 dark:hover:text-teal-200"
                  onClick={() => setMode(isLogin ? "register" : "login")}
                >
                  {isLogin ? "Create an account" : "Sign in"}
                </button>
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
