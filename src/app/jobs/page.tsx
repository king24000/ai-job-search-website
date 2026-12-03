"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  ExternalLink,
  Globe,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { ScrapedJob } from "@/lib/types";

type BoardSource =
  | "wellfound"
  | "himalayas"
  | "weworkremotely"
  | "hackernews"
  | "arbeitnow"
  | "greenhouse";

export default function JobsPage() {
  const [jobs, setJobs] = useState<ScrapedJob[]>([]);
  const [source, setSource] = useState<BoardSource>("himalayas");
  const [boardSlug, setBoardSlug] = useState("vercel");
  const [query, setQuery] = useState("");
  const [manualTitle, setManualTitle] = useState("");
  const [manualCompany, setManualCompany] = useState("");
  const [manualUrl, setManualUrl] = useState("");
  const [manualDesc, setManualDesc] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const load = async () => {
    const res = await fetch("/api/scrape");
    const json = (await res.json()) as { jobs: ScrapedJob[] };
    setJobs(json.jobs ?? []);
  };

  useEffect(() => {
    void load();
  }, []);

  const runScrape = async (overrideSource?: BoardSource) => {
    const activeSource = overrideSource ?? source;
    if (overrideSource) setSource(overrideSource);
    setBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const res = await fetch("/api/scrape", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mode: "board",
          source: activeSource,
          query,
          boardSlug: activeSource === "greenhouse" ? boardSlug : undefined,
          limit: 12,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Scrape failed");
      setJobs(json.jobs);
      setStatusMsg(
        `[${activeSource}] Fetched ${json.summary.fetched}: ${json.summary.added} new added, ${json.summary.alreadySeen} already seen, ${json.summary.alreadyApplied} already applied.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to scrape");
    } finally {
      setBusy(false);
    }
  };

  const addManualJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const res = await fetch("/api/scrape", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mode: "manual",
          title: manualTitle,
          company: manualCompany,
          url: manualUrl || undefined,
          description: manualDesc,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not add job");
      setJobs(json.jobs);
      setManualTitle("");
      setManualCompany("");
      setManualUrl("");
      setManualDesc("");
      setStatusMsg("Job cleaned by posting_guard & added to queue.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to add job");
    } finally {
      setBusy(false);
    }
  };

  const runRank = async (rescoreAll = false) => {
    setBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const res = await fetch("/api/rank", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rescoreAll }),
      });
      const json = await res.json();
      setJobs(json.jobs);
      setStatusMsg(
        `Ranked ${json.summary.scored} jobs (${json.summary.vetoed} vetoed, ${json.summary.expired} expired).`
      );
    } finally {
      setBusy(false);
    }
  };

  const deleteJob = async (key: string) => {
    const res = await fetch(`/api/scrape?key=${encodeURIComponent(key)}`, { method: "DELETE" });
    const json = await res.json();
    setJobs(json.jobs);
  };

  const sendToApply = (job: ScrapedJob) => {
    window.sessionStorage.setItem(
      "prefill-apply",
      JSON.stringify({
        company: job.company,
        roleTitle: job.title,
        location: job.location,
        url: job.url,
        postingText: job.description,
      })
    );
  };

  const qEncoded = encodeURIComponent(query.trim() || "software engineer");

  const topSixPortals = [
    {
      rank: 1,
      name: "HiringCafe",
      type: "browser" as const,
      note: "Cloudflare protected — open in browser & paste role",
      url: "https://hiringcafe.com/",
    },
    {
      rank: 2,
      name: "Wellfound",
      type: "auto" as const,
      source: "wellfound" as BoardSource,
      note: "Public /jobs feed (robots.txt allowed)",
      url: "https://wellfound.com/jobs",
    },
    {
      rank: 3,
      name: "Himalayas",
      type: "auto" as const,
      source: "himalayas" as BoardSource,
      note: "Official JSON API (robots.txt allowed)",
    },
    {
      rank: 4,
      name: "Y Combinator Jobs",
      type: "auto" as const,
      source: "hackernews" as BoardSource,
      note: "YC Startup Feed API + workatastartup.com",
      url: "https://www.workatastartup.com/jobs",
    },
    {
      rank: 5,
      name: "We Work Remotely",
      type: "auto" as const,
      source: "weworkremotely" as BoardSource,
      note: "Official RSS Feed (robots.txt allowed)",
    },
    {
      rank: 6,
      name: "Welcome to the Jungle",
      type: "browser" as const,
      note: "robots.txt blocks query scraping — open in browser",
      url: `https://www.welcometothejungle.com/en/jobs?query=${qEncoded}`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Job Discovery &amp; Batch Ranking</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Top 6 Job Portals hub, live `robots.txt`-compliant auto-scraping, SHA-256 deduplication, and `/rank` scoring
          </p>
        </div>
        <button
          type="button"
          disabled={busy || jobs.length === 0}
          onClick={() => void runRank(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50"
        >
          <BarChart3 className="h-4 w-4" />
          Run /rank Batch Scoring
        </button>
      </div>

      {/* Top 6 Portals Hub */}
      <div className="card-surface p-5 space-y-3">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-semibold">Top 6 Job Portals</h2>
          <span className="text-xs text-[var(--text-muted)]">
            Green badges auto-scrape inside the app; gray links open directly in browser (Cloudflare / robots.txt respected)
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {topSixPortals.map((p) => (
            <div
              key={p.rank}
              className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-800 text-[11px] font-bold text-white dark:bg-teal-700">
                    {p.rank}
                  </span>
                  <span className="truncate text-sm font-semibold">{p.name}</span>
                </div>
                <p className="mt-1 truncate text-[11px] text-[var(--text-muted)]">{p.note}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {p.type === "auto" ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runScrape(p.source)}
                    className="rounded bg-teal-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                  >
                    Scrape
                  </button>
                ) : null}
                {p.url ? (
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-muted)]"
                  >
                    Open <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Scrape Controls */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card-surface p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-teal-600" />
            <h2 className="text-base font-semibold">Live Public Job Boards (/scrape)</h2>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <select
              value={source}
              onChange={(e) => setSource(e.target.value as BoardSource)}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            >
              <option value="himalayas">Himalayas (Remote API)</option>
              <option value="wellfound">Wellfound (Startup Jobs)</option>
              <option value="weworkremotely">We Work Remotely (RSS)</option>
              <option value="hackernews">Y Combinator / HN Jobs</option>
              <option value="arbeitnow">Arbeitnow (EU / Remote)</option>
              <option value="greenhouse">Greenhouse Company Board</option>
            </select>
            {source === "greenhouse" && (
              <input
                type="text"
                value={boardSlug}
                onChange={(e) => setBoardSlug(e.target.value)}
                placeholder="Board slug (e.g. vercel, stripe)"
                className="w-full sm:w-40 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            )}
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter keyword (leave blank for all)"
              className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void runScrape()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-700 disabled:opacity-50"
            >
              <Search className="h-4 w-4" />
              {busy ? "Fetching..." : "Scrape"}
            </button>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Leave keyword blank to fetch latest jobs, or enter e.g. `React`, `TypeScript`, `Engineer`.
          </p>
        </div>

        {/* Manual / Paste Add */}
        <form onSubmit={addManualJob} className="card-surface p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-teal-600" />
            <h2 className="text-base font-semibold">Paste Job from Browser Portals</h2>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              required
              type="text"
              placeholder="Company"
              value={manualCompany}
              onChange={(e) => setManualCompany(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
            />
            <input
              required
              type="text"
              placeholder="Job Title"
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
            />
            <input
              type="url"
              placeholder="Source URL (optional)"
              value={manualUrl}
              onChange={(e) => setManualUrl(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
            />
          </div>
          <textarea
            required
            rows={2}
            placeholder="Paste job description copied from HiringCafe / Wellfound / Welcome to the Jungle..."
            value={manualDesc}
            onChange={(e) => setManualDesc(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg border border-[var(--border)] px-3.5 py-1.5 text-xs font-semibold hover:bg-[var(--surface-muted)]"
          >
            Add to Queue
          </button>
        </form>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-teal-500/40 bg-teal-500/10 px-4 py-2.5 text-sm text-teal-700 dark:text-teal-300">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-600 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Results List */}
      <div className="space-y-3">
        {jobs.length === 0 ? (
          <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
            No scraped jobs yet. Click &ldquo;Scrape&rdquo; on Himalayas, Y Combinator Jobs, or We Work Remotely above!
          </div>
        ) : (
          jobs.map((job) => (
            <div key={job.key} className="card-surface p-4 space-y-2">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold">{job.title}</h3>
                    <span className="rounded bg-[var(--surface-muted)] px-2 py-0.5 text-xs font-medium">
                      {job.company}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">{job.location}</span>
                    {job.rankScore !== undefined && (
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-bold ${
                          job.status === "vetoed"
                            ? "bg-rose-500/15 text-rose-600"
                            : job.rankScore >= 75
                              ? "bg-emerald-500/15 text-emerald-600"
                              : "bg-amber-500/15 text-amber-600"
                        }`}
                      >
                        {job.status === "vetoed" ? "VETOED" : `${job.rankScore}/100 (${job.recommendation})`}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1">
                      {job.guardVerdict?.includes("⚠") ? (
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                      ) : (
                        <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />
                      )}
                      {job.guardVerdict ?? "clean"}
                    </span>
                    <span>Portal: {job.portal}</span>
                    {job.deadline && <span>Deadline: {job.deadline}</span>}
                    {job.languageNote && <span>Lang Gate: {job.languageGate}</span>}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={job.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
                  >
                    View <ExternalLink className="h-3 w-3" />
                  </a>
                  <Link
                    href="/apply"
                    onClick={() => sendToApply(job)}
                    className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    Tailor in /apply <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => void deleteJob(job.key)}
                    className="rounded-lg border border-[var(--border)] p-1.5 text-[var(--text-muted)] hover:text-rose-500"
                    title="Remove"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {(job.strengths?.length || job.gaps?.length) ? (
                <div className="grid grid-cols-1 gap-2 pt-2 text-xs sm:grid-cols-2 border-t border-[var(--border)]">
                  <div>
                    <span className="font-semibold text-emerald-600">Strengths: </span>
                    {job.strengths?.join("; ") || "—"}
                  </div>
                  <div>
                    <span className="font-semibold text-amber-600">Gaps / Gates: </span>
                    {job.gaps?.join("; ") || "None detected"}
                  </div>
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
