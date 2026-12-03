import { detectEchoTraps, evaluatePostingFit } from "./evaluation";
import type { SecretKeys } from "./store";
import type {
  AIProviderType,
  ApplicationRecord,
  CandidateProfile,
  FitEvaluation,
  InterviewPrepPack,
  ReviewCritique,
  SalaryDataset,
  TailoredCoverLetter,
  TailoredCV,
  UpskillGapItem,
  UpskillReport,
} from "./types";

interface LlmOptions {
  provider: AIProviderType;
  model: string;
  secrets: SecretKeys;
}

function resolveApiKey(provider: AIProviderType, secrets: SecretKeys): string {
  if (provider === "anthropic") {
    return secrets.anthropicApiKey || process.env.ANTHROPIC_API_KEY || "";
  }
  if (provider === "openai") {
    return secrets.openaiApiKey || process.env.OPENAI_API_KEY || "";
  }
  if (provider === "gemini") {
    return secrets.geminiApiKey || process.env.GEMINI_API_KEY || "";
  }
  return "";
}

async function callLlmJson<T>(
  systemPrompt: string,
  userPrompt: string,
  opts: LlmOptions
): Promise<T | null> {
  if (opts.provider === "heuristic") return null;
  const apiKey = resolveApiKey(opts.provider, opts.secrets);
  if (!apiKey) return null;

  try {
    let rawText = "";
    if (opts.provider === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: opts.model || "claude-sonnet-4-20250514",
          max_tokens: 3000,
          system: systemPrompt,
          messages: [{ role: "user", content: userPrompt }],
        }),
        signal: AbortSignal.timeout(45_000),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { content?: Array<{ type: string; text?: string }> };
      rawText = json.content?.find((c) => c.type === "text")?.text ?? "";
    } else if (opts.provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: opts.model || "gpt-4o-mini",
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(45_000),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      rawText = json.choices?.[0]?.message?.content ?? "";
    } else if (opts.provider === "gemini") {
      const model = opts.model || "gemini-2.5-flash";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: { responseMimeType: "application/json" },
          }),
          signal: AbortSignal.timeout(45_000),
        }
      );
      if (!res.ok) return null;
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    }

    const match = rawText.match(/\{[\s\S]*\}/);
    if (!match) return null;
    return JSON.parse(match[0]) as T;
  } catch {
    return null;
  }
}

function buildDeterministicDrafts(params: {
  company: string;
  roleTitle: string;
  companyAddress?: string;
  contactPerson?: string;
  postingText: string;
  profile: CandidateProfile;
  evaluation: FitEvaluation;
}): { cv: TailoredCV; coverLetter: TailoredCoverLetter } {
  const { company, roleTitle, companyAddress, contactPerson, profile, evaluation } = params;
  const nameParts = profile.name.trim().split(/\s+/);
  const firstName = nameParts[0] ?? profile.name;
  const lastName = nameParts.slice(1).join(" ") || "";

  const matchedLabel =
    evaluation.matchedKeywords.length > 0
      ? evaluation.matchedKeywords.slice(0, 5).join(", ")
      : profile.primarySkills.slice(0, 5).join(", ");

  const latestRole = profile.experience[0];
  const yearsExp = profile.experience.length >= 2 ? "4+" : "2+";

  const cv: TailoredCV = {
    fullName: profile.name,
    firstName,
    lastName,
    headline: profile.linkedinHeadline,
    address: `${profile.city}, ${profile.country}`,
    phone: profile.phone,
    email: profile.email,
    linkedinUrl: profile.linkedinUrl,
    githubUrl: profile.githubUrl,
    profileStatement: `${latestRole ? latestRole.title : "Software Engineer"} with ${yearsExp} years of production experience building reliable systems across ${profile.domainExpertise.slice(0, 3).join(", ")}. Directly aligned with ${company}'s ${roleTitle} needs in ${matchedLabel}, combining product-focused execution with agentic AI tooling (Claude Code) and measurable delivery outcomes.`,
    competencies: [
      { category: "Core Engineering", items: profile.primarySkills.join(", ") },
      { category: "Secondary & Testing", items: profile.secondarySkills.join(", ") },
      { category: "Domain Expertise", items: profile.domainExpertise.join(", ") },
      { category: "Tools & AI Workflow", items: profile.softwareTools.join(", ") },
    ].filter((c) => c.items.trim().length > 0),
    experience: profile.experience.map((exp) => ({
      ...exp,
      bullets: [...exp.bullets].sort((a, b) => {
        const aHits = evaluation.matchedKeywords.filter((k) => a.toLowerCase().includes(k.toLowerCase())).length;
        const bHits = evaluation.matchedKeywords.filter((k) => b.toLowerCase().includes(k.toLowerCase())).length;
        return bHits - aHits;
      }),
    })),
    education: profile.education,
    certifications: profile.certifications,
    publications: profile.publications,
    awards: profile.awards,
    languages: profile.languages,
  };

  const todayStr = new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const highlights = [
    ...(latestRole?.bullets.slice(0, 2) ?? []),
    ...(evaluation.missingKeywords.length > 0
      ? [
          `Honest bridge: ${evaluation.missingKeywords.slice(0, 2).join(" & ")} are not in my primary daily stack yet, and represent natural extensions of my existing ${profile.primarySkills.slice(0, 2).join(" and ")} work.`,
        ]
      : []),
  ];

  const coverLetter: TailoredCoverLetter = {
    candidateName: profile.name,
    candidateMeta: `${profile.city}, ${profile.country} | ${profile.email} | ${profile.phone}`,
    companyName: company,
    companyAddress: companyAddress || "Hiring Team",
    dateStr: todayStr,
    salutation: contactPerson ? `Dear ${contactPerson},` : "Dear Hiring Manager,",
    openingParagraph: `I am writing to apply for the ${roleTitle} position at ${company}. In my current role as ${latestRole?.title ?? "an engineer"} at ${latestRole?.company ?? "my current team"}, I focus on shipping production software with ${matchedLabel} — capabilities that map directly to what your team is building.`,
    bodyParagraphs: [
      `Across my recent work, I have combined hands-on full-stack architecture with disciplined testing, CI automation, and modern agentic workflows (including Claude Code) to deliver reliable user-facing features quickly.`,
      `I am energized by ${profile.idealEnvironment.toLowerCase()} and would value the opportunity to contribute to ${company}'s upcoming roadmap while continuing to deepen my craft alongside your engineering team.`,
    ],
    highlights,
    closingParagraph: `Thank you for considering my application. I would welcome a conversation about how my background aligns with the ${roleTitle} role at ${company}.`,
    signOff: "Sincerely,",
    signature: profile.name,
    language: profile.cvLanguage || "English",
  };

  return { cv, coverLetter };
}

export async function runDrafterReviewerPipeline(params: {
  company: string;
  roleTitle: string;
  location?: string;
  contactPerson?: string;
  postingText: string;
  profile: CandidateProfile;
  salaryData: SalaryDataset;
  secrets: SecretKeys;
}): Promise<{
  evaluation: FitEvaluation;
  cv: TailoredCV;
  coverLetter: TailoredCoverLetter;
  critique: ReviewCritique;
}> {
  const evaluation = evaluatePostingFit({
    company: params.company,
    roleTitle: params.roleTitle,
    location: params.location,
    postingText: params.postingText,
    profile: params.profile,
    salaryData: params.salaryData,
  });

  const baseDrafts = buildDeterministicDrafts({
    company: params.company,
    roleTitle: params.roleTitle,
    companyAddress: params.location,
    contactPerson: params.contactPerson,
    postingText: params.postingText,
    profile: params.profile,
    evaluation,
  });

  const opts: LlmOptions = {
    provider: params.profile.aiConfig.provider,
    model: params.profile.aiConfig.model,
    secrets: params.secrets,
  };

  // Pass 1: AI Drafter (if an LLM key is configured)
  const llmDraft = await callLlmJson<{
    profileStatement?: string;
    openingParagraph?: string;
    bodyParagraphs?: string[];
    highlights?: string[];
    closingParagraph?: string;
  }>(
    `You are an ethical career drafter. Tailor a CV profile statement and cover letter STRICTLY from the candidate profile JSON. Never fabricate employers, dates, degrees, metrics, or skills. Mention "Claude Code" if referencing agentic coding tools. Avoid posting voice clichés and em-dashes. Return pure JSON.`,
    JSON.stringify({
      company: params.company,
      roleTitle: params.roleTitle,
      postingExcerpt: params.postingText.slice(0, 5000),
      candidateProfile: {
        name: params.profile.name,
        experience: params.profile.experience,
        primarySkills: params.profile.primarySkills,
        secondarySkills: params.profile.secondarySkills,
        idealEnvironment: params.profile.idealEnvironment,
      },
      gaps: evaluation.missingKeywords,
    }),
    opts
  );

  const cv: TailoredCV = {
    ...baseDrafts.cv,
    profileStatement: llmDraft?.profileStatement || baseDrafts.cv.profileStatement,
  };

  const coverLetter: TailoredCoverLetter = {
    ...baseDrafts.coverLetter,
    openingParagraph: llmDraft?.openingParagraph || baseDrafts.coverLetter.openingParagraph,
    bodyParagraphs:
      llmDraft?.bodyParagraphs?.length ? llmDraft.bodyParagraphs : baseDrafts.coverLetter.bodyParagraphs,
    highlights: llmDraft?.highlights?.length ? llmDraft.highlights : baseDrafts.coverLetter.highlights,
    closingParagraph: llmDraft?.closingParagraph || baseDrafts.coverLetter.closingParagraph,
  };

  // Pass 2: Reviewer Critique + Echo Trap + Grounding Check
  const combinedDraft = [
    cv.profileStatement,
    coverLetter.openingParagraph,
    ...coverLetter.bodyParagraphs,
    ...coverLetter.highlights,
  ].join("\n");

  const echoTrapFlags = detectEchoTraps(combinedDraft, params.postingText);
  const groundingIssues: string[] = [];

  // Verify every employer in CV matches profile
  const profileCompanies = new Set(params.profile.experience.map((e) => e.company.toLowerCase()));
  for (const exp of cv.experience) {
    if (!profileCompanies.has(exp.company.toLowerCase())) {
      groundingIssues.push(`Unrecognized employer in CV: ${exp.company}`);
    }
  }

  const llmReview = await callLlmJson<{
    suggestedImprovements?: string[];
    companyResearchNotes?: string;
    refinedOpeningParagraph?: string;
  }>(
    `You are an application-reviewer proxy. Critique the tailored drafts against the posting and candidate profile. Never suggest inventing experience. Return JSON with keys: suggestedImprovements (string[]), companyResearchNotes (string), refinedOpeningParagraph (optional string).`,
    JSON.stringify({
      company: params.company,
      roleTitle: params.roleTitle,
      profileStatement: cv.profileStatement,
      coverLetterOpening: coverLetter.openingParagraph,
      coverLetterBody: coverLetter.bodyParagraphs,
      matchedKeywords: evaluation.matchedKeywords,
      missingKeywords: evaluation.missingKeywords,
    }),
    opts
  );

  let revisedApplied = false;
  if (llmReview?.refinedOpeningParagraph) {
    coverLetter.openingParagraph = llmReview.refinedOpeningParagraph;
    revisedApplied = true;
  }

  const suggestedImprovements = llmReview?.suggestedImprovements ?? [
    evaluation.missingKeywords.length > 0
      ? `Explicitly bridge missing keywords (${evaluation.missingKeywords.slice(0, 3).join(", ")}) in interview talking points without overclaiming.`
      : "Keyword coverage is strong against the posting requirements.",
    "Verify the live A4 preview fits cleanly on 2 CV pages and 1 cover letter page before exporting PDF.",
  ];

  const critique: ReviewCritique = {
    reviewerMode: llmReview ? `${opts.provider} (${opts.model})` : "Deterministic Reviewer + Echo-Trap Gate",
    groundingIssues,
    echoTrapFlags,
    suggestedImprovements,
    companyResearchNotes:
      llmReview?.companyResearchNotes ??
      `Verify ${params.company}'s latest product releases, engineering blog, and team footprint from their official website before submitting.`,
    revisedApplied,
  };

  return { evaluation, cv, coverLetter, critique };
}

export async function generateFollowupDraft(params: {
  app: ApplicationRecord;
  profile: CandidateProfile;
  secrets: SecretKeys;
}): Promise<string> {
  const { app, profile, secrets } = params;
  const opts: LlmOptions = {
    provider: profile.aiConfig.provider,
    model: profile.aiConfig.model,
    secrets,
  };

  const llmResult = await callLlmJson<{ message?: string }>(
    `Draft a concise, warm, polite 60-110 word job application follow-up message. Use ONLY facts already in the application record. No clichés like "just checking in" and no em-dashes. Return JSON {"message": "..."}.`,
    JSON.stringify({
      company: app.company,
      role: app.role,
      channel: app.channel,
      contactPerson: app.contactPerson,
      dateApplied: app.date,
      candidateName: profile.name,
      highlights: profile.experience[0]?.bullets.slice(0, 2) ?? [],
    }),
    opts
  );

  if (llmResult?.message) return llmResult.message;

  const greeting = app.contactPerson && app.contactPerson !== "Hiring Team"
    ? `Hi ${app.contactPerson},`
    : `Hello ${app.company} Hiring Team,`;
  const anchor = profile.experience[0]?.bullets[0]
    ? `Given my recent work where I ${profile.experience[0].bullets[0].charAt(0).toLowerCase() + profile.experience[0].bullets[0].slice(1)}`
    : `With my background in ${profile.primarySkills.slice(0, 3).join(", ")}`;

  return `${greeting}

I applied for the ${app.role} position on ${app.date} and wanted to reiterate my strong interest in joining ${app.company}. ${anchor} I believe I could contribute quickly to your team's goals.

Could you share an update on the hiring timeline for this role? Thank you for your time and consideration.

Best regards,
${profile.name}`;
}

export async function generateInterviewPrep(params: {
  app: ApplicationRecord;
  stage: string;
  profile: CandidateProfile;
  secrets: SecretKeys;
}): Promise<InterviewPrepPack> {
  const { app, stage, profile, secrets } = params;
  const opts: LlmOptions = {
    provider: profile.aiConfig.provider,
    model: profile.aiConfig.model,
    secrets,
  };

  const llmPack = await callLlmJson<Omit<InterviewPrepPack, "applicationId" | "company" | "role" | "stage" | "generatedAt">>(
    `You are an expert technical career coach building a stage-specific interview prep pack. Ground every STAR mapping and bridge answer strictly in the candidate profile. Never invent experience. Return pure JSON.`,
    JSON.stringify({
      company: app.company,
      role: app.role,
      stage,
      postingText: app.postingText.slice(0, 3500),
      starExamples: profile.starExamples,
      primarySkills: profile.primarySkills,
      gaps: app.evaluation?.missingKeywords ?? [],
    }),
    opts
  );

  if (llmPack?.likelyQuestions?.length) {
    return {
      applicationId: app.id,
      company: app.company,
      role: app.role,
      stage,
      generatedAt: new Date().toISOString(),
      companyBrief: llmPack.companyBrief ?? `Stage focus (${stage}) for ${app.company} — ${app.role}.`,
      likelyQuestions: llmPack.likelyQuestions,
      gapBridges: llmPack.gapBridges ?? [],
      questionsToAsk: llmPack.questionsToAsk ?? [],
    };
  }

  const star0 = profile.starExamples[0];
  const star1 = profile.starExamples[1] ?? star0;
  const gaps = app.evaluation?.missingKeywords ?? [];

  return {
    applicationId: app.id,
    company: app.company,
    role: app.role,
    stage,
    generatedAt: new Date().toISOString(),
    companyBrief: `Preparing for ${stage} with ${app.company} (${app.role}). Review their core product architecture, engineering tradeoffs, and how your experience with ${profile.primarySkills.slice(0, 4).join(", ")} creates immediate value.`,
    likelyQuestions: [
      {
        question: `Walk me through a complex system you owned end-to-end and how you solved performance or reliability bottlenecks.`,
        whyAsked: `Tests ownership, architectural judgment, and measurable impact relevant to ${app.role}.`,
        suggestedStarId: star0?.id,
        talkingPoints: star0
          ? [star0.situation, star0.action, star0.result]
          : ["Highlight concrete before/after metrics from your latest role."],
      },
      {
        question: `How do you ensure code quality and prevent regressions when shipping quickly?`,
        whyAsked: `Evaluates engineering rigor, testing habits, and CI/CD discipline.`,
        suggestedStarId: star1?.id,
        talkingPoints: star1
          ? [star1.situation, star1.action, star1.result]
          : ["Discuss automated TypeScript checks, unit tests, and code review practices."],
      },
      {
        question: `Why ${app.company}, and what excites you about this ${app.role} opportunity?`,
        whyAsked: `Assesses motivation alignment and preparation.`,
        talkingPoints: [
          `Connect ${app.company}'s sector (${app.sector || "product mission"}) to your energizing tasks: ${profile.energizingTasks.slice(0, 2).join(", ")}.`,
        ],
      },
    ],
    gapBridges: gaps.slice(0, 4).map((gap) => ({
      gap,
      honestBridge: `Acknowledge honestly: "${gap} is not my primary daily tool yet, though I have used adjacent patterns with ${profile.primarySkills.slice(0, 2).join(" & ")} and ramp up fast on new stacks."`,
    })),
    questionsToAsk: [
      `What does success look like in the first 90 days for the ${app.role} hire?`,
      `What is the biggest technical bottleneck the team is tackling this quarter?`,
      `How does the team balance shipping speed with testing and architectural cleanup?`,
    ],
  };
}

export async function generateUpskillPlan(params: {
  applications: ApplicationRecord[];
  scrapedDescriptions: Array<{ role: string; text: string }>;
  profile: CandidateProfile;
}): Promise<UpskillReport> {
  const { applications, scrapedDescriptions, profile } = params;
  const freq = new Map<string, { count: number; roles: Set<string> }>();

  const corpusEntries = [
    ...applications.map((a) => ({ role: `${a.company} (${a.role})`, text: a.postingText })),
    ...scrapedDescriptions,
  ].filter((x) => x.text.trim().length > 0);

  for (const entry of corpusEntries) {
    const ev = evaluatePostingFit({
      company: "Target",
      roleTitle: entry.role,
      postingText: entry.text,
      profile,
    });
    for (const missing of ev.missingKeywords) {
      const curr = freq.get(missing) ?? { count: 0, roles: new Set<string>() };
      curr.count++;
      curr.roles.add(entry.role);
      freq.set(missing, curr);
    }
  }

  const gaps: UpskillGapItem[] = [...freq.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 10)
    .map(([skill, info]) => {
      const priority: UpskillGapItem["priority"] =
        info.count >= 3 ? "High" : info.count === 2 ? "Medium" : "Low";
      return {
        skill,
        frequency: info.count,
        priority,
        roles: [...info.roles].slice(0, 4),
        estimatedHours: priority === "High" ? 12 : priority === "Medium" ? 8 : 5,
        resources: [
          {
            title: `Official ${skill} Documentation & Quickstart`,
            type: "Docs",
          },
          {
            title: `Build a small end-to-end mini-project integrating ${skill} with ${profile.primarySkills[0] ?? "TypeScript"}`,
            type: "Hands-on Project",
          },
        ],
      };
    });

  const weeklyPlan =
    gaps.length > 0
      ? gaps.slice(0, 4).map(
          (g, i) =>
            `Week ${i + 1}: Focus on ${g.skill} (~${g.estimatedHours}h) — complete official tutorial and ship 1 portfolio proof-of-concept.`
        )
      : ["Your current profile matches the analyzed postings cleanly! Keep adding new job postings to track emerging gaps."];

  return {
    generatedAt: new Date().toISOString(),
    jobsAnalyzed: corpusEntries.length,
    gaps,
    weeklyPlan,
  };
}
