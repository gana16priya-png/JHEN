# JHEN — Just-in-Time Hybrid Execution Network 🚀

Let’s face it: hitting cloud LLM APIs for every single trivial user prompt is an expensive, high-latency anti-pattern. 

JHEN is a local-first AI orchestration network engineered to fix this. It acts as an intelligent router right inside the browser, slicing up workloads and running low-to-medium complexity prompts entirely on the user's local hardware (via WebGPU) for **$0 in cloud costs**. When a prompt demands heavy logic, coding, or system architecture, JHEN seamlessly scalates the task to a cloud API (Gemini) through an asynchronous FastAPI proxy.

---

## 🌟 How It Works & Why It’s Built Differently

*   **Intelligent Routing Middleware:** Instead of building a generic API wrapper, I designed a client-side routing controller that evaluates user prompt complexity, token length, and structural keywords before touch a network boundary.
*   **Hardware-Accelerated Edge Inference:** By embedding `Transformers.js v3`, JHEN boots commodity LLMs (like Qwen1.5-0.5B-Chat) directly in the browser sandbox. If WebGPU isn't supported by the user's machine, it falls back smoothly to WebCPU.
*   **Zero-Loss Cloud Failover:** When the router spots complex architectural prompts (e.g., matching keywords like "debug", "architect", "optimize"), it automatically triggers a backend handshake, passing the local chat history straight to Gemini without the user noticing a hitch.
*   **X-Ray Observability UI:** Built with Framer Motion, the workspace features a live **Execution Node Graph** that traces the real-time path of a prompt, alongside a diagnostic HUD tracking fine-grained token-per-second (TPS), network latency (ms), and accumulated cloud cost savings ($).

---

## 🛠️ Tech Stack

### Frontend & Control Plane
*   **Core:** React (Clean, reactive state management)
*   **Styling:** Tailwind CSS (Deep dark mode, premium Linear/Stripe-inspired aesthetic)
*   **Interactions:** Framer Motion (Hardware-accelerated node graph particles and layout sweeps)
*   **Local AI Engine:** `@xenova/transformers` 

### Backend Proxy & Infrastructure
*   **Server Engine:** FastAPI (Python 3.11+, asynchronous routing loop)
*   **Database Integration:** MongoDB via Motor (Async state storage for historical chat telemetry)
*   **Cloud LLM Cluster:** Google Gemini API

---

## 📈 The Architectural Trade-Off

| Metric Dimension | Local Edge Tier (WebGPU) | Cloud Cluster Tier (Gemini) |
| :--- | :--- | :--- |
| **Infrastructure Billing Cost** | **$0.00 / Token** | standard API pricing |
| **Network Latency** | **~0ms (Completely offline execution)** | Dependent on client network conditions |
| **Ideal Workload Profile** | Text formatting, summaries, basic structural questions | Deep logical debugging, system design, multi-turn code generation |

---

## 📂 Project Blueprint

```text
JHEN-Project/
├── frontend/             # Client UI & Edge AI Sandboxing
│   ├── src/
│   │   ├── components/   # Interactive chat views, Node Graphs, Analytics metrics
│   │   ├── hooks/        # useLocalLLM.ts orchestration logic
│   │   └── workers/      # localWorker.js background execution threads (prevents UI lag)
│   └── package.json
└── backend/              # Async FastAPI Proxy Gateway
    ├── app/
    │   ├── database.py   # Asynchronous Motor-MongoDB connections
    │   ├── schemas.py    # Strict Pydantic ingestion payload specifications
    │   └── main.py       # Core fallback API endpoints & Gemini routing
    └── requirements.txt
