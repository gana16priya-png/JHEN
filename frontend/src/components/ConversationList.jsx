import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { conversations as convApi } from "@/lib/api";
import { CONV } from "@/constants/testIds";
import { Plus, PencilSimple, Trash, ChatCircleDots, Check, X } from "@phosphor-icons/react";

export default function ConversationList({ items, activeId, onSelect, onChange, onNew }) {
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState("");

  const handleNew = () => {
    // HOTFIX #2: don't create a DB record on click — Workspace's first send creates one lazily.
    onNew?.();
  };

  const handleDelete = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm("Delete this conversation?")) return;
    await convApi.remove(id);
    await onChange?.();
    if (id === activeId) onSelect?.(null);
  };

  const startRename = (c, e) => {
    e.stopPropagation();
    setEditingId(c.conversation_id);
    setDraft(c.title || "");
  };

  const saveRename = async (id, e) => {
    e?.stopPropagation();
    if (draft.trim()) {
      await convApi.rename(id, draft.trim());
      await onChange?.();
    }
    setEditingId(null);
  };

  return (
    <div className="flex-1 overflow-y-auto px-2 pb-2">
      <button
        data-testid={CONV.newButton}
        onClick={handleNew}
        className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20 transition-colors mb-3"
      >
        <Plus size={14} weight="bold" />
        New chat
      </button>

      <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 px-2 mb-1">
        Conversations
      </div>

      <div data-testid={CONV.list} className="space-y-0.5">
        {items.length === 0 && (
          <div className="text-xs text-neutral-500 px-3 py-2">No chats yet.</div>
        )}
        <AnimatePresence initial={false}>
          {items.map((c) => {
            const active = c.conversation_id === activeId;
            const isEditing = editingId === c.conversation_id;
            return (
              <motion.div
                key={c.conversation_id}
                layout
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.15 }}
                data-testid={CONV.item}
                onClick={() => !isEditing && onSelect?.(c.conversation_id)}
                className={`group flex items-center gap-2 px-2.5 py-2 rounded-md cursor-pointer transition-colors ${
                  active ? "bg-white/10 text-white" : "text-neutral-400 hover:bg-white/5 hover:text-white"
                }`}
              >
                <ChatCircleDots size={14} weight={active ? "fill" : "regular"} className={active ? "text-emerald-400" : ""} />
                {isEditing ? (
                  <>
                    <input
                      data-testid={CONV.renameInput}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveRename(c.conversation_id, e);
                        if (e.key === "Escape") setEditingId(null);
                      }}
                      autoFocus
                      className="flex-1 min-w-0 bg-transparent text-xs text-white outline-none"
                    />
                    <button
                      data-testid={CONV.renameSave}
                      onClick={(e) => saveRename(c.conversation_id, e)}
                      className="text-emerald-400 hover:text-emerald-300"
                    >
                      <Check size={12} weight="bold" />
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); setEditingId(null); }} className="text-neutral-400 hover:text-white">
                      <X size={12} weight="bold" />
                    </button>
                  </>
                ) : (
                  <>
                    <span className="flex-1 min-w-0 truncate text-xs">{c.title || "New chat"}</span>
                    <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity">
                      <button
                        data-testid={CONV.renameButton}
                        onClick={(e) => startRename(c, e)}
                        className="p-1 rounded text-neutral-400 hover:text-white hover:bg-white/10"
                        title="Rename"
                      >
                        <PencilSimple size={11} />
                      </button>
                      <button
                        data-testid={CONV.deleteButton}
                        onClick={(e) => handleDelete(c.conversation_id, e)}
                        className="p-1 rounded text-neutral-400 hover:text-red-400 hover:bg-white/10"
                        title="Delete"
                      >
                        <Trash size={11} />
                      </button>
                    </div>
                  </>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
