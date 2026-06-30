import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useOutletContext } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { toPng } from "html-to-image";
import { useLocalLLM } from "@/hooks/useLocalLLM";
import { evaluateRoute, estimateTokens, costSavedFor } from "@/lib/jhenRouter";
import { streamInference, api, conversations as convApi, templates as tplApi } from "@/lib/api";
import { PROMPT_TEMPLATES } from "@/lib/promptTemplates";
import NodeGraph from "@/components/NodeGraph";
import MessageContent from "@/components/MessageContent";
import ShareDialog from "@/components/ShareDialog";
import RoutingReportCard from "@/components/RoutingReportCard";
import TemplateManager from "@/components/TemplateManager";
import { WORKSPACE, SHARE, TEMPLATES, REPORT } from "@/constants/testIds";
import {
  PaperPlaneTilt,
  Cpu,
  Cloud,
  Sparkle,
  GitBranch,
  CircleNotch,
  WarningOctagon,
  CheckCircle,
  CaretDown,
  Share,
  MagicWand,
  DownloadSimple,
  Gear,
} from "@phosphor-icons/react";
import { toast } from "sonner";

const ROUTING_OPTIONS = [
  { key: "auto", label: "Auto", icon: GitBranch, testid: WORKSPACE.forceAutoButton },
  { key: "local", label: "Force Local", icon: Cpu, testid: WORKSPACE.forceLocalButton },
  { key: "cloud", label: "Force Cloud", icon: Cloud, testid: WORKSPACE.forceCloudButton },
];

const LOCAL_MODELS = [
  { key: "qwen", label: "Qwen1.5-0.5B-Chat", sub: "350MB · WebGPU" },
  { key: "phi3", label: "Phi-3-mini-4k", sub: "2.3GB · WebGPU" },
];

export default function Workspace() {
  const { activeConvId, ensureConversation, refreshConversations, conversations } = useOutletContext();

  const [messages, setMessages] = useState([]);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [forceTier, setForceTier] = useState("auto");
  const [activeTier, setActiveTier] = useState(null);
  const [pulseKey, setPulseKey] = useState(0);
  const [lastReason, setLastReason] = useState("");
  const [modelKey, setModelKey] = useState("qwen");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templateManagerOpen, setTemplateManagerOpen] = useState(false);
  const [userTemplates, setUserTemplates] = useState([]);
  const [shareOpen, setShareOpen] = useState(false);
  const [lastRunForCard, setLastRunForCard] = useState(null);
  const listRef = useRef(null);
  const textareaRef = useRef(null);
  const reportCardRef = useRef(null);
  // When handleSubmit creates a new conversation via ensureConversation(),
  // the activeConvId change would otherwise trigger the messages-load effect
  // and wipe the optimistic [user, assistant] state. This ref tells the
  // effect to skip exactly one load when we know the convo is brand-new.
  const skipNextLoadRef = useRef(false);

  const llm = useLocalLLM({ modelKey, autoload: false });

  const refreshTemplates = useCallback(async () => {
    try {
      const rows = await tplApi.list();
      setUserTemplates(rows);
    } catch {
      setUserTemplates([]);
    }
  }, []);

  useEffect(() => {
    refreshTemplates();
  }, [refreshTemplates]);

  const tokensInPrompt = useMemo(() => estimateTokens(prompt), [prompt]);

  const activeConvMeta = useMemo(
    () => conversations?.find((c) => c.conversation_id === activeConvId),
    [conversations, activeConvId]
  );

  // Load messages whenever convo switches
  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      setLastRunForCard(null);
      return;
    }
    if (skipNextLoadRef.current) {
      // Brand-new conversation created by handleSubmit — don't overwrite
      // the optimistic state with an empty server fetch.
      skipNextLoadRef.current = false;
      return;
    }
    (async () => {
      try {
        const rows = await convApi.messages(activeConvId);
        const restored = rows.map((m) => ({
          role: m.role,
          content: m.content,
          tier: m.meta?.tier,
          tokens: m.meta?.tokens || 0,
          latency_ms: m.meta?.latency_ms || 0,
          tps: m.meta?.tps || 0,
          cost_saved:
            m.meta?.cost_saved_usd ||
            (m.meta?.tier === "local" ? costSavedFor(m.meta?.tokens || 0, "local") : 0),
        }));
        setMessages(restored);
      } catch {
        setMessages([]);
      }
    })();
  }, [activeConvId]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  const handleLoadModel = useCallback(async () => {
    try {
      await llm.init();
    } catch (e) {
      /* status set to error */
    }
  }, [llm]);

  const applyTemplate = (tpl) => {
    setPrompt((p) => (p ? `${p}\n${tpl.prompt}` : tpl.prompt));
    setTemplatesOpen(false);
    setTimeout(() => textareaRef.current?.focus(), 30);
  };

  const exportCard = useCallback(async () => {
    if (!reportCardRef.current || !lastRunForCard) {
      toast.error("Run a prompt first to generate a card.");
      return;
    }
    try {
      const dataUrl = await toPng(reportCardRef.current, {
        pixelRatio: 2,
        backgroundColor: "#0A0A0A",
      });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `jhen-routing-card-${Date.now()}.png`;
      a.click();
      toast.success("Routing card downloaded");
    } catch (e) {
      toast.error("Could not export card");
    }
  }, [lastRunForCard]);

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    const text = prompt.trim();
    if (!text || busy) return;

    // If there's no active conversation, ensureConversation() will create one.
    // Flag the messages-load effect to skip the resulting empty server fetch.
    if (!activeConvId) skipNextLoadRef.current = true;
    const convId = await ensureConversation();

    const decision = evaluateRoute({
      prompt: text,
      localReady: llm.status === "ready",
      forceTier: forceTier === "auto" ? null : forceTier,
    });

    setActiveTier(decision.tier);
    setPulseKey((k) => k + 1);
    setLastReason(decision.reason);

    const userMsg = { role: "user", content: text };
    const aiMsg = {
      role: "assistant",
      content: "",
      tier: decision.tier,
      tokens: 0,
      latency_ms: 0,
      tps: 0,
      cost_saved: 0,
      pending: true,
    };
    setMessages((m) => [...m, userMsg, aiMsg]);
    setPrompt("");
    setBusy(true);

    const t0 = performance.now();

    const onDelta = (chunk) => {
      setMessages((m) => {
        const copy = m.slice();
        const last = copy[copy.length - 1];
        if (last && last.role === "assistant") {
          copy[copy.length - 1] = { ...last, content: last.content + chunk };
        }
        return copy;
      });
    };

    const logAnalytics = async (meta) => {
      try {
        await api.post("/analytics/log", {
          prompt: text.slice(0, 500),
          tier: meta.tier,
          tokens: meta.tokens || 0,
          latency_ms: meta.latency_ms || 0,
          tps: meta.tps || 0,
          cost_saved_usd: meta.cost_saved || 0,
          routing_reason: decision.reason,
        });
      } catch {
        /* ignore */
      }
    };

    const finalize = async (meta) => {
      setMessages((m) => {
        const copy = m.slice();
        const last = copy[copy.length - 1];
        if (last && last.role === "assistant") {
          copy[copy.length - 1] = { ...last, ...meta, pending: false };
        }
        return copy;
      });
      logAnalytics(meta);
      if (meta.tier === "local") {
        try {
          await convApi.storeLocal({
            conversation_id: convId,
            user_prompt: text,
            assistant_text: meta._fullText || "",
            tokens: meta.tokens || 0,
            latency_ms: meta.latency_ms || 0,
            tps: meta.tps || 0,
            tier: "local",
            routing_reason: decision.reason,
          });
        } catch {
          /* ignore */
        }
      }
      setLastRunForCard({
        prompt: text,
        tier: meta.tier,
        tokens: meta.tokens,
        latency_ms: meta.latency_ms,
        tps: meta.tps,
        cost_saved: meta.cost_saved || 0,
        reason: decision.reason,
      });
      refreshConversations?.();
      setBusy(false);
    };

    const onError = (msg) => {
      setMessages((m) => {
        const copy = m.slice();
        const last = copy[copy.length - 1];
        if (last && last.role === "assistant") {
          copy[copy.length - 1] = {
            ...last,
            content: last.content || `[error] ${msg}`,
            pending: false,
            error: true,
          };
        }
        return copy;
      });
      setBusy(false);
    };

    const runCloud = async () => {
      let tokenCount = 0;
      await streamInference({
        prompt: text,
        conversationId: convId,
        onDelta: (c) => {
          tokenCount += Math.max(1, c.split(/\s+/).filter(Boolean).length);
          onDelta(c);
        },
        onDone: (meta) => {
          finalize({
            tier: "cloud",
            tokens: meta.tokens || tokenCount,
            latency_ms: meta.latency_ms || performance.now() - t0,
            tps: meta.tps || 0,
            cost_saved: 0,
          });
        },
        onError,
      });
    };

    if (decision.tier === "local") {
      if (llm.status !== "ready") {
        setLastReason((r) => r + " • Local not ready → escalating to Cloud");
        setActiveTier("cloud");
        setPulseKey((k) => k + 1);
        setMessages((m) => {
          const copy = m.slice();
          copy[copy.length - 1] = { ...copy[copy.length - 1], tier: "cloud" };
          return copy;
        });
        return runCloud();
      }
      let buf = "";
      llm.generate({
        prompt: text,
        system: "You are JHEN, a concise local assistant. Use Markdown formatting where helpful.",
        maxTokens: 256,
        onDelta: (c) => {
          buf += c;
          onDelta(c);
        },
        onDone: (meta) => {
          const tokens = meta.tokens || 0;
          finalize({
            tier: "local",
            tokens,
            latency_ms: meta.latency_ms,
            tps: meta.tps,
            cost_saved: costSavedFor(tokens, "local"),
            _fullText: buf || meta.text || "",
          });
        },
        onError,
      });
    } else {
      runCloud();
    }
  };

  const currentModel = LOCAL_MODELS.find((m) => m.key === modelKey) || LOCAL_MODELS[0];
  const canShare = !!activeConvId && (activeConvMeta?.message_count || 0) > 0;

  return (
    <div data-testid={WORKSPACE.root} className="flex-1 flex flex-col h-screen overflow-hidden">
      {/* Top status bar */}
      <div className="border-b border-white/10 px-6 py-3 flex items-center gap-3 sticky top-0 z-10 backdrop-blur-xl bg-black/60">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold tracking-tight" style={{ fontFamily: "Manrope, sans-serif" }}>
            Workspace
          </span>
          <span className="text-[10px] text-neutral-500 font-mono uppercase tracking-wider truncate max-w-[260px]">
            {activeConvMeta?.title || "New chat"}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button
            data-testid={SHARE.shareButton}
            disabled={!canShare}
            onClick={() => setShareOpen(true)}
            title={canShare ? "Share this conversation" : "Send at least one prompt to share"}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/5 border border-white/10 hover:bg-white/10 text-[11px] font-mono text-neutral-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Share size={12} weight="bold" /> Share
          </button>
          <button
            data-testid={REPORT.exportButton}
            disabled={!lastRunForCard}
            onClick={exportCard}
            title={lastRunForCard ? "Export routing card" : "Run a prompt first"}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/5 border border-white/10 hover:bg-white/10 text-[11px] font-mono text-neutral-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <DownloadSimple size={12} weight="bold" /> Card
          </button>
          <ModelPicker
            current={currentModel}
            open={pickerOpen}
            setOpen={setPickerOpen}
            onPick={(k) => {
              setModelKey(k);
              setPickerOpen(false);
            }}
            llmStatus={llm.status}
          />
          <ModelStatusBadge llm={llm} onLoad={handleLoadModel} />
        </div>
      </div>

      {/* Body grid */}
      <div className="flex-1 overflow-hidden grid grid-cols-1 xl:grid-cols-[1fr_440px] gap-0">
        {/* Chat column */}
        <div className="flex flex-col h-full overflow-hidden">
          <div ref={listRef} data-testid={WORKSPACE.messagesList} className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
            {messages.length === 0 && <EmptyState />}
            <AnimatePresence initial={false}>
              {messages.map((m, i) => (
                <motion.div
                  key={i}
                  data-testid={WORKSPACE.message}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                  className={m.role === "user" ? "flex justify-end" : "flex justify-start"}
                >
                  <div
                    className={`max-w-[85%] rounded-lg px-4 py-3 text-sm ${
                      m.role === "user"
                        ? "bg-emerald-500/10 border border-emerald-500/30 text-white"
                        : "bg-[#141414] border border-white/10 text-neutral-100"
                    }`}
                  >
                    {m.role === "assistant" && (
                      <div className="flex items-center gap-2 mb-2 text-[10px] font-mono uppercase tracking-wider text-neutral-400 flex-wrap">
                        <TierTag tier={m.tier} />
                        {m.pending && <CircleNotch className="animate-spin text-emerald-400" size={12} />}
                        {!m.pending && !m.error && (
                          <>
                            <span>· {Math.round(m.latency_ms || 0)} ms</span>
                            <span>· {(m.tps || 0).toFixed(1)} tps</span>
                            <span>· {m.tokens || 0} tok</span>
                            {m.tier === "local" && (
                              <span className="text-emerald-400">· saved ${(m.cost_saved || 0).toFixed(5)}</span>
                            )}
                          </>
                        )}
                        {m.error && <WarningOctagon size={12} className="text-red-400" />}
                      </div>
                    )}
                    {m.role === "assistant" ? (
                      <MessageContent>{m.content || (m.pending ? "…" : "")}</MessageContent>
                    ) : (
                      <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>
                    )}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {/* Composer */}
          <form onSubmit={handleSubmit} className="border-t border-white/10 p-4 bg-[#0A0A0A]">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              {ROUTING_OPTIONS.map((opt) => {
                const active = forceTier === opt.key;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    data-testid={opt.testid}
                    onClick={() => setForceTier(opt.key)}
                    className={`flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-md border transition-colors ${
                      active
                        ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                        : "bg-white/5 border-white/10 text-neutral-400 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    <Icon size={12} weight="bold" />
                    {opt.label}
                  </button>
                );
              })}
              <TemplatesDropdown
                open={templatesOpen}
                setOpen={setTemplatesOpen}
                onPick={applyTemplate}
                userTemplates={userTemplates}
                onManage={() => {
                  setTemplatesOpen(false);
                  setTemplateManagerOpen(true);
                }}
              />
              <span className="ml-auto text-[10px] text-neutral-500 font-mono">~{tokensInPrompt} tok</span>
            </div>
            <div className="flex items-end gap-2">
              <textarea
                ref={textareaRef}
                data-testid={WORKSPACE.promptInput}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit(e);
                  }
                }}
                placeholder="Ask anything — short prompts run locally, heavy tasks escalate to the cloud."
                rows={2}
                className="flex-1 resize-none px-4 py-3 rounded-md bg-[#0A0A0A] border border-white/10 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none text-sm text-white placeholder:text-neutral-500"
              />
              <button
                data-testid={WORKSPACE.submitButton}
                type="submit"
                disabled={busy || !prompt.trim()}
                className="h-[52px] px-4 rounded-md bg-emerald-500 text-black font-semibold text-sm hover:bg-emerald-400 transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                {busy ? <CircleNotch className="animate-spin" size={16} /> : <PaperPlaneTilt size={16} weight="bold" />}
                Send
              </button>
            </div>
          </form>
        </div>

        {/* Right: graph + decision panel */}
        <div className="border-l border-white/10 bg-[#0A0A0A] flex flex-col gap-4 p-4 overflow-y-auto">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Sparkle size={14} className="text-emerald-400" weight="fill" />
              <h3 className="text-sm font-bold tracking-tight" style={{ fontFamily: "Manrope, sans-serif" }}>
                Execution Node Graph
              </h3>
            </div>
            <NodeGraph activeTier={activeTier} pulseKey={pulseKey} localReady={llm.status === "ready"} />
          </div>

          <div className="rounded-lg border border-white/10 bg-[#141414] p-4">
            <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 mb-2">
              Routing decision
            </div>
            <div className="flex items-center gap-2 mb-2">
              <TierTag tier={activeTier || "—"} large />
              <span className="text-xs text-neutral-400" data-testid={WORKSPACE.routingBadge}>
                {activeTier ? `Routed to ${activeTier === "local" ? "Local Edge" : "Cloud Gateway"}` : "Awaiting prompt"}
              </span>
            </div>
            <p data-testid={WORKSPACE.reasonText} className="text-xs text-neutral-300 leading-relaxed">
              {lastReason || "Submit a prompt to see the routing reasoning."}
            </p>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#141414] p-4">
            <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 mb-2">
              Local Edge Engine
            </div>
            <DeviceInfo llm={llm} currentModel={currentModel} />
          </div>
        </div>
      </div>

      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        conversationId={activeConvId}
        conversationTitle={activeConvMeta?.title || "Conversation"}
      />

      <TemplateManager
        open={templateManagerOpen}
        onClose={() => setTemplateManagerOpen(false)}
        onChange={refreshTemplates}
        items={userTemplates}
      />

      {/* Off-screen, screenshot-friendly report card */}
      <div style={{ position: "fixed", left: -10000, top: 0, pointerEvents: "none" }}>
        <RoutingReportCard ref={reportCardRef} data={lastRunForCard} />
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center">
      <div className="h-12 w-12 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mb-4">
        <Sparkle size={20} weight="fill" className="text-emerald-400" />
      </div>
      <h3 className="text-xl font-bold tracking-tight" style={{ fontFamily: "Manrope, sans-serif" }}>
        Run small prompts on your device. Escalate big ones to Gemini.
      </h3>
      <p className="mt-2 text-sm text-neutral-400 max-w-md">
        Try &quot;Summarize this tweet&quot; (local) vs &quot;Architect a payment microservice&quot; (cloud).
      </p>
    </div>
  );
}

function TierTag({ tier, large = false }) {
  const isLocal = tier === "local";
  const isCloud = tier === "cloud";
  const cls = isLocal
    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
    : isCloud
    ? "bg-sky-500/10 border-sky-500/30 text-sky-300"
    : "bg-white/5 border-white/10 text-neutral-400";
  const Icon = isLocal ? Cpu : isCloud ? Cloud : GitBranch;
  return (
    <span className={`inline-flex items-center gap-1 ${large ? "px-2.5 py-1 text-xs" : "px-2 py-0.5 text-[10px]"} rounded-md border font-mono uppercase tracking-wider ${cls}`}>
      <Icon size={large ? 12 : 10} weight="bold" />
      {tier || "—"}
    </span>
  );
}

function TemplatesDropdown({ open, setOpen, onPick, userTemplates = [], onManage }) {
  return (
    <div className="relative">
      <button
        type="button"
        data-testid={TEMPLATES.trigger}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-md border border-white/10 bg-white/5 text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
      >
        <MagicWand size={12} weight="bold" /> Templates <CaretDown size={10} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.12 }}
            className="absolute left-0 bottom-full mb-1 w-[280px] rounded-md bg-[#141414] border border-white/10 shadow-xl z-30 overflow-hidden max-h-[360px] overflow-y-auto"
          >
            {userTemplates.length > 0 && (
              <>
                <div className="px-3 py-1.5 text-[10px] font-mono uppercase tracking-wider text-zinc-500 bg-black/30">
                  Your templates
                </div>
                {userTemplates.map((t) => (
                  <button
                    key={t.template_id}
                    type="button"
                    data-testid={`${TEMPLATES.item}-user-${t.template_id}`}
                    onClick={() => onPick(t)}
                    className="w-full px-3 py-2 text-left text-xs text-zinc-200 hover:bg-white/5 hover:text-white transition-colors flex items-center gap-2"
                  >
                    <MagicWand size={11} weight="duotone" className="text-emerald-400" />
                    <span className="truncate">{t.label}</span>
                  </button>
                ))}
                <div className="border-t border-white/10" />
              </>
            )}
            <div className="px-3 py-1.5 text-[10px] font-mono uppercase tracking-wider text-zinc-500 bg-black/30">
              Built-in
            </div>
            {PROMPT_TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`${TEMPLATES.item}-${t.id}`}
                onClick={() => onPick(t)}
                className="w-full px-3 py-2 text-left text-xs text-zinc-300 hover:bg-white/5 hover:text-white transition-colors flex items-center gap-2"
              >
                <MagicWand size={11} weight="duotone" className="text-emerald-400" />
                {t.label}
              </button>
            ))}
            <div className="border-t border-white/10" />
            <button
              type="button"
              data-testid={TEMPLATES.manageButton}
              onClick={onManage}
              className="w-full px-3 py-2 text-left text-[11px] text-emerald-300 hover:bg-emerald-500/10 transition-colors flex items-center gap-2 font-medium"
            >
              <Gear size={11} weight="bold" /> Manage my templates…
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ModelPicker({ current, open, setOpen, onPick, llmStatus }) {
  return (
    <div className="relative">
      <button
        data-testid={WORKSPACE.modelPickerButton}
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={llmStatus === "loading"}
        className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-white/5 border border-white/10 hover:bg-white/10 text-[11px] font-mono text-neutral-300 transition-colors disabled:opacity-50"
        title={llmStatus === "loading" ? "Cannot change while loading" : "Switch local model"}
      >
        <Cpu size={12} weight="duotone" className="text-emerald-400" />
        {current.label}
        <CaretDown size={10} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.12 }}
            className="absolute right-0 mt-1 w-[230px] rounded-md bg-[#141414] border border-white/10 shadow-xl z-20 overflow-hidden"
          >
            {LOCAL_MODELS.map((m) => (
              <button
                key={m.key}
                data-testid={`${WORKSPACE.modelPickerOption}-${m.key}`}
                onClick={() => onPick(m.key)}
                className={`w-full px-3 py-2 flex items-center justify-between text-left text-xs hover:bg-white/5 transition-colors ${
                  current.key === m.key ? "text-emerald-300" : "text-neutral-300"
                }`}
              >
                <div>
                  <div className="font-mono">{m.label}</div>
                  <div className="text-[10px] text-neutral-500">{m.sub}</div>
                </div>
                {current.key === m.key && <CheckCircle size={12} weight="fill" className="text-emerald-400" />}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ModelStatusBadge({ llm, onLoad }) {
  const { status, device, overallProgress } = llm;

  if (status === "ready") {
    return (
      <div
        data-testid={WORKSPACE.modelStatusBadge}
        className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] font-mono"
      >
        <CheckCircle size={12} weight="fill" />
        Local LLM ready
        <span data-testid={WORKSPACE.deviceBadge} className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 uppercase tracking-wider">
          {device}
        </span>
      </div>
    );
  }
  if (status === "loading") {
    return (
      <div
        data-testid={WORKSPACE.modelStatusBadge}
        className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-white/5 border border-white/10 text-neutral-300 text-[11px] font-mono"
      >
        <CircleNotch size={12} className="animate-spin text-emerald-400" />
        Loading edge model · <span data-testid={WORKSPACE.progressBar}>{overallProgress}%</span>
      </div>
    );
  }
  if (status === "error") {
    return (
      <div
        data-testid={WORKSPACE.modelStatusBadge}
        className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-red-500/10 border border-red-500/30 text-red-300 text-[11px] font-mono"
      >
        <WarningOctagon size={12} /> Edge model failed — using Cloud
      </div>
    );
  }
  return (
    <button
      data-testid={WORKSPACE.loadModelButton}
      onClick={onLoad}
      className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25 text-[11px] font-mono transition-colors"
    >
      <Cpu size={12} weight="bold" /> Boot Edge Model
    </button>
  );
}

function DeviceInfo({ llm, currentModel }) {
  const { status, device, overallProgress, error } = llm;
  return (
    <div className="space-y-2 text-xs">
      <Row label="Status" value={status} mono />
      <Row label="Device" value={device || "—"} mono accent={device === "webgpu"} />
      <Row label="Model" value={currentModel?.label || "—"} mono />
      {status === "loading" && (
        <div className="pt-1">
          <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${overallProgress}%` }} />
          </div>
          <div className="text-[10px] mt-1 text-neutral-500 font-mono">{overallProgress}% downloaded</div>
        </div>
      )}
      {error && <div className="text-[10px] text-red-400">{error}</div>}
      {!device && status === "idle" && (
        <p className="text-[11px] text-neutral-400">
          The edge engine will boot from CDN on first use ({currentModel.sub.split("·")[0].trim()}).
          Click <span className="text-emerald-400">Boot Edge Model</span> to start.
        </p>
      )}
    </div>
  );
}

function Row({ label, value, mono, accent }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-neutral-500">{label}</span>
      <span className={`${mono ? "font-mono" : ""} ${accent ? "text-emerald-400" : "text-neutral-200"}`}>{value}</span>
    </div>
  );
}
