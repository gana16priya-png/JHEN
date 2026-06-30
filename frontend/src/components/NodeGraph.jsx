import { motion, AnimatePresence } from "framer-motion";
import { NODEGRAPH } from "@/constants/testIds";

/**
 * NodeGraph
 * Three-node visualization: Input -> (Local Edge | Cloud Gateway).
 * On every routing decision, an emerald particle traces from Input to the
 * chosen node along the corresponding SVG path.
 *
 * Props:
 *   activeTier: null | "local" | "cloud"
 *   pulseKey:   unique id that re-triggers the particle animation
 *   localReady: bool — emerald glow on local node when model is loaded
 */
export default function NodeGraph({ activeTier, pulseKey, localReady }) {
  const W = 560;
  const H = 280;

  // Node positions
  const input = { x: 70, y: H / 2 };
  const local = { x: W - 80, y: 70 };
  const cloud = { x: W - 80, y: H - 70 };

  // Quadratic bezier control points for graceful arcs
  const pathLocal = `M ${input.x} ${input.y} Q ${W / 2} ${input.y - 80} ${local.x} ${local.y}`;
  const pathCloud = `M ${input.x} ${input.y} Q ${W / 2} ${input.y + 80} ${cloud.x} ${cloud.y}`;

  const activePath = activeTier === "cloud" ? pathCloud : pathLocal;

  return (
    <div
      data-testid={NODEGRAPH.root}
      className="relative w-full overflow-hidden rounded-lg border border-white/10 bg-[#0F0F10]"
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[280px]">
        <defs>
          <radialGradient id="emeraldGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="rgba(255,255,255,0.05)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.18)" />
          </linearGradient>
        </defs>

        {/* dim background paths */}
        <path d={pathLocal} stroke="url(#lineGrad)" strokeWidth="1.5" fill="none" />
        <path d={pathCloud} stroke="url(#lineGrad)" strokeWidth="1.5" fill="none" />

        {/* highlighted active path */}
        <AnimatePresence>
          {activeTier && (
            <motion.path
              key={`active-${pulseKey}`}
              d={activePath}
              stroke="#10B981"
              strokeOpacity="0.7"
              strokeWidth="2"
              fill="none"
              initial={{ pathLength: 0, opacity: 0.2 }}
              animate={{ pathLength: 1, opacity: 0.8 }}
              transition={{ duration: 0.9, ease: "easeOut" }}
            />
          )}
        </AnimatePresence>

        {/* traveling particle — offset-distance is animated via CSS @keyframes
            (see App.css) instead of framer-motion's animate prop, to avoid
            React's "unknown prop on DOM element" warning that motion would emit
            when it spreads the `offsetDistance` style key onto the SVG circle. */}
        <AnimatePresence>
          {activeTier && (
            <motion.circle
              key={`particle-${pulseKey}`}
              data-testid={NODEGRAPH.particle}
              r="6"
              fill="#10B981"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              style={{
                offsetPath: `path('${activePath}')`,
                filter: "drop-shadow(0 0 8px rgba(16,185,129,0.9))",
                animation: "jhen-particle-trace 1.2s ease-in-out forwards",
                willChange: "offset-distance",
              }}
            />
          )}
        </AnimatePresence>

        {/* Input node */}
        <g data-testid={NODEGRAPH.nodeInput}>
          <circle cx={input.x} cy={input.y} r="32" fill="url(#emeraldGlow)" opacity="0.4" />
          <circle cx={input.x} cy={input.y} r="18" fill="#141414" stroke="rgba(255,255,255,0.2)" />
          <text x={input.x} y={input.y + 4} textAnchor="middle" fontSize="10" fill="#A3A3A3" fontFamily="JetBrains Mono">
            IN
          </text>
          <text x={input.x} y={input.y + 38} textAnchor="middle" fontSize="9" fill="#A3A3A3" fontFamily="DM Sans">
            User Prompt
          </text>
        </g>

        {/* Local node */}
        <g data-testid={NODEGRAPH.nodeLocal}>
          <circle
            cx={local.x}
            cy={local.y}
            r="34"
            fill="url(#emeraldGlow)"
            opacity={activeTier === "local" || localReady ? 0.85 : 0.15}
          />
          <circle
            cx={local.x}
            cy={local.y}
            r="20"
            fill="#141414"
            stroke={activeTier === "local" ? "#10B981" : "rgba(255,255,255,0.2)"}
            strokeWidth={activeTier === "local" ? "2" : "1"}
          />
          <text x={local.x} y={local.y + 4} textAnchor="middle" fontSize="10" fill={activeTier === "local" ? "#10B981" : "#A3A3A3"} fontFamily="JetBrains Mono">
            EDGE
          </text>
          <text x={local.x} y={local.y - 30} textAnchor="middle" fontSize="10" fill="#F5F5F5" fontFamily="Manrope" fontWeight="700">
            Local Edge Node
          </text>
          <text x={local.x} y={local.y - 18} textAnchor="middle" fontSize="8" fill="#A3A3A3" fontFamily="JetBrains Mono">
            WebGPU · $0
          </text>
        </g>

        {/* Cloud node */}
        <g data-testid={NODEGRAPH.nodeCloud}>
          <circle
            cx={cloud.x}
            cy={cloud.y}
            r="34"
            fill="url(#emeraldGlow)"
            opacity={activeTier === "cloud" ? 0.85 : 0.15}
          />
          <circle
            cx={cloud.x}
            cy={cloud.y}
            r="20"
            fill="#141414"
            stroke={activeTier === "cloud" ? "#10B981" : "rgba(255,255,255,0.2)"}
            strokeWidth={activeTier === "cloud" ? "2" : "1"}
          />
          <text x={cloud.x} y={cloud.y + 4} textAnchor="middle" fontSize="9" fill={activeTier === "cloud" ? "#10B981" : "#A3A3A3"} fontFamily="JetBrains Mono">
            CLOUD
          </text>
          <text x={cloud.x} y={cloud.y + 38} textAnchor="middle" fontSize="10" fill="#F5F5F5" fontFamily="Manrope" fontWeight="700">
            Cloud Gateway Node
          </text>
          <text x={cloud.x} y={cloud.y + 50} textAnchor="middle" fontSize="8" fill="#A3A3A3" fontFamily="JetBrains Mono">
            Gemini · billed
          </text>
        </g>
      </svg>
    </div>
  );
}
