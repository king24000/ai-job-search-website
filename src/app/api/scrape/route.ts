import { NextResponse } from "next/server";
import { z } from "zod";
import { makeKey, normText } from "@/lib/job-key";
import { fetchSingleJobUrl, scrapePublicJobBoard } from "@/lib/portal-scraper";
import { runPostingGuard } from "@/lib/posting-guard";
import { classifySourceHost } from "@/lib/source-host";
import { loadWorkspace, saveWorkspace } from "@/lib/store";
import type { ScrapedJob } from "@/lib/types";

const ScrapeRequestSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("board"),
    source: z.enum(["wellfound", "himalayas", "weworkremotely", "hackernews", "arbeitnow", "greenhouse"]),
    query: z.string().optional(),
    boardSlug: z.string().optional(),
    limit: z.number().min(1).max(25).optional(),
  }),
  z.object({
    mode: z.literal("url"),
    url: z.string().url(),
    title: z.string().optional(),
    company: z.string().optional(),
    location: z.string().optional(),
  }),
  z.object({
    mode: z.literal("manual"),
    title: z.string().min(1),
    company: z.string().min(1),
    location: z.string().optional(),
    url: z.string().optional(),
    deadline: z.string().optional(),
    description: z.string().min(20),
  }),
]);

export async function GET() {
  const ws = await loadWorkspace();
  const jobs = Object.values(ws.scrapedJobs).sort((a, b) =>
    (b.rankScore ?? -1) - (a.rankScore ?? -1) || b.scrapedAt.localeCompare(a.scrapedAt)
  );
  return NextResponse.json({ jobs });
}

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const parsed = ScrapeRequestSchema.parse(raw);
    const ws = await loadWorkspace();

    const existingUrls = new Set(Object.values(ws.scrapedJobs).map((j) => j.url.replace(/\/+$/, "")));
    const existingPairs = new Set(
      Object.values(ws.scrapedJobs).map((j) => `${normText(j.company)}::${normText(j.title)}`)
    );
    const trackerPairs = new Set(
      ws.applications.map((a) => `${normText(a.company)}::${normText(a.role)}`)
    );

    let candidates: ScrapedJob[] = [];

    if (parsed.mode === "board") {
      candidates = await scrapePublicJobBoard({
        source: parsed.source,
        query: parsed.query ?? "",
        boardSlug: parsed.boardSlug,
        limit: parsed.limit ?? 10,
      });
    } else if (parsed.mode === "url") {
      const fetched = await fetchSingleJobUrl(parsed.url);
      if (fetched.guard.refused) {
        return NextResponse.json(
          { error: `No readable posting text found (${fetched.guard.verdict})` },
          { status: 422 }
        );
      }
      const firstLine = fetched.guard.cleanedText.split("\n")[0]?.slice(0, 80) || "Untitled Role";
      const title = parsed.title?.trim() || firstLine;
      const company = parsed.company?.trim() || fetched.sourceHost.host;
      candidates = [
        {
          key: makeKey(company, title, fetched.finalUrl),
          title,
          company,
          location: parsed.location?.trim() || "Unspecified",
          url: fetched.finalUrl,
          portal: "url-fetch",
          description: fetched.guard.cleanedText.slice(0, 8000),
          scrapedAt: new Date().toISOString(),
          status: "new",
          guardVerdict: fetched.guard.verdict,
          sourceHost: fetched.sourceHost,
        },
      ];
    } else {
      const guard = runPostingGuard(parsed.description, "text");
      if (guard.refused) {
        return NextResponse.json(
          { error: `Posting rejected by integrity gate (${guard.verdict})` },
          { status: 422 }
        );
      }
      const url = parsed.url?.trim() || `https://manual.local/${makeKey(parsed.company, parsed.title)}`;
      candidates = [
        {
          key: makeKey(parsed.company, parsed.title, url),
          title: parsed.title.trim(),
          company: parsed.company.trim(),
          location: parsed.location?.trim() || "Unspecified",
          url,
          portal: "manual",
          description: guard.cleanedText,
          deadline: parsed.deadline?.trim(),
          scrapedAt: new Date().toISOString(),
          status: "new",
          guardVerdict: guard.verdict,
          sourceHost: parsed.url ? classifySourceHost(parsed.url) : undefined,
        },
      ];
    }

    let added = 0;
    let alreadySeen = 0;
    let alreadyApplied = 0;

    for (const job of candidates) {
      const normUrl = job.url.replace(/\/+$/, "");
      const pair = `${normText(job.company)}::${normText(job.title)}`;
      if (trackerPairs.has(pair)) {
        alreadyApplied++;
        continue;
      }
      if (job.key in ws.scrapedJobs || existingUrls.has(normUrl) || existingPairs.has(pair)) {
        alreadySeen++;
        continue;
      }
      ws.scrapedJobs[job.key] = job;
      existingUrls.add(normUrl);
      existingPairs.add(pair);
      added++;
    }

    await saveWorkspace(ws);
    return NextResponse.json({
      ok: true,
      summary: { fetched: candidates.length, added, alreadySeen, alreadyApplied },
      jobs: Object.values(ws.scrapedJobs).sort((a, b) =>
        (b.rankScore ?? -1) - (a.rankScore ?? -1) || b.scrapedAt.localeCompare(a.scrapedAt)
      ),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Scrape failed" },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const key = searchParams.get("key");
  const ws = await loadWorkspace();
  if (key) {
    delete ws.scrapedJobs[key];
  } else {
    ws.scrapedJobs = {};
  }
  await saveWorkspace(ws);
  return NextResponse.json({ ok: true, jobs: Object.values(ws.scrapedJobs) });
}
