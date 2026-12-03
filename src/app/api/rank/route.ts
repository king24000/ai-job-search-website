import { NextResponse } from "next/server";
import { evaluatePostingFit } from "@/lib/evaluation";
import { loadWorkspace, saveWorkspace } from "@/lib/store";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { rescoreAll?: boolean };
  const ws = await loadWorkspace();
  const today = new Date().toISOString().slice(0, 10);

  let scored = 0;
  let vetoed = 0;
  let expired = 0;

  for (const job of Object.values(ws.scrapedJobs)) {
    if (!body.rescoreAll && job.status !== "new") continue;

    if (job.deadline && /^\d{4}-\d{2}-\d{2}$/.test(job.deadline) && job.deadline < today) {
      job.status = "expired";
      expired++;
      continue;
    }

    const ev = evaluatePostingFit({
      company: job.company,
      roleTitle: job.title,
      location: job.location,
      postingText: job.description,
      profile: ws.profile,
      salaryData: ws.salaryData,
    });

    job.rankScore = ev.overallScore;
    job.recommendation = ev.recommendation;
    job.strengths = ev.strengths;
    job.gaps = ev.gaps;
    job.languageGate = ev.languageGate.verdict;
    job.languageNote = ev.languageGate.reason;
    job.eligibilityVerdict = ev.eligibilityGate.verdict;

    if (ev.recommendation === "Vetoed") {
      job.status = "vetoed";
      vetoed++;
    } else {
      job.status = "ranked";
      scored++;
    }
  }

  await saveWorkspace(ws);

  const jobs = Object.values(ws.scrapedJobs).sort(
    (a, b) => (b.rankScore ?? -1) - (a.rankScore ?? -1) || b.scrapedAt.localeCompare(a.scrapedAt)
  );

  return NextResponse.json({
    ok: true,
    summary: { scored, vetoed, expired },
    jobs,
  });
}
