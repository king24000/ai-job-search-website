import { NextResponse } from "next/server";
import { lookupSalary, validateSalaryDataset } from "@/lib/salary";
import { loadWorkspace, saveWorkspace } from "@/lib/store";
import type { SalaryDataset, SalaryEntry } from "@/lib/types";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") ?? "";
  const city = searchParams.get("city") ?? undefined;

  const ws = await loadWorkspace();
  const matches = query.trim() ? lookupSalary(ws.salaryData, query, city) : [];
  return NextResponse.json({
    metadata: ws.salaryData.metadata,
    totalCompanies: ws.salaryData.companies.length,
    companies: ws.salaryData.companies,
    matches,
  });
}

export async function POST(request: Request) {
  const body = (await request.json()) as {
    dataset?: SalaryDataset;
    entry?: SalaryEntry;
  };

  const ws = await loadWorkspace();

  if (body.dataset) {
    const check = validateSalaryDataset(body.dataset);
    if (check.errors.length > 0) {
      return NextResponse.json({ error: check.errors[0], warnings: check.warnings }, { status: 400 });
    }
    ws.salaryData = body.dataset;
    await saveWorkspace(ws);
    return NextResponse.json({ ok: true, warnings: check.warnings, totalCompanies: ws.salaryData.companies.length });
  }

  if (body.entry?.company) {
    ws.salaryData.companies.unshift(body.entry);
    await saveWorkspace(ws);
    return NextResponse.json({ ok: true, companies: ws.salaryData.companies });
  }

  return NextResponse.json({ error: "Provide a dataset or company entry" }, { status: 400 });
}
