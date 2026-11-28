// Pure text helpers for the streaming pipeline (no DOM, unit-testable).
//   TagStreamParser — splits Claude's streamed reply into spoken text and
//                     metadata tags (<fix>, <word>, <level>, <mode>)
//   SentenceChunker — groups spoken text into sentence-sized TTS chunks
//   cleanForSpeech  — strips markdown/symbols that a voice shouldn't read
//   isLikelyNoise   — filters common speech-recognition hallucinations

const TAGS = ["fix", "word", "level", "mode"];
const OPEN_RE = new RegExp(`^<(${TAGS.join("|")})\\b([^<>]*?)(/?)>`, "i");
const PARTIAL_RE = /^<\/?[a-z]*$/i;

function decodeEntities(s) {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function parseAttrs(src) {
  const attrs = {};
  const re = /([a-z_][\w-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|“([^”]*)”|([^\s"'>]+))/gi;
  let m;
  while ((m = re.exec(src))) attrs[m[1].toLowerCase()] = decodeEntities((m[2] ?? m[3] ?? m[4] ?? m[5] ?? "").trim());
  return attrs;
}

export class TagStreamParser {
  constructor({ onText, onTag }) {
    this.onText = onText;
    this.onTag = onTag;
    this.buf = "";
  }

  feed(chunk) {
    this.buf += chunk;
    this.drain(false);
  }

  end() {
    this.drain(true);
    if (this.buf) {
      this.onText(this.buf);
      this.buf = "";
    }
  }

  drain(final) {
    for (;;) {
      const lt = this.buf.indexOf("<");
      if (lt === -1) {
        if (this.buf) this.onText(this.buf);
        this.buf = "";
        return;
      }
      if (lt > 0) {
        this.onText(this.buf.slice(0, lt));
        this.buf = this.buf.slice(lt);
      }
      // buffer now starts with "<"
      const open = OPEN_RE.exec(this.buf);
      if (open) {
        const name = open[1].toLowerCase();
        const attrs = parseAttrs(open[2]);
        if (open[3] === "/") {
          this.onTag({ name, attrs, body: "" });
          this.buf = this.buf.slice(open[0].length);
          continue;
        }
        const closeRe = new RegExp(`</${name}\\s*>`, "i");
        const rest = this.buf.slice(open[0].length);
        const close = closeRe.exec(rest);
        if (!close) {
          if (final || this.buf.length > 4000) this.buf = ""; // malformed: drop silently
          return; // wait for the closing tag
        }
        this.onTag({ name, attrs, body: decodeEntities(rest.slice(0, close.index).trim()) });
        this.buf = rest.slice(close.index + close[0].length);
        continue;
      }
      if (!final && PARTIAL_RE.test(this.buf)) return; // e.g. "<fi" — wait for more
      if (!final && /^<(fix|word|level|mode)\b[^>]*$/i.test(this.buf) && this.buf.length < 1200) return;
      const anyTag = /^<\/?[a-z][^<>]{0,300}>/i.exec(this.buf);
      if (anyTag) {
        this.buf = this.buf.slice(anyTag[0].length); // unknown markup: never read it aloud
        continue;
      }
      if (!final && this.buf.length < 300 && !this.buf.includes(">") && /^<[a-z/]/i.test(this.buf)) return;
      this.onText("<");
      this.buf = this.buf.slice(1);
    }
  }
}

const ABBREV = /(?:\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e|approx|No)\.)$/i;

// Emits chunks at sentence boundaries. The first chunk is allowed to be short
// so speech starts quickly; later ones are merged to ~40+ chars for prosody.
export class SentenceChunker {
  constructor(onChunk, { firstMin = 6, nextMin = 40, maxLen = 240 } = {}) {
    this.onChunk = onChunk;
    this.buf = "";
    this.count = 0;
    this.firstMin = firstMin;
    this.nextMin = nextMin;
    this.maxLen = maxLen;
  }

  push(text) {
    this.buf += text;
    this.flush(false);
  }

  end() {
    this.flush(true);
  }

  emit(text) {
    const t = text.trim();
    if (t && /[\p{L}\p{N}]/u.test(t)) {
      this.count++;
      this.onChunk(t);
    }
  }

  flush(final) {
    for (;;) {
      const min = this.count === 0 ? this.firstMin : this.nextMin;
      const cut = this.findBoundary(min);
      if (cut === -1) break;
      this.emit(this.buf.slice(0, cut));
      this.buf = this.buf.slice(cut);
    }
    if (!final && this.buf.length > this.maxLen) {
      const window = this.buf.slice(0, this.maxLen);
      let cut = Math.max(window.lastIndexOf(", "), window.lastIndexOf("; "), window.lastIndexOf(": "), window.lastIndexOf(" — "));
      if (cut < this.maxLen * 0.4) cut = window.lastIndexOf(" ");
      if (cut > 0) {
        this.emit(this.buf.slice(0, cut + 1));
        this.buf = this.buf.slice(cut + 1);
      }
    }
    if (final) {
      this.emit(this.buf);
      this.buf = "";
    }
  }

  findBoundary(min) {
    const re = /([.!?…]+)(["'”’»)\]]*)(\s+|$)|\n+/g;
    let m;
    while ((m = re.exec(this.buf))) {
      const end = m.index + m[0].length;
      if (m[0].startsWith("\n")) {
        if (end >= 2) return end;
        continue;
      }
      if (m[3] === "" ) return -1; // boundary at the very end: wait to see what follows
      const before = this.buf.slice(0, m.index + m[1].length);
      if (m[1] === "." && (ABBREV.test(before) || /\b[A-Z]\.$/.test(before) || /\d\.$/.test(before) && /^\s*\d/.test(this.buf.slice(end)))) continue;
      if (before.trim().length < min) continue;
      return end;
    }
    return -1;
  }
}

export function cleanForSpeech(text) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[*_#`~|]+/g, "")
    .replace(/\[(.*?)\]\((.*?)\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s*\n+\s*/g, " ")
    .replace(/\s{2,}/g, " ");
}

// Phrases speech-to-text models are known to invent from silence or noise.
const ALWAYS_NOISE = [
  /thanks?( you)? (so much |very much )?for (watching|listening)/i,
  /субтитр|продолжение следует|редактор субтитров|спасибо за просмотр|подписывайтесь на канал/i,
  /^[\s.,!?…\-–—()[\]]*$/,
];
const SHORT_NOISE = [/^(you|uh+|um+|hmm+|mm+|ah+|oh+|eh+)[.!?…]*$/i];

export function isLikelyNoise(text, durationMs = 1000) {
  const t = String(text || "").trim();
  if (!t) return true;
  if (ALWAYS_NOISE.some((re) => re.test(t))) return true;
  return durationMs < 700 && SHORT_NOISE.some((re) => re.test(t));
}
