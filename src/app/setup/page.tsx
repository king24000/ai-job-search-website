"use client";

import React, { useEffect, useState } from "react";
import { Check, Key, Plus, RotateCcw, Save, Sparkles, Trash2 } from "lucide-react";
import type { AIProviderType, CandidateProfile } from "@/lib/types";

export default function SetupPage() {
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [configuredKeys, setConfiguredKeys] = useState<{
    anthropic?: string;
    openai?: string;
    gemini?: string;
  }>({});
  const [apiKeyInputs, setApiKeyInputs] = useState({
    anthropicApiKey: "",
    openaiApiKey: "",
    geminiApiKey: "",
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const load = async () => {
    const res = await fetch("/api/profile");
    const json = (await res.json()) as {
      profile: CandidateProfile;
      configuredKeys: typeof configuredKeys;
    };
    setProfile(json.profile);
    setConfiguredKeys(json.configuredKeys);
  };

  useEffect(() => {
    void load();
  }, []);

  const saveProfile = async () => {
    if (!profile) return;
    setSaving(true);
    setMessage("");
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "save",
          profile,
          apiKeys: {
            anthropicApiKey: apiKeyInputs.anthropicApiKey || undefined,
            openaiApiKey: apiKeyInputs.openaiApiKey || undefined,
            geminiApiKey: apiKeyInputs.geminiApiKey || undefined,
          },
        }),
      });
      const json = await res.json();
      setConfiguredKeys(json.configuredKeys);
      setApiKeyInputs({ anthropicApiKey: "", openaiApiKey: "", geminiApiKey: "" });
      setMessage("Profile & AI configuration saved.");
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (action: "reset_blank" | "load_demo") => {
    setSaving(true);
    setMessage("");
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      setProfile(json.profile);
      setMessage(
        action === "load_demo"
          ? "Starter demo workspace restored."
          : "Profile cleared to blank template."
      );
    } finally {
      setSaving(false);
    }
  };

  if (!profile) {
    return <div className="card-surface h-64 animate-pulse" />;
  }

  const csvField = (arr: string[]) => arr.join(", ");
  const parseCsvField = (val: string) =>
    val
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Candidate Profile &amp; AI Setup</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Single source of truth for fit evaluation, CV grounding, and interview coaching
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void runAction("load_demo")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
          >
            <Sparkles className="h-3.5 w-3.5 text-teal-600" />
            Load Demo Data
          </button>
          <button
            type="button"
            onClick={() => void runAction("reset_blank")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-500/10"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Blank
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveProfile()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Profile"}
          </button>
        </div>
      </div>

      {message && (
        <div className="flex items-center gap-2 rounded-lg border border-teal-500/40 bg-teal-500/10 px-4 py-2.5 text-sm text-teal-700 dark:text-teal-300">
          <Check className="h-4 w-4" />
          {message}
        </div>
      )}

      {/* AI Provider Settings */}
      <section className="card-surface p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Key className="h-4 w-4 text-teal-600" />
          <h2 className="text-base font-semibold">AI Drafter &amp; Reviewer Engine</h2>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="block text-sm">
            <span className="font-medium">Provider</span>
            <select
              value={profile.aiConfig.provider}
              onChange={(e) =>
                setProfile({
                  ...profile,
                  aiConfig: { ...profile.aiConfig, provider: e.target.value as AIProviderType },
                })
              }
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            >
              <option value="heuristic">Local Smart Heuristic (Free, Offline)</option>
              <option value="anthropic">Anthropic Claude API</option>
              <option value="openai">OpenAI API</option>
              <option value="gemini">Google Gemini API</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="font-medium">Model Name</span>
            <input
              type="text"
              value={profile.aiConfig.model}
              onChange={(e) =>
                setProfile({
                  ...profile,
                  aiConfig: { ...profile.aiConfig, model: e.target.value },
                })
              }
              placeholder="claude-sonnet-4-20250514 / gpt-4o-mini / gemini-2.5-flash"
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <label className="block text-xs">
            <span className="font-medium">
              Anthropic API Key {configuredKeys.anthropic && `(${configuredKeys.anthropic})`}
            </span>
            <input
              type="password"
              value={apiKeyInputs.anthropicApiKey}
              onChange={(e) =>
                setApiKeyInputs({ ...apiKeyInputs, anthropicApiKey: e.target.value })
              }
              placeholder="sk-ant-..."
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs">
            <span className="font-medium">
              OpenAI API Key {configuredKeys.openai && `(${configuredKeys.openai})`}
            </span>
            <input
              type="password"
              value={apiKeyInputs.openaiApiKey}
              onChange={(e) => setApiKeyInputs({ ...apiKeyInputs, openaiApiKey: e.target.value })}
              placeholder="sk-..."
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs">
            <span className="font-medium">
              Gemini API Key {configuredKeys.gemini && `(${configuredKeys.gemini})`}
            </span>
            <input
              type="password"
              value={apiKeyInputs.geminiApiKey}
              onChange={(e) => setApiKeyInputs({ ...apiKeyInputs, geminiApiKey: e.target.value })}
              placeholder="AIza..."
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
        </div>
      </section>

      {/* Identity & Gates */}
      <section className="card-surface p-5 space-y-4">
        <h2 className="text-base font-semibold">Identity &amp; Eligibility Gates</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm">
            <span className="font-medium">Full Name</span>
            <input
              type="text"
              value={profile.name}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium">Email</span>
            <input
              type="email"
              value={profile.email}
              onChange={(e) => setProfile({ ...profile, email: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium">Phone</span>
            <input
              type="text"
              value={profile.phone}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium">City</span>
            <input
              type="text"
              value={profile.city}
              onChange={(e) => setProfile({ ...profile, city: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium">Country</span>
            <input
              type="text"
              value={profile.country}
              onChange={(e) => setProfile({ ...profile, country: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium">CV Language</span>
            <input
              type="text"
              value={profile.cvLanguage}
              onChange={(e) => setProfile({ ...profile, cvLanguage: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium">LinkedIn URL</span>
            <input
              type="text"
              value={profile.linkedinUrl}
              onChange={(e) => setProfile({ ...profile, linkedinUrl: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium">GitHub URL</span>
            <input
              type="text"
              value={profile.githubUrl}
              onChange={(e) => setProfile({ ...profile, githubUrl: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium">Headline</span>
            <input
              type="text"
              value={profile.linkedinHeadline}
              onChange={(e) => setProfile({ ...profile, linkedinHeadline: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="text-sm">
            <span className="font-medium">Work Authorization (comma separated)</span>
            <input
              type="text"
              value={csvField(profile.workAuthorization)}
              onChange={(e) =>
                setProfile({ ...profile, workAuthorization: parseCsvField(e.target.value) })
              }
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium">Deal-Breakers (comma separated)</span>
            <input
              type="text"
              value={csvField(profile.dealBreakers)}
              onChange={(e) =>
                setProfile({ ...profile, dealBreakers: parseCsvField(e.target.value) })
              }
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            />
          </label>
        </div>

        {/* Languages Table */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Languages Gate Table</span>
            <button
              type="button"
              onClick={() =>
                setProfile({
                  ...profile,
                  languages: [...profile.languages, { language: "", level: "" }],
                })
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-600 hover:underline"
            >
              <Plus className="h-3.5 w-3.5" /> Add Language
            </button>
          </div>
          <div className="space-y-2">
            {profile.languages.map((lang, idx) => (
              <div key={idx} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Language (e.g. English)"
                  value={lang.language}
                  onChange={(e) => {
                    const next = [...profile.languages];
                    next[idx] = { ...next[idx], language: e.target.value };
                    setProfile({ ...profile, languages: next });
                  }}
                  className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Level (e.g. Native, B2)"
                  value={lang.level}
                  onChange={(e) => {
                    const next = [...profile.languages];
                    next[idx] = { ...next[idx], level: e.target.value };
                    setProfile({ ...profile, languages: next });
                  }}
                  className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() =>
                    setProfile({
                      ...profile,
                      languages: profile.languages.filter((_, i) => i !== idx),
                    })
                  }
                  className="rounded-lg border border-[var(--border)] px-2 text-rose-500 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Skills & Search Queries */}
      <section className="card-surface p-5 space-y-4">
        <h2 className="text-base font-semibold">Technical Skills &amp; Search Queries</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="text-sm">
            <span className="font-medium">Primary Skills</span>
            <input
              type="text"
              value={csvField(profile.primarySkills)}
              onChange={(e) =>
                setProfile({ ...profile, primarySkills: parseCsvField(e.target.value) })
              }
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium">Secondary Skills</span>
            <input
              type="text"
              value={csvField(profile.secondarySkills)}
              onChange={(e) =>
                setProfile({ ...profile, secondarySkills: parseCsvField(e.target.value) })
              }
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium">Domain Expertise</span>
            <input
              type="text"
              value={csvField(profile.domainExpertise)}
              onChange={(e) =>
                setProfile({ ...profile, domainExpertise: parseCsvField(e.target.value) })
              }
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium">Search Queries (/scrape defaults)</span>
            <input
              type="text"
              value={csvField(profile.searchQueries)}
              onChange={(e) =>
                setProfile({ ...profile, searchQueries: parseCsvField(e.target.value) })
              }
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            />
          </label>
        </div>
      </section>

      {/* Experience */}
      <section className="card-surface p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Verified Professional Experience (Ground Truth)</h2>
          <button
            type="button"
            onClick={() =>
              setProfile({
                ...profile,
                experience: [
                  ...profile.experience,
                  {
                    id: `exp-${Date.now()}`,
                    title: "",
                    company: "",
                    location: "",
                    startDate: "",
                    endDate: "",
                    bullets: [""],
                  },
                ],
              })
            }
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
          >
            <Plus className="h-3.5 w-3.5" /> Add Role
          </button>
        </div>
        <div className="space-y-4">
          {profile.experience.map((exp, idx) => (
            <div key={exp.id} className="rounded-lg border border-[var(--border)] p-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <input
                  type="text"
                  placeholder="Job Title"
                  value={exp.title}
                  onChange={(e) => {
                    const next = [...profile.experience];
                    next[idx] = { ...next[idx], title: e.target.value };
                    setProfile({ ...profile, experience: next });
                  }}
                  className="rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-sm lg:col-span-2"
                />
                <input
                  type="text"
                  placeholder="Company"
                  value={exp.company}
                  onChange={(e) => {
                    const next = [...profile.experience];
                    next[idx] = { ...next[idx], company: e.target.value };
                    setProfile({ ...profile, experience: next });
                  }}
                  className="rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Start (e.g. 2023)"
                  value={exp.startDate}
                  onChange={(e) => {
                    const next = [...profile.experience];
                    next[idx] = { ...next[idx], startDate: e.target.value };
                    setProfile({ ...profile, experience: next });
                  }}
                  className="rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="End (e.g. Present)"
                  value={exp.endDate}
                  onChange={(e) => {
                    const next = [...profile.experience];
                    next[idx] = { ...next[idx], endDate: e.target.value };
                    setProfile({ ...profile, experience: next });
                  }}
                  className="rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-sm"
                />
              </div>
              <textarea
                rows={3}
                placeholder="One achievement bullet per line..."
                value={exp.bullets.join("\n")}
                onChange={(e) => {
                  const next = [...profile.experience];
                  next[idx] = {
                    ...next[idx],
                    bullets: e.target.value.split("\n").filter((b) => b.trim().length > 0),
                  };
                  setProfile({ ...profile, experience: next });
                }}
                className="w-full rounded border border-[var(--border)] bg-[var(--bg)] p-2.5 text-sm"
              />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
