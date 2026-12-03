"use client";

import React, { useEffect, useState } from "react";
import { DollarSign, Plus, Search, Upload } from "lucide-react";
import type { SalaryEntry, SalaryLookupMatch } from "@/lib/types";

interface SalaryResponse {
  metadata: {
    source?: string;
    index_baseline: number;
    index_label: string;
    baseline_description?: string;
  };
  totalCompanies: number;
  companies: SalaryEntry[];
  matches: SalaryLookupMatch[];
}

export default function SalaryPage() {
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [data, setData] = useState<SalaryResponse | null>(null);
  const [newCompany, setNewCompany] = useState("");
  const [newCity, setNewCity] = useState("");
  const [newIndex, setNewIndex] = useState("105");
  const [msg, setMsg] = useState("");

  const fetchSalary = async (q = query, c = city) => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q);
    if (c.trim()) params.set("city", c);
    const res = await fetch(`/api/salary?${params.toString()}`);
    const json = (await res.json()) as SalaryResponse;
    setData(json);
  };

  useEffect(() => {
    void fetchSalary("", "");
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchSalary();
  };

  const addEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompany.trim()) return;
    await fetch("/api/salary", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        entry: {
          company: newCompany.trim(),
          city: newCity.trim() || undefined,
          categories: {
            Overall: { index: Number(newIndex) || 100 },
          },
        },
      }),
    });
    setNewCompany("");
    setNewCity("");
    setMsg("Added company benchmark.");
    void fetchSalary();
  };

  const importJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    try {
      const dataset = JSON.parse(text);
      const res = await fetch("/api/salary", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ dataset }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Invalid JSON");
      setMsg(`Imported ${json.totalCompanies} companies from salary_data.json.`);
      void fetchSalary();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Failed to parse JSON");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Salary Benchmark Explorer</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Fuzzy Nordic/EU/Global company name matching (`salary_lookup.py` TypeScript port)
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]">
          <Upload className="h-3.5 w-3.5" />
          Import salary_data.json
          <input type="file" accept=".json" className="hidden" onChange={importJson} />
        </label>
      </div>

      {msg && (
        <div className="rounded-lg border border-teal-500/40 bg-teal-500/10 px-4 py-2 text-sm text-teal-700 dark:text-teal-300">
          {msg}
        </div>
      )}

      {/* Search */}
      <form onSubmit={handleSearch} className="card-surface p-4 flex flex-col gap-3 sm:flex-row">
        <input
          type="text"
          placeholder="Search company (e.g. Acme, Ørsted, Northstar)..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
        />
        <input
          type="text"
          placeholder="City filter (optional)"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="w-full sm:w-48 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700"
        >
          <Search className="h-4 w-4" /> Lookup
        </button>
      </form>

      {/* Matches */}
      {query.trim() && data && (
        <div className="space-y-3">
          <h2 className="text-base font-semibold">Search Matches ({data.matches.length})</h2>
          {data.matches.length === 0 ? (
            <div className="card-surface p-5 text-sm text-[var(--text-muted)]">
              No companies matched &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {data.matches.map((m, idx) => (
                <div key={idx} className="card-surface p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-bold">{m.company}</div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {m.city || "Unspecified city"} · {m.matchType} match ({m.score}/100)
                      </div>
                    </div>
                    <DollarSign className="h-5 w-5 text-teal-600" />
                  </div>
                  <div className="space-y-1.5 pt-2">
                    {m.categories.map((cat) => (
                      <div
                        key={cat.name}
                        className="flex items-center justify-between rounded bg-[var(--surface-muted)] px-3 py-1.5 text-xs"
                      >
                        <span className="font-medium">{cat.name}</span>
                        <span>
                          {m.indexLabel}: <strong>{cat.index ?? "—"}</strong>
                          {cat.deltaPercent !== undefined && (
                            <span
                              className={`ml-2 font-semibold ${
                                cat.deltaPercent >= 0 ? "text-emerald-600" : "text-rose-500"
                              }`}
                            >
                              ({cat.deltaPercent >= 0 ? `+${cat.deltaPercent}%` : `${cat.deltaPercent}%`} vs {m.indexBaseline})
                            </span>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add Entry & Dataset Overview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form onSubmit={addEntry} className="card-surface p-5 space-y-3 h-fit">
          <h2 className="text-base font-semibold flex items-center gap-1.5">
            <Plus className="h-4 w-4 text-teal-600" />
            Add Company Benchmark
          </h2>
          <input
            required
            placeholder="Company Name"
            value={newCompany}
            onChange={(e) => setNewCompany(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
          />
          <input
            placeholder="City (optional)"
            value={newCity}
            onChange={(e) => setNewCity(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
          />
          <input
            type="number"
            step="0.1"
            placeholder="Overall Index (100 = median)"
            value={newIndex}
            onChange={(e) => setNewIndex(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-slate-900 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-teal-600"
          >
            Save Benchmark
          </button>
        </form>

        <div className="card-surface p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold">
              Loaded Dataset ({data?.totalCompanies ?? 0} companies)
            </h2>
            <span className="text-xs text-[var(--text-muted)]">
              {data?.metadata.source || "Custom dataset"}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {data?.companies.slice(0, 12).map((c, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between rounded border border-[var(--border)] px-3 py-2 text-xs"
              >
                <div>
                  <div className="font-semibold">{c.company}</div>
                  <div className="text-[var(--text-muted)]">{c.city || "—"}</div>
                </div>
                <span className="font-mono font-semibold text-teal-600">
                  {Object.values(c.categories)[0]?.index ?? "—"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
