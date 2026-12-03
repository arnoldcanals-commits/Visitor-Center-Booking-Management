import { useCallback, useEffect, useRef, useState } from "react";
import TopBar from "../components/TopBar";
import ArticleCarousel from "../components/ArticleCarousel";
import api from "../api";
import { setIfChanged, useLiveRefresh } from "../hooks/useLiveRefresh";

const FALLBACK = {
  title: "Your stays and guests, all in one place",
  subtitle:
    "Review upcoming bookings, keep your guest list current and update your details without leaving this page.",
  cta_label: "",
  cta_url: "",
  images: [],
};

const CTA_CLASS =
  "inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold text-white shadow-md shadow-slate-900/10 transition duration-200 hover:-translate-y-0.5 hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--accent)] dark:focus-visible:ring-offset-slate-900";

function Cta({ label, url, onClick }) {
  const content = (
    <>
      {label}
      <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path
          fillRule="evenodd"
          d="M3 10a.75.75 0 0 1 .75-.75h10.69L10.22 5.03a.75.75 0 1 1 1.06-1.06l5.5 5.5a.75.75 0 0 1 0 1.06l-5.5 5.5a.75.75 0 1 1-1.06-1.06l4.22-4.22H3.75A.75.75 0 0 1 3 10Z"
          clipRule="evenodd"
        />
      </svg>
    </>
  );

  return url ? (
    <a href={url} className={CTA_CLASS} style={{ backgroundColor: "var(--accent)" }}>
      {content}
    </a>
  ) : (
    <button
      type="button"
      onClick={onClick}
      className={CTA_CLASS}
      style={{ backgroundColor: "var(--accent)" }}
    >
      {content}
    </button>
  );
}

/* Tropical blotches that sit behind the hero image.
   Organic border-radius shapes: lagoon, coral, palm leaf, mango.
   Each one drifts slowly on its own timing (uses the standalone `translate`
   property so it doesn't fight Tailwind's rotate). */
function TropicalBlotches() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      <div className="absolute -left-5 -top-6 h-3/4 w-3/4 -rotate-6 animate-[drift_11s_ease-in-out_infinite] rounded-[58%_42%_63%_37%/46%_55%_45%_54%] bg-teal-300/70 motion-reduce:animate-none dark:bg-teal-400/25 sm:-left-8 sm:-top-8" />
      <div className="absolute -bottom-6 -right-4 h-2/3 w-2/3 rotate-6 animate-[drift_13s_ease-in-out_infinite_reverse] rounded-[42%_58%_35%_65%/60%_40%_60%_40%] bg-orange-300/80 motion-reduce:animate-none dark:bg-orange-400/25 sm:-bottom-10 sm:-right-6" />
      <div className="absolute -right-2 -top-8 h-24 w-24 rotate-12 animate-[drift_8s_ease-in-out_infinite] rounded-[100%_0_100%_0] bg-emerald-400/70 motion-reduce:animate-none dark:bg-emerald-500/25 sm:-right-4 sm:-top-10 sm:h-32 sm:w-32" />
      <div className="absolute -bottom-5 left-4 h-14 w-14 animate-[drift_9s_ease-in-out_infinite_reverse] rounded-full bg-amber-300 motion-reduce:animate-none dark:bg-amber-400/30 sm:left-8 sm:h-[4.5rem] sm:w-[4.5rem]" />
    </div>
  );
}

/* Thin accent lines stepping down and to the right, the second fainter than the first,
   followed by a soft drop shadow. Nothing on the top or left edges. */
const STEPPED_EDGE = [
  "3px 3px 0 0 color-mix(in srgb, var(--accent) 85%, transparent)",
  "6px 6px 0 0 color-mix(in srgb, var(--accent) 55%, transparent)",
  "0 26px 40px -22px rgba(15, 23, 42, 0.22)",
].join(", ");

/* Slimmer version of the same edge for the small overlaid photos. */
const OVERLAY_EDGE = [
  "2px 2px 0 0 color-mix(in srgb, var(--accent) 85%, transparent)",
  "4px 4px 0 0 color-mix(in srgb, var(--accent) 45%, transparent)",
  "0 14px 22px -14px rgba(15, 23, 42, 0.2)",
].join(", ");

const BASE_RX = 4;
const BASE_RY = -10;

/* Overlaid secondary photos: they sit on top of the main one at an angle and
   at different depths (translateZ), so they tilt with it as a stack. */
const OVERLAYS = [
  // Rounded square
  { pos: "bottom-[-7%] left-[3%] w-[26%]", shape: "aspect-square rounded-2xl", rot: -7, z: 70, delay: 0.6, bob: 7.2 },
  // Sharp-edged rectangle
  { pos: "top-[-8%] right-[5%] w-[30%]", shape: "aspect-[4/3] rounded-none", rot: 8, z: 45, delay: 0.75, bob: 8.1 },
];

/* Tilted, accent-framed hero image stack. The tilt follows the pointer a little. */
function HeroImage({ images = [] }) {
  const tiltRef = useRef(null);
  const main = images[0];

  const handleMove = (e) => {
    const el = tiltRef.current;
    if (!el || e.pointerType === "touch") return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    el.style.setProperty("--ry", `${BASE_RY + px * 10}deg`);
    el.style.setProperty("--rx", `${BASE_RX - py * 10}deg`);
  };

  const handleLeave = () => {
    const el = tiltRef.current;
    if (!el) return;
    el.style.removeProperty("--ry");
    el.style.removeProperty("--rx");
  };

  return (
    <div
      className="animate-[heroReveal_0.8s_cubic-bezier(0.2,0.8,0.2,1)_0.25s_both] motion-reduce:animate-none"
      style={{ perspective: "1400px" }}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
    >
      <div
        ref={tiltRef}
        className="relative aspect-[5/4] w-full transition-transform duration-300 ease-out motion-reduce:transition-none"
        style={{
          transformStyle: "preserve-3d",
          transform: `rotateX(var(--rx, ${BASE_RX}deg)) rotateY(var(--ry, ${BASE_RY}deg)) rotateZ(-2deg)`,
        }}
      >
        {/* Faint accent slab behind the photo */}
        <div
          className="absolute inset-0 translate-x-4 translate-y-4 rounded-[3.5rem_1rem_3.5rem_1rem] opacity-[0.16] sm:translate-x-6 sm:translate-y-6 sm:rounded-[6rem_1.25rem_6rem_1.25rem]"
          style={{
            backgroundColor: "var(--accent)",
            transform: "translateZ(-40px)",
          }}
          aria-hidden="true"
        />

        {/* Main photo */}
        <div
          className="absolute inset-0 overflow-hidden rounded-[3.5rem_1rem_3.5rem_1rem] bg-white dark:bg-slate-800 sm:rounded-[6rem_1.25rem_6rem_1.25rem]"
          style={{ boxShadow: STEPPED_EDGE }}
        >
          {main?.image ? (
            <>
              <img
                src={main.image}
                alt={main.alt || ""}
                className="h-full w-full object-cover"
              />
              {/* Accent tint in one corner so the photo belongs to the palette */}
              <div
                className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[color-mix(in_srgb,var(--accent)_38%,transparent)] via-transparent to-transparent"
                aria-hidden="true"
              />
            </>
          ) : (
            <div className="flex h-full w-full items-center justify-center text-slate-300 dark:text-slate-600">
              <svg
                className="h-14 w-14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="4" width="18" height="16" rx="3" />
                <circle cx="9" cy="10" r="1.5" />
                <path d="M21 16l-5-5-8 9" />
              </svg>
            </div>
          )}
        </div>

        {/* Overlaid extra photos, if the dashboard provides more than one */}
        {OVERLAYS.map((o, i) => {
          const img = images[i + 1];
          if (!img?.image) return null;
          return (
            <div
              key={img.id ?? img.image}
              className={`hero-bob absolute ${o.pos}`}
              style={{
                transform: `translateZ(${o.z}px) rotate(${o.rot}deg)`,
                animation: `bob ${o.bob}s ease-in-out ${o.delay + 0.7}s infinite`,
              }}
            >
              <div
                className={`w-full animate-[popIn_0.6s_cubic-bezier(0.2,0.8,0.2,1)_both] overflow-hidden ${o.shape} bg-white motion-reduce:animate-none dark:bg-slate-800`}
                style={{ boxShadow: OVERLAY_EDGE, animationDelay: `${o.delay}s` }}
              >
                <img
                  src={img.image}
                  alt={img.alt || ""}
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* Title in the accent colour; words rise in one after another on load. */
function AccentTitle({ text }) {
  const words = String(text ?? "").split(" ");
  return (
    <h1
      className="relative z-20 mt-4 text-balance text-4xl font-extrabold leading-[1.06] tracking-tight [text-shadow:0_0_22px_rgba(255,255,255,0.95),0_2px_0_rgba(255,255,255,0.6)] dark:[text-shadow:0_0_22px_rgba(15,23,42,0.95),0_2px_0_rgba(15,23,42,0.6)] sm:text-5xl lg:-mr-12 xl:text-6xl xl:-mr-16"
      style={{ color: "var(--accent)" }}
    >
      {words.map((word, i) => (
        <span
          key={`${word}-${i}`}
          className="inline-block animate-[titleWord_0.7s_cubic-bezier(0.2,0.8,0.2,1)_both] motion-reduce:animate-none"
          style={{ animationDelay: `${i * 70}ms` }}
        >
          {word}
          {i < words.length - 1 ? "\u00A0" : ""}
        </span>
      ))}
    </h1>
  );
}

export default function Dashboard({ onCtaClick }) {
  const [data, setData] = useState(null);

  const fetchDashboard = useCallback(async ({ background = false, signal } = {}) => {
    try {
      const response = await api.get("/api/dashboard/", {
        signal,
        suppressGlobalApiError: true,
      });
      setIfChanged(setData, response.data);
    } catch (err) {
      if (err?.name === "AbortError") return;
      if (!background) setIfChanged(setData, FALLBACK);
      else console.warn("Dashboard live refresh failed:", err);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchDashboard({ signal: controller.signal });
    return () => controller.abort();
  }, [fetchDashboard]);

  useLiveRefresh(() => fetchDashboard({ background: true }), { enabled: data !== null });

  const hero = data;
  const showCta = hero?.cta_label && (hero.cta_url || onCtaClick);
  const [config, setConfig] = useState(null);

  const fetchConfig = useCallback(async (background = false) => {
    try {
      const res = await api.get(
        "/api/site-info/",
        background ? { suppressGlobalApiError: true } : undefined
      );
      setIfChanged(setConfig, res.data);
    } catch (err) {
      if (!background) console.error("Info config error:", err);
      else console.warn("Sidebar site-info live refresh failed:", err);
    }
  }, []);

  useEffect(() => {
    fetchConfig();
  }, [fetchConfig]);

  useLiveRefresh(() => fetchConfig(true), { interval: 60_000 });
  return (
    <>
      <TopBar />

      <section className="mb-12 mt-6 overflow-hidden rounded-3xl border-b-[3px] border-r-[3px] border-[var(--accent)] bg-white shadow-[7px_7px_0_0_color-mix(in_srgb,var(--accent)_22%,transparent),0_30px_60px_-20px_color-mix(in_srgb,var(--accent)_30%,transparent)] dark:bg-slate-900 dark:shadow-[7px_7px_0_0_color-mix(in_srgb,var(--accent)_14%,transparent),0_24px_48px_-24px_rgba(0,0,0,0.6)]">
        <div className="grid items-center gap-14 px-6 py-12 sm:px-10 md:px-12 md:py-16 lg:grid-cols-2 lg:gap-16 lg:px-16">
          {/* Text sits above the image (z-20) so the title can overlap it on large screens */}
          <div className="relative z-20 max-w-xl">
            <span className="block truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              {config?.website_name || "Website Name"}
            </span>

            {hero ? (
              <>
                <AccentTitle text={hero.title} />

                {hero.subtitle && (
                  <p className="mt-5 animate-[titleWord_0.7s_cubic-bezier(0.2,0.8,0.2,1)_0.35s_both] text-base leading-7 text-slate-600 motion-reduce:animate-none dark:text-slate-300 sm:text-lg sm:leading-8">
                    {hero.subtitle}
                  </p>
                )}

                {showCta && (
                  <div className="mt-8 animate-[titleWord_0.7s_cubic-bezier(0.2,0.8,0.2,1)_0.5s_both] motion-reduce:animate-none">
                    <Cta label={hero.cta_label} url={hero.cta_url} onClick={onCtaClick} />
                  </div>
                )}
              </>
            ) : (
              <div className="mt-6 animate-pulse space-y-4" aria-hidden="true">
                <div className="h-12 w-4/5 rounded-lg bg-slate-200 dark:bg-slate-800" />
                <div className="h-12 w-3/5 rounded-lg bg-slate-200 dark:bg-slate-800" />
                <div className="mt-6 h-4 w-full rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="mt-7 h-12 w-40 rounded-xl bg-slate-200 dark:bg-slate-800" />
              </div>
            )}
          </div>

          <div className="relative z-10 mx-auto w-full max-w-xl lg:-ml-8 lg:max-w-none">
            <div className="relative">
              <TropicalBlotches />
              <HeroImage images={hero?.images ?? []} />
            </div>
          </div>
        </div>

        <ArticleCarousel />
      </section>

      <style>{`
        @keyframes heroReveal {
          from { opacity: 0; transform: translateX(48px) scale(0.94); }
          to { opacity: 1; transform: translateX(0) scale(1); }
        }
        @keyframes titleWord {
          from { opacity: 0; transform: translateY(0.45em) rotate(2deg); }
          to { opacity: 1; transform: translateY(0) rotate(0); }
        }
        @keyframes popIn {
          from { opacity: 0; transform: translateY(16px) scale(0.85); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes bob {
          0%, 100% { translate: 0 0; }
          50% { translate: 0 -7px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .hero-bob { animation: none !important; }
        }
        @keyframes drift {
          0%, 100% { translate: 0 0; }
          50% { translate: 8px -10px; }
        }
      `}</style>
    </>
  );
}