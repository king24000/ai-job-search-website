import { NextResponse } from "next/server";
import {
  createStarterProfile,
  createStarterWorkspace,
  loadWorkspace,
  maskSecret,
  readSecrets,
  saveWorkspace,
  writeSecrets,
} from "@/lib/store";
import type { CandidateProfile } from "@/lib/types";

export async function GET() {
  const [ws, secrets] = await Promise.all([loadWorkspace(), readSecrets()]);
  return NextResponse.json({
    profile: ws.profile,
    configuredKeys: {
      anthropic: maskSecret(secrets.anthropicApiKey || process.env.ANTHROPIC_API_KEY),
      openai: maskSecret(secrets.openaiApiKey || process.env.OPENAI_API_KEY),
      gemini: maskSecret(secrets.geminiApiKey || process.env.GEMINI_API_KEY),
    },
  });
}

export async function PUT(request: Request) {
  const body = (await request.json()) as {
    action?: "save" | "reset_blank" | "load_demo";
    profile?: CandidateProfile;
    apiKeys?: {
      anthropicApiKey?: string;
      openaiApiKey?: string;
      geminiApiKey?: string;
    };
  };

  const ws = await loadWorkspace();

  if (body.action === "load_demo") {
    const demo = createStarterWorkspace();
    await saveWorkspace(demo);
    return NextResponse.json({ ok: true, profile: demo.profile });
  }

  if (body.action === "reset_blank") {
    const blank = createStarterProfile();
    blank.name = "Your Name";
    blank.email = "you@example.com";
    blank.phone = "";
    blank.city = "";
    blank.country = "";
    blank.linkedinUrl = "";
    blank.githubUrl = "";
    blank.experience = [];
    blank.education = [];
    blank.primarySkills = [];
    blank.secondarySkills = [];
    blank.starExamples = [];
    ws.profile = blank;
    await saveWorkspace(ws);
    return NextResponse.json({ ok: true, profile: ws.profile });
  }

  if (body.profile) {
    ws.profile = body.profile;
    await saveWorkspace(ws);
  }

  if (body.apiKeys) {
    const existing = await readSecrets();
    const updated = { ...existing };
    if (body.apiKeys.anthropicApiKey !== undefined && !body.apiKeys.anthropicApiKey.includes("••••")) {
      updated.anthropicApiKey = body.apiKeys.anthropicApiKey.trim() || undefined;
    }
    if (body.apiKeys.openaiApiKey !== undefined && !body.apiKeys.openaiApiKey.includes("••••")) {
      updated.openaiApiKey = body.apiKeys.openaiApiKey.trim() || undefined;
    }
    if (body.apiKeys.geminiApiKey !== undefined && !body.apiKeys.geminiApiKey.includes("••••")) {
      updated.geminiApiKey = body.apiKeys.geminiApiKey.trim() || undefined;
    }
    await writeSecrets(updated);
  }

  const secrets = await readSecrets();
  return NextResponse.json({
    ok: true,
    profile: ws.profile,
    configuredKeys: {
      anthropic: maskSecret(secrets.anthropicApiKey || process.env.ANTHROPIC_API_KEY),
      openai: maskSecret(secrets.openaiApiKey || process.env.OPENAI_API_KEY),
      gemini: maskSecret(secrets.geminiApiKey || process.env.GEMINI_API_KEY),
    },
  });
}
