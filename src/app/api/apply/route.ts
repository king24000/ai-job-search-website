import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { runDrafterReviewerPipeline } from "@/lib/ai";
import { evaluatePostingFit } from "@/lib/evaluation";
import { makeKey } from "@/lib/job-key";
import { generateCoverLetterLatex, generateCVLatex } from "@/lib/latex-export";
import { fetchSingleJobUrl } from "@/lib/portal-scraper";
import { runPostingGuard } from "@/lib/posting-guard";
import { classifySourceHost } from "@/lib/source-host";
import { loadWorkspace, readSecrets, saveWorkspace } from "@/lib/store";
import type { ApplicationRecord } from "@/lib/types";

const ApplySchema = z.object({
  action: z.enum(["inspect", "draft"]),
  company: z.string().min(1),
  roleTitle: z.string().min(1),
  location: z.string().optional(),
  sector: z.string().optional(),
  channel: z.string().optional(),
  contactPerson: z.string().optional(),
  deadline: z.string().optional(),
  url: z.string().optional(),
  postingText: z.string().optional(),
  saveAsStatus: z.enum(["drafted", "applied"]).optional(),
});

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const input = ApplySchema.parse(raw);
    const [ws, secrets] = await Promise.all([loadWorkspace(), readSecrets()]);

    let cleanedPosting = "";
    let guardResult = null;
    let sourceHost = input.url?.trim() ? classifySourceHost(input.url.trim()) : null;
    let fetchMeta: { finalUrl: string; httpStatus: number; robotsNote: string } | null = null;

    if (input.postingText && input.postingText.trim().length > 0) {
      guardResult = runPostingGuard(input.postingText, "auto");
      cleanedPosting = guardResult.cleanedText;
    } else if (input.url?.trim()) {
      const fetched = await fetchSingleJobUrl(input.url.trim());
      guardResult = fetched.guard;
      sourceHost = fetched.sourceHost;
      cleanedPosting = fetched.guard.cleanedText;
      fetchMeta = {
        finalUrl: fetched.finalUrl,
        httpStatus: fetched.httpStatus,
        robotsNote: fetched.robotsNote,
      };
    } else {
      return NextResponse.json(
        { error: "Provide either postingText or a posting URL." },
        { status: 400 }
      );
    }

    if (guardResult.refused) {
      return NextResponse.json(
        {
          error: "Posting integrity gate found no readable posting text.",
          guard: guardResult,
          sourceHost,
          fetchMeta,
        },
        { status: 422 }
      );
    }

    if (input.action === "inspect") {
      const evaluation = evaluatePostingFit({
        company: input.company,
        roleTitle: input.roleTitle,
        location: input.location,
        postingText: cleanedPosting,
        profile: ws.profile,
        salaryData: ws.salaryData,
      });

      return NextResponse.json({
        ok: true,
        guard: guardResult,
        sourceHost,
        fetchMeta,
        cleanedPosting,
        evaluation,
      });
    }

    const pipeline = await runDrafterReviewerPipeline({
      company: input.company,
      roleTitle: input.roleTitle,
      location: input.location,
      contactPerson: input.contactPerson,
      postingText: cleanedPosting,
      profile: ws.profile,
      salaryData: ws.salaryData,
      secrets,
    });

    const cvLatex = generateCVLatex(pipeline.cv);
    const coverLetterLatex = generateCoverLetterLatex(pipeline.coverLetter);

    let savedApplication: ApplicationRecord | null = null;
    if (input.saveAsStatus) {
      const key = makeKey(input.company, input.roleTitle, input.url || "");
      const existingIdx = ws.applications.findIndex((a) => a.key === key);
      const today = new Date().toISOString().slice(0, 10);

      const record: ApplicationRecord = {
        id: existingIdx >= 0 ? ws.applications[existingIdx].id : `app-${crypto.randomUUID().slice(0, 8)}`,
        key,
        date: today,
        company: input.company.trim(),
        sector: input.sector?.trim() || "Tech",
        role: input.roleTitle.trim(),
        roleType: "Full-Time",
        channel: input.channel?.trim() || (sourceHost?.category === "official_ats" ? "Direct ATS" : "Portal"),
        status: input.saveAsStatus,
        contactPerson: input.contactPerson?.trim() || "Hiring Team",
        fitRating: `${pipeline.evaluation.overallScore}/100 (${pipeline.evaluation.recommendation})`,
        notes: `${today}: ${input.saveAsStatus === "applied" ? "Submitted" : "Drafted"} via /apply studio`,
        sourceUrl: fetchMeta?.finalUrl || input.url?.trim() || "",
        deadline: input.deadline?.trim() || "",
        stagesReached: input.saveAsStatus === "applied" ? ["Application screen"] : [],
        postingText: cleanedPosting,
        evaluation: pipeline.evaluation,
        cvData: pipeline.cv,
        coverLetterData: pipeline.coverLetter,
        reviewCritique: pipeline.critique,
        followupsSent: 0,
        updatedAt: new Date().toISOString(),
      };

      if (existingIdx >= 0) {
        ws.applications[existingIdx] = record;
      } else {
        ws.applications.unshift(record);
      }

      if (key in ws.scrapedJobs) {
        ws.scrapedJobs[key].status = "applied";
      }

      await saveWorkspace(ws);
      savedApplication = record;
    }

    return NextResponse.json({
      ok: true,
      guard: guardResult,
      sourceHost,
      fetchMeta,
      cleanedPosting,
      evaluation: pipeline.evaluation,
      cv: pipeline.cv,
      coverLetter: pipeline.coverLetter,
      critique: pipeline.critique,
      latex: { cv: cvLatex, coverLetter: coverLetterLatex },
      savedApplication,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Apply workflow failed" },
      { status: 400 }
    );
  }
}
