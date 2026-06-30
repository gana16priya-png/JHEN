import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { shares } from "@/lib/api";
import MessageContent from "@/components/MessageContent";
import { SHARE } from "@/constants/testIds";
import { Lightning, ArrowRight, Cpu, Cloud, ChatCircleDots } from "@phosphor-icons/react";
import JhenLogo from "@/components/JhenLogo";

export default function SharePage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const r = await shares.get(token);
        setData(r);
      } catch (e) {
        setError(e?.response?.data?.detail || "Could not load shared conversation");
      }
    })();
  }, [token]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0A0A0A] text-white">
        <div className="text-center">
          <div className="text-4xl mb-3">⚠</div>
          <h1 className="text-lg font-semibold">{error}</h1>
          <p className="mt-2 text-xs text-neutral-400">The link may have been revoked.</p>
          <button
            onClick={() => navigate("/")}
            className="mt-6 inline-flex items-center gap-2 bg-emerald-500 text-black px-4 py-2 rounded-md text-sm font-semibold hover:bg-emerald-400"
          >
            Go to JHEN <ArrowRight size={14} weight="bold" />
          </button>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0A0A0A] text-white">
        <div className="h-8 w-8 rounded-full border-2 border-emerald-500/30 border-t-emerald-500 animate-spin" />
      </div>
    );
  }

  const { conversation, messages, owner } = data;

  return (
    <div data-testid={SHARE.pageRoot} className="min-h-screen bg-[#0A0A0A] text-white">
      <nav className="sticky top-0 z-10 backdrop-blur-xl bg-black/60 border-b border-white/10">
        <div className="max-w-3xl mx-auto px-6 py-3 flex items-center gap-3">
          <button onClick={() => navigate("/")} className="flex items-center gap-2">
            <JhenLogo sizeClass="h-10" />
          </button>
          <span className="text-[10px] text-neutral-500 font-mono uppercase tracking-wider ml-2">
            Shared chat · read only
          </span>
          <button
            onClick={() => navigate("/login")}
            className="ml-auto flex items-center gap-2 text-sm bg-emerald-500 text-black px-3 py-1.5 rounded-md hover:bg-emerald-400 transition-colors font-semibold"
          >
            <Lightning size={12} weight="fill" /> Try JHEN
          </button>
        </div>
      </nav>

      <div className="max-w-3xl mx-auto px-6 py-10">
        <div className="flex items-center gap-3 mb-1">
          <ChatCircleDots size={14} className="text-emerald-400" weight="fill" />
          <span className="text-[10px] font-mono text-neutral-500 uppercase tracking-wider">
            Conversation
          </span>
        </div>
        <h1 className="text-3xl font-bold tracking-tight" style={{ fontFamily: "Manrope, sans-serif" }}>
          {conversation.title}
        </h1>
        <div className="mt-2 flex items-center gap-2 text-xs text-neutral-500 font-mono">
          {owner?.picture ? (
            <img src={owner.picture} alt="" className="h-5 w-5 rounded-full" />
          ) : (
            <div className="h-5 w-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-[10px] font-bold">
              {(owner?.name || "?").charAt(0).toUpperCase()}
            </div>
          )}
          <span>shared by {owner?.name || "Anonymous"}</span>
          <span>·</span>
          <span>{conversation.message_count} messages</span>
        </div>

        <div className="mt-10 space-y-5">
          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <div
                className={`max-w-[85%] rounded-lg px-4 py-3 text-sm leading-relaxed ${
                  m.role === "user"
                    ? "bg-emerald-500/10 border border-emerald-500/30 text-white"
                    : "bg-[#141414] border border-white/10 text-neutral-100"
                }`}
              >
                {m.role === "assistant" && m.meta?.tier && (
                  <div className="flex items-center gap-2 mb-2 text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    {m.meta.tier === "local" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border bg-emerald-500/15 border-emerald-500/40 text-emerald-300">
                        <Cpu size={10} weight="bold" /> local
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border bg-sky-500/10 border-sky-500/30 text-sky-300">
                        <Cloud size={10} weight="bold" /> cloud
                      </span>
                    )}
                    <span>· {Math.round(m.meta.latency_ms || 0)} ms</span>
                    <span>· {(m.meta.tps || 0).toFixed(1)} tps</span>
                  </div>
                )}
                {m.role === "assistant" ? (
                  <MessageContent>{m.content}</MessageContent>
                ) : (
                  <div className="whitespace-pre-wrap">{m.content}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <footer className="border-t border-white/10 mt-16 py-8 text-center text-xs text-neutral-500 font-mono">
        © 2026 JHEN · Hybrid Execution Network
      </footer>
    </div>
  );
}
