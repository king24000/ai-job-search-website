import { describe, expect, it } from "vitest";
import { detectEchoTraps, evaluatePostingFit } from "@/lib/evaluation";
import { lookupSalary } from "@/lib/salary";
import { createStarterProfile, createStarterSalaryData } from "@/lib/store";

describe("evaluation and salary lookup", () => {
  it("vetoes postings requiring undeclared languages or citizenship", () => {
    const profile = createStarterProfile();
    const res = evaluatePostingFit({
      company: "GovSec",
      roleTitle: "Engineer",
      postingText: "Must speak fluent Polish and hold Top Secret security clearance.",
      profile,
    });
    expect(res.recommendation).toBe("Vetoed");
    expect(res.eligibilityGate.verdict).toBe("FAIL");
  });

  it("flags postings asking for higher level on a declared conversational language", () => {
    const profile = createStarterProfile();
    const res = evaluatePostingFit({
      company: "Lahore Labs",
      roleTitle: "Full-Stack TypeScript Engineer",
      postingText: "Fluent Urdu required. Stack: TypeScript, Next.js, React.",
      profile,
    });
    expect(res.languageGate.verdict).toBe("FLAG");
    expect(res.overallScore).toBeGreaterThan(50);
  });

  it("detects echo-trap clichés and copied phrases", () => {
    const posting =
      "We want a rockstar developer who will design scalable distributed microservice pipelines across multi region clouds.";
    const draft =
      "I am a rockstar developer ready to design scalable distributed microservice pipelines across multi region clouds.";
    const flags = detectEchoTraps(draft, posting);
    expect(flags.length).toBeGreaterThanOrEqual(2);
  });

  it("matches salary benchmarks across Nordic spellings and legal suffixes", () => {
    const dataset = createStarterSalaryData();
    dataset.companies.push({
      company: "Ørsted A/S",
      city: "Fredericia",
      categories: { Engineering: { count: 20, index: 110 } },
    });
    const hits = lookupSalary(dataset, "Orsted", "Fredericia");
    expect(hits.length).toBe(1);
    expect(hits[0].categories[0].deltaPercent).toBe(10);
  });
});
