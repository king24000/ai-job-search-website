import type { SourceHostClassification } from "./types";

const OFFICIAL_ATS_APEXES = [
  "greenhouse.io",
  "lever.co",
  "myworkdayjobs.com",
  "workday.com",
  "ashbyhq.com",
  "smartrecruiters.com",
  "workable.com",
];

const KNOWN_PORTAL_APEXES = [
  "linkedin.com",
  "indeed.com",
  "glassdoor.com",
  "wellfound.com",
  "remoteok.com",
  "arbeitnow.com",
  "remotive.com",
  "jobindex.dk",
];

function matchesApex(host: string, apex: string): boolean {
  return host === apex || host.endsWith(`.${apex}`);
}

/**
 * Classify a job posting URL hostname to detect spoofing or unverified origins.
 * Prevents look-alike tricks like evil-greenhouse.io or greenhouse.io.evil.com.
 */
export function classifySourceHost(rawUrl: string): SourceHostClassification {
  let host = "";
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return {
        category: "unverified",
        host: "(invalid scheme)",
        warning: `Invalid URL protocol "${parsed.protocol}"`,
      };
    }
    host = parsed.hostname.toLowerCase().replace(/\.+$/, "");
  } catch {
    return {
      category: "unverified",
      host: "(invalid url)",
      warning: "Could not parse posting URL hostname",
    };
  }

  for (const apex of OFFICIAL_ATS_APEXES) {
    if (matchesApex(host, apex)) {
      return {
        category: "official_ats",
        host,
        matchedDomain: apex,
      };
    }
  }

  for (const apex of KNOWN_PORTAL_APEXES) {
    if (matchesApex(host, apex)) {
      return {
        category: "portal_board",
        host,
        matchedDomain: apex,
      };
    }
  }

  return {
    category: "unverified",
    host,
    warning: `Unverified source host: ${host} - not an installed portal board or known official ATS apex`,
  };
}
