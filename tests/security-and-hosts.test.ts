import { describe, expect, it } from "vitest";
import { evaluateRobotsTxt, isPublicIp } from "@/lib/robots-ssrf";
import { classifySourceHost } from "@/lib/source-host";

describe("source-host and SSRF/robots security", () => {
  it("verifies official ATS apexes and rejects look-alike domains", () => {
    expect(classifySourceHost("https://boards.greenhouse.io/acme/jobs/123").category).toBe(
      "official_ats"
    );
    expect(classifySourceHost("https://evil-greenhouse.io/acme/jobs/123").category).toBe(
      "unverified"
    );
    expect(classifySourceHost("https://greenhouse.io.evil.com/jobs/123").category).toBe(
      "unverified"
    );
  });

  it("blocks private, loopback, link-local, and cloud metadata IPs", () => {
    expect(isPublicIp("127.0.0.1")).toBe(false);
    expect(isPublicIp("10.0.0.5")).toBe(false);
    expect(isPublicIp("192.168.1.10")).toBe(false);
    expect(isPublicIp("169.254.169.254")).toBe(false);
    expect(isPublicIp("::1")).toBe(false);
    expect(isPublicIp("fc00::1")).toBe(false);
    expect(isPublicIp("::ffff:127.0.0.1")).toBe(false);
    expect(isPublicIp("8.8.8.8")).toBe(true);
  });

  it("evaluates RFC 9309 robots.txt longest-match rules", () => {
    const robots = `
User-agent: *
Disallow: /jobs/private/
Allow: /jobs/
    `;
    expect(evaluateRobotsTxt(robots, "/jobs/123").allowed).toBe(true);
    expect(evaluateRobotsTxt(robots, "/jobs/private/secret").allowed).toBe(false);
  });
});
