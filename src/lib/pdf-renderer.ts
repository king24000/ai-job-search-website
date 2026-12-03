import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
import type { TailoredCoverLetter, TailoredCV } from "./types";

function escHtml(text: string): string {
  return (text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function findLocalBrowserExecutable(): string | null {
  const candidates =
    process.platform === "win32"
      ? [
          "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
          "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
        ]
      : process.platform === "darwin"
        ? [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
          ]
        : [
            "/usr/bin/google-chrome",
            "/usr/bin/chromium",
            "/usr/bin/chromium-browser",
            "/usr/bin/microsoft-edge",
          ];

  for (const p of candidates) {
    if (fs.existsSync(/*turbopackIgnore: true*/ p)) return p;
  }
  return null;
}

export function renderCvPrintableHtml(cv: TailoredCV): string {
  const compHtml = cv.competencies
    .map((c) => `<li><strong>${escHtml(c.category)}:</strong> ${escHtml(c.items)}</li>`)
    .join("");

  const expHtml = cv.experience
    .map(
      (exp) => `
      <div class="entry">
        <div class="entry-head">
          <div>
            <span class="role">${escHtml(exp.title)}</span> — <span class="company">${escHtml(exp.company)}</span>
          </div>
          <div class="meta">${escHtml(exp.startDate)} - ${escHtml(exp.endDate)} | ${escHtml(exp.location)}</div>
        </div>
        <ul>${exp.bullets.map((b) => `<li>${escHtml(b)}</li>`).join("")}</ul>
      </div>`
    )
    .join("");

  const eduHtml = cv.education
    .map(
      (ed) => `
      <div class="entry">
        <div class="entry-head">
          <div><strong>${escHtml(ed.degree)} in ${escHtml(ed.field)}</strong> — ${escHtml(ed.institution)}</div>
          <div class="meta">${escHtml(ed.startYear)} - ${escHtml(ed.endYear)}</div>
        </div>
        ${ed.thesis ? `<p class="sub">Thesis: ${escHtml(ed.thesis)}</p>` : ""}
      </div>`
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escHtml(cv.fullName)} - CV</title>
<style>
  @page { size: A4; margin: 16mm 18mm; }
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", system-ui, -apple-system, sans-serif; color: #1e293b; font-size: 10.5pt; line-height: 1.42; margin: 0; }
  header { border-bottom: 2px solid #1d4ed8; padding-bottom: 10px; margin-bottom: 12px; }
  h1 { margin: 0; font-size: 24pt; color: #1d4ed8; letter-spacing: -0.02em; }
  .contact { margin-top: 4px; font-size: 9.2pt; color: #475569; display: flex; flex-wrap: wrap; gap: 12px; }
  .profile { font-size: 10pt; margin: 10px 0 14px; color: #334155; }
  h2 { font-size: 12pt; color: #1d4ed8; text-transform: uppercase; letter-spacing: 0.04em; border-bottom: 1px solid #cbd5e1; padding-bottom: 3px; margin: 14px 0 8px; break-after: avoid; }
  ul { margin: 4px 0 8px; padding-left: 18px; }
  li { margin-bottom: 3px; }
  .entry { margin-bottom: 10px; break-inside: avoid; }
  .entry-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  .role { font-weight: 700; color: #0f172a; }
  .company { font-weight: 600; color: #1e40af; }
  .meta { font-size: 9pt; color: #64748b; white-space: nowrap; }
  .sub { margin: 2px 0 0; font-size: 9.5pt; color: #475569; }
</style>
</head>
<body>
  <header>
    <h1>${escHtml(cv.fullName)}</h1>
    <div class="contact">
      <span>${escHtml(cv.address)}</span>
      <span>${escHtml(cv.phone)}</span>
      <span>${escHtml(cv.email)}</span>
      ${cv.linkedinUrl ? `<span>${escHtml(cv.linkedinUrl)}</span>` : ""}
      ${cv.githubUrl ? `<span>${escHtml(cv.githubUrl)}</span>` : ""}
    </div>
  </header>
  <p class="profile">${escHtml(cv.profileStatement)}</p>
  <h2>Core Competencies</h2>
  <ul>${compHtml}</ul>
  <h2>Professional Experience</h2>
  ${expHtml}
  <h2>Education</h2>
  ${eduHtml}
  ${
    cv.languages.length > 0
      ? `<h2>Languages</h2><p class="sub">${cv.languages.map((l) => `${escHtml(l.language)} (${escHtml(l.level)})`).join(" · ")}</p>`
      : ""
  }
</body>
</html>`;
}

export function renderCoverLetterPrintableHtml(cl: TailoredCoverLetter): string {
  const fontLatoDir = path.join(process.cwd(), "public", "fonts", "lato");
  const hasLocalFonts = fs.existsSync(fontLatoDir);
  const nameParts = cl.candidateName.trim().split(/\s+/);
  const first = nameParts[0] ?? cl.candidateName;
  const last = nameParts.slice(1).join(" ");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escHtml(cl.candidateName)} - Cover Letter</title>
<style>
  @page { size: A4; margin: 22mm; }
  body { font-family: "Segoe UI", system-ui, -apple-system, sans-serif; color: #2b2b2b; font-size: 11pt; line-height: 1.5; margin: 0; }
  .header { text-align: center; border-bottom: 1px solid #d1d5db; padding-bottom: 12px; margin-bottom: 22px; }
  .name { font-size: 28pt; font-weight: 300; letter-spacing: 0.02em; margin: 0; color: #111827; }
  .name strong { font-weight: 600; }
  .meta { font-size: 9.5pt; color: #6a6a6a; margin-top: 6px; }
  .recipient-row { display: flex; justify-content: space-between; margin-bottom: 20px; }
  .company { font-weight: 700; font-size: 11.5pt; }
  .address { color: #525252; font-size: 10.5pt; }
  .date { color: #525252; font-size: 10.5pt; }
  p { margin: 0 0 12px; }
  ul { margin: 8px 0 14px; padding-left: 20px; }
  li { margin-bottom: 5px; }
  .sign { margin-top: 24px; }
  .note { display: none; }
</style>
</head>
<body>
  <!-- ${hasLocalFonts ? "OpenFonts available" : "System font stack"} -->
  <div class="header">
    <h1 class="name">${escHtml(first)} <strong>${escHtml(last)}</strong></h1>
    <div class="meta">${escHtml(cl.candidateMeta)}</div>
  </div>
  <div class="recipient-row">
    <div>
      <div class="company">${escHtml(cl.companyName)}</div>
      <div class="address">${escHtml(cl.companyAddress || "Hiring Team")}</div>
    </div>
    <div class="date">${escHtml(cl.dateStr)}</div>
  </div>
  <p>${escHtml(cl.salutation)}</p>
  <p>${escHtml(cl.openingParagraph)}</p>
  ${cl.bodyParagraphs.map((p) => `<p>${escHtml(p)}</p>`).join("")}
  ${cl.highlights.length > 0 ? `<ul>${cl.highlights.map((h) => `<li>${escHtml(h)}</li>`).join("")}</ul>` : ""}
  <p>${escHtml(cl.closingParagraph)}</p>
  <div class="sign">
    <p>${escHtml(cl.signOff)}</p>
    <p><strong>${escHtml(cl.signature)}</strong></p>
  </div>
</body>
</html>`;
}

export async function htmlToPdfBuffer(html: string): Promise<Buffer> {
  const executablePath = findLocalBrowserExecutable();
  if (!executablePath) {
    throw new Error(
      "No local Chromium/Edge executable found for server-side PDF rendering. Use Browser Print -> Save as PDF in the preview instead."
    );
  }

  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu"],
  });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}
