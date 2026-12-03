import { makeKey } from "./job-key";
import { runPostingGuard } from "./posting-guard";
import { safeFetchPage } from "./robots-ssrf";
import { classifySourceHost } from "./source-host";
import type { ScrapedJob } from "./types";

function decodeEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#x27;|&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    });
}

function stripSimpleHtml(html: string): string {
  return decodeEntities(html)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractXmlTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i");
  const m = re.exec(block);
  return m ? decodeEntities(m[1]).trim() : "";
}

export function parseWwrRssItems(xml: string, query: string, limit: number): ScrapedJob[] {
  const qLower = query.trim().toLowerCase();
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  const results: ScrapedJob[] = [];

  for (const itemXml of itemMatches) {
    const rawTitle = extractXmlTag(itemXml, "title");
    const link = extractXmlTag(itemXml, "link") || extractXmlTag(itemXml, "guid");
    const region = extractXmlTag(itemXml, "region");
    const category = extractXmlTag(itemXml, "category");
    const skills = extractXmlTag(itemXml, "skills");
    const expiresRaw = extractXmlTag(itemXml, "expires_at");
    const descRaw = extractXmlTag(itemXml, "description");

    if (!rawTitle || !link) continue;

    const colonIdx = rawTitle.indexOf(":");
    const company = colonIdx > 0 ? rawTitle.slice(0, colonIdx).trim() : "We Work Remotely Employer";
    const title = colonIdx > 0 ? rawTitle.slice(colonIdx + 1).trim() : rawTitle.trim();
    const cleanedText = stripSimpleHtml(
      `${descRaw}\n${skills ? `Skills: ${skills}` : ""}\n${category ? `Category: ${category}` : ""}`
    );

    if (
      qLower &&
      !`${title} ${company} ${skills} ${category} ${cleanedText}`.toLowerCase().includes(qLower)
    ) {
      continue;
    }

    let deadline: string | undefined;
    if (expiresRaw) {
      const dt = new Date(expiresRaw);
      if (!Number.isNaN(dt.getTime())) {
        deadline = dt.toISOString().slice(0, 10);
      }
    }

    const guard = runPostingGuard(cleanedText, "text");
    results.push({
      key: makeKey(company, title, link),
      title,
      company,
      location: region ? `Remote (${region})` : "Remote",
      url: link,
      portal: "weworkremotely",
      description: guard.cleanedText.slice(0, 6000),
      deadline,
      scrapedAt: new Date().toISOString(),
      status: "new",
      guardVerdict: guard.verdict,
      sourceHost: classifySourceHost(link),
    });

    if (results.length >= limit) break;
  }

  return results;
}

export type PublicBoardSource =
  | "wellfound"
  | "himalayas"
  | "weworkremotely"
  | "hackernews"
  | "arbeitnow"
  | "greenhouse";

export function parseWellfoundHtml(html: string, query: string, limit: number): ScrapedJob[] {
  const match = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (!match) return [];

  let apolloData: Record<string, Record<string, unknown>> = {};
  try {
    const parsed = JSON.parse(match[1]) as {
      props?: { pageProps?: { apolloState?: { data?: Record<string, Record<string, unknown>> } } };
    };
    apolloData = parsed.props?.pageProps?.apolloState?.data ?? {};
  } catch {
    return [];
  }

  const qLower = query.trim().toLowerCase();
  const results: ScrapedJob[] = [];

  for (const [key, val] of Object.entries(apolloData)) {
    if (!key.startsWith("JobListing:") || !val) continue;
    const id = String(val.id ?? "");
    const slug = String(val.slug ?? "");
    const title = String(val.title ?? "").trim();
    if (!id || !title) continue;

    const startupRef = (val.startup as { __ref?: string } | undefined)?.__ref;
    const startupObj = startupRef ? apolloData[startupRef] : undefined;
    const company = String(startupObj?.name ?? "Wellfound Startup").trim();

    const locNames = Array.isArray(val.locationNames) ? (val.locationNames as string[]) : [];
    const remoteLocs = Array.isArray(val.acceptedRemoteLocationNames)
      ? (val.acceptedRemoteLocationNames as string[])
      : [];
    const isRemote = Boolean(val.remote);
    const location = isRemote
      ? `Remote${remoteLocs.length ? ` (${remoteLocs.join(", ")})` : locNames.length ? ` (${locNames.join(", ")})` : ""}`
      : locNames.join(", ") || "Unspecified";

    const compensation = typeof val.compensation === "string" ? val.compensation : "";
    const roleSlug = String((val.primaryRole as { slug?: string } | undefined)?.slug ?? "");
    const desc = [
      `${title} at ${company}.`,
      `Location: ${location}.`,
      compensation ? `Compensation: ${compensation}.` : "",
      roleSlug ? `Category: ${roleSlug.replace(/-/g, " ")}.` : "",
      "View full posting details on Wellfound.",
    ]
      .filter(Boolean)
      .join(" ");

    if (qLower && !`${title} ${company} ${location} ${roleSlug} ${desc}`.toLowerCase().includes(qLower)) {
      continue;
    }

    const jobUrl = slug ? `https://wellfound.com/jobs/${id}-${slug}` : `https://wellfound.com/jobs`;
    const guard = runPostingGuard(desc, "text");

    results.push({
      key: makeKey(company, title, jobUrl),
      title,
      company,
      location,
      url: jobUrl,
      portal: "wellfound",
      description: guard.cleanedText,
      scrapedAt: new Date().toISOString(),
      status: "new",
      guardVerdict: guard.verdict,
      sourceHost: classifySourceHost(jobUrl),
    });

    if (results.length >= limit) break;
  }

  return results;
}

export async function scrapePublicJobBoard(params: {
  source: PublicBoardSource;
  query?: string;
  boardSlug?: string;
  limit?: number;
}): Promise<ScrapedJob[]> {
  const limit = Math.min(25, Math.max(1, params.limit ?? 12));
  const query = (params.query ?? "").trim();
  const qLower = query.toLowerCase();

  if (params.source === "wellfound") {
    const res = await safeFetchPage("https://wellfound.com/jobs");
    if (res.status !== 200) {
      throw new Error(`Wellfound returned HTTP ${res.status}`);
    }
    return parseWellfoundHtml(res.body, query, limit);
  }

  if (params.source === "himalayas") {
    const res = await safeFetchPage("https://himalayas.app/jobs/api?limit=50");
    if (res.status !== 200) {
      throw new Error(`Himalayas API returned HTTP ${res.status}`);
    }
    const parsed = JSON.parse(res.body) as {
      jobs?: Array<{
        title?: string;
        companyName?: string;
        locationRestrictions?: string[];
        description?: string;
        excerpt?: string;
        applicationLink?: string;
        guid?: string;
        expiryDate?: number;
        categories?: string[] | null;
      }>;
    };

    const jobs: ScrapedJob[] = [];
    for (const j of parsed.jobs ?? []) {
      if (!j.title) continue;
      const company = j.companyName || "Himalayas Employer";
      const jobUrl = j.guid || j.applicationLink || "";
      if (!jobUrl) continue;

      const cleaned = stripSimpleHtml(j.description || j.excerpt || j.title);
      const cats = (j.categories ?? []).join(" ");
      if (qLower && !`${j.title} ${company} ${cats} ${cleaned}`.toLowerCase().includes(qLower)) {
        continue;
      }

      const loc =
        j.locationRestrictions && j.locationRestrictions.length > 0
          ? `Remote (${j.locationRestrictions.join(", ")})`
          : "Remote (Worldwide)";
      const deadline =
        typeof j.expiryDate === "number" && j.expiryDate > 0
          ? new Date(j.expiryDate * 1000).toISOString().slice(0, 10)
          : undefined;

      const guard = runPostingGuard(cleaned, "text");
      jobs.push({
        key: makeKey(company, j.title, jobUrl),
        title: j.title,
        company,
        location: loc,
        url: jobUrl,
        portal: "himalayas",
        description: guard.cleanedText.slice(0, 6000),
        deadline,
        scrapedAt: new Date().toISOString(),
        status: "new",
        guardVerdict: guard.verdict,
        sourceHost: classifySourceHost(jobUrl),
      });
      if (jobs.length >= limit) break;
    }
    return jobs;
  }

  if (params.source === "weworkremotely") {
    const res = await safeFetchPage("https://weworkremotely.com/remote-jobs.rss");
    if (res.status !== 200) {
      throw new Error(`We Work Remotely RSS returned HTTP ${res.status}`);
    }
    return parseWwrRssItems(res.body, query, limit);
  }

  if (params.source === "hackernews") {
    const idsRes = await safeFetchPage("https://hacker-news.firebaseio.com/v0/jobstories.json");
    if (idsRes.status !== 200) {
      throw new Error(`Hacker News API returned HTTP ${idsRes.status}`);
    }
    const ids = (JSON.parse(idsRes.body) as number[]).slice(0, 25);
    const items = await Promise.all(
      ids.map(async (id) => {
        try {
          const itemRes = await safeFetchPage(`https://hacker-news.firebaseio.com/v0/item/${id}.json`);
          if (itemRes.status !== 200) return null;
          return JSON.parse(itemRes.body) as {
            id: number;
            title?: string;
            text?: string;
            url?: string;
          };
        } catch {
          return null;
        }
      })
    );

    const jobs: ScrapedJob[] = [];
    for (const item of items) {
      if (!item?.title) continue;
      const cleanedText = stripSimpleHtml(item.text || item.title);
      if (qLower && !`${item.title} ${cleanedText}`.toLowerCase().includes(qLower)) {
        continue;
      }
      const companyGuess =
        item.title.split(/\s+is hiring/i)[0]?.replace(/\(YC[^)]*\)/gi, "").trim() || "YC Startup";
      const jobUrl = item.url || `https://news.ycombinator.com/item?id=${item.id}`;
      const guard = runPostingGuard(cleanedText, "text");
      jobs.push({
        key: makeKey(companyGuess, item.title, jobUrl),
        title: item.title,
        company: companyGuess,
        location: "Startup / Remote",
        url: jobUrl,
        portal: "ycombinator-hn",
        description: guard.cleanedText.slice(0, 6000),
        scrapedAt: new Date().toISOString(),
        status: "new",
        guardVerdict: guard.verdict,
        sourceHost: classifySourceHost(jobUrl),
      });
      if (jobs.length >= limit) break;
    }
    return jobs;
  }

  if (params.source === "greenhouse") {
    const slug = (params.boardSlug || "vercel")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "");
    if (!slug) throw new Error("Provide a Greenhouse company board slug (e.g. vercel, stripe, figma).");

    const res = await safeFetchPage(
      `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs?content=true`
    );
    if (res.status !== 200) {
      throw new Error(`Greenhouse board '${slug}' returned HTTP ${res.status}`);
    }
    const parsed = JSON.parse(res.body) as {
      jobs?: Array<{
        id: number;
        title: string;
        absolute_url: string;
        location?: { name?: string };
        content?: string;
      }>;
    };

    const companyName = slug.charAt(0).toUpperCase() + slug.slice(1);
    const filtered = (parsed.jobs ?? []).filter((j) => {
      if (!qLower) return true;
      return `${j.title} ${j.location?.name ?? ""} ${j.content ?? ""}`.toLowerCase().includes(qLower);
    });

    return filtered.slice(0, limit).map((j) => {
      const cleaned = stripSimpleHtml(j.content ?? j.title);
      const guard = runPostingGuard(cleaned, "text");
      return {
        key: makeKey(companyName, j.title, j.absolute_url),
        title: j.title,
        company: companyName,
        location: j.location?.name || "Unspecified",
        url: j.absolute_url,
        portal: `greenhouse:${slug}`,
        description: guard.cleanedText.slice(0, 6000),
        scrapedAt: new Date().toISOString(),
        status: "new",
        guardVerdict: guard.verdict,
        sourceHost: classifySourceHost(j.absolute_url),
      };
    });
  }

  // Arbeitnow public JSON API
  const res = await safeFetchPage("https://www.arbeitnow.com/api/job-board-api");
  if (res.status !== 200) {
    throw new Error(`Arbeitnow API returned HTTP ${res.status}`);
  }
  const parsed = JSON.parse(res.body) as {
    data?: Array<{
      title: string;
      company_name: string;
      location?: string;
      remote?: boolean;
      url: string;
      description?: string;
    }>;
  };
  const filtered = (parsed.data ?? []).filter((j) => {
    if (!qLower) return true;
    return `${j.title} ${j.company_name} ${j.description ?? ""}`.toLowerCase().includes(qLower);
  });

  return filtered.slice(0, limit).map((j) => {
    const cleaned = stripSimpleHtml(j.description ?? "");
    const guard = runPostingGuard(cleaned, "text");
    return {
      key: makeKey(j.company_name, j.title, j.url),
      title: j.title,
      company: j.company_name,
      location: j.remote ? `Remote (${j.location || "Europe"})` : j.location || "Unspecified",
      url: j.url,
      portal: "arbeitnow",
      description: guard.cleanedText.slice(0, 6000),
      scrapedAt: new Date().toISOString(),
      status: "new",
      guardVerdict: guard.verdict,
      sourceHost: classifySourceHost(j.url),
    };
  });
}

export async function fetchSingleJobUrl(rawUrl: string): Promise<{
  finalUrl: string;
  httpStatus: number;
  robotsNote: string;
  sourceHost: ReturnType<typeof classifySourceHost>;
  guard: ReturnType<typeof runPostingGuard>;
}> {
  const sourceHost = classifySourceHost(rawUrl);
  const fetched = await safeFetchPage(rawUrl);
  const mode = fetched.contentType.includes("html") ? "html" : "auto";
  const guard = runPostingGuard(fetched.body, mode);

  return {
    finalUrl: fetched.finalUrl,
    httpStatus: fetched.status,
    robotsNote: fetched.robotsNote,
    sourceHost,
    guard,
  };
}
