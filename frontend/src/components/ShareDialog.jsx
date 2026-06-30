import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { conversations as convApi } from "@/lib/api";
import { SHARE } from "@/constants/testIds";
import { Copy, Globe, LinkSimple, X, CheckCircle } from "@phosphor-icons/react";
import { toast } from "sonner";

export default function ShareDialog({ open, onClose, conversationId, conversationTitle }) {
  const [busy, setBusy] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [isPublic, setIsPublic] = useState(false);

  useEffect(() => {
    if (!open) {
      setShareUrl("");
      setIsPublic(false);
    }
  }, [open]);

  const enableShare = async () => {
    if (!conversationId) return;
    setBusy(true);
    try {
      const r = await convApi.share(conversationId, true);
      const url = `${window.location.origin}/share/${r.share_token}`;
      setShareUrl(url);
      setIsPublic(true);
    } catch (e) {
      toast.error("Failed to create share link");
    } finally {
      setBusy(false);
    }
  };

  const disableShare = async () => {
    if (!conversationId) return;
    setBusy(true);
    try {
      await convApi.share(conversationId, false);
      setShareUrl("");
      setIsPublic(false);
      toast.success("Sharing disabled");
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("Link copied to clipboard");
      return;
    } catch {
      /* fall through to legacy fallback */
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = shareUrl;
      ta.style.position = "fixed";
      ta.style.left = "-10000px";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      toast.success("Link copied to clipboard");
    } catch {
      toast.error("Could not copy");
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            data-testid={SHARE.dialog}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-lg bg-[#141414] border border-white/10 p-6"
          >
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-md bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
                <Globe size={18} weight="duotone" className="text-emerald-400" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-base font-bold tracking-tight" style={{ fontFamily: "Manrope, sans-serif" }}>
                  Share conversation
                </h3>
                <p className="mt-1 text-xs text-neutral-400 truncate">{conversationTitle}</p>
              </div>
              <button
                onClick={onClose}
                className="p-1 rounded text-neutral-400 hover:text-white hover:bg-white/10"
              >
                <X size={16} weight="bold" />
              </button>
            </div>

            {!isPublic && (
              <div className="mt-5">
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Generate a read-only public link. Anyone with the URL will be able to see this
                  conversation&apos;s transcript (read only). You can disable sharing at any time.
                </p>
                <button
                  data-testid={SHARE.enableButton}
                  disabled={busy}
                  onClick={enableShare}
                  className="mt-4 w-full flex items-center justify-center gap-2 bg-emerald-500 text-black px-4 py-2.5 rounded-md hover:bg-emerald-400 transition-colors text-sm font-semibold disabled:opacity-50"
                >
                  <LinkSimple size={14} weight="bold" />
                  {busy ? "Working…" : "Create public link"}
                </button>
              </div>
            )}

            {isPublic && (
              <div className="mt-5">
                <div className="flex items-center gap-2 text-[11px] font-mono text-emerald-400 mb-2">
                  <CheckCircle size={12} weight="fill" /> Public link active
                </div>
                <div className="flex items-stretch gap-2">
                  <input
                    readOnly
                    value={shareUrl}
                    data-testid={SHARE.urlInput}
                    onFocus={(e) => e.target.select()}
                    className="flex-1 px-3 py-2 rounded-md bg-[#0A0A0A] border border-white/10 text-xs text-white font-mono outline-none"
                  />
                  <button
                    data-testid={SHARE.copyButton}
                    onClick={copyLink}
                    className="px-3 rounded-md bg-emerald-500 text-black hover:bg-emerald-400 text-xs font-semibold flex items-center gap-1"
                  >
                    <Copy size={12} weight="bold" /> Copy
                  </button>
                </div>
                <button
                  data-testid={SHARE.disableButton}
                  disabled={busy}
                  onClick={disableShare}
                  className="mt-3 w-full text-[11px] text-neutral-400 hover:text-red-400 transition-colors"
                >
                  Stop sharing
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
