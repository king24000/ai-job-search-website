import type {
  AnalyticsSummary,
  ApplicationRecord,
  ApplicationStatus,
  StatusBucket,
} from "./types";

const BUCKET_MAP: Record<string, StatusBucket> = {
  drafted: "Drafted",
  applied: "Active",
  interview: "Interview",
  offer: "Offer",
  hired: "Hired",
};

export const CLOSED_STATUSES = new Set<string>([
  "rejected",
  "no_response",
  "no response",
  "offer_declined",
  "offer declined",
  "withdrawn",
]);

export const STAGES = [
  "Application screen",
  "Recruiter screen",
  "Technical round",
  "Case or presentation",
  "Final round",
  "Offer",
  "Hired",
] as const;

const STATUS_STAGE: Record<string, number> = {
  interview: 1,
  offer: 5,
  offer_declined: 5,
  hired: 6,
};

const TICK_STAGE: Array<[number, RegExp]> = [
  [5, /offer/i],
  [4, /final/i],
  [3, /case|assessment|presentation/i],
  [2, /technical/i],
  [1, /phone|screen|recruiter|interview/i],
];

export function statusBucket(status: string): StatusBucket {
  const s = status.trim().toLowerCase();
  return BUCKET_MAP[s] ?? "Rejected/Closed";
}

export function isFinalStatus(status: string): boolean {
  const s = status.trim().toLowerCase();
  return s === "hired" || CLOSED_STATUSES.has(s);
}

export function parseDateLoose(input: string): Date | null {
  const m = /^(\d{4})(?:[-/](\d{1,2})(?:[-/](\d{1,2}))?)?$/.exec((input || "").trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2] ?? 1);
  const day = Number(m[3] ?? 1);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return dt;
}

export function latestActivityDate(app: ApplicationRecord): Date | null {
  let latest = parseDateLoose(app.date);
  const dateMatches = app.notes?.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
  for (const ds of dateMatches) {
    const dt = parseDateLoose(ds);
    if (dt && (!latest || dt > latest)) {
      latest = dt;
    }
  }
  return latest;
}

export function countFollowups(app: ApplicationRecord): number {
  const noteHits = (app.notes?.match(/followed up \d{4}-\d{2}-\d{2}/gi) ?? []).length;
  return Math.max(app.followupsSent ?? 0, noteHits);
}

export function daysQuiet(app: ApplicationRecord, now = new Date()): number {
  const last = latestActivityDate(app);
  if (!last) return 0;
  const diff = Math.floor((now.getTime() - last.getTime()) / 86_400_000);
  return Math.max(0, diff);
}

export function furthestStageIndex(app: ApplicationRecord): number {
  const fromStatus = STATUS_STAGE[app.status.trim().toLowerCase()] ?? 0;
  let fromTicks = 0;
  for (const stage of app.stagesReached ?? []) {
    const matched = TICK_STAGE.find(([, re]) => re.test(stage));
    if (matched && matched[0] > fromTicks) {
      fromTicks = matched[0];
    }
  }
  return Math.max(fromStatus, fromTicks);
}

export function computeAnalytics(
  applications: ApplicationRecord[],
  now = new Date()
): AnalyticsSummary {
  const statusCounts: Record<StatusBucket, number> = {
    Drafted: 0,
    Active: 0,
    Interview: 0,
    Offer: 0,
    Hired: 0,
    "Rejected/Closed": 0,
  };

  for (const app of applications) {
    statusCounts[statusBucket(app.status)]++;
  }

  const sent = applications.filter((a) => statusBucket(a.status) !== "Drafted");
  const stages = sent.map((a) => furthestStageIndex(a));

  const appliedTotal = sent.length;
  const interviewTotal = stages.filter((s) => s >= 1).length;
  const offerTotal = stages.filter((s) => s >= 5).length;
  const hiredTotal = stages.filter((s) => s >= 6).length;

  const pct = (n: number) => (appliedTotal > 0 ? Math.round((n / appliedTotal) * 100) : 0);

  const rej = applications.filter((a) => {
    const s = a.status.trim().toLowerCase();
    return s === "rejected" || s === "no_response" || s === "no response";
  }).length;
  const finalCount = applications.filter((a) => isFinalStatus(a.status)).length;

  const sectorMap = new Map<string, number>();
  const channelMap = new Map<string, number>();
  for (const app of sent) {
    const sec = app.sector.trim() || "Unspecified";
    const ch = app.channel.trim() || "other";
    sectorMap.set(sec, (sectorMap.get(sec) ?? 0) + 1);
    channelMap.set(ch, (channelMap.get(ch) ?? 0) + 1);
  }

  const sortCounts = (m: Map<string, number>) =>
    [...m.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([label, count]) => ({ label, count }));

  // Monthly/weekly timeline
  const monthMap = new Map<string, number>();
  for (const app of sent) {
    const dt = parseDateLoose(app.date);
    if (!dt) continue;
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
    monthMap.set(key, (monthMap.get(key) ?? 0) + 1);
  }
  const timeline = [...monthMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, count]) => ({ label, count }));

  const waitingLongest = applications
    .filter((a) => !isFinalStatus(a.status) && a.status !== "drafted")
    .map((a) => ({
      id: a.id,
      company: a.company,
      role: a.role,
      daysQuiet: daysQuiet(a, now),
      followupsSent: countFollowups(a),
      status: a.status,
    }))
    .sort((a, b) => b.daysQuiet - a.daysQuiet)
    .slice(0, 8);

  const upcomingDeadlines = applications
    .filter((a) => !isFinalStatus(a.status) && a.deadline)
    .map((a) => {
      const dt = parseDateLoose(a.deadline);
      if (!dt) return null;
      const daysLeft = Math.ceil((dt.getTime() - now.getTime()) / 86_400_000);
      return {
        id: a.id,
        company: a.company,
        role: a.role,
        deadline: a.deadline,
        daysLeft,
        status: a.status,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  return {
    totalTracked: applications.length,
    sentCount: sent.length,
    draftedCount: statusCounts.Drafted,
    activeCount: statusCounts.Active,
    interviewCount: statusCounts.Interview,
    offerCount: statusCounts.Offer,
    hiredCount: statusCounts.Hired,
    closedCount: statusCounts["Rejected/Closed"],
    progressRate: appliedTotal > 0 ? `${Math.round((interviewTotal / appliedTotal) * 100)}%` : "n/a",
    rejectionRate: finalCount > 0 ? `${Math.round((rej / finalCount) * 100)}%` : "n/a",
    statusCounts,
    funnel: [
      { label: "Applied", count: appliedTotal, pct: 100 },
      { label: "Interview", count: interviewTotal, pct: pct(interviewTotal) },
      { label: "Offer", count: offerTotal, pct: pct(offerTotal) },
      { label: "Hired", count: hiredTotal, pct: pct(hiredTotal) },
    ],
    sectors: sortCounts(sectorMap),
    channels: sortCounts(channelMap),
    timelineGranularity: "month",
    timeline,
    waitingLongest,
    upcomingDeadlines,
  };
}

export function serializeTrackerCsv(applications: ApplicationRecord[]): string {
  const headers = [
    "date",
    "company",
    "sector",
    "role",
    "role_type",
    "channel",
    "status",
    "contact_person",
    "fit_rating",
    "notes",
    "cv_file",
    "cover_letter_file",
    "source",
    "deadline",
  ];
  const esc = (val: string) => {
    const safe = /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
    if (/[",\n\r]/.test(safe)) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };
  const lines = [headers.join(",")];
  for (const app of applications) {
    const row = [
      app.date,
      app.company,
      app.sector,
      app.role,
      app.roleType,
      app.channel,
      app.status,
      app.contactPerson,
      app.fitRating,
      app.notes,
      `cv/main_${app.key}.pdf`,
      `cover_letters/cover_${app.key}.pdf`,
      app.sourceUrl,
      app.deadline,
    ];
    lines.push(row.map((cell) => esc(cell ?? "")).join(","));
  }
  return lines.join("\n") + "\n";
}

export function parseTrackerCsv(csvText: string): Array<Partial<ApplicationRecord>> {
  const clean = csvText.replace(/^\ufeff/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  if (rows.length < 2) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (name: string) => header.indexOf(name);

  const validStatuses = new Set<string>([
    "drafted", "applied", "interview", "offer", "hired",
    "rejected", "no_response", "offer_declined", "withdrawn",
  ]);

  return rows
    .slice(1)
    .filter((r) => r.some((c) => c.trim() !== ""))
    .map((r) => {
      const get = (name: string) => {
        const i = idx(name);
        return i >= 0 ? (r[i] ?? "").trim() : "";
      };
      const rawStatus = get("status").toLowerCase().replace(/ /g, "_");
      const status = (validStatuses.has(rawStatus) ? rawStatus : "applied") as ApplicationStatus;
      return {
        date: get("date") || new Date().toISOString().slice(0, 10),
        company: get("company"),
        sector: get("sector"),
        role: get("role"),
        roleType: get("role_type"),
        channel: get("channel") || "portal",
        status,
        contactPerson: get("contact_person"),
        fitRating: get("fit_rating"),
        notes: get("notes"),
        sourceUrl: get("source"),
        deadline: get("deadline"),
      };
    })
    .filter((r) => r.company && r.role);
}
