import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { generateFollowupDraft } from "@/lib/ai";
import { daysQuiet, isFinalStatus, parseTrackerCsv, serializeTrackerCsv } from "@/lib/analytics";
import { makeKey } from "@/lib/job-key";
import { loadWorkspace, readSecrets, saveWorkspace } from "@/lib/store";
import type { ApplicationRecord, ApplicationStatus } from "@/lib/types";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const ws = await loadWorkspace();

  if (searchParams.get("format") === "csv") {
    const csv = serializeTrackerCsv(ws.applications);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="job_search_tracker.csv"',
      },
    });
  }

  return NextResponse.json({ applications: ws.applications });
}

export async function POST(request: Request) {
  const body = (await request.json()) as {
    importCsv?: string;
    application?: Partial<ApplicationRecord>;
  };

  const ws = await loadWorkspace();

  if (typeof body.importCsv === "string") {
    const parsedRows = parseTrackerCsv(body.importCsv);
    let added = 0;
    for (const row of parsedRows) {
      if (!row.company || !row.role) continue;
      const key = makeKey(row.company, row.role, row.sourceUrl || "");
      if (ws.applications.some((a) => a.key === key)) continue;
      ws.applications.unshift({
        id: `app-${crypto.randomUUID().slice(0, 8)}`,
        key,
        date: row.date || new Date().toISOString().slice(0, 10),
        company: row.company,
        sector: row.sector || "Unspecified",
        role: row.role,
        roleType: row.roleType || "Full-Time",
        channel: row.channel || "portal",
        status: (row.status as ApplicationStatus) || "applied",
        contactPerson: row.contactPerson || "Hiring Team",
        fitRating: row.fitRating || "",
        notes: row.notes || "",
        sourceUrl: row.sourceUrl || "",
        deadline: row.deadline || "",
        stagesReached: [],
        postingText: "",
        followupsSent: 0,
        updatedAt: new Date().toISOString(),
      });
      added++;
    }
    await saveWorkspace(ws);
    return NextResponse.json({ ok: true, added, applications: ws.applications });
  }

  const input = body.application;
  if (!input?.company || !input?.role) {
    return NextResponse.json({ error: "Company and role are required" }, { status: 400 });
  }

  const key = makeKey(input.company, input.role, input.sourceUrl || "");
  const newApp: ApplicationRecord = {
    id: `app-${crypto.randomUUID().slice(0, 8)}`,
    key,
    date: input.date || new Date().toISOString().slice(0, 10),
    company: input.company.trim(),
    sector: input.sector?.trim() || "Tech",
    role: input.role.trim(),
    roleType: input.roleType?.trim() || "Full-Time",
    channel: input.channel?.trim() || "Direct",
    status: (input.status as ApplicationStatus) || "applied",
    contactPerson: input.contactPerson?.trim() || "Hiring Team",
    fitRating: input.fitRating?.trim() || "",
    notes: input.notes?.trim() || "",
    sourceUrl: input.sourceUrl?.trim() || "",
    deadline: input.deadline?.trim() || "",
    stagesReached: input.stagesReached ?? ["Application screen"],
    postingText: input.postingText ?? "",
    followupsSent: 0,
    updatedAt: new Date().toISOString(),
  };

  ws.applications.unshift(newApp);
  await saveWorkspace(ws);
  return NextResponse.json({ ok: true, application: newApp, applications: ws.applications });
}

export async function PATCH(request: Request) {
  const body = (await request.json()) as {
    id?: string;
    action?: "update" | "generate_followup" | "log_followup" | "stale_sweep";
    status?: ApplicationStatus;
    notes?: string;
    deadline?: string;
    contactPerson?: string;
    stagesReached?: string[];
    followupText?: string;
    thresholdDays?: number;
    selectedIds?: string[];
  };

  const [ws, secrets] = await Promise.all([loadWorkspace(), readSecrets()]);

  if (body.action === "stale_sweep") {
    const threshold = body.thresholdDays ?? 60;
    const targetIds = body.selectedIds
      ? new Set(body.selectedIds)
      : new Set(
          ws.applications
            .filter(
              (a) =>
                !isFinalStatus(a.status) &&
                a.status !== "drafted" &&
                daysQuiet(a) >= threshold
            )
            .map((a) => a.id)
        );

    let updatedCount = 0;
    const today = new Date().toISOString().slice(0, 10);
    for (const app of ws.applications) {
      if (targetIds.has(app.id)) {
        app.status = "no_response";
        app.notes = `${app.notes ? app.notes + "\n" : ""}${today}: Marked no_response via stale sweep (${daysQuiet(app)}d quiet)`;
        app.updatedAt = new Date().toISOString();
        updatedCount++;
      }
    }
    await saveWorkspace(ws);
    return NextResponse.json({ ok: true, updatedCount, applications: ws.applications });
  }

  const app = ws.applications.find((a) => a.id === body.id);
  if (!app) {
    return NextResponse.json({ error: "Application not found" }, { status: 404 });
  }

  if (body.action === "generate_followup") {
    const draft = await generateFollowupDraft({ app, profile: ws.profile, secrets });
    return NextResponse.json({ ok: true, draft });
  }

  if (body.action === "log_followup") {
    if (app.followupsSent >= 2) {
      return NextResponse.json(
        { error: "Follow-up cap reached (maximum 2 follow-ups per application)." },
        { status: 400 }
      );
    }
    const today = new Date().toISOString().slice(0, 10);
    app.followupsSent += 1;
    app.notes = `${app.notes ? app.notes + "\n" : ""}followed up ${today}`;
    app.followupDrafts = [
      ...(app.followupDrafts ?? []),
      { date: today, channel: app.channel, text: body.followupText ?? "" },
    ];
    app.updatedAt = new Date().toISOString();
    await saveWorkspace(ws);
    return NextResponse.json({ ok: true, application: app, applications: ws.applications });
  }

  if (body.status !== undefined) app.status = body.status;
  if (body.notes !== undefined) app.notes = body.notes;
  if (body.deadline !== undefined) app.deadline = body.deadline;
  if (body.contactPerson !== undefined) app.contactPerson = body.contactPerson;
  if (body.stagesReached !== undefined) app.stagesReached = body.stagesReached;
  app.updatedAt = new Date().toISOString();

  await saveWorkspace(ws);
  return NextResponse.json({ ok: true, application: app, applications: ws.applications });
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const ws = await loadWorkspace();
  ws.applications = ws.applications.filter((a) => a.id !== id);
  await saveWorkspace(ws);
  return NextResponse.json({ ok: true, applications: ws.applications });
}
