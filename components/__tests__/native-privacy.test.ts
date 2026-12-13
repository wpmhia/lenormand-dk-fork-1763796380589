import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "..", "..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");

const display = read("components/NativeReadingDisplay.tsx");
const copy = read("components/CopyForAIButton.tsx");
const hook = read("hooks/useNativeReading.ts");
const context = read("lib/interpretation/ai-context.ts");

describe("privacy: interpretation stays local, analytics stays coarse", () => {
  it("the interpretation engine makes no request: the reading is generated on the device", () => {
    expect(hook).not.toMatch(/fetch\(|\/api\//);
    expect(display).not.toMatch(/fetch\(|\/api\/readings/);
  });

  it("copying for AI makes no request: nothing is sent anywhere automatically", () => {
    expect(copy).not.toMatch(/fetch\(|\/api\//);
    expect(context).not.toMatch(/fetch\(|XMLHttpRequest/);
  });

  it("analytics events carry the spread id and card count only, never question or card content", () => {
    const tracked = [
      copy.match(/trackEvent\([^;]*\);/g) ?? [],
      display.match(/trackEvent\([^;]*\);/g) ?? [],
      hook.match(/trackEvent\([^;]*\);/g) ?? [],
    ].flat();
    expect(tracked).toContain('trackEvent("reading_copy_for_ai", { spreadId, cardCount: drawn.length });');
    expect(tracked).toContain('trackEvent("native_reading_generated", { spreadId: selectedSpreadId, cardCount: cardIds.length });');
    for (const call of tracked) {
      expect(call, call).not.toMatch(/question|cards:|reading: /i);
    }
  });
});
