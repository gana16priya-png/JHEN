import { useCallback, useEffect, useMemo, useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import Sidebar from "@/components/Sidebar";
import { conversations as convApi } from "@/lib/api";
import { APP } from "@/constants/testIds";

export default function AppLayout() {
  const [rawConversations, setRawConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const navigate = useNavigate();

  const refresh = useCallback(async () => {
    try {
      const rows = await convApi.list();
      setRawConversations(rows);
      return rows;
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    (async () => {
      const rows = await refresh();
      // Auto-select first NON-EMPTY conversation if any
      const nonEmpty = rows.find((r) => (r.message_count || 0) > 0);
      if (nonEmpty && !activeConvId) {
        setActiveConvId(nonEmpty.conversation_id);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // HOTFIX #2: Sidebar shows only conversations with messages.
  // The active conversation is always shown — even if empty —
  // so the user can see they're already in a fresh chat.
  const visibleConversations = useMemo(() => {
    return rawConversations.filter(
      (c) => (c.message_count || 0) > 0 || c.conversation_id === activeConvId
    );
  }, [rawConversations, activeConvId]);

  // "New chat" must not create an empty record. Simply clear the active conv;
  // ensureConversation() will lazily create one on the first prompt send.
  const handleNewConversation = useCallback(() => {
    setActiveConvId(null);
    navigate("/app");
  }, [navigate]);

  const ensureConversation = useCallback(async () => {
    if (activeConvId) return activeConvId;
    const c = await convApi.create();
    setActiveConvId(c.conversation_id);
    await refresh();
    return c.conversation_id;
  }, [activeConvId, refresh]);

  const handleSelect = (id) => {
    setActiveConvId(id);
    navigate("/app");
  };

  return (
    <div data-testid={APP.shell} className="min-h-screen flex bg-[#0A0A0A] text-white">
      <Sidebar
        conversations={visibleConversations}
        activeConvId={activeConvId}
        onSelectConv={handleSelect}
        onConvChange={refresh}
        onNewConversation={handleNewConversation}
      />
      <main className="flex-1 flex flex-col overflow-hidden">
        <Outlet
          context={{
            activeConvId,
            setActiveConvId,
            ensureConversation,
            refreshConversations: refresh,
            conversations: visibleConversations,
          }}
        />
      </main>
    </div>
  );
}
