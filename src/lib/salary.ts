import type { SalaryDataset, SalaryEntry, SalaryLookupMatch } from "./types";

const SPELLING_VARIANTS: Record<string, string> = {
  "ø": "o",
  "æ": "ae",
  "å": "aa",
  "ö": "o",
  "ä": "ae",
  "ü": "u",
  "þ": "th",
  "ð": "d",
};

const STRIP_PATTERNS: RegExp[] = [
  /\ba\/s\b/gi,
  /\baps\b/gi,
  /\bi\/s\b/gi,
  /\bp\/s\b/gi,
  /\bk\/s\b/gi,
  /\bivs\b/gi,
  /\bamba\b/gi,
  /\ba\.m\.b\.a\.?\b/gi,
  /\(vg\)/gi,
  /\(.*?\)/g,
  /\bdanmark\b/gi,
  /\bdenmark\b/gi,
  /\bscandinavia\b/gi,
  /\bnordic\b/gi,
  /\bgroup\b/gi,
  /\bholding\b/gi,
  /\binc\.?\b/gi,
  /\bllc\b/gi,
  /\bltd\.?\b/gi,
  /,\s*.*$/g,
];

function stripNoise(input: string): string {
  let s = input.normalize("NFC").toLowerCase().trim();
  for (const pat of STRIP_PATTERNS) {
    s = s.replace(pat, "");
  }
  return s;
}

export function normalizeCompanyName(input: string): string {
  const s = stripNoise(input);
  let out = "";
  for (const ch of s) {
    if (/[\p{L}\p{N}\p{M}]/u.test(ch)) {
      out += ch;
    }
  }
  return out;
}

export function anglicize(input: string): string {
  let s = input.toLowerCase();
  for (const [k, v] of Object.entries(SPELLING_VARIANTS)) {
    s = s.replaceAll(k, v);
  }
  return s.normalize("NFKD").replace(/\p{M}/gu, "");
}

function extractCoreWords(input: string): string[] {
  const s = stripNoise(input)
    .replace(/[^\p{L}\p{N}\p{M}]/gu, " ")
    .trim();
  return s ? s.split(/\s+/).filter((w) => w.length > 1) : [];
}

export function matchCompanyScore(query: string, entryName: string): number {
  const qNorm = normalizeCompanyName(query);
  const nNorm = normalizeCompanyName(entryName);
  if (!qNorm || !nNorm) return 0;
  if (qNorm === nNorm) return 100;

  const qWords = new Set(extractCoreWords(query));
  const nWords = new Set(extractCoreWords(entryName));

  if (nNorm.includes(qNorm)) {
    const ratio = qNorm.length / nNorm.length;
    if (qNorm.length <= 4 && ratio < 0.5) {
      if ([...qWords].some((w) => nWords.has(w))) return 80 + Math.floor(ratio * 10);
    } else {
      return 80 + Math.floor(ratio * 10);
    }
  }

  if (qNorm.includes(nNorm)) {
    const ratio = nNorm.length / qNorm.length;
    if (!(nNorm.length <= 4 && ratio < 0.5)) {
      return 80 + Math.floor(ratio * 10);
    }
  }

  const qAng = anglicize(qNorm);
  const nAng = anglicize(nNorm);
  if (qAng === nAng) return 85;
  if (nAng.includes(qAng) || qAng.includes(nAng)) {
    const shorter = Math.min(qAng.length, nAng.length);
    const longer = Math.max(qAng.length, nAng.length);
    if (shorter <= 4 && shorter / longer < 0.5) {
      const qAngSet = new Set([...qWords].map(anglicize));
      const nAngSet = new Set([...nWords].map(anglicize));
      if ([...qAngSet].some((w) => nAngSet.has(w))) return 75;
    } else {
      return 75;
    }
  }

  if (!qWords.size || !nWords.size) return 0;
  let overlap = [...qWords].filter((w) => nWords.has(w));
  if (overlap.length === 0) {
    const nAngSet = new Set([...nWords].map(anglicize));
    overlap = [...qWords].filter((w) => nAngSet.has(anglicize(w)));
  }

  if (overlap.length > 0) {
    if (qWords.size === 1) {
      const qWord = [...qWords][0];
      const nAngSet = new Set([...nWords].map(anglicize));
      return nWords.has(qWord) || nAngSet.has(anglicize(qWord)) ? 70 : 0;
    }
    return Math.floor(30 + (overlap.length / qWords.size) * 40);
  }
  return 0;
}

export function validateSalaryDataset(data: unknown): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    errors.push("Top-level JSON value must be an object");
    return { errors, warnings };
  }
  const obj = data as Record<string, unknown>;
  if (!Array.isArray(obj.companies)) {
    errors.push("'companies' must be an array");
    return { errors, warnings };
  }
  const seen = new Set<string>();
  obj.companies.forEach((entry, idx) => {
    if (!entry || typeof entry !== "object") {
      errors.push(`companies[${idx}] must be an object`);
      return;
    }
    const rec = entry as Record<string, unknown>;
    if (typeof rec.company !== "string" || !rec.company.trim()) {
      errors.push(`companies[${idx}].company must be a non-empty string`);
    } else {
      const k = rec.company.toLowerCase();
      if (seen.has(k)) warnings.push(`Duplicate company name '${rec.company}'`);
      seen.add(k);
    }
  });
  return { errors, warnings };
}

export function lookupSalary(
  dataset: SalaryDataset,
  query: string,
  city?: string
): SalaryLookupMatch[] {
  if (!query.trim() || !dataset.companies.length) return [];
  const baseline = Number.isFinite(dataset.metadata?.index_baseline)
    ? dataset.metadata.index_baseline
    : 100;
  const label = dataset.metadata?.index_label || "Index";
  const cityLower = city?.trim().toLowerCase() ?? "";

  const matches: Array<{ entry: SalaryEntry; score: number }> = [];
  for (const entry of dataset.companies) {
    if (cityLower) {
      const entryCity = (entry.city ?? "").toLowerCase();
      if (!entryCity.includes(cityLower) && !anglicize(entryCity).includes(anglicize(cityLower))) {
        continue;
      }
    }
    const score = matchCompanyScore(query, entry.company);
    if (score >= 45) {
      matches.push({ entry, score });
    }
  }

  matches.sort((a, b) => b.score - a.score || a.entry.company.localeCompare(b.entry.company));

  return matches.map(({ entry, score }) => ({
    company: entry.company,
    city: entry.city,
    score,
    matchType: score === 100 ? "exact" : score >= 80 ? "normalized" : "fuzzy",
    indexBaseline: baseline,
    indexLabel: label,
    categories: Object.entries(entry.categories ?? {}).map(([name, metric]) => {
      const numericIndex = typeof metric.index === "number" ? metric.index : Number(metric.index);
      const deltaPercent =
        Number.isFinite(numericIndex) && baseline > 0
          ? Number((((numericIndex - baseline) / baseline) * 100).toFixed(1))
          : undefined;
      return {
        name,
        count: metric.count,
        index: metric.index,
        deltaPercent,
      };
    }),
  }));
}
