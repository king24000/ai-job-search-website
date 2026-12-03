"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCode2,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type {
  FitEvaluation,
  PostingGuardResult,
  ReviewCritique,
  SourceHostClassification,
  TailoredCoverLetter,
  TailoredCV,
} from "@/lib/types";

interface ApplyResponse {
  guard: PostingGuardResult;
  sourceHost: SourceHostClassification | null;
  cleanedPosting: string;
  evaluation: FitEvaluation;
  cv?: TailoredCV;
  coverLetter?: TailoredCoverLetter;
  critique?: ReviewCritique;
  latex?: { cv: string; coverLetter: string };
  savedApplication?: { id: string; status: string } | null;
}

export default function ApplyStudioPage() {
  const [company, setCompany] = useState("Acme AI Labs");
  const [roleTitle, setRoleTitle] = useState("Senior TypeScript Engineer");
  const [location, setLocation] = useState("Remote / London");
  const [url, setUrl] = useState("https://boards.greenhouse.io/acme/jobs/1234567");
  const [postingText, setPostingText] = useState(
    "We are looking for a Senior TypeScript Engineer to build high-throughput SaaS dashboards with Next.js, React, Node.js, PostgreSQL, Tailwind CSS, and Docker. Familiarity with AI workflows and Playwright testing is a strong plus. English required."
  );
  const [contactPerson, setContactPerson] = useState("");
  const [deadline, setDeadline] = useState("");
  const [saveAsStatus, setSaveAsStatus] = useState<"" | "drafted" | "applied">("drafted");

  const [loading, setLoading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState<"" | "cv" | "cover_letter">("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<ApplyResponse | null>(null);
  const [activeTab, setActiveTab] = useState<"evaluation" | "cv" | "cover" | "latex">("evaluation");

  useEffect(() => {
    const raw = window.sessionStorage.getItem("prefill-apply");
    if (raw) {
      try {
        const pre = JSON.parse(raw) as {
          company?: string;
          roleTitle?: string;
          location?: string;
          url?: string;
          postingText?: string;
        };
        if (pre.company) setCompany(pre.company);
        if (pre.roleTitle) setRoleTitle(pre.roleTitle);
        if (pre.location) setLocation(pre.location);
        if (pre.url) setUrl(pre.url);
        if (pre.postingText) setPostingText(pre.postingText);
        window.sessionStorage.removeItem("prefill-apply");
      } catch {
        // ignore invalid prefill
      }
    }
  }, []);

  const runWorkflow = async (action: "inspect" | "draft") => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/apply", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action,
          company,
          roleTitle,
          location,
          url,
          postingText,
          contactPerson,
          deadline,
          saveAsStatus: action === "draft" && saveAsStatus ? saveAsStatus : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Workflow error");
      setResult(json);
      if (action === "draft") setActiveTab("cv");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  };

  const downloadPdf = async (type: "cv" | "cover_letter") => {
    if (!result?.cv && !result?.coverLetter) return;
    setPdfLoading(type);
    setError("");
    try {
      const res = await fetch("/api/export/pdf", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type,
          cv: result.cv,
          coverLetter: result.coverLetter,
          filename: `${type}_${company}_${roleTitle}.pdf`.toLowerCase().replace(/\s+/g, "_"),
        }),
      });
      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || "PDF export failed");
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = `${type}_${company.toLowerCase().replace(/\s+/g, "_")}.pdf`;
      a.click();
      URL.revokeObjectURL(objUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF export error");
    } finally {
      setPdfLoading("");
    }
  };

  const downloadTex = (content: string, name: string) => {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objUrl;
    a.download = name;
    a.click();
    URL.revokeObjectURL(objUrl);
  };

  return (
    <div className="space-y-6">
      <div className="no-print">
        <h1 className="text-2xl font-bold tracking-tight">Application Studio (/apply)</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Posting integrity gate → Eligibility &amp; Fit scoring → Drafter-Reviewer tailoring → Live A4 PDF &amp; LaTeX export
        </p>
      </div>

      {/* Input Panel */}
      <div className="no-print card-surface p-5 space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            placeholder="Company Name"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
          />
          <input
            type="text"
            placeholder="Role Title"
            value={roleTitle}
            onChange={(e) => setRoleTitle(e.target.value)}
            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
          />
          <input
            type="text"
            placeholder="Location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
          />
          <input
            type="url"
            placeholder="Posting URL (optional)"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
          />
        </div>

        <textarea
          rows={5}
          placeholder="Paste full job posting text here (or leave empty to fetch from URL via robots.txt + SSRF guard)..."
          value={postingText}
          onChange={(e) => setPostingText(e.target.value)}
          className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 text-sm"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              placeholder="Contact Person (optional)"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
            />
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
            />
            <select
              value={saveAsStatus}
              onChange={(e) => setSaveAsStatus(e.target.value as "" | "drafted" | "applied")}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
            >
              <option value="drafted">Save to Tracker as Drafted</option>
              <option value="applied">Save to Tracker as Applied</option>
              <option value="">Don&apos;t save yet</option>
            </select>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void runWorkflow("inspect")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium hover:bg-[var(--surface-muted)] disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4 text-teal-600" />
              1. Inspect &amp; Score
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => void runWorkflow("draft")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {loading ? "Running Pipeline..." : "2. Draft & Review"}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="no-print rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-4">
          {/* Tabs */}
          <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
            <div className="flex flex-wrap gap-2">
              {[
                { id: "evaluation", label: "Gate & Fit Evaluation" },
                { id: "cv", label: "Tailored CV Preview", disabled: !result.cv },
                { id: "cover", label: "Cover Letter Preview", disabled: !result.coverLetter },
                { id: "latex", label: "LaTeX Source (.tex)", disabled: !result.latex },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={t.disabled}
                  onClick={() => setActiveTab(t.id as typeof activeTab)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-40 ${
                    activeTab === t.id
                      ? "bg-teal-600 text-white"
                      : "text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {result.cv && result.coverLetter && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
                >
                  <Printer className="h-3.5 w-3.5" /> Print
                </button>
                <button
                  type="button"
                  disabled={pdfLoading !== ""}
                  onClick={() => void downloadPdf("cv")}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600"
                >
                  <Download className="h-3.5 w-3.5" />
                  {pdfLoading === "cv" ? "Rendering..." : "Export CV PDF"}
                </button>
                <button
                  type="button"
                  disabled={pdfLoading !== ""}
                  onClick={() => void downloadPdf("cover_letter")}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600"
                >
                  <Download className="h-3.5 w-3.5" />
                  {pdfLoading === "cover_letter" ? "Rendering..." : "Export Cover PDF"}
                </button>
              </div>
            )}
          </div>

          {/* Evaluation Tab */}
          {activeTab === "evaluation" && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="card-surface p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold">Security &amp; Provenance Gates</h2>
                  <span
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold ${
                      result.guard.hasWarning
                        ? "bg-amber-500/15 text-amber-600"
                        : "bg-emerald-500/15 text-emerald-600"
                    }`}
                  >
                    {result.guard.hasWarning ? (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    )}
                    {result.guard.verdict}
                  </span>
                </div>

                {result.sourceHost && (
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3 text-xs">
                    <strong>Source Host:</strong> {result.sourceHost.host} (
                    {result.sourceHost.category})
                    {result.sourceHost.warning && (
                      <div className="mt-1 text-amber-600">{result.sourceHost.warning}</div>
                    )}
                  </div>
                )}

                <div className="space-y-2 text-sm">
                  {[
                    ["Eligibility Gate", result.evaluation.eligibilityGate],
                    ["Permit Timing Gate", result.evaluation.permitTimingGate],
                    ["Language Gate", result.evaluation.languageGate],
                    ["Location Gate", result.evaluation.locationGate],
                  ].map(([name, gate]) => {
                    const g = gate as { verdict: string; reason: string };
                    return (
                      <div
                        key={name as string}
                        className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border)] p-2.5 text-xs"
                      >
                        <div>
                          <div className="font-semibold">{name as string}</div>
                          <div className="text-[var(--text-muted)]">{g.reason}</div>
                        </div>
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 font-bold ${
                            g.verdict === "PASS"
                              ? "bg-emerald-500/15 text-emerald-600"
                              : g.verdict === "FLAG"
                                ? "bg-amber-500/15 text-amber-600"
                                : "bg-rose-500/15 text-rose-600"
                          }`}
                        >
                          {g.verdict}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="card-surface p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold">5-Dimension Fit Score</h2>
                  <span className="text-2xl font-bold text-teal-600">
                    {result.evaluation.overallScore}/100
                  </span>
                </div>
                <p className="text-sm font-medium">{result.evaluation.summary}</p>
                <div className="space-y-2.5 text-xs">
                  {[
                    ["Technical Skills Match", result.evaluation.dimensions.technicalSkills],
                    ["Experience Match", result.evaluation.dimensions.experienceMatch],
                    ["Behavioral / Culture Fit", result.evaluation.dimensions.behavioralFit],
                    ["Career Alignment", result.evaluation.dimensions.careerAlignment],
                  ].map(([label, score]) => (
                    <div key={label as string}>
                      <div className="flex justify-between font-medium">
                        <span>{label as string}</span>
                        <span>{score as number}/100</span>
                      </div>
                      <div className="mt-1 h-2 rounded-full bg-[var(--surface-muted)]">
                        <div
                          className="h-full rounded-full bg-teal-600"
                          style={{ width: `${score as number}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {result.critique && (
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3 text-xs space-y-1.5">
                    <div className="font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                      Reviewer &amp; Echo-Trap Audit ({result.critique.reviewerMode})
                    </div>
                    {result.critique.echoTrapFlags.length > 0 && (
                      <div className="text-amber-600 flex items-start gap-1">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>Echo traps: {result.critique.echoTrapFlags.join(" | ")}</span>
                      </div>
                    )}
                    <ul className="list-disc pl-4 space-y-0.5 text-[var(--text-muted)]">
                      {result.critique.suggestedImprovements.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* CV Preview */}
          {activeTab === "cv" && result.cv && (
            <div className="mx-auto max-w-[210mm] rounded-lg border border-slate-300 bg-white p-10 text-slate-900 shadow-sm">
              <div className="border-b-2 border-blue-700 pb-3">
                <h2 className="text-3xl font-bold text-blue-700">{result.cv.fullName}</h2>
                <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-600">
                  <span>{result.cv.address}</span>
                  <span>{result.cv.phone}</span>
                  <span>{result.cv.email}</span>
                  <span>{result.cv.linkedinUrl}</span>
                  <span>{result.cv.githubUrl}</span>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-slate-700">
                {result.cv.profileStatement}
              </p>

              <h3 className="mt-5 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider text-blue-700">
                Core Competencies
              </h3>
              <ul className="mt-2 space-y-1 text-sm">
                {result.cv.competencies.map((c) => (
                  <li key={c.category}>
                    <strong>{c.category}:</strong> {c.items}
                  </li>
                ))}
              </ul>

              <h3 className="mt-5 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider text-blue-700">
                Professional Experience
              </h3>
              <div className="mt-2 space-y-4">
                {result.cv.experience.map((exp) => (
                  <div key={exp.id}>
                    <div className="flex flex-wrap justify-between text-sm">
                      <span>
                        <strong>{exp.title}</strong> — <span className="text-blue-800">{exp.company}</span>
                      </span>
                      <span className="text-xs text-slate-500">
                        {exp.startDate} – {exp.endDate} | {exp.location}
                      </span>
                    </div>
                    <ul className="mt-1 list-disc pl-5 text-sm space-y-1">
                      {exp.bullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <h3 className="mt-5 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider text-blue-700">
                Education
              </h3>
              <div className="mt-2 space-y-2 text-sm">
                {result.cv.education.map((ed) => (
                  <div key={ed.id} className="flex justify-between">
                    <span>
                      <strong>
                        {ed.degree} in {ed.field}
                      </strong>{" "}
                      — {ed.institution}
                    </span>
                    <span className="text-xs text-slate-500">
                      {ed.startYear} – {ed.endYear}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Cover Letter Preview */}
          {activeTab === "cover" && result.coverLetter && (
            <div className="mx-auto max-w-[210mm] rounded-lg border border-slate-300 bg-white p-12 text-slate-900 shadow-sm space-y-4">
              <div className="border-b border-slate-300 pb-4 text-center">
                <h2 className="text-3xl font-light tracking-wide text-slate-900">
                  {result.coverLetter.candidateName}
                </h2>
                <p className="mt-1 text-xs text-slate-500">{result.coverLetter.candidateMeta}</p>
              </div>
              <div className="flex justify-between text-sm pt-2">
                <div>
                  <div className="font-bold">{result.coverLetter.companyName}</div>
                  <div className="text-slate-600">{result.coverLetter.companyAddress}</div>
                </div>
                <div className="text-slate-600">{result.coverLetter.dateStr}</div>
              </div>
              <p className="pt-2 text-sm">{result.coverLetter.salutation}</p>
              <p className="text-sm leading-relaxed">{result.coverLetter.openingParagraph}</p>
              {result.coverLetter.bodyParagraphs.map((p, i) => (
                <p key={i} className="text-sm leading-relaxed">
                  {p}
                </p>
              ))}
              {result.coverLetter.highlights.length > 0 && (
                <ul className="list-disc pl-6 text-sm space-y-1.5">
                  {result.coverLetter.highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              )}
              <p className="text-sm leading-relaxed">{result.coverLetter.closingParagraph}</p>
              <div className="pt-4 text-sm">
                <p>{result.coverLetter.signOff}</p>
                <p className="mt-4 font-bold">{result.coverLetter.signature}</p>
              </div>
            </div>
          )}

          {/* LaTeX Tab */}
          {activeTab === "latex" && result.latex && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="card-surface p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                    <FileCode2 className="h-4 w-4 text-teal-600" />
                    CV (moderncv/banking .tex)
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadTex(result.latex!.cv, "main_cv.tex")}
                    className="rounded border border-[var(--border)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-muted)]"
                  >
                    Download .tex
                  </button>
                </div>
                <pre className="max-h-96 overflow-auto rounded bg-[var(--surface-muted)] p-3 text-xs">
                  {result.latex.cv}
                </pre>
              </div>

              <div className="card-surface p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                    <FileCode2 className="h-4 w-4 text-teal-600" />
                    Cover Letter (cover.cls .tex)
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadTex(result.latex!.coverLetter, "cover_letter.tex")}
                    className="rounded border border-[var(--border)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-muted)]"
                  >
                    Download .tex
                  </button>
                </div>
                <pre className="max-h-96 overflow-auto rounded bg-[var(--surface-muted)] p-3 text-xs">
                  {result.latex.coverLetter}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
