import { lookupSalary } from "./salary";
import type {
  CandidateProfile,
  FitEvaluation,
  GateVerdict,
  SalaryDataset,
} from "./types";

const ECHO_VOICE_WORDS = [
  "synergy",
  "rockstar",
  "ninja",
  "guru",
  "wizard",
  "fast-paced environment",
  "wear many hats",
  "hit the ground running",
  "best-in-class",
  "world-class",
  "passionate self-starter",
  "move the needle",
  "think outside the box",
  "dynamic team player",
];

const KNOWN_TECH_KEYWORDS = [
  "typescript", "javascript", "next.js", "nextjs", "react", "node.js", "nodejs", "bun",
  "python", "fastapi", "django", "flask", "go", "rust", "java", "c#", "c++", "sql",
  "postgresql", "postgres", "mysql", "mongodb", "redis", "prisma", "drizzle", "graphql",
  "rest", "tailwind", "html", "css", "docker", "kubernetes", "aws", "gcp", "azure",
  "terraform", "ci/cd", "github actions", "playwright", "vitest", "jest", "pytorch",
  "tensorflow", "scikit-learn", "langchain", "llm", "rag", "claude code", "anthropic",
  "openai", "gemini", "pandas", "numpy", "spark", "kafka", "airflow", "linux", "git",
];

export function checkEligibilityGate(
  postingText: string,
  profile: CandidateProfile
): { verdict: GateVerdict; reason: string } {
  const text = postingText.toLowerCase();
  const authSummary = profile.workAuthorization.join(" ").toLowerCase();

  if (/\b(security clearance|ts\/sci|secret clearance)\b/i.test(text)) {
    return {
      verdict: "FAIL",
      reason: "Posting requires security clearance (normally citizenship-gated).",
    };
  }

  const requiresCitizenOrPr =
    /\b(must be a citizen|citizenship required|permanent resident only|pr required|citizens only)\b/i.test(
      text
    );
  if (requiresCitizenOrPr && !/\b(citizen|permanent resident|pr)\b/i.test(authSummary)) {
    return {
      verdict: "FAIL",
      reason: "Posting requires citizenship/permanent residency not declared in profile.",
    };
  }

  const refusesSponsorship =
    /\b(unable to sponsor|cannot sponsor|no visa sponsorship|without sponsorship|not sponsor visas)\b/i.test(
      text
    );
  const needsSponsorship = /\b(requires sponsorship|need sponsorship|needs sponsorship)\b/i.test(
    authSummary
  );
  if (refusesSponsorship && needsSponsorship) {
    return {
      verdict: "FAIL",
      reason: "Posting states no visa sponsorship, while profile indicates sponsorship needed.",
    };
  }

  if (/\b(visa sponsorship|international applicants welcome|we sponsor|relocation support)\b/i.test(text)) {
    return {
      verdict: "PASS",
      reason: "Posting explicitly welcomes international applicants / visa holders.",
    };
  }

  return {
    verdict: "PASS",
    reason: profile.workAuthorization.length
      ? `Checked against work authorization (${profile.workAuthorization[0]}).`
      : "No citizenship/sponsorship restriction detected in posting.",
  };
}

export function checkPermitTimingGate(
  postingText: string,
  profile: CandidateProfile
): { verdict: GateVerdict; reason: string } {
  if (!profile.permitLimits.length) {
    return { verdict: "PASS", reason: "No permit hour/start-date limits declared." };
  }
  const hourLimitMatch = profile.permitLimits.join(" ").match(/(\d+)\s*hours?\/week/i);
  if (hourLimitMatch) {
    const maxHours = Number(hourLimitMatch[1]);
    if (/\bfull[- ]?time\b/i.test(postingText) && maxHours < 35) {
      return {
        verdict: "FLAG",
        reason: `Posting specifies full-time while permit limit declares ${maxHours} hours/week.`,
      };
    }
  }
  return { verdict: "PASS", reason: "No timing conflict detected with declared permit limits." };
}

export function checkLanguageGate(
  postingText: string,
  profile: CandidateProfile
): { verdict: GateVerdict; reason: string } {
  const declared = new Map(
    profile.languages.map((l) => [l.language.trim().toLowerCase(), l.level.trim().toLowerCase()])
  );

  const langChecks = [
    "english",
    "danish",
    "german",
    "french",
    "spanish",
    "dutch",
    "swedish",
    "norwegian",
    "urdu",
    "arabic",
    "polish",
  ];

  for (const lang of langChecks) {
    const reqRe = new RegExp(
      `(?:fluent|native|proficient|business[- ]level|c1|c2|must speak|written and spoken)\\s+(?:in\\s+)?${lang}|${lang}\\s+(?:required|fluency|proficiency|native)`,
      "i"
    );
    const match = reqRe.exec(postingText);
    if (!match) continue;

    if (!declared.has(lang)) {
      return {
        verdict: "FAIL",
        reason: `Posting requires "${match[0]}" — "${lang}" is not in your Languages table.`,
      };
    }

    const level = declared.get(lang) ?? "";
    const asksHigh = /\b(fluent|native|c1|c2|bilingual)\b/i.test(match[0]);
    const hasBasic = /\b(a1|a2|b1|b2|basic|conversational|intermediate)\b/i.test(level);
    if (asksHigh && hasBasic) {
      return {
        verdict: "FLAG",
        reason: `Posting asks "${match[0]}" vs declared ${lang} (${level}) — verify comfort level.`,
      };
    }
  }

  return { verdict: "PASS", reason: "Language requirements align with declared Languages table." };
}

export function checkLocationGate(
  postingText: string,
  locationText: string,
  profile: CandidateProfile
): { verdict: GateVerdict; reason: string } {
  const combined = `${locationText}\n${postingText}`.toLowerCase();
  const dealBreakers = profile.dealBreakers.join(" ").toLowerCase();

  if (/\bremote\b/i.test(combined)) {
    return { verdict: "PASS", reason: "Remote-compatible role." };
  }
  if (profile.city && combined.includes(profile.city.toLowerCase())) {
    return { verdict: "PASS", reason: `Matches candidate city (${profile.city}).` };
  }
  if (
    dealBreakers.includes("no relocation") &&
    /\b(on[- ]?site only|must relocate|relocation required)\b/i.test(combined)
  ) {
    return {
      verdict: "FAIL",
      reason: "Requires on-site relocation, violating 'no relocation' deal-breaker.",
    };
  }
  return { verdict: "PASS", reason: locationText || "Location compatible or unspecified." };
}

export function extractPostingKeywords(postingText: string): string[] {
  const lower = postingText.toLowerCase();
  const found = new Set<string>();
  for (const kw of KNOWN_TECH_KEYWORDS) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i");
    if (re.test(lower)) {
      found.add(kw);
    }
  }
  return [...found];
}

export function evaluatePostingFit(params: {
  company: string;
  roleTitle: string;
  location?: string;
  postingText: string;
  profile: CandidateProfile;
  salaryData?: SalaryDataset;
}): FitEvaluation {
  const { company, roleTitle, location = "", postingText, profile, salaryData } = params;

  const eligibilityGate = checkEligibilityGate(postingText, profile);
  const permitTimingGate = checkPermitTimingGate(postingText, profile);
  const languageGate = checkLanguageGate(postingText, profile);
  const locationGate = checkLocationGate(postingText, location, profile);

  const profileSkills = [
    ...profile.primarySkills,
    ...profile.secondarySkills,
    ...profile.softwareTools,
    ...profile.domainExpertise,
  ]
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const profileCorpus = [
    profile.linkedinHeadline,
    ...profileSkills,
    ...profile.experience.flatMap((e) => [e.title, e.company, ...e.bullets]),
    ...profile.education.map((e) => `${e.degree} ${e.field} ${e.topics ?? ""}`),
  ]
    .join(" ")
    .toLowerCase();

  const postingKeywords = extractPostingKeywords(`${roleTitle}\n${postingText}`);
  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];

  for (const kw of postingKeywords) {
    if (profileCorpus.includes(kw.toLowerCase())) {
      matchedKeywords.push(kw);
    } else {
      missingKeywords.push(kw);
    }
  }

  for (const skill of profile.primarySkills) {
    const sLow = skill.toLowerCase();
    if (postingText.toLowerCase().includes(sLow) && !matchedKeywords.includes(sLow)) {
      matchedKeywords.push(skill);
    }
  }

  const kwTotal = matchedKeywords.length + missingKeywords.length;
  const technicalSkills =
    kwTotal > 0 ? Math.min(98, Math.max(35, Math.round((matchedKeywords.length / kwTotal) * 100))) : 70;

  const expText = profile.experience.map((e) => `${e.title} ${e.bullets.join(" ")}`).join(" ").toLowerCase();
  const titleWords = roleTitle
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);
  const titleHits = titleWords.filter((w) => expText.includes(w)).length;
  const experienceMatch =
    titleWords.length > 0
      ? Math.min(95, Math.max(45, 50 + Math.round((titleHits / titleWords.length) * 45)))
      : 72;

  const cultureSignals = [...profile.behavioralTraits, profile.idealEnvironment]
    .join(" ")
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length > 4);
  const cultureHits = cultureSignals.filter((w) => postingText.toLowerCase().includes(w)).length;
  const behavioralFit = Math.min(92, 68 + cultureHits * 6);

  const sectorMatch = profile.targetSectors.some((sec) =>
    `${company} ${postingText}`.toLowerCase().includes(sec.toLowerCase())
  );
  const careerAlignment = sectorMatch ? 86 : 70;

  const isVetoed =
    eligibilityGate.verdict === "FAIL" ||
    permitTimingGate.verdict === "FAIL" ||
    languageGate.verdict === "FAIL" ||
    locationGate.verdict === "FAIL";

  const overallScore = isVetoed
    ? 0
    : Math.round(
        technicalSkills * 0.4 +
          experienceMatch * 0.3 +
          behavioralFit * 0.15 +
          careerAlignment * 0.15
      );

  const recommendation: FitEvaluation["recommendation"] = isVetoed
    ? "Vetoed"
    : overallScore >= 75
      ? "Strong Fit"
      : overallScore >= 55
        ? "Moderate Fit"
        : "Weak Fit";

  const salaryMatches = salaryData ? lookupSalary(salaryData, company, location) : [];

  const strengths: string[] = [];
  if (matchedKeywords.length > 0) {
    strengths.push(`Strong skill alignment: ${matchedKeywords.slice(0, 6).join(", ")}`);
  }
  if (experienceMatch >= 70) {
    strengths.push(`Relevant experience matching "${roleTitle}" responsibilities`);
  }
  if (sectorMatch) {
    strengths.push("Target sector alignment");
  }

  const gaps: string[] = [];
  if (missingKeywords.length > 0) {
    gaps.push(`Keywords not explicitly evidenced in profile: ${missingKeywords.slice(0, 5).join(", ")}`);
  }
  if (languageGate.verdict === "FLAG") gaps.push(languageGate.reason);
  if (permitTimingGate.verdict === "FLAG") gaps.push(permitTimingGate.reason);

  return {
    eligibilityGate,
    permitTimingGate,
    languageGate,
    locationGate,
    dimensions: {
      technicalSkills,
      experienceMatch,
      behavioralFit,
      careerAlignment,
    },
    overallScore,
    recommendation,
    strengths,
    gaps,
    matchedKeywords,
    missingKeywords,
    salaryBenchmark: salaryMatches[0] ?? null,
    summary: isVetoed
      ? `Vetoed by hard gate (${[eligibilityGate, languageGate, locationGate]
          .filter((g) => g.verdict === "FAIL")
          .map((g) => g.reason)
          .join("; ")}).`
      : `${recommendation} (${overallScore}/100): ${matchedKeywords.length} matched keyword(s), ${missingKeywords.length} gap(s).`,
  };
}

/**
 * 10-echo-traps.md checker: flags posting voice clichés or copied 5+ word phrases.
 */
export function detectEchoTraps(draftText: string, postingText: string): string[] {
  const flags: string[] = [];
  const draftLower = draftText.toLowerCase();

  for (const cliché of ECHO_VOICE_WORDS) {
    if (draftLower.includes(cliché)) {
      flags.push(`Voice cliché detected: "${cliché}"`);
    }
  }

  const postingWords = postingText
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const draftNormalized = draftLower.replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ");

  const seenPhrases = new Set<string>();
  for (let i = 0; i <= postingWords.length - 6; i++) {
    const phrase = postingWords.slice(i, i + 6).join(" ");
    if (phrase.length < 28) continue;
    if (draftNormalized.includes(phrase) && !seenPhrases.has(phrase)) {
      seenPhrases.add(phrase);
      flags.push(`Verbatim 6-word posting echo: "${phrase}"`);
      if (seenPhrases.size >= 5) break;
    }
  }

  return flags;
}
