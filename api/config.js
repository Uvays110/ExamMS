// GET /api/config — what this server can do (never exposes keys).
import { accessRequired, json, preflight } from "../lib/http.js";
import { sttProvider, ttsProvider } from "../lib/speech.js";

export function GET(request) {
  return json(request, {
    ok: true,
    llm: {
      configured: Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),
      model: process.env.ANTHROPIC_MODEL || "claude-opus-5-5",
    },
    stt: { provider: sttProvider() },
    tts: { provider: ttsProvider() },
    access: { required: accessRequired() },
  });
}

export function OPTIONS(request) {
  return preflight(request);
}
