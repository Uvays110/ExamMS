// Configuration check for the site owner.
//   npm run check            → what is configured (no network calls)
//   npm run check -- --live  → also verifies each key with free API calls
//                              (Claude token counting, ElevenLabs voice + balance, OpenAI model lookup)
import Anthropic from "@anthropic-ai/sdk";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadDotEnv } from "../lib/env.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
loadDotEnv(path.join(root, ".env"));
const { SYSTEM_PROMPT } = await import("../lib/jarvis-prompt.js");
const { DEFAULT_VOICE_ID, sttProvider, ttsProvider } = await import("../lib/speech.js");

const live = process.argv.includes("--live");
const green = (s) => `\x1b[32m${s}\x1b[0m`;
const yellow = (s) => `\x1b[33m${s}\x1b[0m`;
const red = (s) => `\x1b[31m${s}\x1b[0m`;
const model = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
let problems = 0;

console.log("\nJ.A.R.V.I.S. configuration\n");
const [major, minor] = process.versions.node.split(".").map(Number);
const nodeOk = major > 20 || (major === 20 && minor >= 12);
console.log(`  Node.js        ${nodeOk ? green(process.versions.node) : red(`${process.versions.node} (need 20.12+)`)}`);
if (!nodeOk) problems++;

const hasClaude = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
console.log(`  Brain (Claude) ${hasClaude ? green(model) : red("ANTHROPIC_API_KEY is missing — JARVIS cannot answer")}`);
if (!hasClaude) problems++;
const stt = sttProvider();
const tts = ttsProvider();
console.log(`  Ears (STT)     ${stt === "browser" ? yellow("browser speech recognition (set ELEVENLABS_API_KEY for best results)") : green(stt)}`);
console.log(`  Voice (TTS)    ${tts === "browser" ? yellow("device voice (set ELEVENLABS_API_KEY for the premium voice)") : green(`${tts} · voice ${process.env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID}`)}`);
console.log(`  Access code    ${process.env.JARVIS_ACCESS_CODE ? green("required") : yellow("off — anyone with the link can use your API keys")}`);

if (live) {
  console.log("\nLive checks\n");
  if (hasClaude) {
    try {
      const client = new Anthropic();
      const count = await client.messages.countTokens({
        model,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: "Hello, JARVIS." }],
      });
      console.log(`  Claude         ${green("OK")} — key accepted, ${model} available (system prompt ≈ ${count.input_tokens} tokens)`);
    } catch (err) {
      problems++;
      if (err instanceof Anthropic.AuthenticationError) console.log(`  Claude         ${red("key rejected")} — check ANTHROPIC_API_KEY`);
      else if (err instanceof Anthropic.NotFoundError) console.log(`  Claude         ${red(`model ${model} not found`)} — check ANTHROPIC_MODEL`);
      else if (err instanceof Anthropic.PermissionDeniedError) console.log(`  Claude         ${red("this key cannot use the model")}`);
      else if (err instanceof Anthropic.APIConnectionError) console.log(`  Claude         ${red("cannot reach the API")} — check the network`);
      else console.log(`  Claude         ${red("error")} — ${err.message}`);
    }
  }
  if (process.env.ELEVENLABS_API_KEY) {
    const base = (process.env.ELEVENLABS_BASE_URL || "https://api.elevenlabs.io").replace(/\/+$/, "");
    const headers = { "xi-api-key": process.env.ELEVENLABS_API_KEY };
    try {
      const voiceId = process.env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID;
      const v = await fetch(`${base}/v1/voices/${encodeURIComponent(voiceId)}`, { headers });
      if (!v.ok) throw new Error(`voice lookup failed (${v.status})`);
      const voice = await v.json();
      const s = await fetch(`${base}/v1/user/subscription`, { headers });
      let balance = "";
      if (s.ok) {
        const sub = await s.json();
        if (typeof sub.character_limit === "number") balance = `, ${sub.character_limit - sub.character_count} of ${sub.character_limit} credits left`;
      }
      console.log(`  ElevenLabs     ${green("OK")} — voice “${voice.name || voiceId}”${balance}`);
    } catch (err) {
      problems++;
      console.log(`  ElevenLabs     ${red("error")} — ${err.message}`);
    }
  }
  if (process.env.OPENAI_API_KEY && stt === "openai") {
    const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
    const sttModel = process.env.OPENAI_STT_MODEL || "gpt-transcribe";
    try {
      const r = await fetch(`${base}/models/${encodeURIComponent(sttModel)}`, { headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` } });
      if (!r.ok) throw new Error(`model lookup failed (${r.status})`);
      console.log(`  OpenAI STT     ${green("OK")} — ${sttModel} available`);
    } catch (err) {
      problems++;
      console.log(`  OpenAI STT     ${red("error")} — ${err.message}`);
    }
  }
}

console.log(problems ? red(`\n${problems} problem(s) found.\n`) : green("\nAll good.\n"));
process.exitCode = problems ? 1 : 0;
