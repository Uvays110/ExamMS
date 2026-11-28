// J.A.R.V.I.S. Speaking — local / self-hosted server.
//
//   npm start            → http://localhost:3000
//
// Serves the static site from ./public and runs the API handlers in ./api.
// The same api/*.js files deploy unchanged as Vercel Functions (Web-standard
// Request → Response handlers), so this file is only needed when you host the
// app yourself (local machine, Render, Railway, a VPS…).
import http from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadDotEnv } from "./lib/env.js";
import { securityHeaders } from "./lib/security.js";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
loadDotEnv(path.join(ROOT, ".env"));

const PUBLIC_DIR = path.join(ROOT, "public");
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";

const API_ROUTES = new Map([
  ["/api/chat", "api/chat.js"],
  ["/api/stt", "api/stt.js"],
  ["/api/tts", "api/tts.js"],
  ["/api/config", "api/config.js"],
]);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
};

const SECURITY = securityHeaders();
const handlerCache = new Map();

async function loadHandler(file) {
  if (!handlerCache.has(file)) {
    handlerCache.set(file, import(pathToFileURL(path.join(ROOT, file)).href));
  }
  return handlerCache.get(file);
}

function toWebRequest(req, signal) {
  const host = req.headers.host || `localhost:${PORT}`;
  const url = new URL(req.url, `http://${host}`);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value == null) continue;
    if (Array.isArray(value)) value.forEach((v) => headers.append(key, v));
    else headers.set(key, value);
  }
  // The socket address is the only client address we can trust by default.
  headers.set("x-jarvis-remote-addr", req.socket.remoteAddress || "unknown");
  const init = { method: req.method, headers, signal };
  if (req.method !== "GET" && req.method !== "HEAD") {
    init.body = Readable.toWeb(req);
    init.duplex = "half";
  }
  return new Request(url, init);
}

async function sendWebResponse(res, response) {
  res.statusCode = response.status;
  for (const [key, value] of Object.entries(SECURITY)) {
    if (!response.headers.has(key)) res.setHeader(key, value);
  }
  response.headers.forEach((value, key) => res.setHeader(key, value));
  if (!response.body) {
    res.end();
    return;
  }
  const stream = Readable.fromWeb(response.body);
  res.on("close", () => stream.destroy());
  stream.on("error", () => res.destroy());
  stream.pipe(res);
}

async function handleApi(req, res, file) {
  const controller = new AbortController();
  res.on("close", () => {
    if (!res.writableFinished) controller.abort();
  });
  try {
    const mod = await loadHandler(file);
    const method = req.method === "HEAD" ? "GET" : req.method;
    const handler = mod[method];
    if (typeof handler !== "function") {
      res.writeHead(405, { "Content-Type": "application/json", Allow: Object.keys(mod).join(", ") });
      res.end(JSON.stringify({ error: { code: "method_not_allowed", message: "Method not allowed" } }));
      return;
    }
    const response = await handler(toWebRequest(req, controller.signal));
    await sendWebResponse(res, response);
  } catch (err) {
    console.error(`[api] ${req.method} ${req.url} failed:`, err);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: { code: "server_error", message: "Internal server error" } }));
    } else {
      res.destroy();
    }
  }
}

async function handleStatic(req, res, pathname) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    res.end();
    return;
  }
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    decoded = "/";
  }
  let filePath = path.normalize(path.join(PUBLIC_DIR, decoded));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end();
    return;
  }
  try {
    let info = await stat(filePath);
    if (info.isDirectory()) {
      filePath = path.join(filePath, "index.html");
      info = await stat(filePath);
    }
    const ext = path.extname(filePath).toLowerCase();
    const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
    const immutable = decoded.startsWith("/vendor/") || decoded.startsWith("/assets/");
    const headers = {
      ...SECURITY,
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": immutable ? "public, max-age=604800" : "no-cache",
      ETag: etag,
    };
    if (req.headers["if-none-match"] === etag) {
      res.writeHead(304, headers);
      res.end();
      return;
    }
    res.writeHead(200, { ...headers, "Content-Length": info.size });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    createReadStream(filePath).pipe(res);
  } catch {
    res.writeHead(404, { ...SECURITY, "Content-Type": "text/html; charset=utf-8" });
    res.end('<!doctype html><meta charset="utf-8"><title>404</title><body style="background:#050B1E;color:#EAF6FF;font:16px system-ui;display:grid;place-items:center;height:100vh;margin:0"><p>404 · <a style="color:#00D9FF" href="/">J.A.R.V.I.S.</a></p>');
  }
}

const REDIRECTS = new Map([["/index.html.html", "/words.html"]]); // the word test's old address

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  if (REDIRECTS.has(pathname)) {
    res.writeHead(301, { Location: REDIRECTS.get(pathname) });
    res.end();
    return;
  }
  const apiFile = API_ROUTES.get(pathname.replace(/\/+$/, ""));
  if (apiFile) {
    handleApi(req, res, apiFile);
  } else if (pathname.startsWith("/api/")) {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { code: "not_found", message: "Unknown API route" } }));
  } else {
    handleStatic(req, res, pathname);
  }
});

server.listen(PORT, HOST, () => {
  const llm = process.env.ANTHROPIC_API_KEY ? "configured" : "MISSING ANTHROPIC_API_KEY";
  console.log(`\n  J.A.R.V.I.S. online → http://localhost:${PORT}`);
  console.log(`  Claude: ${llm}`);
  console.log(`  ElevenLabs: ${process.env.ELEVENLABS_API_KEY ? "configured" : "not set (browser voice fallback)"}\n`);
});
