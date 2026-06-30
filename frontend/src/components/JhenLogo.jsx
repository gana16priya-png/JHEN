import { useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";

export const LOGO_URL =
  "https://customer-assets.emergentagent.com/job_jhen-inference/artifacts/m6cbehs6_WhatsApp%20Image%202026-06-26%20at%2011.42.43%20AM.jpeg";

const SESSION_FLAG = "jhen_brand_shimmer_played";

/**
 * JhenLogoIcon — avatar-only crop (no wordmark).
 * Uses background-image with a zoom+top-position so only the 3D avatar
 * portion of the source image is visible inside a circular wrapper.
 */
export function JhenLogoIcon({ size = 32, className = "" }) {
  return (
    <div
      role="img"
      aria-label="JHEN"
      className={`rounded-full jhen-logo-pulse ${className}`}
      style={{
        height: size,
        width: size,
        backgroundImage: `url(${LOGO_URL})`,
        backgroundSize: "175% 175%",
        backgroundPosition: "50% 18%",
        backgroundRepeat: "no-repeat",
      }}
    />
  );
}

/**
 * JhenLogo
 *
 * Renders the official JHEN brand mark (3D avatar chat-bubble + "JHEN" wordmark)
 * as a single image, with:
 *   • A perpetual, very subtle emerald-→-cobalt pulse (CSS @keyframes
 *     `jhen-logo-idle-pulse` in App.css) — denotes activity, never distracts.
 *   • A one-shot intro on first mount per session (sessionStorage-gated):
 *       1. A bright neon green+blue drop-shadow ignites in instantly and
 *          decays to 0 over 1.2s (framer-motion `animate` on `filter`).
 *       2. A diagonal white-light shimmer sweeps from left → right across
 *          the same 1.2s window, blended with `mix-blend-mode: overlay` so
 *          it kisses the logo highlights instead of overpainting them.
 *
 * All animations run on `filter` / `transform` (GPU layers) and the shimmer
 * overlay is `pointer-events:none` + `aria-hidden`, so it never blocks user
 * interaction or distracts assistive tech.
 */
export default function JhenLogo({
  className = "",
  sizeClass = "h-20",
  showWordmarkSubtitle = false,
}) {
  // Decide ONCE per mount whether to play the intro. Synchronous useMemo
  // ensures the first paint already reflects the correct state — no flash.
  const shouldPlay = useMemo(() => {
    if (typeof window === "undefined") return false;
    try {
      if (window.sessionStorage.getItem(SESSION_FLAG) === "1") return false;
      window.sessionStorage.setItem(SESSION_FLAG, "1");
      return true;
    } catch {
      return true;
    }
  }, []);

  return (
    <div
      aria-label="JHEN"
      className={`relative inline-block overflow-hidden ${className}`}
    >
      <motion.img
        src={LOGO_URL}
        alt="JHEN"
        draggable={false}
        // Keep the idle pulse running forever via a CSS class (see App.css).
        // framer-motion only owns the intro filter overshoot here — once it
        // settles, the CSS class takes back ownership of `filter`.
        className={`jhen-logo-pulse block ${sizeClass} w-auto select-none`}
        initial={
          shouldPlay
            ? {
                filter:
                  "drop-shadow(0 0 14px #10B981) drop-shadow(0 0 18px #3B82F6)",
              }
            : false
        }
        animate={
          shouldPlay
            ? {
                filter: "drop-shadow(0 0 0px rgba(16,185,129,0))",
              }
            : false
        }
        transition={{ duration: 1.2, ease: "easeOut" }}
        style={{ willChange: shouldPlay ? "filter" : "auto" }}
      />

      <AnimatePresence>
        {shouldPlay && (
          <motion.div
            key="shimmer"
            aria-hidden="true"
            initial={{ x: "-120%", opacity: 1 }}
            animate={{ x: "120%", opacity: 0 }}
            transition={{
              x: { duration: 1.2, ease: "easeInOut" },
              opacity: { duration: 0.3, delay: 1.0, ease: "easeOut" },
            }}
            className="pointer-events-none absolute inset-0"
            style={{
              willChange: "transform, opacity",
              background:
                "linear-gradient(110deg, rgba(255,255,255,0) 35%, rgba(255,255,255,0.55) 50%, rgba(255,255,255,0) 65%)",
              mixBlendMode: "overlay",
            }}
          />
        )}
      </AnimatePresence>

      {showWordmarkSubtitle && (
        <div className="text-center mt-1 text-[10px] text-emerald-400/70 font-mono tracking-[0.25em] uppercase">
          Hybrid Exec Net
        </div>
      )}
    </div>
  );
}
