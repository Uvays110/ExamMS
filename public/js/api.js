// Browser client for the JARVIS server API. API keys never reach the browser:
// every call goes to this site's own /api/* endpoints.
import { store } from "./store.js";

const BASE = (document.querySelector('meta[name="jarvis-api"]')?.content || "").trim().replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(code, message = "", status = 0) {
    super(message || code);
    this.code = code;
    this.status = status;
  }
}

function headers(extra = {}) {
  const h = { ...extra };
  const code = store.get("accessCode");
  if (code) h["X-Jarvis-Access"] = code;
  return h;
}

async function errorFrom(res) {
  let code = `http_${res.status}`;
  let message = res.statusText || "";
  try {
    const data = await res.json();
    if (data?.error?.code) code = data.error.code;
    if (data?.error?.message) message = data.error.message;
  } catch {
    if (res.status === 404) code = "no_api";
  }
  return new ApiError(code, message, res.status);
}

async function request(path, init, signal) {
  try {
    return await fetch(BASE + path, { ...init, signal, cache: "no-store" });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ApiError(navigator.onLine === false ? "offline" : "network", err?.message);
  }
}

export async function getConfig(signal) {
  const res = await request("/api/config", { headers: headers() }, signal);
  if (!res.ok) throw await errorFrom(res);
  const type = res.headers.get("content-type") || "";
  if (!type.includes("json")) throw new ApiError("no_api", "The API answered with a non-JSON page.", res.status);
  return res.json();
}

export async function transcribe(blob, signal) {
  const res = await request("/api/stt", { method: "POST", headers: headers({ "Content-Type": blob.type || "audio/wav" }), body: blob }, signal);
  if (!res.ok) throw await errorFrom(res);
  return res.json();
}

export async function synthesize(text, previous, { slow = false, signal } = {}) {
  const res = await request(
    "/api/tts",
    { method: "POST", headers: headers({ "Content-Type": "application/json" }), body: JSON.stringify({ text, previous, slow }) },
    signal,
  );
  if (!res.ok) throw await errorFrom(res);
  return res.arrayBuffer();
}

// Streams JARVIS's reply. Calls onDelta(text) as it arrives.
export async function chat(messages, { signal, onDelta, onMeta, firstByteTimeoutMs = 45_000 } = {}) {
  const controller = new AbortController();
  const relay = () => controller.abort(signal.reason);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener("abort", relay, { once: true });
  }
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, firstByteTimeoutMs);

  try {
    let res;
    try {
      res = await request(
        "/api/chat",
        { method: "POST", headers: headers({ "Content-Type": "application/json" }), body: JSON.stringify({ messages }) },
        controller.signal,
      );
    } catch (err) {
      if (timedOut) throw new ApiError("llm_timeout", "The AI took too long to respond.");
      throw err;
    }
    clearTimeout(timer);
    if (!res.ok) throw await errorFrom(res);
    if (!res.body) throw new ApiError("stream_unsupported");

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      let chunk;
      try {
        chunk = await reader.read();
      } catch (err) {
        if (signal?.aborted) throw err;
        throw new ApiError("stream_interrupted", "The connection dropped while JARVIS was answering.");
      }
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });
      let sep;
      while ((sep = buffer.indexOf("\n\n")) !== -1) {
        const block = buffer.slice(0, sep);
        buffer = buffer.slice(sep + 2);
        let event = "message";
        let data = "";
        for (const line of block.split("\n")) {
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) data += line.slice(5).trim();
        }
        if (!data) continue;
        let payload;
        try {
          payload = JSON.parse(data);
        } catch {
          continue;
        }
        if (event === "delta" && payload.text) onDelta?.(payload.text);
        else if (event === "meta") onMeta?.(payload);
        else if (event === "error") throw new ApiError(payload.code || "llm_error", payload.message || "");
        else if (event === "done") return { stopReason: payload.stop_reason, model: payload.model };
      }
    }
    throw new ApiError("stream_interrupted", "The reply ended unexpectedly.");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", relay);
  }
}
