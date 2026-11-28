// Speech providers: ears (speech-to-text) and voice (text-to-speech).
//
//   STT: ElevenLabs Scribe (default when ELEVENLABS_API_KEY is set)
//        or OpenAI gpt-transcribe (when only OPENAI_API_KEY is set)
//   TTS: ElevenLabs (premium voice)
//   Neither key → the browser's built-in speech engines are used instead.
import { HttpError, fetchWithTimeout } from "./http.js";

const ELEVEN_BASE = (process.env.ELEVENLABS_BASE_URL || "https://api.elevenlabs.io").replace(/\/+$/, "");
const OPENAI_BASE = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");

export const DEFAULT_VOICE_ID = "onwK4e9ZLuTAKqWW03F9"; // "Daniel" — calm British narrator

function pick(forcedVar, order) {
  const forced = String(process.env[forcedVar] || "auto").trim().toLowerCase();
  const has = { elevenlabs: Boolean(process.env.ELEVENLABS_API_KEY), openai: Boolean(process.env.OPENAI_API_KEY) };
  if (forced === "browser") return "browser";
  if (forced in has) return has[forced] ? forced : "browser";
  return order.find((p) => has[p]) || "browser";
}

export const sttProvider = () => pick("STT_PROVIDER", ["elevenlabs", "openai"]);
export const ttsProvider = () => pick("TTS_PROVIDER", ["elevenlabs"]);

async function upstreamError(res, kind) {
  let detail = "";
  try {
    detail = (await res.text()).slice(0, 400);
  } catch {
    /* ignore */
  }
  console.error(`[${kind}] upstream ${res.status}: ${detail}`);
  const label = kind === "stt" ? "speech recognition" : "voice";
  if (res.status === 401 || res.status === 403) {
    if (/quota|credit|limit/i.test(detail)) {
      return new HttpError(402, `${kind}_quota`, `The ${label} service has run out of credits.`);
    }
    return new HttpError(502, `${kind}_auth`, `The ${label} service rejected the server's API key.`);
  }
  if (res.status === 402) return new HttpError(402, `${kind}_quota`, `The ${label} service has run out of credits.`);
  if (res.status === 429) return new HttpError(429, `${kind}_rate_limited`, `The ${label} service is busy. Please try again.`);
  if (res.status === 400 || res.status === 422) {
    return new HttpError(502, `${kind}_bad_request`, `The ${label} service could not process this audio.`);
  }
  return new HttpError(503, `${kind}_unavailable`, `The ${label} service is temporarily unavailable.`);
}

// Our browser client uploads 16 kHz mono 16-bit WAV. ElevenLabs accepts the raw
// PCM directly (lower latency), so detect that exact shape.
function parsePcm16kWav(bytes) {
  if (bytes.byteLength < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;
  let offset = 12;
  let fmtOk = false;
  while (offset + 8 <= bytes.byteLength) {
    const id = tag(offset);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (id === "fmt ") {
      const format = view.getUint16(body, true);
      const channels = view.getUint16(body + 2, true);
      const rate = view.getUint32(body + 4, true);
      const bits = view.getUint16(body + 14, true);
      fmtOk = format === 1 && channels === 1 && rate === 16000 && bits === 16;
    } else if (id === "data") {
      if (!fmtOk) return null;
      return bytes.subarray(body, Math.min(bytes.byteLength, body + size));
    }
    offset = body + size + (size % 2);
  }
  return null;
}

function extensionFor(type) {
  if (type.includes("wav")) return "wav";
  if (type.includes("webm")) return "webm";
  if (type.includes("mp4") || type.includes("m4a") || type.includes("aac")) return "m4a";
  if (type.includes("ogg")) return "ogg";
  if (type.includes("mpeg") || type.includes("mp3")) return "mp3";
  return "wav";
}

export async function transcribe(provider, bytes, contentType, signal) {
  const type = contentType || "audio/wav";
  if (provider === "elevenlabs") {
    const form = new FormData();
    form.append("model_id", process.env.ELEVENLABS_STT_MODEL || "scribe_v2");
    const pcm = parsePcm16kWav(bytes);
    if (pcm) {
      form.append("file_format", "pcm_s16le_16");
      form.append("file", new Blob([pcm], { type: "application/octet-stream" }), "speech.pcm");
    } else {
      form.append("file", new Blob([bytes], { type }), `speech.${extensionFor(type)}`);
    }
    form.append("tag_audio_events", "false");
    form.append("timestamps_granularity", "none");
    const res = await fetchWithTimeout(
      `${ELEVEN_BASE}/v1/speech-to-text`,
      { method: "POST", headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY }, body: form },
      30_000,
      signal,
    );
    if (!res.ok) throw await upstreamError(res, "stt");
    const data = await res.json();
    return { text: String(data.text || ""), language: data.language_code || null };
  }

  if (provider === "openai") {
    const model = process.env.OPENAI_STT_MODEL || "gpt-transcribe";
    const form = new FormData();
    form.append("model", model);
    form.append("file", new Blob([bytes], { type }), `speech.${extensionFor(type)}`);
    form.append("response_format", "json");
    if (model.startsWith("gpt-transcribe")) {
      form.append("languages[]", "en");
      form.append("languages[]", "ru");
      form.append("keywords[]", "JARVIS");
    } else {
      form.append("prompt", "An English speaking lesson with an AI tutor called JARVIS.");
    }
    const res = await fetchWithTimeout(
      `${OPENAI_BASE}/audio/transcriptions`,
      { method: "POST", headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: form },
      30_000,
      signal,
    );
    if (!res.ok) throw await upstreamError(res, "stt");
    const data = await res.json();
    const language = Array.isArray(data.languages) && data.languages[0] ? data.languages[0].code : null;
    return { text: String(data.text || ""), language: language || null };
  }

  throw new HttpError(501, "stt_unavailable", "Server speech recognition is not configured.");
}

export async function synthesize(text, { slow = false, previousText = "", signal } = {}) {
  if (ttsProvider() !== "elevenlabs") {
    throw new HttpError(501, "tts_unavailable", "Server voice is not configured.");
  }
  const voice = process.env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID;
  const format = process.env.ELEVENLABS_OUTPUT_FORMAT || "mp3_44100_128";
  const url = `${ELEVEN_BASE}/v1/text-to-speech/${encodeURIComponent(voice)}/stream?output_format=${encodeURIComponent(format)}`;
  const body = {
    text,
    model_id: process.env.ELEVENLABS_TTS_MODEL || "eleven_flash_v2_5",
    voice_settings: {
      stability: 0.55,
      similarity_boost: 0.8,
      style: 0,
      use_speaker_boost: true,
      speed: slow ? 0.85 : 1.0,
    },
  };
  if (previousText) body.previous_text = previousText.slice(-400);
  const res = await fetchWithTimeout(
    url,
    {
      method: "POST",
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify(body),
    },
    30_000,
    signal,
  );
  if (!res.ok) throw await upstreamError(res, "tts");
  return res;
}
