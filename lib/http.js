// Shared helpers for the API handlers: JSON responses, errors, CORS,
// access code, per-visitor rate limiting and bounded body reading.
import { timingSafeEqual, createHash } from "node:crypto";

export class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

// ── CORS (only for origins you list in ALLOWED_ORIGINS) ─────────────────────
function allowedOrigins() {
  return String(process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

export function corsHeaders(request) {
  const origin = request.headers.get("origin");
  if (!origin) return {};
  const list = allowedOrigins();
  if (!list.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Jarvis-Access",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

export function preflight(request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

// ── Responses ───────────────────────────────────────────────────────────────
export function json(request, data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders(request),
      ...headers,
    },
  });
}

export function errorResponse(request, err) {
  if (err instanceof HttpError) {
    const headers = {};
    if (err.extra.retryAfter) headers["Retry-After"] = String(err.extra.retryAfter);
    return json(request, { error: { code: err.code, message: err.message } }, err.status, headers);
  }
  console.error("[api] unexpected error:", err);
  return json(request, { error: { code: "server_error", message: "Internal server error" } }, 500);
}

// ── Client identity ─────────────────────────────────────────────────────────
export function clientIp(request) {
  const h = request.headers;
  if (process.env.VERCEL) {
    return h.get("x-real-ip") || (h.get("x-forwarded-for") || "").split(",")[0].trim() || "vercel";
  }
  if (process.env.TRUST_PROXY === "1" || process.env.TRUST_PROXY === "true") {
    const fwd = (h.get("x-forwarded-for") || "").split(",")[0].trim();
    if (fwd) return fwd;
  }
  return h.get("x-jarvis-remote-addr") || "local";
}

// ── Optional access code (JARVIS_ACCESS_CODE) ───────────────────────────────
function digest(value) {
  return createHash("sha256").update(String(value)).digest();
}

export function accessRequired() {
  return Boolean(process.env.JARVIS_ACCESS_CODE);
}

export function checkAccess(request) {
  const code = process.env.JARVIS_ACCESS_CODE;
  if (!code) return;
  const given = request.headers.get("x-jarvis-access") || "";
  if (!given || !timingSafeEqual(digest(given), digest(code))) {
    throw new HttpError(401, "access_required", "An access code is required to use JARVIS on this server.");
  }
}

// ── Sliding-window rate limiter (per instance, in memory) ───────────────────
const buckets = new Map();
let lastSweep = Date.now();

export function rateLimit(request, name, fallbackPerMinute) {
  const limit = Number(process.env[`RATE_LIMIT_${name.toUpperCase()}`]) || fallbackPerMinute;
  const now = Date.now();
  const windowMs = 60_000;
  const key = `${name}:${clientIp(request)}`;
  const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    const retryAfter = Math.max(1, Math.ceil((windowMs - (now - hits[0])) / 1000));
    buckets.set(key, hits);
    throw new HttpError(429, "rate_limited", "Too many requests. Please wait a moment.", { retryAfter });
  }
  hits.push(now);
  buckets.set(key, hits);
  if (now - lastSweep > windowMs) {
    lastSweep = now;
    for (const [k, list] of buckets) {
      if (!list.length || now - list[list.length - 1] > windowMs) buckets.delete(k);
    }
  }
}

// ── Bounded body readers ────────────────────────────────────────────────────
export async function readBytes(request, maxBytes) {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > maxBytes) throw new HttpError(413, "too_large", "Request body is too large.");
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      reader.cancel().catch(() => {});
      throw new HttpError(413, "too_large", "Request body is too large.");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

export async function readJson(request, maxBytes = 256_000) {
  const bytes = await readBytes(request, maxBytes);
  try {
    return JSON.parse(new TextDecoder().decode(bytes) || "{}");
  } catch {
    throw new HttpError(400, "bad_json", "Request body must be valid JSON.");
  }
}

// Fetch with a hard timeout that also follows the caller's abort signal.
export async function fetchWithTimeout(url, init = {}, timeoutMs = 30_000, signal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("timeout")), timeoutMs);
  const onAbort = () => controller.abort(signal.reason);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener("abort", onAbort, { once: true });
  }
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (signal?.aborted) throw new HttpError(499, "client_closed", "Request cancelled.");
    if (controller.signal.aborted) throw new HttpError(504, "upstream_timeout", "The speech service took too long to respond.");
    throw new HttpError(502, "upstream_unreachable", "Could not reach the speech service.");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}
