import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Lightning,
  Cpu,
  Cloud,
  ShieldCheck,
  Graph,
  CurrencyDollar,
  Gauge,
  ArrowRight,
} from "@phosphor-icons/react";
import { LANDING } from "@/constants/testIds";
import JhenLogo, { JhenLogoIcon } from "@/components/JhenLogo";

export default function Landing() {
  const navigate = useNavigate();

  return (
    <div data-testid={LANDING.root} className="min-h-screen bg-[#0A0A0A] text-white overflow-hidden">
      {/* Nav */}
      <nav className="sticky top-0 z-20 backdrop-blur-xl bg-black/50 border-b border-white/10">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center">
          <div className="flex items-center gap-2">
            <JhenLogoIcon size={32} />
            <span
              className="font-extrabold text-base tracking-tight text-white"
              style={{ fontFamily: "Manrope, sans-serif" }}
            >
              JHEN
            </span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button
              data-testid={LANDING.loginLink}
              onClick={() => navigate("/login")}
              className="text-sm text-neutral-400 hover:text-white px-3 py-1.5 rounded-md transition-colors"
            >
              Sign in
            </button>
            <button
              data-testid={LANDING.signupLink}
              onClick={() => navigate("/login")}
              className="text-sm bg-emerald-500 text-black px-3 py-1.5 rounded-md hover:bg-emerald-400 transition-colors font-semibold"
            >
              Get started
            </button>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative">
        <div
          className="absolute inset-0 opacity-30 pointer-events-none"
          style={{
            backgroundImage:
              "url('https://images.pexels.com/photos/26765065/pexels-photo-26765065.png?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940')",
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0A0A0A]/40 via-[#0A0A0A]/80 to-[#0A0A0A]" />

        <div className="relative max-w-6xl mx-auto px-6 py-24 sm:py-32">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-xs font-mono mb-6">
              <Lightning size={12} weight="fill" /> WebGPU + Gemini · live
            </div>

            {/* Brand mark — sits between the pill and the headline */}
            <div className="mb-6 max-w-[180px]">
              <JhenLogo sizeClass="h-16" />
            </div>

            <h1
              className="text-4xl sm:text-5xl lg:text-7xl font-extrabold tracking-tight leading-[1.02] max-w-3xl"
              style={{ fontFamily: "Manrope, sans-serif" }}
            >
              Cut your LLM bill to{" "}
              <span className="text-emerald-400">$0</span> for everything light.
            </h1>
            <p className="mt-6 text-lg text-neutral-400 max-w-2xl leading-relaxed">
              JHEN is a hybrid execution network that runs small prompts on your
              browser&apos;s WebGPU and escalates the heavy ones to Gemini — automatically.
              Privacy-first, latency-light, cost-aware.
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <button
                data-testid={LANDING.ctaButton}
                onClick={() => navigate("/login")}
                className="flex items-center gap-2 bg-emerald-500 text-black px-5 py-3 rounded-md hover:bg-emerald-400 transition-colors text-sm font-semibold"
              >
                Launch workspace <ArrowRight size={14} weight="bold" />
              </button>
              <a
                href="#how"
                className="flex items-center gap-2 bg-white/5 border border-white/10 hover:bg-white/10 px-5 py-3 rounded-md text-sm text-neutral-300 transition-colors"
              >
                How it works
              </a>
            </div>
          </motion.div>

          {/* Stat strip */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="mt-16 grid grid-cols-2 md:grid-cols-4 gap-4"
          >
            <Stat label="Local routing" value="~80 tps" />
            <Stat label="Avg cloud cost saved" value="$0.00015/1k" />
            <Stat label="WebGPU fallback" value="WASM" />
            <Stat label="Privacy" value="On-device" accent />
          </motion.div>
        </div>
      </section>

      {/* Pillars */}
      <section id="how" className="max-w-6xl mx-auto px-6 py-20">
        <h2
          className="text-3xl sm:text-4xl font-bold tracking-tight"
          style={{ fontFamily: "Manrope, sans-serif" }}
        >
          Three nodes. One brain.
        </h2>
        <p className="mt-3 text-neutral-400 max-w-xl">
          The JHEN router scores every prompt — token length, complexity keywords, edge readiness — then sends it where it belongs.
        </p>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-4">
          <Pillar
            icon={Cpu}
            title="Local Edge Node"
            sub="Runs Qwen / Phi-3 directly in your browser via WebGPU. Zero network. Zero cost."
          />
          <Pillar
            icon={Cloud}
            title="Cloud Gateway"
            sub="Heavy prompts stream from Gemini Flash through a FastAPI gateway with built-in metrics."
          />
          <Pillar
            icon={Graph}
            title="Smart Router"
            sub="Token + regex middleware decides in <1ms, with graceful fallback if the edge model isn't loaded."
          />
        </div>
      </section>

      {/* Numbers */}
      <section className="max-w-6xl mx-auto px-6 py-20">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <NumberCard icon={CurrencyDollar} label="Per-token cost on local" value="$0" />
          <NumberCard icon={Gauge} label="Edge latency, no network" value="~ms" />
          <NumberCard icon={ShieldCheck} label="Data sent to vendors" value="None" />
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-4xl mx-auto px-6 py-24 text-center">
        <h2
          className="text-3xl sm:text-5xl font-bold tracking-tight"
          style={{ fontFamily: "Manrope, sans-serif" }}
        >
          Ready to stop overpaying for tiny prompts?
        </h2>
        <p className="mt-3 text-neutral-400">
          Sign in and run your first hybrid inference in 30 seconds.
        </p>
        <button
          onClick={() => navigate("/login")}
          className="mt-8 inline-flex items-center gap-2 bg-emerald-500 text-black px-5 py-3 rounded-md hover:bg-emerald-400 transition-colors text-sm font-semibold"
        >
          Launch workspace <ArrowRight size={14} weight="bold" />
        </button>
      </section>

      <footer className="border-t border-white/10 py-8 text-center text-xs text-neutral-500 font-mono">
        © 2026 JHEN · Just-in-Time Hybrid Execution Network
      </footer>
    </div>
  );
}

function Stat({ label, value, accent }) {
  return (
    <div className="rounded-md border border-white/10 bg-[#141414] px-4 py-3">
      <div
        className={`text-xl font-bold ${accent ? "text-emerald-400" : "text-white"}`}
        style={{ fontFamily: "JetBrains Mono, monospace" }}
      >
        {value}
      </div>
      <div className="text-[10px] text-neutral-500 mt-1 font-mono uppercase tracking-wider">
        {label}
      </div>
    </div>
  );
}

function Pillar({ icon: Icon, title, sub }) {
  return (
    <div className="rounded-lg border border-white/10 bg-[#141414] p-6 hover:bg-[#181818] transition-colors">
      <div className="h-10 w-10 rounded-md bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
        <Icon size={20} weight="duotone" className="text-emerald-400" />
      </div>
      <h3 className="mt-4 text-lg font-bold" style={{ fontFamily: "Manrope, sans-serif" }}>
        {title}
      </h3>
      <p className="mt-1 text-sm text-neutral-400 leading-relaxed">{sub}</p>
    </div>
  );
}

function NumberCard({ icon: Icon, label, value }) {
  return (
    <div className="rounded-lg border border-white/10 bg-[#141414] p-6 text-center">
      <Icon size={20} weight="duotone" className="text-emerald-400 mx-auto" />
      <div
        className="mt-4 text-4xl font-bold text-emerald-400"
        style={{ fontFamily: "JetBrains Mono, monospace" }}
      >
        {value}
      </div>
      <div className="mt-1 text-xs text-neutral-500 font-mono uppercase tracking-wider">
        {label}
      </div>
    </div>
  );
}
