export type ApplicationStatus =
  | "drafted"
  | "applied"
  | "interview"
  | "offer"
  | "hired"
  | "rejected"
  | "no_response"
  | "offer_declined"
  | "withdrawn";

export type StatusBucket =
  | "Drafted"
  | "Active"
  | "Interview"
  | "Offer"
  | "Hired"
  | "Rejected/Closed";

export type GateVerdict = "PASS" | "FLAG" | "FAIL";

export type AIProviderType = "heuristic" | "anthropic" | "openai" | "gemini";

export interface LanguageSkill {
  language: string;
  level: string;
}

export interface ExperienceItem {
  id: string;
  title: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
  bullets: string[];
}

export interface EducationItem {
  id: string;
  degree: string;
  field: string;
  institution: string;
  startYear: string;
  endYear: string;
  thesis?: string;
  topics?: string;
}

export interface CertificationItem {
  name: string;
  hours?: string;
  completedDate?: string;
}

export interface StarExample {
  id: string;
  title: string;
  competency: string;
  situation: string;
  task: string;
  action: string;
  result: string;
}

export interface CandidateProfile {
  name: string;
  email: string;
  phone: string;
  city: string;
  country: string;
  commuteConstraints: string;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl?: string;
  cvLanguage: string;
  employmentStatus: string;
  linkedinHeadline: string;
  workAuthorization: string[];
  permitLimits: string[];
  languages: LanguageSkill[];
  education: EducationItem[];
  experience: ExperienceItem[];
  primarySkills: string[];
  secondarySkills: string[];
  domainExpertise: string[];
  softwareTools: string[];
  certifications: CertificationItem[];
  publications: string[];
  awards: string[];
  behavioralTraits: string[];
  strengths: string;
  growthAreas: string;
  idealEnvironment: string;
  careerGoals: string[];
  energizingTasks: string[];
  drainingTasks: string[];
  targetSectors: string[];
  dealBreakers: string[];
  searchQueries: string[];
  starExamples: StarExample[];
  aiConfig: {
    provider: AIProviderType;
    model: string;
    anthropicApiKey?: string;
    openaiApiKey?: string;
    geminiApiKey?: string;
  };
}

export interface SourceHostClassification {
  category: "official_ats" | "portal_board" | "unverified";
  host: string;
  matchedDomain?: string;
  warning?: string;
}

export interface PostingGuardResult {
  refused: boolean;
  hasWarning: boolean;
  verdict: string;
  hiddenBlockCount: number;
  hiddenExcerpts: string[];
  invisibleCounts: Record<string, number>;
  invisibleText: string[];
  instructionLines: string[];
  hiddenUrls: string[];
  mixedScriptWords: string[];
  cleanedText: string;
}

export interface SalaryCategoryMetric {
  count?: number;
  index?: number | string;
}

export interface SalaryEntry {
  company: string;
  city?: string;
  categories: Record<string, SalaryCategoryMetric>;
}

export interface SalaryDataset {
  metadata: {
    source?: string;
    index_baseline: number;
    index_label: string;
    baseline_description?: string;
  };
  companies: SalaryEntry[];
}

export interface SalaryLookupMatch {
  company: string;
  city?: string;
  matchType: "exact" | "normalized" | "fuzzy";
  score: number;
  indexBaseline: number;
  indexLabel: string;
  categories: Array<{
    name: string;
    count?: number;
    index?: number | string;
    deltaPercent?: number;
  }>;
}

export interface FitEvaluation {
  eligibilityGate: { verdict: GateVerdict; reason: string };
  permitTimingGate: { verdict: GateVerdict; reason: string };
  languageGate: { verdict: GateVerdict; reason: string };
  locationGate: { verdict: GateVerdict; reason: string };
  dimensions: {
    technicalSkills: number;
    experienceMatch: number;
    behavioralFit: number;
    careerAlignment: number;
  };
  overallScore: number;
  recommendation: "Strong Fit" | "Moderate Fit" | "Weak Fit" | "Vetoed";
  strengths: string[];
  gaps: string[];
  matchedKeywords: string[];
  missingKeywords: string[];
  salaryBenchmark?: SalaryLookupMatch | null;
  summary: string;
}

export interface ScrapedJob {
  key: string;
  title: string;
  company: string;
  location: string;
  url: string;
  portal: string;
  description: string;
  deadline?: string;
  scrapedAt: string;
  status: "new" | "ranked" | "vetoed" | "expired" | "unreachable" | "applied";
  rankScore?: number;
  recommendation?: FitEvaluation["recommendation"];
  strengths?: string[];
  gaps?: string[];
  guardVerdict?: string;
  languageGate?: GateVerdict;
  languageNote?: string;
  eligibilityVerdict?: GateVerdict;
  sourceHost?: SourceHostClassification;
}

export interface TailoredCV {
  fullName: string;
  firstName: string;
  lastName: string;
  headline: string;
  address: string;
  phone: string;
  email: string;
  linkedinUrl: string;
  githubUrl: string;
  profileStatement: string;
  competencies: Array<{ category: string; items: string }>;
  experience: ExperienceItem[];
  education: EducationItem[];
  certifications: CertificationItem[];
  publications: string[];
  awards: string[];
  languages: LanguageSkill[];
}

export interface TailoredCoverLetter {
  candidateName: string;
  candidateMeta: string;
  companyName: string;
  companyAddress: string;
  dateStr: string;
  salutation: string;
  openingParagraph: string;
  bodyParagraphs: string[];
  highlights: string[];
  closingParagraph: string;
  signOff: string;
  signature: string;
  language: string;
}

export interface ReviewCritique {
  reviewerMode: string;
  groundingIssues: string[];
  echoTrapFlags: string[];
  suggestedImprovements: string[];
  companyResearchNotes: string;
  revisedApplied: boolean;
}

export interface ApplicationRecord {
  id: string;
  key: string;
  date: string;
  company: string;
  sector: string;
  role: string;
  roleType: string;
  channel: string;
  status: ApplicationStatus;
  contactPerson: string;
  fitRating: string;
  notes: string;
  sourceUrl: string;
  deadline: string;
  stagesReached: string[];
  postingText: string;
  evaluation?: FitEvaluation;
  cvData?: TailoredCV;
  coverLetterData?: TailoredCoverLetter;
  reviewCritique?: ReviewCritique;
  followupsSent: number;
  followupDrafts?: Array<{ date: string; channel: string; text: string }>;
  updatedAt: string;
}

export interface InterviewPrepPack {
  applicationId: string;
  company: string;
  role: string;
  stage: string;
  generatedAt: string;
  companyBrief: string;
  likelyQuestions: Array<{
    question: string;
    whyAsked: string;
    suggestedStarId?: string;
    talkingPoints: string[];
  }>;
  gapBridges: Array<{
    gap: string;
    honestBridge: string;
  }>;
  questionsToAsk: string[];
}

export interface UpskillGapItem {
  skill: string;
  frequency: number;
  priority: "High" | "Medium" | "Low";
  roles: string[];
  estimatedHours: number;
  resources: Array<{ title: string; type: string; url?: string }>;
}

export interface UpskillReport {
  generatedAt: string;
  jobsAnalyzed: number;
  gaps: UpskillGapItem[];
  weeklyPlan: string[];
}

export interface AnalyticsSummary {
  totalTracked: number;
  sentCount: number;
  draftedCount: number;
  activeCount: number;
  interviewCount: number;
  offerCount: number;
  hiredCount: number;
  closedCount: number;
  progressRate: string;
  rejectionRate: string;
  statusCounts: Record<StatusBucket, number>;
  funnel: Array<{ label: string; count: number; pct: number }>;
  sectors: Array<{ label: string; count: number }>;
  channels: Array<{ label: string; count: number }>;
  timelineGranularity: "week" | "month" | "year";
  timeline: Array<{ label: string; count: number }>;
  waitingLongest: Array<{
    id: string;
    company: string;
    role: string;
    daysQuiet: number;
    followupsSent: number;
    status: ApplicationStatus;
  }>;
  upcomingDeadlines: Array<{
    id: string;
    company: string;
    role: string;
    deadline: string;
    daysLeft: number;
    status: ApplicationStatus;
  }>;
}

export interface WorkspaceData {
  profile: CandidateProfile;
  scrapedJobs: Record<string, ScrapedJob>;
  applications: ApplicationRecord[];
  salaryData: SalaryDataset;
  interviewPacks: Record<string, InterviewPrepPack>;
  upskillReport?: UpskillReport;
}
