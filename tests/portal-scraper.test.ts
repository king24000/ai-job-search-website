import { describe, expect, it } from "vitest";
import { parseWellfoundHtml, parseWwrRssItems } from "@/lib/portal-scraper";

describe("portal-scraper WWR RSS & Wellfound parser", () => {
  it("parses We Work Remotely RSS items and decodes entities safely", () => {
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <item>
      <title>Acme Corp: Senior TypeScript &amp; Next.js Engineer</title>
      <region>Worldwide</region>
      <skills>TypeScript, Next.js, React</skills>
      <category>Full-Stack Programming</category>
      <description>&lt;p&gt;Build scalable web apps with TypeScript and Next.js.&lt;/p&gt;</description>
      <expires_at>Sat, 02 Jan 2027 05:52:46 +0000</expires_at>
      <link>https://weworkremotely.com/remote-jobs/acme-senior-ts</link>
    </item>
    <item>
      <title>Other Co: Marketing Manager</title>
      <region>USA Only</region>
      <description>&lt;p&gt;Run paid ad campaigns.&lt;/p&gt;</description>
      <link>https://weworkremotely.com/remote-jobs/other-marketing</link>
    </item>
  </channel>
</rss>`;

    const jobs = parseWwrRssItems(sampleXml, "TypeScript", 10);
    expect(jobs.length).toBe(1);
    expect(jobs[0].company).toBe("Acme Corp");
    expect(jobs[0].title).toBe("Senior TypeScript & Next.js Engineer");
    expect(jobs[0].location).toBe("Remote (Worldwide)");
    expect(jobs[0].deadline).toBe("2027-01-02");
    expect(jobs[0].portal).toBe("weworkremotely");
  });

  it("parses Wellfound __NEXT_DATA__ Apollo job listings cleanly", () => {
    const html = `<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
      props: {
        pageProps: {
          apolloState: {
            data: {
              "Startup:101": { id: "101", name: "Avoca AI" },
              "JobListing:555": {
                id: "555",
                slug: "full-stack-engineer",
                title: "Full-Stack TypeScript Engineer",
                compensation: "$140k - $170k",
                locationNames: ["San Francisco"],
                acceptedRemoteLocationNames: ["US"],
                remote: true,
                primaryRole: { slug: "full-stack-engineer" },
                startup: { __ref: "Startup:101" },
              },
            },
          },
        },
      },
    })}</script></body></html>`;

    const jobs = parseWellfoundHtml(html, "TypeScript", 10);
    expect(jobs.length).toBe(1);
    expect(jobs[0].company).toBe("Avoca AI");
    expect(jobs[0].url).toBe("https://wellfound.com/jobs/555-full-stack-engineer");
    expect(jobs[0].portal).toBe("wellfound");
  });
});
