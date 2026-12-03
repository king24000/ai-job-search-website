"use client";

import React, { useEffect, useState } from "react";
import { BookOpen, GraduationCap, RefreshCw } from "lucide-react";
import type { UpskillReport } from "@/lib/types";

export default function UpskillPage() {
  const [report, setReport] = useState<UpskillReport | null>(null);
  const [extraPosting, setExtraPosting] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const res = await fetch("/api/upskill");
    const json = (await res.json()) as { report: UpskillReport };
    setReport(json.report);
  };

  useEffect(() => {
    void load();
  }, []);

  const refresh = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/upskill", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ extraPostingText: extraPosting }),
      });
      const json = (await res.json()) as { report: UpskillReport };
      setReport(json.report);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Skill Gap Heatmap &amp; Learning Plan (/upskill)</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Cross-analyzes tracked applications and ranked postings against your profile
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void refresh()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Re-Analyze Gaps
        </button>
      </div>

      <div className="card-surface p-4 space-y-2">
        <label className="block text-xs font-semibold uppercase text-[var(--text-muted)]">
          Optional: Include a Target Job Posting URL/Text in Analysis
        </label>
        <textarea
          rows={3}
          placeholder="Paste a dream job description here to factor its stack into the heatmap..."
          value={extraPosting}
          onChange={(e) => setExtraPosting(e.target.value)}
          className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2.5 text-sm"
        />
      </div>

      {report && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="card-surface p-5 space-y-4 lg:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-teal-600" />
                Prioritized Skill Gaps ({report.jobsAnalyzed} postings analyzed)
              </h2>
            </div>

            {report.gaps.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">
                No major skill gaps detected across your current postings.
              </p>
            ) : (
              <div className="space-y-3">
                {report.gaps.map((g) => (
                  <div key={g.skill} className="rounded-lg border border-[var(--border)] p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-bold uppercase text-sm">{g.skill}</span>
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                            g.priority === "High"
                              ? "bg-rose-500/15 text-rose-600"
                              : g.priority === "Medium"
                                ? "bg-amber-500/15 text-amber-600"
                                : "bg-sky-500/15 text-sky-600"
                          }`}
                        >
                          {g.priority} Priority
                        </span>
                      </div>
                      <span className="text-xs text-[var(--text-muted)]">
                        Requested in {g.frequency} role(s) · ~{g.estimatedHours}h
                      </span>
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      Roles: {g.roles.join(", ")}
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {g.resources.map((r, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 rounded bg-[var(--surface-muted)] px-2 py-1 text-xs"
                        >
                          <BookOpen className="h-3 w-3 text-teal-600" />
                          {r.title}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card-surface p-5 space-y-3 h-fit">
            <h2 className="text-base font-semibold">Recommended Study Roadmap</h2>
            <div className="space-y-2.5">
              {report.weeklyPlan.map((step, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3 text-xs leading-relaxed"
                >
                  {step}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
