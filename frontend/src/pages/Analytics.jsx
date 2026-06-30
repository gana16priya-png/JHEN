import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { ANALYTICS } from "@/constants/testIds";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
} from "recharts";
import { Cpu, Cloud, Gauge, CurrencyDollar, Timer, ListChecks } from "@phosphor-icons/react";

export default function Analytics() {
  const [summary, setSummary] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [s, h] = await Promise.all([api.get("/analytics/summary"), api.get("/analytics/history?limit=50")]);
        setSummary(s.data);
        setHistory(h.data);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const local = summary?.local || {};
  const cloud = summary?.cloud || {};
  const totalReqs = summary?.total_requests || 0;
  const totalSaved = summary?.total_cost_saved || 0;
  const avgTps =
    (local.avg_tps || 0) * (local.count || 0) + (cloud.avg_tps || 0) * (cloud.count || 0);
  const meanTps = totalReqs ? avgTps / totalReqs : 0;
  const avgLatency =
    (local.avg_latency_ms || 0) * (local.count || 0) +
    (cloud.avg_latency_ms || 0) * (cloud.count || 0);
  const meanLatency = totalReqs ? avgLatency / totalReqs : 0;

  const tierData = [
    { name: "Local", value: local.count || 0, fill: "#10B981" },
    { name: "Cloud", value: cloud.count || 0, fill: "#38BDF8" },
  ];

  const barData = [
    { name: "Local TPS", value: local.avg_tps || 0, fill: "#10B981" },
    { name: "Cloud TPS", value: cloud.avg_tps || 0, fill: "#38BDF8" },
    { name: "Local ms", value: local.avg_latency_ms || 0, fill: "#10B981" },
    { name: "Cloud ms", value: cloud.avg_latency_ms || 0, fill: "#38BDF8" },
  ];

  return (
    <div data-testid={ANALYTICS.root} className="flex-1 h-screen overflow-y-auto">
      <div className="border-b border-white/10 px-6 py-3 sticky top-0 z-10 backdrop-blur-xl bg-black/60">
        <h1 className="text-sm font-bold tracking-tight" style={{ fontFamily: "Manrope, sans-serif" }}>
          Analytics
        </h1>
        <span className="text-[10px] text-neutral-500 font-mono uppercase tracking-wider">
          Routing performance & savings
        </span>
      </div>

      <div className="p-6 space-y-6">
        {/* Bento metrics */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Metric
            testid={ANALYTICS.metricTps}
            icon={Gauge}
            label="Avg Tokens / sec"
            value={meanTps ? meanTps.toFixed(1) : "—"}
            sub="across all runs"
          />
          <Metric
            testid={ANALYTICS.metricLatency}
            icon={Timer}
            label="Avg Latency"
            value={meanLatency ? `${Math.round(meanLatency)} ms` : "—"}
            sub="response time"
          />
          <Metric
            testid={ANALYTICS.metricCostSaved}
            icon={CurrencyDollar}
            label="Cost Saved"
            value={`$${totalSaved.toFixed(5)}`}
            sub="ran on Local Edge"
            accent
          />
          <Metric
            testid={ANALYTICS.metricRequests}
            icon={ListChecks}
            label="Total Requests"
            value={totalReqs}
            sub={`${local.count || 0} local · ${cloud.count || 0} cloud`}
          />
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-lg border border-white/10 bg-[#141414] p-5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 mb-3">
              Local vs Cloud — speed & latency
            </div>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData}>
                  <XAxis dataKey="name" tick={{ fill: "#A3A3A3", fontSize: 11, fontFamily: "JetBrains Mono" }} />
                  <YAxis tick={{ fill: "#A3A3A3", fontSize: 11, fontFamily: "JetBrains Mono" }} />
                  <Tooltip contentStyle={{ background: "#0A0A0A", border: "1px solid rgba(255,255,255,0.1)", fontFamily: "JetBrains Mono", fontSize: 12 }} />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {barData.map((d, i) => (
                      <Cell key={i} fill={d.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div data-testid={ANALYTICS.chartRoutes} className="rounded-lg border border-white/10 bg-[#141414] p-5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 mb-3">
              Route distribution
            </div>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={tierData} dataKey="value" innerRadius={55} outerRadius={90} paddingAngle={4} stroke="none">
                    {tierData.map((d, i) => (
                      <Cell key={i} fill={d.fill} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "#0A0A0A", border: "1px solid rgba(255,255,255,0.1)", fontFamily: "JetBrains Mono", fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex justify-around mt-2 text-xs">
              <Legend color="#10B981" label="Local" value={local.count || 0} />
              <Legend color="#38BDF8" label="Cloud" value={cloud.count || 0} />
            </div>
          </div>
        </div>

        {/* History */}
        <div className="rounded-lg border border-white/10 bg-[#141414]">
          <div className="px-5 py-3 border-b border-white/10 text-[10px] font-mono uppercase tracking-wider text-neutral-500">
            Recent executions
          </div>
          <div data-testid={ANALYTICS.historyTable} className="divide-y divide-white/5">
            {loading && <div className="p-5 text-sm text-neutral-500">Loading…</div>}
            {!loading && history.length === 0 && (
              <div className="p-5 text-sm text-neutral-500">No executions yet — send a prompt to populate analytics.</div>
            )}
            {history.map((h, i) => (
              <div
                key={i}
                data-testid={ANALYTICS.historyRow}
                className="px-5 py-3 grid grid-cols-12 gap-3 items-center text-xs hover:bg-white/5 transition-colors"
              >
                <div className="col-span-1">
                  {h.tier === "local" ? (
                    <Cpu size={14} weight="duotone" className="text-emerald-400" />
                  ) : (
                    <Cloud size={14} weight="duotone" className="text-sky-400" />
                  )}
                </div>
                <div className="col-span-5 truncate text-neutral-200">{h.prompt}</div>
                <div className="col-span-2 font-mono text-neutral-400">{Math.round(h.latency_ms)} ms</div>
                <div className="col-span-2 font-mono text-neutral-400">{(h.tps || 0).toFixed(1)} tps</div>
                <div className="col-span-1 font-mono text-emerald-400">${(h.cost_saved_usd || 0).toFixed(5)}</div>
                <div className="col-span-1 font-mono text-neutral-500 text-right">{h.tokens} tok</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Metric({ icon: Icon, label, value, sub, accent, testid }) {
  return (
    <div data-testid={testid} className="rounded-lg border border-white/10 bg-[#141414] p-5">
      <div className="flex items-center gap-2 text-neutral-500 text-[10px] font-mono uppercase tracking-wider">
        <Icon size={14} weight="duotone" className={accent ? "text-emerald-400" : ""} />
        {label}
      </div>
      <div
        className={`mt-3 text-3xl font-bold tracking-tight ${accent ? "text-emerald-400" : "text-white"}`}
        style={{ fontFamily: "JetBrains Mono, monospace" }}
      >
        {value}
      </div>
      <div className="mt-1 text-[11px] text-neutral-500">{sub}</div>
    </div>
  );
}

function Legend({ color, label, value }) {
  return (
    <div className="flex items-center gap-2 font-mono">
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
      <span className="text-neutral-400">{label}</span>
      <span className="text-white">{value}</span>
    </div>
  );
}
