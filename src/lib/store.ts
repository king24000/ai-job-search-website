import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import type {
  ApplicationRecord,
  CandidateProfile,
  SalaryDataset,
  WorkspaceData,
} from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const WORKSPACE_FILE = path.join(DATA_DIR, "workspace.json");
const SECRETS_FILE = path.join(DATA_DIR, "secrets.json");

export interface SecretKeys {
  anthropicApiKey?: string;
  openaiApiKey?: string;
  geminiApiKey?: string;
}

export function createStarterProfile(): CandidateProfile {
  return {
    name: "Alex Morgan",
    email: "alex.morgan@example.com",
    phone: "+1 555-0148",
    city: "London",
    country: "United Kingdom",
    commuteConstraints: "Hybrid or Remote (within 45 min commute)",
    linkedinUrl: "https://linkedin.com/in/alex-morgan-dev",
    githubUrl: "https://github.com/alexmorgandev",
    portfolioUrl: "https://alexmorgan.dev",
    cvLanguage: "English",
    employmentStatus: "Open to Full-Time Roles",
    linkedinHeadline: "Full-Stack TypeScript & AI Systems Engineer | Next.js, Node.js, Python",
    workAuthorization: ["United Kingdom: Citizen, no sponsorship needed", "Remote: Worldwide B2B/EOR"],
    permitLimits: [],
    languages: [
      { language: "English", level: "Native" },
      { language: "Urdu", level: "Conversational" },
    ],
    education: [
      {
        id: "edu-1",
        degree: "B.Sc.",
        field: "Computer Science",
        institution: "University of Manchester",
        startYear: "2018",
        endYear: "2021",
        thesis: "Distributed Event Sourcing for Real-Time Analytics",
        topics: "Algorithms, Distributed Systems, Databases, Software Engineering",
      },
    ],
    experience: [
      {
        id: "exp-1",
        title: "Senior Full-Stack Engineer",
        company: "Northstar Cloud",
        location: "London, UK",
        startDate: "2023",
        endDate: "Present",
        bullets: [
          "Architected a multi-tenant SaaS analytics dashboard in Next.js, TypeScript, and PostgreSQL serving 14,000+ monthly active users.",
          "Cut p95 API latency by 42% by introducing edge caching, cursor pagination, and background job queues.",
          "Built AI-assisted document extraction pipelines using TypeScript, LLM structured outputs, and automated evaluation suites.",
        ],
      },
      {
        id: "exp-2",
        title: "Software Engineer",
        company: "FinLedger Systems",
        location: "Manchester, UK",
        startDate: "2021",
        endDate: "2023",
        bullets: [
          "Developed React and Node.js internal operations tools processing 50k+ daily reconciliation events.",
          "Led CI/CD migration to GitHub Actions with Playwright end-to-end checks, reducing release regressions by 60%.",
        ],
      },
    ],
    primarySkills: ["TypeScript", "Next.js", "React", "Node.js", "PostgreSQL", "REST APIs", "Tailwind CSS"],
    secondarySkills: ["Python", "Docker", "Playwright", "Vitest", "Redis", "GraphQL"],
    domainExpertise: ["B2B SaaS", "AI Workflows", "Developer Tooling", "FinTech"],
    softwareTools: ["Git", "GitHub Actions", "Vercel", "AWS", "Claude Code"],
    certifications: [
      { name: "AWS Certified Developer – Associate", hours: "40", completedDate: "2024-05" },
    ],
    publications: [],
    awards: ["HackManchester Best Developer Tool (2022)"],
    behavioralTraits: [
      "Autonomous builder who ships end-to-end slices cleanly",
      "Strong written communicator in async remote teams",
      "Pragmatic about testing, security boundaries, and simplicity",
    ],
    strengths: "Product-minded TypeScript architecture, rapid prototyping, clear documentation",
    growthAreas: "Large-scale Kubernetes cluster operations",
    idealEnvironment: "Product-focused engineering team with high ownership and fast iteration",
    careerGoals: [
      "Lead architecture of AI-native TypeScript SaaS products",
      "Grow into Staff / Principal Full-Stack Engineering scope",
    ],
    energizingTasks: ["Designing clean TypeScript APIs", "Shipping polished user interfaces", "Automating repetitive workflows"],
    drainingTasks: ["Bureaucratic status meetings without shipping", "Pure legacy maintenance without modernization"],
    targetSectors: ["Developer Tools", "AI Startups", "FinTech", "Climate Tech"],
    dealBreakers: ["No relocation required outside UK/remote", "No 24/7 unpaid on-call"],
    searchQueries: ["Senior TypeScript Engineer", "Full-Stack Next.js Engineer", "AI Product Engineer"],
    starExamples: [
      {
        id: "star-1",
        title: "Cut API Latency by 42% Under High SaaS Growth",
        competency: "System Performance & Ownership",
        situation: "Customer dashboard queries slowed past 1.8s p95 as multi-tenant analytics volume tripled.",
        task: "Bring p95 response times under 500ms without rewriting the core database schema.",
        action: "Profiled slow SQL joins, added composite tenant indexes, moved CSV/PDF exports to async workers, and cached aggregates.",
        result: "Reduced p95 latency from 1.8s to 1.04s (-42%) and cut database CPU utilization in half.",
      },
      {
        id: "star-2",
        title: "Zero-Regression CI Pipeline with Automated E2E Gates",
        competency: "Quality & Engineering Rigor",
        situation: "Frequent manual hotfixes were reaching production during bi-weekly releases.",
        task: "Establish automated verification before merge without slowing down daily PR velocity.",
        action: "Implemented GitHub Actions matrix checks, TypeScript strict builds, unit suites, and headless Playwright smoke flows.",
        result: "Reduced post-release hotfixes by 60% and enabled confident daily deployments.",
      },
    ],
    aiConfig: {
      provider: "heuristic",
      model: "claude-sonnet-4-20250514",
    },
  };
}

export function createStarterSalaryData(): SalaryDataset {
  return {
    metadata: {
      source: "Starter Sample Benchmark Index (100 = Market Median)",
      index_baseline: 100,
      index_label: "Market Index",
      baseline_description: "100 represents market median base compensation",
    },
    companies: [
      {
        company: "Northstar Cloud",
        city: "London",
        categories: {
          "Software Engineering": { count: 48, index: 112.4 },
          Overall: { count: 120, index: 108.0 },
        },
      },
      {
        company: "Acme AI Labs",
        city: "Remote",
        categories: {
          "AI & Platform Engineering": { count: 32, index: 121.5 },
          Overall: { count: 75, index: 118.2 },
        },
      },
      {
        company: "FinLedger Systems",
        city: "Manchester",
        categories: {
          "Full-Stack Engineering": { count: 29, index: 103.5 },
          Overall: { count: 90, index: 101.2 },
        },
      },
      {
        company: "GreenGrid Energy",
        city: "Copenhagen",
        categories: {
          "Data & Cloud": { count: 64, index: 115.0 },
          Overall: { count: 210, index: 111.0 },
        },
      },
    ],
  };
}

function createStarterApplications(): ApplicationRecord[] {
  const today = new Date();
  const daysAgo = (n: number) => {
    const d = new Date(today.getTime() - n * 86_400_000);
    return d.toISOString().slice(0, 10);
  };
  const daysAhead = (n: number) => {
    const d = new Date(today.getTime() + n * 86_400_000);
    return d.toISOString().slice(0, 10);
  };

  return [
    {
      id: "app-demo-1",
      key: "acme-ai-labs_senior-typescript-engineer",
      date: daysAgo(14),
      company: "Acme AI Labs",
      sector: "AI Startups",
      role: "Senior TypeScript Engineer",
      roleType: "Full-Time",
      channel: "Direct ATS (Greenhouse)",
      status: "interview",
      contactPerson: "Elena Vance",
      fitRating: "88/100 (Strong Fit)",
      notes: `${daysAgo(14)}: Applied via Greenhouse\n${daysAgo(6)}: Technical screen scheduled`,
      sourceUrl: "https://boards.greenhouse.io/acme/jobs/1234567",
      deadline: daysAhead(10),
      stagesReached: ["Application screen", "Recruiter screen", "Technical round"],
      postingText:
        "We are hiring a Senior TypeScript Engineer to build Next.js, React, PostgreSQL, and AI workflow automation products.",
      followupsSent: 0,
      updatedAt: new Date().toISOString(),
    },
    {
      id: "app-demo-2",
      key: "greengrid-energy_full-stack-nextjs-developer",
      date: daysAgo(18),
      company: "GreenGrid Energy",
      sector: "Climate Tech",
      role: "Full-Stack Next.js Developer",
      roleType: "Full-Time",
      channel: "LinkedIn",
      status: "applied",
      contactPerson: "Henrik Lind",
      fitRating: "82/100 (Strong Fit)",
      notes: `${daysAgo(18)}: Submitted tailored CV + cover letter`,
      sourceUrl: "https://www.linkedin.com/jobs/view/99887766",
      deadline: daysAhead(4),
      stagesReached: ["Application screen"],
      postingText:
        "Looking for a Full-Stack Developer skilled in TypeScript, Next.js, Tailwind CSS, Docker, and cloud telemetry.",
      followupsSent: 0,
      updatedAt: new Date().toISOString(),
    },
    {
      id: "app-demo-3",
      key: "nimbus-devtools_platform-software-engineer",
      date: daysAgo(35),
      company: "Nimbus DevTools",
      sector: "Developer Tools",
      role: "Platform Software Engineer",
      roleType: "Full-Time",
      channel: "Company Website",
      status: "rejected",
      contactPerson: "Hiring Team",
      fitRating: "68/100 (Moderate Fit)",
      notes: `${daysAgo(35)}: Applied\n${daysAgo(21)}: Completed recruiter call; feedback cited Kubernetes depth`,
      sourceUrl: "https://jobs.lever.co/nimbus/abc123",
      deadline: "",
      stagesReached: ["Application screen", "Recruiter screen"],
      postingText:
        "Seeking a Platform Engineer with Kubernetes, Go, Terraform, and TypeScript experience.",
      followupsSent: 1,
      updatedAt: new Date().toISOString(),
    },
  ];
}

export function createStarterWorkspace(): WorkspaceData {
  return {
    profile: createStarterProfile(),
    scrapedJobs: {},
    applications: createStarterApplications(),
    salaryData: createStarterSalaryData(),
    interviewPacks: {},
  };
}

async function atomicWriteJson(filePath: string, data: unknown): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmp, filePath);
}

export async function readSecrets(): Promise<SecretKeys> {
  try {
    const raw = await fs.readFile(SECRETS_FILE, "utf8");
    return JSON.parse(raw) as SecretKeys;
  } catch {
    return {};
  }
}

export async function writeSecrets(secrets: SecretKeys): Promise<void> {
  await atomicWriteJson(SECRETS_FILE, secrets);
}

export function maskSecret(key?: string): string {
  if (!key || key.length < 8) return key ? "••••••••" : "";
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

export async function loadWorkspace(): Promise<WorkspaceData> {
  try {
    const raw = await fs.readFile(WORKSPACE_FILE, "utf8");
    const parsed = JSON.parse(raw) as WorkspaceData;
    return parsed;
  } catch {
    const starter = createStarterWorkspace();
    await atomicWriteJson(WORKSPACE_FILE, starter);
    return starter;
  }
}

export async function saveWorkspace(data: WorkspaceData): Promise<void> {
  const sanitized: WorkspaceData = {
    ...data,
    profile: {
      ...data.profile,
      aiConfig: {
        provider: data.profile.aiConfig?.provider ?? "heuristic",
        model: data.profile.aiConfig?.model ?? "claude-sonnet-4-20250514",
      },
    },
  };
  await atomicWriteJson(WORKSPACE_FILE, sanitized);
}
