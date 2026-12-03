import { NextResponse } from "next/server";
import { generateUpskillPlan } from "@/lib/ai";
import { loadWorkspace, saveWorkspace } from "@/lib/store";

export async function GET() {
  const ws = await loadWorkspace();
  if (ws.upskillReport) {
    return NextResponse.json({ report: ws.upskillReport });
  }
  const report = await generateUpskillPlan({
    applications: ws.applications,
    scrapedDescriptions: Object.values(ws.scrapedJobs).map((j) => ({
      role: `${j.company} (${j.title})`,
      text: j.description,
    })),
    profile: ws.profile,
  });
  ws.upskillReport = report;
  await saveWorkspace(ws);
  return NextResponse.json({ report });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { extraPostingText?: string };
  const ws = await loadWorkspace();
  const scrapedDescriptions = Object.values(ws.scrapedJobs).map((j) => ({
    role: `${j.company} (${j.title})`,
    text: j.description,
  }));
  if (body.extraPostingText?.trim()) {
    scrapedDescriptions.unshift({ role: "Target Posting", text: body.extraPostingText });
  }
  const report = await generateUpskillPlan({
    applications: ws.applications,
    scrapedDescriptions,
    profile: ws.profile,
  });
  ws.upskillReport = report;
  await saveWorkspace(ws);
  return NextResponse.json({ ok: true, report });
}
