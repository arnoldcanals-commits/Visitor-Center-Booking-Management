import { useState, useContext } from "react";
import { useNavigate } from "react-router-dom";
import { FaCompass, FaEnvelope, FaEye, FaEyeSlash, FaInfoCircle, FaLock } from "react-icons/fa";
import LoadingIndicator from "./LoadingIndicator";
import { AuthContext } from "../contexts/AuthContext";
import { showGlobalMessage } from "../utils/globalMessages";

function Form() {
  const { login } = useContext(AuthContext);
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // =====================================================
  // Submit
  // =====================================================
 const handleSubmit = async (e) => {
  e.preventDefault();
  setLoading(true);

  try {
    const user = await login({ email: email.trim().toLowerCase(), password, rememberMe });

    if (!user) {
      showGlobalMessage("Invalid credentials or unauthorized account.", "error");
      return;
    }

    const ROLE_HOME = {
      staff: "/staff",
      tour_guide: "/tour-guide",
      station_staff: "/station",
    };

    navigate(ROLE_HOME[user.role], { replace: true });
  } catch (error) {
    console.error("Login error:", error);
    showGlobalMessage("Login failed.", "error", error);
  } finally {
    setLoading(false);
  }
};

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-3 sm:p-6 dark:bg-slate-950">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-2xl shadow-slate-900/15 md:grid-cols-[0.86fr_1.14fr] dark:bg-slate-900">
        <aside className="relative hidden min-h-[620px] flex-col justify-between overflow-hidden bg-gradient-to-br from-stone-950 via-amber-950 to-orange-900 p-10 text-white md:flex">
          <div className="absolute -right-24 -top-20 h-80 w-80 rounded-full border border-white/10" />
          <div className="absolute -right-8 -top-4 h-48 w-48 rounded-full border border-white/10" />
          <div className="absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-orange-400/10 blur-2xl" />

          <div className="relative flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-amber-200 ring-1 ring-white/15">
              <FaCompass aria-hidden="true" size={19} />
            </span>
            <div>
              <p className="font-bold tracking-wide">Aposmart</p>
              <p className="text-xs text-amber-100/70">Team access</p>
            </div>
          </div>

          <div className="relative py-10">
            <p className="mb-4 text-xs font-bold uppercase tracking-[0.22em] text-amber-200">
              Staff portal
            </p>
            <h2 className="max-w-sm text-4xl font-bold leading-tight tracking-tight">
              Your team keeps every visit moving.
            </h2>
            <p className="mt-5 max-w-sm text-sm leading-7 text-amber-50/75">
              Access the tools and information you need to support visitors and your team.
            </p>

            <div className="mt-9 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur-sm">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-300/15 text-orange-200">
                <FaInfoCircle aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold">Secure staff access</p>
                <p className="mt-0.5 text-xs text-amber-50/65">Authorized personnel only</p>
              </div>
            </div>
          </div>

          <p className="relative text-xs text-amber-50/50">Explore. Plan. Enjoy.</p>
        </aside>

        <section className="flex min-w-0 items-center p-5 sm:p-9 lg:p-12">
          <form onSubmit={handleSubmit} aria-busy={loading} className="mx-auto w-full max-w-lg">
            <div className="mb-7">
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-amber-800 ring-1 ring-amber-100 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20">
                <FaLock aria-hidden="true" />
              </div>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-amber-800 dark:text-amber-300">
                Staff sign in
              </p>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Welcome back
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                Sign in to access your visitor center tools and team workspace.
              </p>
            </div>

            <label htmlFor="staff-login-email" className="mb-5 block">
              <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">Email address</span>
              <span className="relative block">
                <FaEnvelope aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="staff-login-email"
                  className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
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
                  className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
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
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-amber-800 focus:outline-none focus:ring-4 focus:ring-amber-500/20 dark:hover:text-amber-300"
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
                  className="h-4 w-4 rounded border-slate-300 text-amber-700 focus:ring-amber-500"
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
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-700 to-orange-700 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-950/20 transition hover:-translate-y-0.5 hover:from-amber-800 hover:to-orange-800 hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-amber-500/25 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
              type="submit"
              disabled={loading}
            >
              {loading ? "Please wait..." : "Sign in"}
            </button>
            <p className="mt-5 text-center text-xs leading-5 text-slate-400 dark:text-slate-500">
              This area is restricted to authorized staff.
            </p>
          </form>
        </section>
      </div>
    </main>
  );
}

export default Form;
