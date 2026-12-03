"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, MessageSquare, Sparkles } from "lucide-react";
import type { ApplicationRecord, InterviewPrepPack } from "@/lib/types";

export default function InterviewPage() {
  const [apps, setApps] = useState<ApplicationRecord[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [stage, setStage] = useState("Technical round");
  const [pack, setPack] = useState<InterviewPrepPack | null>(null);
  const [loading, setLoading] = useState(false);

  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [answer, setAnswer] = useState("");
  const [evalResult, setEvalResult] = useState<{ score: number; feedback: string[] } | null>(null);

  useEffect(() => {
    fetch("/api/applications")
      .then((r) => r.json())
      .then((json: { applications: ApplicationRecord[] }) => {
        const list = json.applications ?? [];
        setApps(list);
        if (list.length > 0) setSelectedId(list[0].id);
      });
  }, []);

  const generatePack = async () => {
    if (!selectedId) return;
    setLoading(true);
    setEvalResult(null);
    try {
      const res = await fetch("/api/interview", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "prep", applicationId: selectedId, stage }),
      });
      const json = await res.json();
      setPack(json.pack);
      setActiveQuestionIdx(0);
    } finally {
      setLoading(false);
    }
  };

  const submitMockAnswer = async () => {
    if (!selectedId || !answer.trim()) return;
    const res = await fetch("/api/interview", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "evaluate_answer",
        applicationId: selectedId,
        question: pack?.likelyQuestions[activeQuestionIdx]?.question,
        answer,
      }),
    });
    const json = await res.json();
    setEvalResult({ score: json.score, feedback: json.feedback });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Interview Coach (/interview)</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Stage-specific prep packs, STAR story mapping, honest gap bridges, and mock Q&amp;A feedback
        </p>
      </div>

      <div className="card-surface p-5 flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex-1 text-sm">
          <span className="font-medium">Application</span>
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
          >
            {apps.map((a) => (
              <option key={a.id} value={a.id}>
                {a.company} — {a.role} ({a.status})
              </option>
            ))}
          </select>
        </label>

        <label className="w-full sm:w-56 text-sm">
          <span className="font-medium">Interview Stage</span>
          <select
            value={stage}
            onChange={(e) => setStage(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
          >
            <option value="Recruiter screen">Recruiter screen</option>
            <option value="Technical round">Technical round</option>
            <option value="Case or presentation">Case or presentation</option>
            <option value="Final round">Final round</option>
          </select>
        </label>

        <button
          type="button"
          disabled={loading || !selectedId}
          onClick={() => void generatePack()}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          {loading ? "Generating..." : "Build Prep Pack"}
        </button>
      </div>

      {pack && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="card-surface p-5 space-y-2">
              <h2 className="text-base font-semibold">
                {pack.company} — {pack.stage}
              </h2>
              <p className="text-sm text-[var(--text-muted)]">{pack.companyBrief}</p>
            </div>

            <div className="card-surface p-5 space-y-3">
              <h2 className="text-base font-semibold">Likely Questions &amp; STAR Talking Points</h2>
              {pack.likelyQuestions.map((q, idx) => (
                <div
                  key={idx}
                  onClick={() => {
                    setActiveQuestionIdx(idx);
                    setEvalResult(null);
                  }}
                  className={`cursor-pointer rounded-lg border p-3 text-sm transition-colors ${
                    activeQuestionIdx === idx
                      ? "border-teal-600 bg-teal-600/8"
                      : "border-[var(--border)] hover:bg-[var(--surface-muted)]/50"
                  }`}
                >
                  <div className="font-semibold">
                    Q{idx + 1}. {q.question}
                  </div>
                  <div className="mt-1 text-xs text-[var(--text-muted)]">{q.whyAsked}</div>
                  <ul className="mt-2 list-disc pl-4 text-xs space-y-0.5">
                    {q.talkingPoints.map((tp, tIdx) => (
                      <li key={tIdx}>{tp}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {pack.gapBridges.length > 0 && (
              <div className="card-surface p-5 space-y-2">
                <h2 className="text-base font-semibold">Honest Gap Bridges</h2>
                {pack.gapBridges.map((g, i) => (
                  <div key={i} className="rounded border border-[var(--border)] p-2.5 text-xs">
                    <span className="font-semibold text-amber-600">{g.gap}: </span>
                    {g.honestBridge}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Interactive Mock Practice */}
          <div className="card-surface p-5 space-y-4 h-fit">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-teal-600" />
              <h2 className="text-base font-semibold">Mock Interview Simulator</h2>
            </div>
            <div className="rounded-lg bg-[var(--surface-muted)] p-3 text-sm font-medium">
              {pack.likelyQuestions[activeQuestionIdx]?.question}
            </div>
            <textarea
              rows={6}
              placeholder="Draft your STAR answer here (Situation, Task, Action, Result with concrete metrics)..."
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 text-sm"
            />
            <button
              type="button"
              onClick={() => void submitMockAnswer()}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-teal-600"
            >
              Evaluate STAR Answer
            </button>

            {evalResult && (
              <div className="rounded-lg border border-teal-500/40 bg-teal-500/10 p-4 space-y-2">
                <div className="flex items-center justify-between text-sm font-bold">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-teal-600" />
                    Coach Feedback
                  </span>
                  <span>Score: {evalResult.score}/100</span>
                </div>
                <ul className="list-disc pl-4 text-xs space-y-1">
                  {evalResult.feedback.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>
            )}

            {pack.questionsToAsk.length > 0 && (
              <div className="border-t border-[var(--border)] pt-3 space-y-1.5">
                <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">
                  Smart Questions to Ask Them
                </div>
                <ul className="list-disc pl-4 text-xs space-y-1 text-[var(--text-muted)]">
                  {pack.questionsToAsk.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
