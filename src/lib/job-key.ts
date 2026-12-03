import crypto from "node:crypto";

const COMPANY_MAX = 40;
const TITLE_MAX = 60;
const HASH_LEN = 6;

const NON_SLUG = /[^a-z0-9]+/g;
const JOB_ID_RE = /(\d{6,})/;

const LATIN_FOLD: Record<string, string> = {
  "ø": "o", "Ø": "O",
  "æ": "ae", "Æ": "AE",
  "œ": "oe", "Œ": "OE",
  "ß": "ss", "ẞ": "SS",
  "þ": "th", "Þ": "TH",
  "ð": "d", "Ð": "D",
  "đ": "d", "Đ": "D",
  "ł": "l", "Ł": "L",
  "ı": "i",
  "ħ": "h", "Ħ": "H",
  "ĸ": "k",
  "ŋ": "ng", "Ŋ": "NG",
  "ŧ": "t", "Ŧ": "T",
};

function foldLatin(text: string): string {
  let out = "";
  for (const ch of text) {
    out += LATIN_FOLD[ch] ?? ch;
  }
  return out;
}

export function slugify(text: string): string {
  if (!text) return "";
  const decomposed = text.normalize("NFKD");
  const folded = foldLatin(decomposed);
  const asciiOnly = folded
    .replace(/[^\x00-\x7F]/g, "")
    .replace(/\+/g, "plus")
    .replace(/#/g, "sharp");
  return asciiOnly.toLowerCase().replace(NON_SLUG, "-").replace(/^-+|-+$/g, "");
}

function lostLetters(text: string): boolean {
  if (!text) return false;
  const decomposed = foldLatin(text.normalize("NFKD"));
  for (const ch of decomposed) {
    if (ch.charCodeAt(0) > 127 && /\p{L}/u.test(ch)) {
      return true;
    }
  }
  return false;
}

function shortHash(text: string): string {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex").slice(0, HASH_LEN);
}

function extractJobId(url: string): string | null {
  if (!url) return null;
  const match = JOB_ID_RE.exec(url);
  return match ? match[1] : null;
}

function clamp(slug: string, maxLen: number, raw: string, urlForId = ""): string {
  const mustDisambiguate = slug.length > maxLen || !slug || lostLetters(raw);
  if (!mustDisambiguate) return slug;

  const jobId = extractJobId(urlForId);
  const suffix = !slug && jobId ? jobId : shortHash(raw.trim().toLowerCase());
  const headMax = Math.max(1, maxLen - suffix.length - 1);
  const head = slug.slice(0, headMax).replace(/-+$/g, "");
  return head ? `${head}-${suffix}` : suffix;
}

/**
 * Canonical deduplication key matching tools/job_key.py.
 */
export function makeKey(company: string | null | undefined, title: string, url = ""): string {
  const companyRaw = (company ?? "").trim() || "unknown-company";
  const titleRaw = (title ?? "").trim() || "role";
  const compPart = clamp(slugify(companyRaw), COMPANY_MAX, companyRaw);
  const titlePart = clamp(slugify(titleRaw), TITLE_MAX, titleRaw, url);
  return `${compPart}_${titlePart}`;
}

/**
 * Archive subfolder naming rule matching tools/report_data.py.
 */
export function folderName(company: string, role: string): string {
  const normalized = `${company} ${role}`.normalize("NFC").toLowerCase().replace(/ /g, "_");
  let filtered = "";
  for (const ch of normalized) {
    if (ch === "_" || /[\p{L}\p{N}]/u.test(ch)) {
      filtered += ch;
    }
  }
  return filtered.replace(/_+/g, "_").replace(/^_+|_+$/g, "");
}

export function normText(value: string | null | undefined): string {
  return (value ?? "").trim().normalize("NFC").toLowerCase().replace(/\s+/g, " ");
}
