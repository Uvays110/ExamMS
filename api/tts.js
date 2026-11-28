// POST /api/tts — text-to-speech for one sentence of JARVIS's reply.
// Body: { text, previous?: string, slow?: boolean }. Response: audio/mpeg stream.
import { HttpError, checkAccess, corsHeaders, errorResponse, preflight, rateLimit, readJson } from "../lib/http.js";
import { synthesize } from "../lib/speech.js";

export async function POST(request) {
  try {
    checkAccess(request);
    rateLimit(request, "tts", 150);
    const body = await readJson(request, 8_000);
    const text = typeof body.text === "string" ? body.text.replace(/\s+/g, " ").trim().slice(0, 800) : "";
    if (!text) throw new HttpError(400, "bad_request", "Nothing to say.");
    const previousText = typeof body.previous === "string" ? body.previous.slice(-400) : "";
    const upstream = await synthesize(text, { slow: body.slow === true, previousText, signal: request.signal });
    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": upstream.headers.get("content-type") || "audio/mpeg",
        "Cache-Control": "no-store",
        ...corsHeaders(request),
      },
    });
  } catch (err) {
    return errorResponse(request, err);
  }
}

export function OPTIONS(request) {
  return preflight(request);
}
