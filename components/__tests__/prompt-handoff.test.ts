import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildCopyForAIText } from "@/lib/copy-for-ai";
import { CARD_CATALOG } from "@/lib/card-catalog";

const copyButton = readFileSync(resolve(__dirname, "../CopyForAIButton.tsx"), "utf8");
const drawn = (n: number) => CARD_CATALOG.slice(0, n).map((c, i) => ({ id: c.id, position: i }));
const QUESTION = "Will this situation move forward in the coming weeks?";

describe("handoff: the full context is copied, never truncated, never put in a URL", () => {
  it.each([
    ["short 3-card", "sentence-3", 3],
    ["medium 9-card", "comprehensive", 9],
    ["long 36-card", "grand-tableau", 36],
  ] as const)("%s context keeps the question and every card, with no truncation marker", (_label, spread, n) => {
    const text = buildCopyForAIText(spread, QUESTION, drawn(n));
    expect(text).toContain(QUESTION);
    expect(text).not.toMatch(/\.\.\.|…|\[truncated\]|\[cut\]/i);
    for (const card of drawn(n)) {
      expect(text).toContain(CARD_CATALOG.find((c) => c.id === card.id)!.name);
    }
  });

  it("the copied context carries the interpretation instructions and the version marker", () => {
    const text = buildCopyForAIText("sentence-3", QUESTION, drawn(3));
    expect(text).toContain("Interpretation rules for the external assistant");
    expect(text).toContain("lenormand.context.v6");
  });

  it("a failed clipboard keeps the user on the page and shows the manual-copy fallback", () => {
    expect(copyButton).toContain("Your browser blocked clipboard access");
    expect(copyButton).toContain("Copy the reading manually");
  });

  it("the copied context is self-contained: geometry, houses and the completed reading all travel", () => {
    const drawn36 = CARD_CATALOG.map((c, i) => ({ id: c.id, position: i }));
    const text = buildCopyForAIText("grand-tableau", "Full picture?", drawn36, "both", {
      modelReading: { answer: "Model answer text.", reading: "Model reading text." },
    });
    expect(text).toContain("Geometrical relationships");
    expect(text).toContain("Houses (Grand Tableau)");
    expect(text).toContain("Answer: Model answer text.");
    expect(text).toContain("Model answer text.");
    expect(text).toContain("Model reading text.");
  });

  it("a follow-up question travels in the context when present", () => {
    const text = buildCopyForAIText("sentence-3", QUESTION, drawn(3), "both", {
      followUpQuestion: "What about next month?",
    });
    expect(text).toContain("Follow-up question");
    expect(text).toContain("What about next month?");
  });
});
