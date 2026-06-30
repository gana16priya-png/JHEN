import { useEffect, useRef, useState, useCallback } from "react";

/**
 * useLocalLLM
 * Lazily boots the browser web-worker that runs Transformers.js v3 on WebGPU
 * (fallback: WASM). Exposes a streaming `generate(prompt, onDelta)` function,
 * a download progress map, and the chosen device.
 */
export function useLocalLLM({ modelKey = "qwen", autoload = false } = {}) {
  const workerRef = useRef(null);
  const idRef = useRef(0);
  const handlersRef = useRef(new Map());

  const [status, setStatus] = useState("idle"); // idle | loading | ready | error
  const [device, setDevice] = useState(null);   // "webgpu" | "wasm" | null
  const [progressMap, setProgressMap] = useState({}); // {file: pct}
  const [overallProgress, setOverallProgress] = useState(0);
  const [error, setError] = useState(null);

  const ensureWorker = useCallback(() => {
    if (workerRef.current) return workerRef.current;
    const worker = new Worker("/localWorker.js");
    worker.onmessage = (e) => {
      const { id, type } = e.data || {};
      if (type === "progress") {
        const file = e.data.file || "model";
        const pct = e.data.progress ?? 0;
        setProgressMap((prev) => {
          const next = { ...prev, [file]: pct };
          const vals = Object.values(next);
          const overall = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
          setOverallProgress(overall);
          return next;
        });
        if (status !== "loading") setStatus("loading");
      } else if (type === "ready") {
        setStatus("ready");
        setDevice(e.data.device);
        const h = handlersRef.current.get(id);
        if (h?.onReady) h.onReady(e.data);
      } else if (type === "delta") {
        const h = handlersRef.current.get(id);
        if (h?.onDelta) h.onDelta(e.data.content);
      } else if (type === "done") {
        const h = handlersRef.current.get(id);
        if (h?.onDone) h.onDone(e.data);
        handlersRef.current.delete(id);
      } else if (type === "error") {
        setError(e.data.message);
        setStatus((s) => (s === "loading" ? "error" : s));
        const h = handlersRef.current.get(id);
        if (h?.onError) h.onError(e.data.message);
        handlersRef.current.delete(id);
      }
    };
    workerRef.current = worker;
    return worker;
  }, [status]);

  const init = useCallback(() => {
    const w = ensureWorker();
    const id = ++idRef.current;
    setStatus("loading");
    return new Promise((resolve, reject) => {
      handlersRef.current.set(id, {
        onReady: (d) => resolve(d),
        onError: (m) => reject(new Error(m)),
      });
      w.postMessage({ id, action: "init", payload: { modelKey } });
    });
  }, [ensureWorker, modelKey]);

  const generate = useCallback(
    ({ prompt, system, maxTokens = 256, onDelta, onDone, onError }) => {
      const w = ensureWorker();
      const id = ++idRef.current;
      handlersRef.current.set(id, { onDelta, onDone, onError });
      w.postMessage({
        id,
        action: "generate",
        payload: { prompt, system, maxTokens, modelKey },
      });
      return id;
    },
    [ensureWorker, modelKey]
  );

  useEffect(() => {
    if (autoload) {
      init().catch((e) => setError(e.message));
    }
    return () => {
      // keep worker alive across mounts — uncomment to terminate
      // workerRef.current?.terminate();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoload]);

  return {
    status,
    device,
    progressMap,
    overallProgress: Math.round(overallProgress),
    error,
    init,
    generate,
  };
}
