"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Search,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type { AnalyticsSummary } from "@/lib/types";

interface DashboardResponse {
  analytics: AnalyticsSummary;
  jobsSummary: {
    totalScraped: number;
    newCount: number;
    rankedCount: number;
    vetoedCount: number;
  };
  candidateName: string;
  aiProvider: string;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/analytics")
      .then((r) => r.json())
      .then((json: DashboardResponse) => setData(json))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 animate-pulse rounded bg-[var(--surface-muted)]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="card-surface h-28 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const { analytics, jobsSummary, candidateName, aiProvider } = data;
  const maxSector = Math.max(1, ...analytics.sectors.map((s) => s.count));
  const maxChannel = Math.max(1, ...analytics.channels.map((c) => c.count));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Job Search Command Center</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Candidate: <span className="font-medium text-[var(--text)]">{candidateName}</span> · AI Engine:{" "}
            <span className="rounded bg-teal-600/15 px-2 py-0.5 text-xs font-semibold text-teal-600 dark:text-teal-300">
              {aiProvider}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/jobs"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm font-medium hover:bg-[var(--surface-muted)]"
          >
            <Search className="h-4 w-4 text-teal-600" />
            Scrape &amp; Rank ({jobsSummary.totalScraped})
          </Link>
          <Link
            href="/apply"
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-teal-700"
          >
            <FileText className="h-4 w-4" />
            New Application (/apply)
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card-surface p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            <span>Sent Applications</span>
            <TrendingUp className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-3xl font-bold">{analytics.sentCount}</div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            +{analytics.draftedCount} drafted · {analytics.totalTracked} total
          </p>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            <span>Interview Progress</span>
            <Sparkles className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-3xl font-bold">{analytics.progressRate}</div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {analytics.interviewCount} currently in interview stages
          </p>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            <span>Offers / Hired</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-3xl font-bold">
            {analytics.offerCount + analytics.hiredCount}
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Rejection rate: {analytics.rejectionRate}
          </p>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            <span>Scraped Shortlist</span>
            <Search className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 text-3xl font-bold">{jobsSummary.rankedCount}</div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {jobsSummary.newCount} unranked · {jobsSummary.vetoedCount} vetoed
          </p>
        </div>
      </div>

      {/* Funnel & Status Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card-surface p-5">
          <h2 className="text-base font-semibold">Application Funnel</h2>
          <p className="mb-4 text-xs text-[var(--text-muted)]">
            Conversion across sent applications and interview stages
          </p>
          <div className="space-y-3">
            {analytics.funnel.map((step) => (
              <div key={step.label} className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">{step.label}</span>
                  <span className="text-[var(--text-muted)]">
                    {step.count} ({step.pct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                  <div
                    className="h-full rounded-full bg-teal-600 transition-all"
                    style={{ width: `${step.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card-surface p-5">
          <h2 className="text-base font-semibold">Status Distribution</h2>
          <p className="mb-4 text-xs text-[var(--text-muted)]">Current pipeline snapshot</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Object.entries(analytics.statusCounts).map(([bucket, count]) => (
              <div
                key={bucket}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3"
              >
                <div className="text-xs text-[var(--text-muted)]">{bucket}</div>
                <div className="mt-1 text-xl font-bold">{count}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sectors, Channels & Follow-ups */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card-surface p-5">
          <h2 className="mb-3 text-base font-semibold">By Sector</h2>
          {analytics.sectors.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No sent applications yet.</p>
          ) : (
            <div className="space-y-2.5">
              {analytics.sectors.map((s) => (
                <div key={s.label}>
                  <div className="flex justify-between text-xs font-medium">
                    <span>{s.label}</span>
                    <span>{s.count}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-[var(--surface-muted)]">
                    <div
                      className="h-full rounded-full bg-sky-500"
                      style={{ width: `${(s.count / maxSector) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card-surface p-5">
          <h2 className="mb-3 text-base font-semibold">By Channel</h2>
          {analytics.channels.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No sent applications yet.</p>
          ) : (
            <div className="space-y-2.5">
              {analytics.channels.map((c) => (
                <div key={c.label}>
                  <div className="flex justify-between text-xs font-medium">
                    <span>{c.label}</span>
                    <span>{c.count}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-[var(--surface-muted)]">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{ width: `${(c.count / maxChannel) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card-surface p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold">Follow-Up Watchlist</h2>
            <Link href="/tracker" className="text-xs font-medium text-teal-600 hover:underline">
              Open Tracker
            </Link>
          </div>
          {analytics.waitingLongest.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">All open applications are fresh.</p>
          ) : (
            <div className="space-y-2">
              {analytics.waitingLongest.slice(0, 4).map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between rounded-lg border border-[var(--border)] px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-semibold">{w.company}</div>
                    <div className="text-[var(--text-muted)]">{w.role}</div>
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        w.daysQuiet >= 10 ? "text-amber-600 dark:text-amber-400" : "text-[var(--text-muted)]"
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      {w.daysQuiet}d quiet
                    </span>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {w.followupsSent}/2 follow-ups
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Upcoming Deadlines */}
      {analytics.upcomingDeadlines.length > 0 && (
        <div className="card-surface p-5">
          <div className="mb-3 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-amber-500" />
            <h2 className="text-base font-semibold">Application Deadlines</h2>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {analytics.upcomingDeadlines.map((d) => (
              <Link
                key={d.id}
                href="/tracker"
                className="flex items-center justify-between rounded-lg border border-[var(--border)] p-3 text-xs hover:bg-[var(--surface-muted)]"
              >
                <div>
                  <div className="font-semibold">{d.company}</div>
                  <div className="text-[var(--text-muted)]">{d.role}</div>
                </div>
                <div className="text-right">
                  <div
                    className={`font-semibold ${
                      d.daysLeft < 0
                        ? "text-rose-600"
                        : d.daysLeft <= 7
                          ? "text-amber-600"
                          : "text-teal-600"
                    }`}
                  >
                    {d.daysLeft < 0 ? `Expired (${d.deadline})` : `${d.daysLeft}d left (${d.deadline})`}
                  </div>
                  <span className="inline-flex items-center gap-0.5 text-[10px] text-[var(--text-muted)]">
                    Manage <ArrowRight className="h-3 w-3" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
