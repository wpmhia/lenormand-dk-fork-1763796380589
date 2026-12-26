import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildCopyForAIText } from "@/lib/copy-for-ai";
import { CARD_CATALOG } from "@/lib/card-catalog";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("significators: both are included automatically", () => {
  const woman = CARD_CATALOG.find((c) => c.name === "Woman")!.id;
  const man = CARD_CATALOG.find((c) => c.name === "Man")!.id;
  const cards = [
    { id: woman, position: 0 },
    { id: man, position: 1 },
    { id: 1, position: 2 },
  ];

  it("includes both Woman and Man in Copy for AI", () => {
    const text = buildCopyForAIText("sentence-3", "Q", cards, "both");
    expect(text).toContain("Significator: Woman at position 1 (anima)");
    expect(text).toContain("Significator: Man at position 2 (animus)");
  });

  it("removes the focus selector and focus-specific UI wiring", () => {
    const header = read("components/reading/ReadingHeader.tsx");
    const viewer = read("components/ReadingViewer.tsx");
    const layout = read("components/reading/GrandTableauLayout.tsx");
    const page = read("app/read/new/page.tsx");
    const hook = read("hooks/useReading.ts");
    const copyButton = read("components/CopyForAIButton.tsx");
    const actions = read("components/reading/ReadingActions.tsx");
    const native = read("components/NativeReadingDisplay.tsx");

    for (const source of [header, viewer, layout, page, hook, copyButton, actions, native]) {
      expect(source).not.toContain("significatorType");
      expect(source).not.toContain("onSignificatorChange");
      expect(source).not.toContain("significatorToPreference");
      expect(source).not.toMatch(/Reading focus/);
    }
    for (const source of [header, viewer, layout, page, copyButton, actions, native]) {
      expect(source).not.toContain("significatorPreference");
    }
    expect(hook.match(/significatorPreference: "both"/g)).toHaveLength(2);
    expect(header).not.toContain("Woman (29)");
    expect(header).not.toContain("Man (28)");
    expect(header).not.toContain("About reading focus");
    expect(viewer).toContain("SIGNIFICATOR_CARDS");
    expect(hook).toContain('significatorPreference: "both"');
    expect(copyButton).toContain('buildCopyForAIText(spreadId, question, drawn, "both"');
    expect(layout).toContain("Grid geometry");
  });
});
