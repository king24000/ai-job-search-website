import { NextResponse } from "next/server";
import {
  htmlToPdfBuffer,
  renderCoverLetterPrintableHtml,
  renderCvPrintableHtml,
} from "@/lib/pdf-renderer";
import type { TailoredCoverLetter, TailoredCV } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      type: "cv" | "cover_letter";
      cv?: TailoredCV;
      coverLetter?: TailoredCoverLetter;
      filename?: string;
    };

    const html =
      body.type === "cv" && body.cv
        ? renderCvPrintableHtml(body.cv)
        : body.type === "cover_letter" && body.coverLetter
          ? renderCoverLetterPrintableHtml(body.coverLetter)
          : null;

    if (!html) {
      return NextResponse.json({ error: "Missing CV or Cover Letter payload" }, { status: 400 });
    }

    const pdf = await htmlToPdfBuffer(html);
    const filename = (body.filename || (body.type === "cv" ? "tailored_cv.pdf" : "cover_letter.pdf")).replace(
      /[^a-zA-Z0-9._-]/g,
      "_"
    );

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "PDF rendering failed" },
      { status: 500 }
    );
  }
}
