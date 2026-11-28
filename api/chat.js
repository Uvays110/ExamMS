// POST /api/chat — streams JARVIS's reply from Claude as Server-Sent Events.
//
// Request:  { messages: [{ role: "user"|"assistant", text } | { role: "settings", level, lang, time?, event? }] }
// Response: text/event-stream with events
//   meta  { model }                    once, when the reply starts
//   delta { text }                     reply text as it is generated
//   done  { stop_reason, model }       end of the reply
//   error { code, message }            if the stream fails midway
import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT, toApiMessages } from "../lib/jarvis-prompt.js";
import { HttpError, checkAccess, corsHeaders, errorResponse, preflight, rateLimit, readJson } from "../lib/http.js";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
const EFFORT = ["low", "medium", "high", "xhigh", "max"].includes(process.env.JARVIS_EFFORT) ? process.env.JARVIS_EFFORT : "low";
const MAX_TOKENS = Math.min(64_000, Math.max(1024, Number(process.env.JARVIS_MAX_TOKENS) || 4000));
const FAST = /^(1|true|yes)$/i.test(process.env.JARVIS_FAST || "");

// Mid-conversation system messages are supported on the current model families.
// Older models get the same settings as a reminder inside the student's turn.
const SYSTEM_MESSAGES_OK = /^claude-(opus-5|opus-4-8|fable-5|mythos-5|sonnet-5-5|haiku-5-5)/.test(MODEL);

let client;
function anthropic() {
  if (!client) client = new Anthropic({ timeout: 60_000, maxRetries: 2 });
  return client;
}

function foldSystemMessages(messages) {
  if (SYSTEM_MESSAGES_OK) return messages;
  const out = [];
  for (const m of messages) {
    if (m.role === "system") {
      const prev = out[out.length - 1];
      if (prev && prev.role === "user") prev.content = `${prev.content}\n\n<system-reminder>\n${m.content}\n</system-reminder>`;
      continue;
    }
    out.push({ ...m });
  }
  return out;
}

function mapError(err) {
  if (err instanceof HttpError) return err;
  if (err instanceof Anthropic.AuthenticationError) {
    return new HttpError(502, "llm_auth", "The AI service rejected the server's API key. Check ANTHROPIC_API_KEY.");
  }
  if (err instanceof Anthropic.PermissionDeniedError) {
    return new HttpError(502, "llm_permission", "This API key is not allowed to use the selected model.");
  }
  if (err instanceof Anthropic.NotFoundError) {
    return new HttpError(502, "llm_model", "The configured AI model was not found. Check ANTHROPIC_MODEL.");
  }
  if (err instanceof Anthropic.RateLimitError) {
    return new HttpError(429, "llm_rate_limited", "The AI is receiving too many requests. Please try again in a moment.");
  }
  if (err instanceof Anthropic.OverloadedError || err instanceof Anthropic.InternalServerError) {
    return new HttpError(503, "llm_unavailable", "The AI service is temporarily unavailable. Please try again.");
  }
  if (err instanceof Anthropic.BadRequestError) {
    console.error("[chat] bad request:", err.message);
    return new HttpError(502, "llm_bad_request", "The AI service could not process this conversation.");
  }
  if (err instanceof Anthropic.APIConnectionTimeoutError) {
    return new HttpError(504, "llm_timeout", "The AI took too long to respond.");
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return new HttpError(503, "llm_unreachable", "The server could not reach the AI service.");
  }
  if (err instanceof Anthropic.APIError) {
    console.error("[chat] API error:", err.status, err.message);
    return new HttpError(502, "llm_error", "The AI service returned an error.");
  }
  if (err instanceof Anthropic.AnthropicError) {
    // e.g. no credentials could be resolved at all
    console.error("[chat] client error:", err.message);
    return new HttpError(503, "llm_not_configured", "The AI is not configured on the server yet (ANTHROPIC_API_KEY).");
  }
  return err;
}

function sseStream(stream, iterator, first) {
  const encoder = new TextEncoder();
  let pendingFirst = first;
  let heartbeat;
  let finished = false;
  const frame = (event, data) => encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

  return new ReadableStream({
    start(controller) {
      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": keep-alive\n\n"));
        } catch {
          clearInterval(heartbeat);
        }
      }, 15_000);
    },
    async pull(controller) {
      if (finished) return;
      try {
        for (;;) {
          const step = pendingFirst ?? (await iterator.next());
          pendingFirst = null;
          if (step.done) {
            const final = await stream.finalMessage();
            const u = final.usage || {};
            console.log(
              `[chat] ${final.model} stop=${final.stop_reason} in=${u.input_tokens} cache_read=${u.cache_read_input_tokens} cache_write=${u.cache_creation_input_tokens} out=${u.output_tokens}`,
            );
            controller.enqueue(frame("done", { stop_reason: final.stop_reason, model: final.model }));
            break;
          }
          const ev = step.value;
          if (ev.type === "message_start") {
            controller.enqueue(frame("meta", { model: ev.message.model }));
            return;
          }
          if (ev.type === "content_block_delta" && ev.delta.type === "text_delta" && ev.delta.text) {
            controller.enqueue(frame("delta", { text: ev.delta.text }));
            return;
          }
          // thinking blocks, fallback markers and other events are not sent
        }
      } catch (err) {
        if (!(err instanceof Anthropic.APIUserAbortError)) {
          const mapped = mapError(err);
          if (!(mapped instanceof HttpError)) console.error("[chat] stream failed:", err);
          const payload = mapped instanceof HttpError ? { code: mapped.code, message: mapped.message } : { code: "llm_error", message: "The reply was interrupted." };
          try {
            controller.enqueue(frame("error", payload));
          } catch {
            /* client already gone */
          }
        }
      }
      finished = true;
      clearInterval(heartbeat);
      try {
        controller.close();
      } catch {
        /* already closed */
      }
    },
    cancel() {
      finished = true;
      clearInterval(heartbeat);
      stream.abort();
    },
  });
}

export async function POST(request) {
  try {
    checkAccess(request);
    rateLimit(request, "chat", 30);
    const body = await readJson(request, 400_000);
    const messages = foldSystemMessages(toApiMessages(body.messages));

    const params = {
      model: MODEL,
      max_tokens: MAX_TOKENS,
      // Server-side refusal fallback: a policy decline is re-run on Anthropic's
      // recommended fallback model inside the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: EFFORT },
      // Frozen system prompt gets its own breakpoint; automatic caching covers the growing conversation.
      cache_control: { type: "ephemeral" },
      system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      messages,
    };
    if (FAST) params.speed = "fast";

    const stream = anthropic().beta.messages.stream(params, { signal: request.signal });
    const iterator = stream[Symbol.asyncIterator]();
    // Wait for the first event so request-level failures still return a proper HTTP status.
    const first = await iterator.next();

    return new Response(sseStream(stream, iterator, first), {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
        ...corsHeaders(request),
      },
    });
  } catch (err) {
    if (err instanceof Anthropic.APIUserAbortError) return new Response(null, { status: 499 });
    return errorResponse(request, mapError(err));
  }
}

export function OPTIONS(request) {
  return preflight(request);
}
