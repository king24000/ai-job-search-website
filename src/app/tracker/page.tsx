"use client";

import React, { useEffect, useState } from "react";
import {
  Clock,
  Download,
  Mail,
  Plus,
  Send,
  Trash2,
  Upload,
} from "lucide-react";
import type { ApplicationRecord, ApplicationStatus } from "@/lib/types";

const STATUS_OPTIONS: ApplicationStatus[] = [
  "drafted",
  "applied",
  "interview",
  "offer",
  "hired",
  "rejected",
  "no_response",
  "offer_declined",
  "withdrawn",
];

const STAGES_LIST = [
  "Application screen",
  "Recruiter screen",
  "Technical round",
  "Case or presentation",
  "Final round",
  "Offer",
  "Hired",
];

export default function TrackerPage() {
  const [apps, setApps] = useState<ApplicationRecord[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selected, setSelected] = useState<ApplicationRecord | null>(null);
  const [followupDraft, setFollowupDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [newForm, setNewForm] = useState({
    company: "",
    role: "",
    sector: "Tech",
    channel: "Direct",
    status: "applied" as ApplicationStatus,
    deadline: "",
    sourceUrl: "",
  });

  const load = async () => {
    const res = await fetch("/api/applications");
    const json = (await res.json()) as { applications: ApplicationRecord[] };
    setApps(json.applications ?? []);
  };

  useEffect(() => {
    void load();
  }, []);

  const updateApp = async (id: string, patch: Partial<ApplicationRecord>) => {
    const res = await fetch("/api/applications", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, action: "update", ...patch }),
    });
    const json = await res.json();
    setApps(json.applications);
    if (selected?.id === id) setSelected(json.application);
    setToast("Application updated.");
  };

  const generateFollowup = async (id: string) => {
    setBusy(true);
    setToast("");
    try {
      const res = await fetch("/api/applications", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, action: "generate_followup" }),
      });
      const json = await res.json();
      setFollowupDraft(json.draft || "");
    } finally {
      setBusy(false);
    }
  };

  const logFollowup = async (id: string) => {
    const res = await fetch("/api/applications", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, action: "log_followup", followupText: followupDraft }),
    });
    const json = await res.json();
    if (!res.ok) {
      setToast(json.error || "Could not log follow-up");
      return;
    }
    setApps(json.applications);
    setSelected(json.application);
    setFollowupDraft("");
    setToast("Follow-up logged to notes & archive.");
  };

  const runStaleSweep = async () => {
    const res = await fetch("/api/applications", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "stale_sweep", thresholdDays: 60 }),
    });
    const json = await res.json();
    setApps(json.applications);
    setToast(`Stale sweep resolved ${json.updatedCount} application(s) quiet 60+ days.`);
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = await fetch("/api/applications", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ importCsv: text }),
    });
    const json = await res.json();
    setApps(json.applications);
    setToast(`Imported ${json.added} row(s) from CSV.`);
  };

  const createApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/applications", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ application: newForm }),
    });
    const json = await res.json();
    setApps(json.applications);
    setShowAdd(false);
    setNewForm({
      company: "",
      role: "",
      sector: "Tech",
      channel: "Direct",
      status: "applied",
      deadline: "",
      sourceUrl: "",
    });
  };

  const deleteApp = async (id: string) => {
    const res = await fetch(`/api/applications?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    const json = await res.json();
    setApps(json.applications);
    if (selected?.id === id) setSelected(null);
  };

  const filtered = apps.filter((a) => {
    const q = search.trim().toLowerCase();
    const matchStatus = !statusFilter || a.status === statusFilter;
    const matchText =
      !q ||
      a.company.toLowerCase().includes(q) ||
      a.role.toLowerCase().includes(q) ||
      a.sector.toLowerCase().includes(q);
    return matchStatus && matchText;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Pipeline Tracker &amp; Outcomes (/outcome)</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Track statuses, interview stages, follow-up drafts (2-cap rule), stale sweeps, and CSV sync
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void runStaleSweep()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
          >
            <Clock className="h-3.5 w-3.5 text-amber-500" />
            Stale Sweep (60d+)
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]">
            <Upload className="h-3.5 w-3.5" />
            Import CSV
            <input type="file" accept=".csv" className="hidden" onChange={handleImportCsv} />
          </label>
          <a
            href="/api/applications?format=csv"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
          <button
            type="button"
            onClick={() => setShowAdd(!showAdd)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            <Plus className="h-4 w-4" /> Add Application
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-lg border border-teal-500/40 bg-teal-500/10 px-4 py-2 text-sm text-teal-700 dark:text-teal-300">
          {toast}
        </div>
      )}

      {showAdd && (
        <form onSubmit={createApp} className="card-surface p-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            required
            placeholder="Company"
            value={newForm.company}
            onChange={(e) => setNewForm({ ...newForm, company: e.target.value })}
            className="rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
          />
          <input
            required
            placeholder="Role"
            value={newForm.role}
            onChange={(e) => setNewForm({ ...newForm, role: e.target.value })}
            className="rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
          />
          <input
            placeholder="Sector"
            value={newForm.sector}
            onChange={(e) => setNewForm({ ...newForm, sector: e.target.value })}
            className="rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
          />
          <input
            placeholder="Channel (e.g. LinkedIn)"
            value={newForm.channel}
            onChange={(e) => setNewForm({ ...newForm, channel: e.target.value })}
            className="rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
          />
          <select
            value={newForm.status}
            onChange={(e) => setNewForm({ ...newForm, status: e.target.value as ApplicationStatus })}
            className="rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
          >
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded bg-teal-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-700"
          >
            Save Entry
          </button>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          placeholder="Search company, role, sector..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 min-w-[200px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
        >
          <option value="">All Statuses ({apps.length})</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Main Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card-surface overflow-x-auto lg:col-span-2">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border)] text-xs uppercase text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Company &amp; Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Fit</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {filtered.map((app) => (
                <tr
                  key={app.id}
                  onClick={() => {
                    setSelected(app);
                    setFollowupDraft("");
                  }}
                  className={`cursor-pointer hover:bg-[var(--surface-muted)]/60 ${
                    selected?.id === app.id ? "bg-teal-600/8" : ""
                  }`}
                >
                  <td className="px-4 py-3 text-xs whitespace-nowrap text-[var(--text-muted)]">
                    {app.date}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold">{app.company}</div>
                    <div className="text-xs text-[var(--text-muted)]">{app.role}</div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={app.status}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        void updateApp(app.id, { status: e.target.value as ApplicationStatus })
                      }
                      className="rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs font-medium"
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                    {app.fitRating || "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void deleteApp(app.id);
                      }}
                      className="rounded p-1 text-[var(--text-muted)] hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Detail / Outcome Drawer */}
        <div className="card-surface p-5 space-y-4">
          {!selected ? (
            <p className="text-sm text-[var(--text-muted)]">
              Click any application row to inspect stages, edit notes, or draft a grounded follow-up.
            </p>
          ) : (
            <>
              <div>
                <h2 className="text-lg font-bold">{selected.company}</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {selected.role} · {selected.channel} · {selected.followupsSent}/2 follow-ups
                </p>
              </div>

              <div>
                <div className="mb-1.5 text-xs font-semibold uppercase text-[var(--text-muted)]">
                  Interview Stages Reached
                </div>
                <div className="space-y-1">
                  {STAGES_LIST.map((stage) => {
                    const checked = selected.stagesReached.includes(stage);
                    return (
                      <label key={stage} className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? selected.stagesReached.filter((s) => s !== stage)
                              : [...selected.stagesReached, stage];
                            void updateApp(selected.id, { stagesReached: next });
                          }}
                        />
                        <span>{stage}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[var(--text-muted)] mb-1">
                  Notes &amp; Feedback
                </label>
                <textarea
                  rows={3}
                  value={selected.notes}
                  onChange={(e) => setSelected({ ...selected, notes: e.target.value })}
                  onBlur={() => void updateApp(selected.id, { notes: selected.notes })}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2 text-xs"
                />
              </div>

              {/* Follow-up Branch */}
              <div className="border-t border-[var(--border)] pt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Follow-Up Draft (/outcome followup)</span>
                  <button
                    type="button"
                    disabled={busy || selected.followupsSent >= 2}
                    onClick={() => void generateFollowup(selected.id)}
                    className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 disabled:opacity-40"
                  >
                    <Mail className="h-3 w-3" />
                    Draft Note
                  </button>
                </div>
                {followupDraft && (
                  <>
                    <textarea
                      rows={5}
                      value={followupDraft}
                      onChange={(e) => setFollowupDraft(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void logFollowup(selected.id)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-teal-600 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Confirm &amp; Log Follow-Up
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
