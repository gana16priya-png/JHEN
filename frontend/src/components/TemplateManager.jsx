import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { templates as tplApi } from "@/lib/api";
import { TEMPLATES } from "@/constants/testIds";
import { X, Plus, PencilSimple, Trash, Check, MagicWand } from "@phosphor-icons/react";
import { toast } from "sonner";

export default function TemplateManager({ open, onClose, onChange, items }) {
  const [editing, setEditing] = useState(null); // {template_id?, label, prompt} | null
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) setEditing(null);
  }, [open]);

  const startCreate = () => setEditing({ label: "", prompt: "" });
  const startEdit = (t) => setEditing({ template_id: t.template_id, label: t.label, prompt: t.prompt });

  const save = async () => {
    if (!editing?.label?.trim() || !editing?.prompt?.trim()) {
      toast.error("Label and prompt required");
      return;
    }
    setBusy(true);
    try {
      if (editing.template_id) {
        await tplApi.update(editing.template_id, editing.label, editing.prompt);
      } else {
        await tplApi.create(editing.label, editing.prompt);
      }
      setEditing(null);
      await onChange?.();
      toast.success("Template saved");
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Save failed");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id) => {
    if (!window.confirm("Delete this template?")) return;
    await tplApi.remove(id);
    await onChange?.();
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
            data-testid={TEMPLATES.manager}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-lg bg-[#141414] border border-white/10 p-6 max-h-[80vh] flex flex-col"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="h-9 w-9 rounded-md bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
                <MagicWand size={18} weight="duotone" className="text-emerald-400" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold tracking-tight" style={{ fontFamily: "Manrope, sans-serif" }}>
                  Your prompt templates
                </h3>
                <p className="text-[11px] text-zinc-400">Saved reusable prompts that show up in the composer dropdown.</p>
              </div>
              <button onClick={onClose} className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/10">
                <X size={16} weight="bold" />
              </button>
            </div>

            {!editing && (
              <>
                <button
                  data-testid={TEMPLATES.newButton}
                  onClick={startCreate}
                  className="w-full flex items-center justify-center gap-2 mb-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 px-3 py-2 rounded-md hover:bg-emerald-500/20 text-sm transition-colors"
                >
                  <Plus size={14} weight="bold" /> New template
                </button>

                <div data-testid={TEMPLATES.list} className="flex-1 overflow-y-auto -mx-2 px-2 space-y-1">
                  {(items || []).length === 0 && (
                    <div className="text-center text-xs text-zinc-500 py-6">No custom templates yet.</div>
                  )}
                  {(items || []).map((t) => (
                    <div
                      key={t.template_id}
                      data-testid={TEMPLATES.userItem}
                      className="group flex items-start gap-2 p-2 rounded-md hover:bg-white/5 transition-colors"
                    >
                      <MagicWand size={12} weight="duotone" className="text-emerald-400 mt-1" />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs text-zinc-200 font-medium truncate">{t.label}</div>
                        <div className="text-[10px] text-zinc-500 font-mono truncate">
                          {t.prompt.slice(0, 80)}{t.prompt.length > 80 ? "…" : ""}
                        </div>
                      </div>
                      <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity">
                        <button
                          data-testid={TEMPLATES.editButton}
                          onClick={() => startEdit(t)}
                          className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/10"
                        >
                          <PencilSimple size={11} />
                        </button>
                        <button
                          data-testid={TEMPLATES.deleteButton}
                          onClick={() => remove(t.template_id)}
                          className="p-1 rounded text-zinc-400 hover:text-red-400 hover:bg-white/10"
                        >
                          <Trash size={11} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {editing && (
              <div className="flex-1 overflow-y-auto space-y-3">
                <div>
                  <label className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider">Label</label>
                  <input
                    data-testid={TEMPLATES.labelInput}
                    value={editing.label}
                    onChange={(e) => setEditing({ ...editing, label: e.target.value })}
                    placeholder="e.g. Refactor TypeScript"
                    className="mt-1 w-full px-3 py-2 rounded-md bg-[#0A0A0A] border border-white/10 focus:border-emerald-500 outline-none text-sm text-white placeholder:text-zinc-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider">Prompt body</label>
                  <textarea
                    data-testid={TEMPLATES.promptInput}
                    value={editing.prompt}
                    onChange={(e) => setEditing({ ...editing, prompt: e.target.value })}
                    rows={6}
                    placeholder="Refactor the following TypeScript code for readability:&#10;&#10;```ts&#10;&#10;```"
                    className="mt-1 w-full px-3 py-2 rounded-md bg-[#0A0A0A] border border-white/10 focus:border-emerald-500 outline-none text-sm text-zinc-200 font-mono leading-relaxed placeholder:text-zinc-500"
                  />
                </div>
                <div className="flex items-center gap-2 pt-2">
                  <button
                    onClick={() => setEditing(null)}
                    className="px-3 py-2 rounded-md bg-white/5 border border-white/10 text-zinc-300 hover:bg-white/10 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    data-testid={TEMPLATES.saveButton}
                    disabled={busy}
                    onClick={save}
                    className="ml-auto flex items-center gap-2 px-4 py-2 rounded-md bg-emerald-500 text-black font-semibold text-xs hover:bg-emerald-400 transition-colors disabled:opacity-50"
                  >
                    <Check size={12} weight="bold" /> Save template
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
