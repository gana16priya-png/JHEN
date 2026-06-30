import { useMemo } from "react";
import { motion } from "framer-motion";

const SESSION_FLAG = "jhen_brand_shimmer_played";

/**
 * BrandLogo
 * The "JHEN" wordmark with a one-shot intro animation on mount:
 *  1. A neon emerald drop-shadow glows in instantly and fades to 0 over 1.2s.
 *  2. A metallic shimmer (gradient mask, background-clip:text) sweeps across
 *     the letters left → right over the same 1.2s window.
 *
 * Plays AT MOST ONCE PER SESSION (sessionStorage-gated). On subsequent renders
 * — e.g. soft route changes from /app to /app/analytics — the wordmark renders
 * in its settled production state with no animation, no overlay span, no glow.
 *
 * Animations are GPU-accelerated (filter / background-position) and the
 * shimmer overlay is pointer-events:none + aria-hidden so it cannot block
 * clicks or be picked up by screen readers.
 */
export default function BrandLogo({
  className = "",
  sizeClass = "text-lg",
  letters = "JHEN",
}) {
  // Decide ONCE per mount whether to play the intro. Reading sessionStorage in
  // a useMemo (rather than useEffect) ensures the first paint already reflects
  // the correct state — no flash of animated content on repeat mounts.
  const shouldPlay = useMemo(() => {
    if (typeof window === "undefined") return false;
    try {
      if (window.sessionStorage.getItem(SESSION_FLAG) === "1") return false;
      window.sessionStorage.setItem(SESSION_FLAG, "1");
      return true;
    } catch {
      // Storage blocked (private mode, sandboxed iframe, etc.) — fall back to
      // playing the animation; better UX than risking double-play in a loop.
      return true;
    }
  }, []);

  const baseStyle = {
    fontFamily: "Manrope, sans-serif",
    willChange: shouldPlay ? "filter" : "auto",
  };

  // Settled production state — no motion, no overlay span.
  if (!shouldPlay) {
    return (
      <span
        aria-label={letters}
        className={`relative inline-block leading-none select-none ${className}`}
      >
        <span
          className={`font-extrabold tracking-tight text-white ${sizeClass}`}
          style={{ fontFamily: "Manrope, sans-serif" }}
        >
          {letters}
        </span>
      </span>
    );
  }

  // First mount in this session — play the intro.
  return (
    <span
      aria-label={letters}
      className={`relative inline-block leading-none select-none ${className}`}
    >
      <motion.span
        initial={{ filter: "drop-shadow(0 0 12px #10B981)" }}
        animate={{ filter: "drop-shadow(0 0 0px rgba(16,185,129,0))" }}
        transition={{ duration: 1.2, ease: "easeOut" }}
        className={`font-extrabold tracking-tight text-white ${sizeClass}`}
        style={baseStyle}
      >
        {letters}
      </motion.span>

      <motion.span
        aria-hidden="true"
        initial={{ backgroundPositionX: "-150%", opacity: 1 }}
        animate={{ backgroundPositionX: "150%", opacity: 0 }}
        transition={{
          backgroundPositionX: { duration: 1.2, ease: "easeInOut" },
          opacity: { duration: 0.25, delay: 1.1, ease: "easeOut" },
        }}
        className={`pointer-events-none absolute inset-0 font-extrabold tracking-tight ${sizeClass}`}
        style={{
          ...baseStyle,
          willChange: "background-position, opacity",
          backgroundImage:
            "linear-gradient(110deg, rgba(255,255,255,0) 35%, rgba(255,255,255,0.95) 50%, rgba(255,255,255,0) 65%)",
          backgroundSize: "250% 100%",
          backgroundRepeat: "no-repeat",
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          color: "transparent",
        }}
      >
        {letters}
      </motion.span>
    </span>
  );
}
