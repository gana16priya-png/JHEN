# JHEN — Just-in-Time Hybrid Execution Network

## Problem Statement
Build JHEN, a local-first AI orchestration engine that intelligently routes LLM tasks between a user's local browser (WebGPU via Transformers.js) and cloud Gemini (via FastAPI backend). Maximize privacy, minimize latency, slash cloud cost to $0 for low-complexity tasks.

## Architecture
- **Frontend**: React (CRA) + Tailwind + Framer Motion + Recharts + Phosphor Icons.
- **Local Engine**: Web Worker (`/public/localWorker.js`) loads `@huggingface/transformers@3.0.2` from CDN. Default model: `Xenova/Qwen1.5-0.5B-Chat`. WebGPU → WASM fallback.
- **Backend**: FastAPI + Motor (async Mongo). Gemini streaming via `emergentintegrations` library using `EMERGENT_LLM_KEY`. JWT email/password auth + Emergent Google OAuth (session-cookie + DB-backed sessions).
- **Router (`/src/lib/jhenRouter.js`)**: token-count rule (>1000 → cloud), regex complexity keywords, fallback if local not ready.

## User Personas
1. **Solo developer** — wants fast/free local prompts for trivia, escalates only for heavy code/architecture tasks.
2. **Privacy-conscious researcher** — wants prompts to stay on-device when possible.
3. **Cost-sensitive team lead** — tracks cost savings and routing distribution on the dashboard.

## Core Requirements
- Auth: JWT email/pwd + Emergent Google OAuth
- Chat workspace with streaming tokens
- Animated Execution Node Graph (Input → Local/Cloud)
- Live routing reason text & metrics per response (TPS, latency, tokens, $ saved)
- Analytics dashboard (avg TPS, latency, cost saved, total requests, history table)
- WebGPU/WASM device badge + model load progress

## Implemented (2026-02-26)
- ✅ FastAPI gateway with `/api/auth/{register,login,session,me,logout}`, `/api/route/inference` (SSE), `/api/analytics/{log,summary,history}`
- ✅ JWT + Emergent Google session-cookie dual auth
- ✅ Gemini Flash streaming via emergentintegrations
- ✅ Workspace UI with chat, routing badges, force-tier toggles
- ✅ Framer Motion node graph with particle tracing and active path highlight
- ✅ Web worker for browser inference (lazy boot, progress events)
- ✅ Analytics dashboard with bento metrics + bar/pie charts + history
- ✅ Login page (split-screen with abstract green tech background)
- ✅ Design tokens: Manrope display / DM Sans body / JetBrains Mono numerics
- ✅ Sonner toaster + Phosphor icons

## Implemented (2026-02-27) — Phase 2
- ✅ Multi-turn conversations: `conversations` + `messages` MongoDB collections, CRUD endpoints, auto-titling from first prompt
- ✅ Sidebar conversation list with new/rename/delete UI
- ✅ Workspace loads & persists messages per conversation, multi-turn history forwarded to Gemini via stable session_id
- ✅ Fine-grained streaming: each Gemini `TextDelta` re-chunked word-by-word with 12ms throttle → ~80 tps visual stream
- ✅ In-app model picker: Qwen1.5-0.5B-Chat ↔ Phi-3-mini-4k
- ✅ Public landing page at `/` with hero, pillars, CTA — unauth users see Landing, auth users redirect to /app
- ✅ Nested routes via `AppLayout` outlet (Workspace + Analytics share sidebar/conv-state)

## Implemented (2026-02-28) — Phase 3 (hotfixes + viral features)
- ✅ HOTFIX 1: Markdown rendering of LLM replies via `react-markdown` + `remark-gfm` (headings, bold, lists, code, tables, links)
- ✅ HOTFIX 2: Sidebar filter — empty/default 'New chat' rows hidden; "New chat" button only clears active state; convo row appears after first prompt is sent
- ✅ HOTFIX 3: `@tailwindcss/typography` `prose prose-invert prose-sm` wrapper on assistant messages — clean margins & line-heights
- ✅ Shareable public conversation links: `POST /api/conversations/{id}/share`, `GET /api/share/{token}`, public read-only SharePage at `/share/:token`
- ✅ Prompt template library: 8 static templates (Summarize, Explain like I'm 5, Translate, Fix grammar, Code review, Architect, Unit tests, Regex)
- ✅ Routing Report Card export: off-screen rendered card → PNG via `html-to-image` (download with timestamped filename)
- ✅ Clipboard `execCommand('copy')` fallback for restricted contexts

## Prioritized Backlog
- P2: Streaming via EventSource for browsers behind strict proxies
- P3: User-defined custom prompt templates (Mongo `prompt_templates`)
- P3: Markdown rendering on the public SharePage (already wired) — add code-syntax highlight
