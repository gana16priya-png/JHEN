/**
 * JHEN Local Worker
 * Loads Transformers.js v3 from CDN to run a quantized LLM in-browser via WebGPU/WASM.
 * Posts progress + token deltas back to the main thread. No bundling needed.
 */

/* eslint-disable no-restricted-globals */

let generator = null;
let currentModel = null;
let device = "wasm"; // updated after first init

const MODELS = {
  qwen: "Xenova/Qwen1.5-0.5B-Chat",
  phi3: "Xenova/Phi-3-mini-4k-instruct_fp16",
};

async function ensurePipeline(modelKey = "qwen", postProgress) {
  if (generator && currentModel === modelKey) return generator;

  // Dynamic import of Transformers.js v3 ESM build from jsDelivr
  const { pipeline, env } = await import(
    "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2"
  );
  env.allowLocalModels = false;
  env.useBrowserCache = true;

  // Try WebGPU; fall back to wasm
  let chosen = "wasm";
  try {
    if (typeof navigator !== "undefined" && navigator.gpu) {
      chosen = "webgpu";
    }
  } catch (_) {
    chosen = "wasm";
  }

  const modelId = MODELS[modelKey] || MODELS.qwen;

  try {
    generator = await pipeline("text-generation", modelId, {
      device: chosen,
      dtype: chosen === "webgpu" ? "q4" : "q4",
      progress_callback: (info) => {
        if (info && info.status && postProgress) {
          postProgress({
            type: "progress",
            status: info.status,
            file: info.file || "",
            progress: info.progress || 0,
            loaded: info.loaded || 0,
            total: info.total || 0,
          });
        }
      },
    });
    device = chosen;
  } catch (err) {
    // Fallback to wasm if webgpu fails
    if (chosen === "webgpu") {
      generator = await pipeline("text-generation", modelId, {
        device: "wasm",
        dtype: "q4",
        progress_callback: (info) => {
          if (info && info.status && postProgress) {
            postProgress({
              type: "progress",
              status: info.status,
              file: info.file || "",
              progress: info.progress || 0,
            });
          }
        },
      });
      device = "wasm";
    } else {
      throw err;
    }
  }

  currentModel = modelKey;
  return generator;
}

self.addEventListener("message", async (e) => {
  const { id, action, payload } = e.data || {};
  const reply = (msg) => self.postMessage({ id, ...msg });

  try {
    if (action === "init") {
      await ensurePipeline(payload?.modelKey || "qwen", (p) => reply(p));
      reply({ type: "ready", device });
      return;
    }

    if (action === "generate") {
      const pipe = await ensurePipeline(payload?.modelKey || "qwen", (p) => reply(p));
      const t0 = performance.now();
      const messages = [
        { role: "system", content: payload?.system || "You are JHEN, a concise local assistant." },
        { role: "user", content: payload?.prompt || "" },
      ];

      // Streaming via TextStreamer if available
      const { TextStreamer } = await import(
        "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2"
      );

      let tokenCount = 0;
      const streamer = new TextStreamer(pipe.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (text) => {
          tokenCount += 1;
          reply({ type: "delta", content: text });
        },
      });

      const output = await pipe(messages, {
        max_new_tokens: payload?.maxTokens || 256,
        do_sample: true,
        temperature: 0.7,
        top_p: 0.9,
        streamer,
      });

      const t1 = performance.now();
      const latency_ms = t1 - t0;
      const tps = tokenCount > 0 ? tokenCount / (latency_ms / 1000) : 0;
      const last = output?.[0]?.generated_text;
      const finalText = Array.isArray(last)
        ? last[last.length - 1]?.content || ""
        : typeof last === "string"
        ? last
        : "";

      reply({
        type: "done",
        device,
        tokens: tokenCount,
        latency_ms,
        tps,
        text: finalText,
      });
      return;
    }
  } catch (err) {
    reply({ type: "error", message: String(err && err.message ? err.message : err) });
  }
});
