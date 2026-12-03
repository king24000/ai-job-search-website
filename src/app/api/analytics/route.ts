import { NextResponse } from "next/server";
import { computeAnalytics } from "@/lib/analytics";
import { loadWorkspace } from "@/lib/store";

export async function GET() {
  const ws = await loadWorkspace();
  const analytics = computeAnalytics(ws.applications);
  const scrapedList = Object.values(ws.scrapedJobs);
  const rankedCount = scrapedList.filter((j) => j.status === "ranked").length;
  const newCount = scrapedList.filter((j) => j.status === "new").length;
  const vetoedCount = scrapedList.filter((j) => j.status === "vetoed").length;

  return NextResponse.json({
    analytics,
    jobsSummary: {
      totalScraped: scrapedList.length,
      newCount,
      rankedCount,
      vetoedCount,
    },
    candidateName: ws.profile.name,
    aiProvider: ws.profile.aiConfig.provider,
  });
}
