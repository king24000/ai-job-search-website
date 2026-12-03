import { describe, expect, it } from "vitest";
import { folderName, makeKey, slugify } from "@/lib/job-key";

describe("job-key", () => {
  it("folds Nordic and European Latin letters cleanly", () => {
    expect(slugify("Ørsted A/S")).toBe("orsted-a-s");
    expect(slugify("Mærsk Line")).toBe("maersk-line");
    expect(slugify("C++ & C# Engineer")).toBe("cplusplus-csharp-engineer");
  });

  it("produces deterministic length-capped keys with hash disambiguation", () => {
    const k1 = makeKey(
      "Deloitte Consulting International",
      "Senior Cyber Intelligence Center Security Analyst Level Two Focus A"
    );
    const k2 = makeKey(
      "Deloitte Consulting International",
      "Senior Cyber Intelligence Center Security Analyst Level Two Focus B"
    );
    expect(k1).not.toBe(k2);
    expect(k1.split("_")[1].length).toBeLessThanOrEqual(60);
  });

  it("falls back cleanly when title has non-Latin script", () => {
    const k = makeKey("Sber", "Программист AI", "https://example.com/jobs/98765432");
    expect(k).toMatch(/^sber_/);
  });

  it("matches report_data folderName rule", () => {
    expect(folderName("Acme / Corp.", "ML Engineer (L2)")).toBe("acme_corp_ml_engineer_l2");
  });
});
