/**
 * JHENRouter — client-side routing middleware.
 * Decides whether to execute a prompt on the Local Edge Node (browser WebGPU)
 * or the Cloud Gateway (FastAPI -> Gemini), based on length, complexity, and
 * runtime hints (cold start, prior failures).
 */

const COMPLEXITY_PATTERNS = [
  { re: /\barchitect(ure|ing)?\b/i, label: "architectural design keyword" },
  { re: /\bdebug\b.*\bcode\b/i, label: "code debugging request" },
  { re: /\boptimi[sz]e\b/i, label: "optimization request" },
  { re: /\brefactor\b/i, label: "refactor request" },
  { re: /\bwrite\s+(a\s+)?long\s+(essay|article|report)\b/i, label: "long-form writing" },
  { re: /\bdesign\s+a\s+system\b/i, label: "system design" },
  { re: /\bproduction\s+ready\b/i, label: "production-readiness scope" },
  { re: /\banaly[sz]e\s+.{20,}/i, label: "deep analysis request" },
  { re: /\bcompare\s+and\s+contrast\b/i, label: "compare-and-contrast" },
  { re: /\bderive\b|\bproof\b|\btheorem\b/i, label: "formal reasoning" },
];

const ROUGH_TOKEN_RATIO = 4; // ~4 chars per token

export function estimateTokens(text = "") {
  return Math.ceil((text || "").length / ROUGH_TOKEN_RATIO);
}

export function evaluateRoute({
  prompt,
  tokenLimit = 1000,
  localReady = false,
  forceTier = null,
}) {
  const tokens = estimateTokens(prompt);
  const reasons = [];
  let tier = "local";

  if (forceTier) {
    return {
      tier: forceTier,
      tokens,
      reason: `User forced tier=${forceTier}`,
      complexity_hit: null,
    };
  }

  if (!localReady) {
    reasons.push("Local model not ready");
    tier = "cloud";
  }

  if (tokens > tokenLimit) {
    reasons.push(`Prompt > ${tokenLimit} tokens (got ${tokens})`);
    tier = "cloud";
  }

  let complexityHit = null;
  for (const { re, label } of COMPLEXITY_PATTERNS) {
    if (re.test(prompt)) {
      complexityHit = label;
      reasons.push(`Complexity pattern matched: ${label}`);
      tier = "cloud";
      break;
    }
  }

  if (reasons.length === 0) reasons.push("Lightweight prompt — running on Local Edge");

  return {
    tier,
    tokens,
    reason: reasons.join(" • "),
    complexity_hit: complexityHit,
  };
}

// Approximate Gemini Flash cost per 1K tokens (input+output blended) for "cost saved" math.
// This is illustrative — real billing differs slightly.
export const CLOUD_COST_PER_1K = 0.00015;

export function costSavedFor(tokens, tier) {
  if (tier !== "local") return 0;
  return Number(((tokens / 1000) * CLOUD_COST_PER_1K).toFixed(6));
}
