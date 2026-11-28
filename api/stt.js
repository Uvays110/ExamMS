// POST /api/stt — speech-to-text. Body: raw audio (audio/wav from the JARVIS
// client; webm/mp4/ogg/mp3 also accepted). Response: { text, language }.
import { HttpError, checkAccess, errorResponse, json, preflight, rateLimit, readBytes } from "../lib/http.js";
import { sttProvider, transcribe } from "../lib/speech.js";

const MAX_AUDIO_BYTES = 4_200_000; // ~2 minutes of 16 kHz PCM; Vercel caps bodies at 4.5 MB

export async function POST(request) {
  try {
    checkAccess(request);
    rateLimit(request, "stt", 40);
    const provider = sttProvider();
    if (provider === "browser") {
      throw new HttpError(501, "stt_unavailable", "Server speech recognition is not configured.");
    }
    const type = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!type.startsWith("audio/") && type !== "application/octet-stream") {
      throw new HttpError(415, "bad_audio", "Send the recording as an audio file.");
    }
    const bytes = await readBytes(request, MAX_AUDIO_BYTES);
    if (bytes.byteLength < 3200) return json(request, { text: "", language: null }); // < 0.1 s
    const result = await transcribe(provider, bytes, type, request.signal);
    return json(request, { text: result.text.trim(), language: result.language });
  } catch (err) {
    return errorResponse(request, err);
  }
}

export function OPTIONS(request) {
  return preflight(request);
}
