import { useState } from "react";
import { FaCompass, FaEnvelope, FaEye, FaEyeSlash, FaInfoCircle, FaLock } from "react-icons/fa";
import LoadingIndicator from "./LoadingIndicator";

// This component no longer calls login() or navigate() itself — it just
// collects credentials and hands them to whatever `onSubmit` the parent
// provides. Previously it did its own login + redirect internally, which
// meant Login.jsx's handleLogin (and the welcome animation it triggers)
// was never reached: this component was navigating away on its own before
// Login.jsx's logic ever ran.
function Form({ onSubmit }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await onSubmit({ email: email.trim().toLowerCase(), password, rememberMe });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-3 sm:p-6 dark:bg-slate-950">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-2xl shadow-slate-900/15 md:grid-cols-[0.86fr_1.14fr] dark:bg-slate-900">
        <aside className="relative hidden min-h-[620px] flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-900 p-10 text-white md:flex">
          <div className="absolute -right-24 -top-20 h-80 w-80 rounded-full border border-white/10" />
          <div className="absolute -right-8 -top-4 h-48 w-48 rounded-full border border-white/10" />
          <div className="absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-blue-400/10 blur-2xl" />

          <div className="relative flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-sky-200 ring-1 ring-white/15">
              <FaCompass aria-hidden="true" size={19} />
            </span>
            <div>
              <p className="font-bold tracking-wide">Aposmart</p>
              <p className="text-xs text-blue-100/70">Administration</p>
            </div>
          </div>

          <div className="relative py-10">
            <p className="mb-4 text-xs font-bold uppercase tracking-[0.22em] text-sky-200">
              Admin portal
            </p>
            <h2 className="max-w-sm text-4xl font-bold leading-tight tracking-tight">
              Manage every visit with confidence.
            </h2>
            <p className="mt-5 max-w-sm text-sm leading-7 text-blue-50/75">
              Sign in to oversee bookings, services, and the visitor experience.
            </p>

            <div className="mt-9 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur-sm">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-300/15 text-sky-200">
                <FaInfoCircle aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold">Secure administrator access</p>
                <p className="mt-0.5 text-xs text-blue-50/65">Authorized personnel only</p>
              </div>
            </div>
          </div>

          <p className="relative text-xs text-blue-50/50">Explore. Plan. Enjoy.</p>
        </aside>

        <section className="flex min-w-0 items-center p-5 sm:p-9 lg:p-12">
          <form onSubmit={handleSubmit} aria-busy={loading} className="mx-auto w-full max-w-lg">
            <div className="mb-7">
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 ring-1 ring-blue-100 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/20">
                <FaLock aria-hidden="true" />
              </div>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-blue-700 dark:text-blue-300">
                Administrator sign in
              </p>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Welcome back
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                Sign in to manage bookings, services, and your visitor center.
              </p>
            </div>

            <label htmlFor="admin-login-email" className="mb-5 block">
              <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">Email address</span>
              <span className="relative block">
                <FaEnvelope aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="admin-login-email"
                  className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={email}
                  onChange={(e) => setEmail(e.target.value.toLowerCase())}
                  placeholder="you@example.com"
                  required
                />
              </span>
            </label>

            <label className="mb-4 block">
              <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">Password</span>
              <span className="relative block">
                <FaLock aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-500/20 dark:hover:text-blue-300"
                >
                  {showPassword ? <FaEyeSlash aria-hidden="true" /> : <FaEye aria-hidden="true" />}
                </button>
              </span>
            </label>

            <div className="mb-6 flex items-center">
              <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Remember me
              </label>
            </div>

            {loading && (
              <div className="my-4 flex justify-center">
                <LoadingIndicator />
              </div>
            )}

            <button
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-indigo-700 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-900/20 transition hover:-translate-y-0.5 hover:from-blue-800 hover:to-indigo-800 hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-blue-500/25 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
              type="submit"
              disabled={loading}
            >
              {loading ? "Please wait..." : "Sign in"}
            </button>
            <p className="mt-5 text-center text-xs leading-5 text-slate-400 dark:text-slate-500">
              This area is restricted to authorized administrators.
            </p>
          </form>
        </section>
      </div>
    </main>
  );
}

export default Form;