import { describe, expect, it } from "vitest";
import {
  computeAnalytics,
  parseTrackerCsv,
  serializeTrackerCsv,
} from "@/lib/analytics";
import { createStarterWorkspace } from "@/lib/store";

describe("analytics and CSV tracker", () => {
  it("computes funnel and status buckets accurately", () => {
    const ws = createStarterWorkspace();
    const summary = computeAnalytics(ws.applications);
    expect(summary.totalTracked).toBe(3);
    expect(summary.sentCount).toBe(3);
    expect(summary.interviewCount).toBe(1);
    expect(summary.funnel[0].count).toBe(3);
  });

  it("neutralizes CSV formula injection and round-trips tracker rows", () => {
    const ws = createStarterWorkspace();
    ws.applications[0].notes = "=CMD|' /C calc'!A0";
    const csv = serializeTrackerCsv(ws.applications);
    expect(csv).toContain("'=CMD");
    const parsed = parseTrackerCsv(csv);
    expect(parsed.length).toBe(3);
    expect(parsed[0].company).toBe(ws.applications[0].company);
  });
});
