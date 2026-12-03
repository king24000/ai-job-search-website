import { NextResponse } from "next/server";
import { generateInterviewPrep } from "@/lib/ai";
import { loadWorkspace, readSecrets, saveWorkspace } from "@/lib/store";

export async function GET() {
  const ws = await loadWorkspace();
  return NextResponse.json({ packs: ws.interviewPacks });
}

export async function POST(request: Request) {
  const body = (await request.json()) as {
    action?: "prep" | "evaluate_answer";
    applicationId: string;
    stage?: string;
    question?: string;
    answer?: string;
  };

  const [ws, secrets] = await Promise.all([loadWorkspace(), readSecrets()]);
  const app = ws.applications.find((a) => a.id === body.applicationId);
  if (!app) {
    return NextResponse.json({ error: "Application not found" }, { status: 404 });
  }

  if (body.action === "evaluate_answer") {
    const answer = (body.answer ?? "").trim();
    if (!answer) {
      return NextResponse.json({ error: "Answer cannot be empty" }, { status: 400 });
    }
    const wordCount = answer.split(/\s+/).length;
    const hasMetrics = /\d+%|\d+x|\d+\s*(ms|s|users|k|m|hours|days)/i.test(answer);
    const hasStructure = /(situation|context|problem|built|designed|result|outcome|impact|reduced|improved)/i.test(
      answer
    );
    const feedback = [
      wordCount < 45
        ? "Answer is quite brief — expand the Action and measurable Result so the interviewer sees your concrete ownership."
        : "Good detail depth (45+ words) for a focused interview response.",
      hasMetrics
        ? "Strong inclusion of concrete numbers/metrics."
        : "Tip: Add at least one specific metric (latency, revenue, hours saved, or user scale) from your verified profile.",
      hasStructure
        ? "Clear STAR flow from context through action to outcome."
        : "Try structuring explicitly with Situation → Task → Action → Result.",
    ];
    return NextResponse.json({
      ok: true,
      score: Math.min(95, 55 + (wordCount >= 45 ? 15 : 5) + (hasMetrics ? 15 : 0) + (hasStructure ? 10 : 0)),
      feedback,
    });
  }

  const stage = body.stage || "Technical round";
  const pack = await generateInterviewPrep({ app, stage, profile: ws.profile, secrets });
  ws.interviewPacks[`${app.id}:${stage}`] = pack;
  await saveWorkspace(ws);
  return NextResponse.json({ ok: true, pack });
}
