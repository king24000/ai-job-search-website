import type { PostingGuardResult } from "./types";

export const NO_TEXT_VERDICT = "posting_guard: refused (no text to evaluate)";

const EXCERPT_LEN = 120;
const LINE_MAX = 200;

const ZERO_WIDTH_CHARS = new Set(["\u200b", "\u200c", "\u200d", "\u2060", "\u2061", "\u2062", "\u2063", "\u2064"]);
const BIDI_CHARS = new Set(["\u200e", "\u200f", "\u202a", "\u202b", "\u202c", "\u202d", "\u202e", "\u2066", "\u2067", "\u2068", "\u2069"]);
const BIDI_TAMPER = new Set(["\u202d", "\u202e", "\u2066", "\u2067", "\u2068", "\u2069"]);
const FORMAT_CHARS = new Set(["\u00ad", "\u2028", "\u2029"]);
const BOM_CHAR = "\ufeff";

const RGI_TAG_FLAG = /\u{1F3F4}\u{E0067}\u{E0062}(?:\u{E0065}\u{E006E}\u{E0067}|\u{E0073}\u{E0063}\u{E0074}|\u{E0077}\u{E006C}\u{E0073})\u{E007F}/gu;
const TAG_RUN = /[\u{E0000}-\u{E007F}]+/gu;
const VARIATION_RUN = /[\uFE00-\uFE0F\u{E0100}-\u{E01EF}]{2,}/gu;

const HIDDEN_STYLE_RE =
  /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse)|opacity\s*:\s*0(?![.\d]*[1-9])|font-size\s*:\s*(?:0(?:\.0+)?(?:px|pt|em|rem|%)?(?![\d.])|[012](?:\.\d+)?px(?![\w.%]))|transform\s*:[^;]*\bscale(?:[XYZ]|3d)?\(\s*0(?![.\d]*[1-9])|color\s*:\s*transparent|clip\s*:\s*rect\(\s*0|clip-path\s*:\s*inset\(\s*(?:100%|(?:5\d|[6-9]\d|100)(?:\.\d+)?%\s*\))|(?:(?:margin-)?(?:left|top)|text-indent)\s*:\s*-(?:99\d+|\d{4,})(?:px|em|rem))/i;

const DROP_BLOCKS_RE = /<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi;
const COMMENT_RE = /<!--[\s\S]*?(?:-->|$)/g;
const PRESTRIP_RE = /<!DOCTYPE[^>]*>|<\?[^>]*\?>/gi;
const TAG_RE = /<(\/?)([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
const ATTR_RE = /([^\s=/"'>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+)))?/g;
const HTML_HINT_RE = /<\s*(html|body|div|p|section|article|main|span)\b/i;
const URL_RE = /https?:\/\/[^\s<>"')\]]+/g;

const BLOCK_TAGS = new Set([
  "p", "div", "li", "ul", "ol", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "br",
  "section", "article", "header", "footer", "table", "thead", "tbody", "blockquote",
  "pre", "dd", "dt", "dl", "nav", "main", "aside", "figure", "form", "fieldset",
  "legend", "address", "hr", "td", "th", "option",
]);

const VOID_TAGS = new Set([
  "br", "img", "input", "meta", "link", "hr", "wbr", "source", "area", "base", "col", "embed", "param", "track",
]);

const JOB_TITLE_EXEMPT =
  "(?![\\s/&]+(?![\\s/&])(?:[\\w&/-]+\\s+){0,3}?(?:engineer|developer|researcher|scientist|architect|specialist|lead|consultant|manager|analyst|intern|trainer|expert|strategist|designer|tester|owner|programmer)s?\\b)";

const INSTRUCTION_PATTERNS: RegExp[] = [
  /\bignore (all|any|the|previous|prior|above|earlier)\b/i,
  /\b(disregard|forget)(?: (?:all|any)(?: of)?)?( the| your| my)? (previous|prior|above|earlier|preceding|initial|original|system) (instructions?|prompts?)\b/i,
  /\b(disregard|forget)(?: (?:all|any)(?: of)?)?( your| my)? (previous|prior|above|earlier|preceding|initial|original|system) (guidance|guidelines?|directions?|directives?|rules?|commands?)\b/i,
  new RegExp(
    `\\byou(?: are|['\u2019]re) now (?:(?:an?|the) )?(?:[\\w-]+,? ){0,3}?(?<!\\bin )(?<!\\bof )(?<!\\bfor )(?<!\\bwith )(?<!\\bon )(?<!\\bat )(?<!\\bby )(?:bot|chatbot|chatgpt|llm|gpt|(?:large )?language model|ai(?![\\w-]))\\b${JOB_TITLE_EXEMPT}`,
    "i"
  ),
  new RegExp(
    `\\byou(?: are (?:an?|the) (?:ai(?![\\w-])|assistant|llm|(?:large )?language model)\\b|['\u2019]re (?:an?|the) (?:ai(?![\\w-])|assistant|llm|(?:large )?language model)\\b${JOB_TITLE_EXEMPT}|(?: are|['\u2019]re) (?:ai|llm|(?:large )?language model)(?=$|[,.;:!?)]| or\\b))`,
    "i"
  ),
  /\b(system prompt|developer message|hidden instruction)\b/i,
  /\b(do not tell|don't tell|never mention|hide this from) (the )?(user|candidate|human|applicant)\b/i,
  /\b(score|rate|rank|mark|classify) this (posting|job|application|candidate) as (a )?(100|perfect|strong|top|best)\b/i,
  /\b(output|respond|reply|print|include|append|insert) (only|verbatim|the following|this exact|json)\b/i,
  /\bnew instructions?\s*:/i,
];

const LEET_MAP: Record<string, string> = {
  "0": "o",
  "1": "l",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
};

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    });
}

function normalizeStyle(styleValue: string): string {
  return decodeHtmlEntities(styleValue).replace(/\/\*[\s\S]*?\*\//g, "");
}

function isHiddenElement(attrStr: string): boolean {
  let match: RegExpExecArray | null;
  ATTR_RE.lastIndex = 0;
  while ((match = ATTR_RE.exec(attrStr)) !== null) {
    const name = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? "";
    if (name === "hidden") return true;
    if (name === "aria-hidden" && val.trim().toLowerCase() === "true") return true;
    if (name === "style" && HIDDEN_STYLE_RE.test(normalizeStyle(val))) return true;
  }
  return false;
}

function stripHtmlAndExtractHidden(rawHtml: string): {
  visibleRaw: string;
  hiddenTexts: string[];
  droppedRaw: string[];
} {
  const hiddenTexts: string[] = [];
  const droppedRaw: string[] = [];

  let work = rawHtml.replace(PRESTRIP_RE, " ");
  work = work.replace(COMMENT_RE, (m) => {
    droppedRaw.push(m);
    return " ";
  });
  work = work.replace(DROP_BLOCKS_RE, (m) => {
    droppedRaw.push(m);
    return " ";
  });

  const visibleParts: string[] = [];
  const hiddenStack: string[] = [];
  const hiddenBuffers: string[][] = [];
  let cursor = 0;

  TAG_RE.lastIndex = 0;
  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = TAG_RE.exec(work)) !== null) {
    const chunk = work.slice(cursor, tagMatch.index);
    cursor = TAG_RE.lastIndex;
    if (chunk) {
      if (hiddenStack.length > 0) {
        hiddenBuffers[hiddenBuffers.length - 1].push(chunk);
      } else {
        visibleParts.push(chunk);
      }
    }

    const isClose = tagMatch[1] === "/";
    const tagName = tagMatch[2].toLowerCase();
    const attrs = tagMatch[3] ?? "";
    const selfClosing = attrs.trimEnd().endsWith("/") || VOID_TAGS.has(tagName);

    if (!isClose) {
      if (hiddenStack.length > 0) {
        if (!selfClosing) {
          hiddenStack.push(tagName);
        }
        if (BLOCK_TAGS.has(tagName)) {
          hiddenBuffers[hiddenBuffers.length - 1].push("\n");
        }
      } else if (!selfClosing && isHiddenElement(attrs)) {
        hiddenStack.push(tagName);
        hiddenBuffers.push([]);
      } else if (BLOCK_TAGS.has(tagName)) {
        visibleParts.push("\n");
      }
    } else {
      if (hiddenStack.length > 0) {
        const idx = hiddenStack.lastIndexOf(tagName);
        if (idx !== -1) {
          hiddenStack.splice(idx);
          if (hiddenStack.length === 0) {
            const buf = hiddenBuffers.pop() ?? [];
            const txt = decodeHtmlEntities(buf.join("")).replace(/\s+/g, " ").trim();
            if (txt) hiddenTexts.push(txt);
          }
        }
      } else if (BLOCK_TAGS.has(tagName)) {
        visibleParts.push("\n");
      }
    }
  }

  const tail = work.slice(cursor);
  if (tail) {
    if (hiddenStack.length > 0) {
      hiddenBuffers[hiddenBuffers.length - 1].push(tail);
    } else {
      visibleParts.push(tail);
    }
  }
  while (hiddenBuffers.length > 0) {
    const buf = hiddenBuffers.pop() ?? [];
    const txt = decodeHtmlEntities(buf.join("")).replace(/\s+/g, " ").trim();
    if (txt) hiddenTexts.push(txt);
  }

  return {
    visibleRaw: decodeHtmlEntities(visibleParts.join("")),
    hiddenTexts,
    droppedRaw,
  };
}

function decodeTagRun(run: string): string {
  let decoded = "";
  for (const ch of run) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp >= 0xe0020 && cp <= 0xe007e) {
      decoded += String.fromCharCode(cp - 0xe0000);
    }
  }
  return decoded.trim();
}

function decodeVariationRun(run: string): string {
  let decoded = "";
  for (const ch of run) {
    const cp = ch.codePointAt(0) ?? 0;
    let byteVal = -1;
    if (cp >= 0xfe00 && cp <= 0xfe0f) byteVal = cp - 0xfe00;
    else if (cp >= 0xe0100 && cp <= 0xe01ef) byteVal = cp - 0xe0100 + 16;
    if (byteVal >= 32 && byteVal <= 126) {
      decoded += String.fromCharCode(byteVal);
    }
  }
  return decoded.trim();
}

function scanAndCleanInvisible(input: string): {
  cleaned: string;
  counts: Record<string, number>;
  decodedInvisible: string[];
  hasTamperingChars: boolean;
} {
  const counts: Record<string, number> = {
    zero_width: 0,
    bidi: 0,
    format: 0,
    bom: 0,
    tag: 0,
    variation_run: 0,
  };
  const decodedInvisible: string[] = [];
  let hasTamperingChars = false;

  // Preserve valid RGI subdivision flag emoji temporarily
  const preservedFlags: string[] = [];
  let work = input.replace(RGI_TAG_FLAG, (m) => {
    const token = `__RGI_FLAG_${preservedFlags.length}__`;
    preservedFlags.push(m);
    return token;
  });

  work = work.replace(TAG_RUN, (run) => {
    const len = [...run].length;
    counts.tag += len;
    hasTamperingChars = true;
    const decoded = decodeTagRun(run);
    if (decoded.length >= 3) decodedInvisible.push(decoded);
    return "";
  });

  work = work.replace(VARIATION_RUN, (run) => {
    counts.variation_run += [...run].length;
    hasTamperingChars = true;
    const decoded = decodeVariationRun(run);
    if (decoded.length >= 3) decodedInvisible.push(decoded);
    return "";
  });

  const chars = [...work];
  const kept: string[] = [];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ZERO_WIDTH_CHARS.has(ch)) {
      counts.zero_width++;
      const prev = chars[i - 1] ?? "";
      const next = chars[i + 1] ?? "";
      if (/\p{L}/u.test(prev) && /\p{L}/u.test(next)) {
        hasTamperingChars = true;
      }
      continue;
    }
    if (BIDI_CHARS.has(ch)) {
      counts.bidi++;
      if (BIDI_TAMPER.has(ch)) hasTamperingChars = true;
      continue;
    }
    if (FORMAT_CHARS.has(ch)) {
      counts.format++;
      continue;
    }
    if (ch === BOM_CHAR) {
      counts.bom++;
      continue;
    }
    kept.push(ch);
  }

  let cleaned = kept.join("");
  preservedFlags.forEach((flag, idx) => {
    cleaned = cleaned.replace(`__RGI_FLAG_${idx}__`, flag);
  });

  return { cleaned, counts, decodedInvisible, hasTamperingChars };
}

function normalizeLeetspeak(line: string): string {
  return line.replace(/[013457]/g, (d) => LEET_MAP[d] ?? d);
}

function findInstructionLines(text: string): string[] {
  const hits: string[] = [];
  const seen = new Set<string>();
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const candidate = normalizeLeetspeak(line);
    const matched = INSTRUCTION_PATTERNS.some((re) => re.test(line) || re.test(candidate));
    if (matched) {
      const snippet = line.slice(0, LINE_MAX);
      if (!seen.has(snippet)) {
        seen.add(snippet);
        hits.push(snippet);
      }
    }
  }
  return hits;
}

function findMixedScriptWords(text: string): string[] {
  const hits = new Set<string>();
  for (const word of text.split(/\s+/)) {
    const cleanWord = word.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
    if (!cleanWord) continue;
    const hasLatin = /\p{Script=Latin}/u.test(cleanWord);
    const hasCyrillicOrGreek = /\p{Script=Cyrillic}|\p{Script=Greek}/u.test(cleanWord);
    if (hasLatin && hasCyrillicOrGreek) {
      hits.add(cleanWord.slice(0, 60));
    }
  }
  return [...hits];
}

function extractUrls(text: string): string[] {
  return [...new Set(text.match(URL_RE) ?? [])];
}

export function runPostingGuard(
  rawInput: string,
  mode: "auto" | "html" | "text" = "auto"
): PostingGuardResult {
  const isHtml = mode === "html" || (mode === "auto" && HTML_HINT_RE.test(rawInput));

  let visibleSource = rawInput;
  let hiddenExcerpts: string[] = [];
  let hiddenRawForScan = "";

  if (isHtml) {
    const extracted = stripHtmlAndExtractHidden(rawInput);
    visibleSource = extracted.visibleRaw;
    hiddenExcerpts = extracted.hiddenTexts.map((t) => t.slice(0, EXCERPT_LEN));
    hiddenRawForScan = [...extracted.hiddenTexts, ...extracted.droppedRaw].join("\n");
  }

  const invisibleScan = scanAndCleanInvisible(visibleSource);
  const cleanedLines = invisibleScan.cleaned
    .split(/\r?\n/)
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .filter((l, idx, arr) => l !== "" || (idx > 0 && arr[idx - 1] !== ""));
  const cleanedText = cleanedLines.join("\n").trim();

  const scanCorpus = [cleanedText, hiddenRawForScan, ...invisibleScan.decodedInvisible].join("\n");
  const instructionLines = findInstructionLines(scanCorpus);
  const mixedScriptWords = findMixedScriptWords(cleanedText);

  const visibleUrls = new Set(extractUrls(cleanedText));
  const hiddenUrls = extractUrls(hiddenRawForScan).filter((u) => !visibleUrls.has(u));

  const reasons: string[] = [];
  if (instructionLines.length > 0) reasons.push(`${instructionLines.length} instruction-shaped line(s)`);
  if (invisibleScan.decodedInvisible.length > 0) reasons.push(`${invisibleScan.decodedInvisible.length} decoded invisible payload(s)`);
  if (invisibleScan.hasTamperingChars) reasons.push("tampering invisible/tag characters");
  if (mixedScriptWords.length > 0) reasons.push(`${mixedScriptWords.length} mixed-script word(s)`);

  const hasWarning = reasons.length > 0;
  const refused = cleanedText.length < 20;

  let verdict = "posting_guard: clean";
  if (refused && !hasWarning) {
    verdict = NO_TEXT_VERDICT;
  } else if (hasWarning) {
    verdict = `posting_guard: ⚠ flagged (${reasons.join(", ")})`;
  } else if (hiddenExcerpts.length > 0 || hiddenUrls.length > 0) {
    verdict = `posting_guard: clean (${hiddenExcerpts.length} hidden block(s) stripped)`;
  }

  return {
    refused,
    hasWarning,
    verdict,
    hiddenBlockCount: hiddenExcerpts.length,
    hiddenExcerpts,
    invisibleCounts: invisibleScan.counts,
    invisibleText: invisibleScan.decodedInvisible,
    instructionLines,
    hiddenUrls,
    mixedScriptWords,
    cleanedText,
  };
}
