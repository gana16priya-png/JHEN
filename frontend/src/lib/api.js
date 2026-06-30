import axios from "axios";
import { fetchEventSource } from "@microsoft/fetch-event-source";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

export const api = axios.create({
  baseURL: API,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const t = localStorage.getItem("jhen_token");
  if (t && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${t}`;
  }
  return config;
});

export async function streamInference({
  prompt,
  conversationId,
  model = "gemini-3-flash-preview",
  onDelta,
  onDone,
  onError,
}) {
  const token = localStorage.getItem("jhen_token");
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  // Uses @microsoft/fetch-event-source — EventSource semantics over POST,
  // with auto-reconnect disabled and SSE parsing handled by the library.
  // Plays nicely with strict reverse proxies that buffer plain fetch responses.
  const controller = new AbortController();
  try {
    await fetchEventSource(`${API}/route/inference`, {
      method: "POST",
      headers,
      credentials: "include",
      body: JSON.stringify({ prompt, conversation_id: conversationId, model }),
      signal: controller.signal,
      openWhenHidden: true,
      onopen: async (resp) => {
        if (resp.status !== 200) {
          onError?.(`HTTP ${resp.status}`);
          controller.abort();
        }
      },
      onmessage: (msg) => {
        if (!msg.data) return;
        try {
          const evt = JSON.parse(msg.data);
          if (evt.type === "delta") onDelta?.(evt.content);
          else if (evt.type === "done") {
            onDone?.(evt);
            controller.abort();
          } else if (evt.type === "error") {
            onError?.(evt.message);
            controller.abort();
          }
        } catch {
          /* ignore parse */
        }
      },
      onerror: (err) => {
        onError?.(err?.message || "stream error");
        throw err; // stop the library's auto-retry
      },
    });
  } catch {
    /* swallow — already reported via onError */
  }
}

export const conversations = {
  list: () => api.get("/conversations").then((r) => r.data),
  create: (title) => api.post("/conversations", { title }).then((r) => r.data),
  rename: (id, title) => api.patch(`/conversations/${id}`, { title }).then((r) => r.data),
  remove: (id) => api.delete(`/conversations/${id}`).then((r) => r.data),
  messages: (id) => api.get(`/conversations/${id}/messages`).then((r) => r.data),
  storeLocal: (payload) =>
    api.post("/conversations/local-message", payload).then((r) => r.data),
  share: (id, pub) => api.post(`/conversations/${id}/share`, { public: pub }).then((r) => r.data),
};

export const shares = {
  get: (token) => api.get(`/share/${token}`).then((r) => r.data),
};

export const templates = {
  list: () => api.get("/prompt-templates").then((r) => r.data),
  create: (label, prompt) =>
    api.post("/prompt-templates", { label, prompt }).then((r) => r.data),
  update: (id, label, prompt) =>
    api.patch(`/prompt-templates/${id}`, { label, prompt }).then((r) => r.data),
  remove: (id) => api.delete(`/prompt-templates/${id}`).then((r) => r.data),
};
