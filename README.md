# AI Job Search — TypeScript & Next.js Full-Stack Web App

A full-stack **TypeScript + Next.js (App Router) + Tailwind CSS** SaaS web interface built from the `ai-job-search-master` framework.

## Features

- **Command Center Dashboard (`/`)**: Live KPI strip, conversion funnel, status distribution, sector & channel charts, follow-up watchlist, and deadline alerts.
- **Scrape & Rank (`/jobs`)**: Live public job board scraping (Remotive, Arbeitnow), manual job capture, SHA-256 canonical deduplication (`job-key.ts`), SSRF/robots.txt validation (`robots-ssrf.ts`), prompt-injection sanitization (`posting-guard.ts`), and batch `/rank` scoring.
- **Application Studio (`/apply`)**: Posting integrity gate, official ATS source-host verification, Eligibility/Permit/Language/Location gates, 5-dimension fit scoring, Drafter-Reviewer pipeline (supports Anthropic Claude, OpenAI, Google Gemini, or offline Smart Heuristic mode), Echo-Trap & Grounding audit, Live A4 CV & Cover Letter previews, binary PDF export (via local Chromium/Edge), and `.tex` LaTeX export (`moderncv` & `cover.cls`).
- **Pipeline Tracker & Outcomes (`/tracker`)**: Filterable application tracker, interview stage checklist, grounded follow-up draft generator (2-cap rule), 60-day stale sweep, and `job_search_tracker.csv` import/export.
- **Interview Coach (`/interview`)**: Stage-specific prep packs with STAR mappings, honest gap bridges, and interactive mock answer evaluator.
- **Skill Gap Heatmap (`/upskill`)**: Aggregates missing skills across tracked & ranked roles into a prioritized learning roadmap.
- **Salary Lookup (`/salary`)**: Fuzzy company/city salary index lookup and `salary_data.json` import.
- **Profile & AI Setup (`/setup`)**: Full candidate profile editor, language gate table, work authorization, and AI provider configuration.

## Getting Started

```bash
cd ai-job-search-web
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Checks & Tests

```bash
npm run typecheck
npm test
npm run build
```
