import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const shared = readFileSync(resolve(__dirname, "../../app/read/shared/[encoded]/SharedReadingClient.tsx"), "utf8");
const newPage = readFileSync(resolve(__dirname, "../../app/read/new/page.tsx"), "utf8");

describe("shared reading: safety", () => {
  it("shows no paywall on errors and offers a plain retry", () => {
    expect(shared).not.toContain("Premium Spread");
    expect(shared).not.toContain("Unlock with Support Code");
    expect(shared).not.toMatch(/window\.location\.href = "\/support"/);
    expect(shared).toContain("We couldn&apos;t interpret this spread");
  });

  it("uses the interpretation client for a missing saved reading and cancels superseded runs", () => {
    expect(shared).toContain("requestInterpretation(");
    expect(shared).toContain("createModelReading(");
    expect(shared).toContain("setNativeReading(");
    expect(shared).toContain("sharedAbortRef.current?.abort()");
    expect(shared).toMatch(/finally \{[\s\S]*?setNativePending\(false\)/);
    expect(shared).not.toContain("executeReadingStage");
    expect(shared).not.toContain("finalizeReadingWithNarrative");
  });

  it("maps only the supported layouts 1, 3, 5, 9 and 36, with no silent reinterpretation", () => {
    const mapping = shared.slice(shared.indexOf("function getSpreadIdFromLayoutType"), shared.indexOf("export default function SharedReadingClient"));
    for (const layout of [1, 3, 5, 9, 36]) expect(mapping).toContain(`case ${layout}:`);
    expect(mapping).not.toContain("case 7:");
    expect(mapping).toMatch(/default:\s*return null;/);
  });

  it("going back on the new-reading page resets the reading state", () => {
    const back = newPage.slice(newPage.indexOf("const handleBack"), newPage.indexOf("// Handle virtual deck draw"));
    expect(back).toContain("resetNativeReading();");
    expect(back).not.toMatch(/fetch\(|\/api\//);
  });
});
