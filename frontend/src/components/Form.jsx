import { useEffect, useState } from "react";
import { FaEnvelope, FaEye, FaEyeSlash, FaLock, FaUser } from "react-icons/fa";
import { Link } from "react-router-dom";
import api from "../api";
import LoadingIndicator from "./LoadingIndicator";
import { storeAuthTokens } from "../utils/authTokens";

function Form({ route, method, onAuthSuccess, variant = "card", titleId, websiteName: configuredWebsiteName }) {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showPassword2, setShowPassword2] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const [websiteName, setWebsiteName] = useState(configuredWebsiteName || "Website Name");

  const isLogin = method === "login";
  const title = isLogin ? "Welcome back" : "Create your account";
  const emailId = `${method}-email`;
  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-white";
  const passwordInputClass = `${inputClass} pr-12`;
  const labelClass = "mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200";

  useEffect(() => {
    if (configuredWebsiteName) {
      setWebsiteName(configuredWebsiteName);
      return undefined;
    }

    let active = true;
    api.get("/api/site-info/")
      .then(({ data }) => {
        if (active && typeof data.website_name === "string" && data.website_name.trim()) {
          setWebsiteName(data.website_name);
        }
      })
      .catch((requestError) => {
        console.error("Auth form site-info error:", requestError);
      });

    return () => {
      active = false;
    };
  }, [configuredWebsiteName]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      const payload = isLogin
        ? { email: normalizedEmail, password }
        : { username: username.trim(), email: normalizedEmail, password, password2 };
      const minDelay = new Promise((resolve) => setTimeout(resolve, 700));
      const [response] = await Promise.all([api.post(route, payload), minDelay]);

      if (isLogin) {
        storeAuthTokens(response.data.access, response.data.refresh, rememberMe);
        onAuthSuccess?.();
        return;
      }

      setMessage("Registration successful. Check your email to verify your account.");
      setUsername("");
      setEmail("");
      setPassword("");
      setPassword2("");
    } catch (requestError) {
      const data = requestError.response?.data;
      const firstMessage = data && typeof data === "object"
        ? Object.values(data).flat().find((value) => typeof value === "string")
        : null;
      setError(
        (typeof data === "string" && data) ||
        data?.detail ||
        firstMessage ||
        "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      aria-busy={loading}
      className={variant === "embedded"
        ? "w-full"
        : "mx-auto my-10 w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-900/5 dark:border-slate-700 dark:bg-slate-800 sm:p-9"}
    >
      <div className="mb-7">
        <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 ring-1 ring-teal-100 dark:bg-teal-500/10 dark:text-teal-300 dark:ring-teal-400/20">
          <FaLock aria-hidden="true" />
        </div>
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-300">
          {websiteName} account
        </p>
        <h1 id={titleId} className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {title}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
          {isLogin
            ? "Sign in to manage your visits, bookings, and account."
            : `Create an account to plan your next experience at ${websiteName}.`}
        </p>
      </div>

      {message && (
        <div role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          {message}
        </div>
      )}
      {error && (
        <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </div>
      )}

      {!isLogin && (
        <label htmlFor="register-username" className="mb-5 block">
          <span className={labelClass}>Username</span>
          <span className="relative block">
            <FaUser aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              id="register-username"
              className={inputClass}
              type="text"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Choose a username"
              required
            />
          </span>
        </label>
      )}

      <label htmlFor={emailId} className="mb-5 block">
        <span className={labelClass}>Email address</span>
        <span className="relative block">
          <FaEnvelope aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            id={emailId}
            className={inputClass}
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => setEmail(event.target.value.toLowerCase())}
            placeholder="you@example.com"
            required
          />
        </span>
      </label>

      <div className={isLogin ? "mb-4" : "mb-5 grid gap-5 sm:grid-cols-2"}>
        <label className="block">
          <span className={labelClass}>Password</span>
          <span className="relative block">
            <FaLock aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className={passwordInputClass}
              type={showPassword ? "text" : "password"}
              autoComplete={isLogin ? "current-password" : "new-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={isLogin ? "Enter your password" : "Create a password"}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-teal-700 dark:hover:text-teal-300"
            >
              {showPassword ? <FaEyeSlash aria-hidden="true" /> : <FaEye aria-hidden="true" />}
            </button>
          </span>
        </label>

        {!isLogin && (
          <label className="block">
            <span className={labelClass}>Confirm password</span>
            <span className="relative block">
              <FaLock aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                className={passwordInputClass}
                type={showPassword2 ? "text" : "password"}
                autoComplete="new-password"
                value={password2}
                onChange={(event) => setPassword2(event.target.value)}
                placeholder="Enter it again"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword2((visible) => !visible)}
                aria-label={showPassword2 ? "Hide password" : "Show password"}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-teal-700 dark:hover:text-teal-300"
              >
                {showPassword2 ? <FaEyeSlash aria-hidden="true" /> : <FaEye aria-hidden="true" />}
              </button>
            </span>
          </label>
        )}
      </div>

      {isLogin && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(event) => setRememberMe(event.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            Remember me
          </label>
          <Link to="/forgot-password" className="text-sm font-semibold text-teal-700 hover:text-teal-800 hover:underline dark:text-teal-300">
            Forgot password?
          </Link>
        </div>
      )}

      {loading && (
        <div className="my-4 flex justify-center">
          <LoadingIndicator />
        </div>
      )}

      <button
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-700 to-cyan-700 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-teal-900/15 transition hover:-translate-y-0.5 hover:from-teal-800 hover:to-cyan-800 hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-teal-500/25 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
        type="submit"
        disabled={loading}
      >
        {loading ? "Please wait..." : isLogin ? "Sign in" : "Create account"}
      </button>

      <p className="mt-5 text-center text-xs leading-5 text-slate-400 dark:text-slate-500">
        Your email is stored in lowercase to keep your account details consistent.
      </p>
    </form>
  );
}

export default Form;
