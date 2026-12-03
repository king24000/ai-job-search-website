import dns from "node:dns/promises";
import net from "node:net";

const MAX_REDIRECTS = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map(Number);
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function isPublicIpv4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  const ranges: Array<[number, number]> = [
    [0x00000000, 0x00ffffff], // 0.0.0.0/8 (this network)
    [0x0a000000, 0x0affffff], // 10.0.0.0/8 (RFC 1918)
    [0x64400000, 0x647fffff], // 100.64.0.0/10 (CGNAT)
    [0x7f000000, 0x7fffffff], // 127.0.0.0/8 (loopback)
    [0xa9fe0000, 0xa9feffff], // 169.254.0.0/16 (link-local / cloud metadata)
    [0xac100000, 0xac1fffff], // 172.16.0.0/12 (RFC 1918)
    [0xc0000000, 0xc00000ff], // 192.0.0.0/24
    [0xc0000200, 0xc00002ff], // 192.0.2.0/24 (TEST-NET-1)
    [0xc0a80000, 0xc0a8ffff], // 192.168.0.0/16 (RFC 1918)
    [0xc6120000, 0xc613ffff], // 198.18.0.0/15 (benchmark)
    [0xe0000000, 0xffffffff], // multicast & reserved
  ];
  return !ranges.some(([start, end]) => n >= start && n <= end);
}

export function isPublicIp(rawIp: string): boolean {
  const ip = rawIp.replace(/^\[|\]$/g, "").split("%")[0].toLowerCase();
  const family = net.isIP(ip);
  if (family === 4) return isPublicIpv4(ip);
  if (family !== 6) return false;

  if (ip === "::" || ip === "::1") return false;
  if (ip.startsWith("::ffff:")) {
    const mapped = ip.slice(7);
    if (net.isIP(mapped) === 4) return isPublicIpv4(mapped);
  }
  if (ip.startsWith("fc") || ip.startsWith("fd")) return false; // fc00::/7 unique-local
  if (/^fe[89ab]/.test(ip)) return false; // fe80::/10 link-local
  if (ip.startsWith("ff")) return false; // multicast
  if (ip.startsWith("2001:db8")) return false; // documentation
  return true;
}

export async function assertPublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error(`Invalid URL: ${rawUrl}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Refused URL scheme "${parsed.protocol}" (only http/https allowed)`);
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
    throw new Error(`Refused local/internal hostname: ${host}`);
  }
  if (net.isIP(host)) {
    if (!isPublicIp(host)) {
      throw new Error(`Refused non-public IP address: ${host}`);
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true });
  if (!records.length) {
    throw new Error(`DNS returned no addresses for ${host}`);
  }
  for (const rec of records) {
    if (!isPublicIp(rec.address)) {
      throw new Error(`Refused host ${host}: resolved to non-public address ${rec.address}`);
    }
  }
  return parsed;
}

interface RobotsRule {
  allow: boolean;
  pattern: string;
}

function robotsPathMatches(path: string, pattern: string): boolean {
  if (!pattern) return false;
  const anchoredEnd = pattern.endsWith("$");
  const core = anchoredEnd ? pattern.slice(0, -1) : pattern;
  const regexStr =
    "^" +
    core
      .split("*")
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*") +
    (anchoredEnd ? "$" : "");
  return new RegExp(regexStr).test(path);
}

/**
 * Evaluate RFC 9309 robots.txt rules for '*' and 'Claude-User'.
 * Longest match wins; equal length favors Disallow (cautious posture).
 */
export function evaluateRobotsTxt(robotsBody: string, targetPath: string): { allowed: boolean; reason: string } {
  const cleaned = robotsBody.replace(/^\ufeff/, "");
  const groups: Array<{ agents: string[]; rules: RobotsRule[] }> = [];
  let currentAgents: string[] = [];
  let currentRules: RobotsRule[] = [];
  let seenRule = false;

  for (const rawLine of cleaned.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (field === "user-agent") {
      if (seenRule) {
        groups.push({ agents: currentAgents, rules: currentRules });
        currentAgents = [];
        currentRules = [];
        seenRule = false;
      }
      currentAgents.push(value.toLowerCase());
    } else if (field === "allow" || field === "disallow") {
      seenRule = true;
      currentRules.push({ allow: field === "allow", pattern: value });
    }
  }
  if (currentAgents.length > 0) {
    groups.push({ agents: currentAgents, rules: currentRules });
  }

  const pickRules = (agentName: string) =>
    groups.filter((g) => g.agents.includes(agentName)).flatMap((g) => g.rules);

  const specific = pickRules("claude-user");
  const wildcard = pickRules("*");
  const rules = specific.length > 0 ? specific : wildcard;

  let best: RobotsRule | null = null;
  for (const rule of rules) {
    if (!rule.pattern) continue;
    if (!robotsPathMatches(targetPath, rule.pattern)) continue;
    if (
      !best ||
      rule.pattern.length > best.pattern.length ||
      (rule.pattern.length === best.pattern.length && !rule.allow)
    ) {
      best = rule;
    }
  }

  if (best && !best.allow) {
    return { allowed: false, reason: `Blocked by robots.txt rule: Disallow ${best.pattern}` };
  }
  return { allowed: true, reason: "Permitted by robots.txt" };
}

async function readBoundedText(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return await res.text();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel();
        throw new Error(`Response exceeded ${MAX_BYTES} bytes limit`);
      }
      chunks.push(value);
    }
  }
  const buf = Buffer.concat(chunks);
  return buf.toString("utf8");
}

export async function safeFetchPage(rawUrl: string): Promise<{
  finalUrl: string;
  status: number;
  contentType: string;
  body: string;
  robotsNote: string;
}> {
  let currentUrl = await assertPublicUrl(rawUrl);
  let robotsNote = "";

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    // Check robots.txt on every hop
    const robotsUrl = new URL("/robots.txt", currentUrl.origin);
    let robotsAllowed = true;
    try {
      const robotsRes = await fetch(robotsUrl.toString(), {
        headers: { "User-Agent": USER_AGENT },
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
      });
      if (robotsRes.status === 200) {
        const robotsText = await readBoundedText(robotsRes);
        const ct = robotsRes.headers.get("content-type") ?? "";
        if (ct.includes("html") || robotsText.trimStart().startsWith("<")) {
          robotsNote = "robots.txt returned HTML; treating as unconfirmed";
          robotsAllowed = false;
        } else {
          const check = evaluateRobotsTxt(robotsText, currentUrl.pathname + currentUrl.search);
          robotsAllowed = check.allowed;
          robotsNote = check.reason;
        }
      } else if (robotsRes.status === 404 || robotsRes.status === 410) {
        robotsNote = "No robots.txt (allowed)";
      } else {
        robotsAllowed = false;
        robotsNote = `robots.txt returned HTTP ${robotsRes.status} (unconfirmed)`;
      }
    } catch (err) {
      robotsAllowed = false;
      robotsNote = `robots.txt check failed: ${err instanceof Error ? err.message : "error"}`;
    }

    if (!robotsAllowed) {
      throw new Error(`Refused by robots policy: ${robotsNote}`);
    }

    const res = await fetch(currentUrl.toString(), {
      method: "GET",
      redirect: "manual",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) {
        throw new Error(`HTTP ${res.status} redirect missing Location header`);
      }
      currentUrl = await assertPublicUrl(new URL(location, currentUrl).toString());
      continue;
    }

    const body = await readBoundedText(res);
    return {
      finalUrl: currentUrl.toString(),
      status: res.status,
      contentType: res.headers.get("content-type") ?? "text/html",
      body,
      robotsNote,
    };
  }

  throw new Error(`Exceeded maximum ${MAX_REDIRECTS} redirects`);
}
