import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "..", "..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");

const display = read("components/NativeReadingDisplay.tsx");
const copy = read("components/CopyForAIButton.tsx");
const context = read("lib/copy-for-ai.ts");
const hook = read("hooks/useReading.ts");
const client = read("lib/interpretation/client.ts");

describe("privacy: D sends only through the interpretation client, analytics stays coarse", () => {
  it("keeps provider transport in the dedicated client and out of rendering and Copy for AI", () => {
    expect(client).toContain('fetch("/api/readings/interpretation"');
    expect(hook).not.toMatch(/fetch\(|\/api\//);
    expect(display).not.toMatch(/fetch\(|\/api\/readings/);
    expect(copy).not.toMatch(/fetch\(|\/api\//);
    expect(context).not.toMatch(/fetch\(|XMLHttpRequest/);
  });

  it("the interpretation client posts only the declared question/cards fields", () => {
    expect(client).not.toMatch(/account|profile|history|previousReading|metadata/i);
    expect(read("app/api/readings/interpretation/route.ts")).not.toMatch(/userId|account|profile|history/i);
  });

  it("analytics events carry spread id and card count only, never question or reading text", () => {
    const tracked = [
      copy.match(/trackEvent\([^;]*\);/g) ?? [],
      display.match(/trackEvent\([^;]*\);/g) ?? [],
      hook.match(/trackEvent\([^;]*\);/g) ?? [],
    ].flat();
    expect(tracked).toContain('trackEvent("reading_copy_for_ai", { spreadId, cardCount: drawn.length });');
    expect(tracked.some((call) => call.includes('trackEvent("native_reading_generated"'))).toBe(true);
    for (const call of tracked) {
      expect(call, call).not.toMatch(/question|cards:|reading: /i);
    }
  });
});
