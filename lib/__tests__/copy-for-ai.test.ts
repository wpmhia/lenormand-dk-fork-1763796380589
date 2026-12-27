import { describe, expect, it } from "vitest";
import { buildCopyForAiContext } from "@/lib/copy-for-ai";
import { CARD_CATALOG } from "@/lib/card-catalog";
import { getDefinition } from "@/lib/spread-definitions";

const drawn = (n: number, offset = 0) =>
  Array.from({ length: n }, (_, i) => ({
    id: CARD_CATALOG[(i + offset) % 36]!.id,
    position: i,
  }));

const LAYOUTS = [
  ["single-card", 1],
  ["sentence-3", 3],
  ["sentence-5", 5],
  ["comprehensive", 9],
  ["grand-tableau", 36],
] as const;

describe("Copy for AI: self-contained context from native spread facts", () => {
  it.each(LAYOUTS)("%s carries question, spread and every card position", (spreadId, count) => {
    const text = buildCopyForAiContext(spreadId, "Will this work out?", drawn(count));
    expect(text).toContain("Will this work out?");
    expect(text).toContain(getDefinition(spreadId)!.label);
    for (let position = 1; position <= count; position += 1) {
      expect(text).toContain(`Position ${position}`);
    }
    expect(text).toContain("LENORMAND INTELLIGENCE");
    expect(text).toContain("Context version:");
  });

  it("carries valid grid relationships and no invalid ones", () => {
    const text = buildCopyForAiContext(
      "comprehensive",
      "Q?",
      Array.from({ length: 9 }, (_, i) => ({ id: i + 1, position: i })),
    );
    expect(text).toContain("Positions 4-5");
    expect(text).toContain("Positions 5-6");
    expect(text).not.toContain("Positions 3-4");
    expect(text).not.toContain("Positions 6-7");
  });


  it("shares the core interpretation principles and compact grid context", () => {
    const text = buildCopyForAiContext(
      "comprehensive",
      "Q?",
      Array.from({ length: 9 }, (_, i) => ({ id: i + 1, position: i })),
    );
    expect(text).toContain(
      "Do not automatically attribute every card to the person being asked about.",
    );
    expect(text).toContain("## Centre");
    expect(text).toContain("Centre: 5 ");
    expect(text).not.toContain("Spread lines and groups");
  });

  it("carries exact Grand Tableau houses without authored house prose", () => {
    const text = buildCopyForAiContext(
      "grand-tableau",
      "Q?",
      Array.from({ length: 36 }, (_, i) => ({ id: i + 1, position: i })),
    );
    expect(text).toContain("Houses (Grand Tableau)");
    expect(text).toContain("House 21 (Mountain): Mountain");
    expect(text).not.toMatch(/application-authored house theme|historical source claim/);
  });

  it("includes card cores and the completed hybrid Answer and Reading", () => {
    const text = buildCopyForAiContext(
      "sentence-3",
      "Will my relationship improve?",
      [24, 21, 33].map((id, position) => ({ id, position })),
      "both",
      {
        modelReading: {
          answer: "Yes, with conditions.",
          reading: "Heart meets Mountain, then Key.",
        },
      },
    );
    expect(text).toContain("Heart");
    expect(text).toContain("fixed pair doctrine");
    expect(text).toContain("Answer: Yes, with conditions.");
    expect(text).toContain("one concise model call");
    expect(text).toContain("deterministic English NLG");
    expect(text).toContain("Heart meets Mountain, then Key.");
  });

  it("normalizes a legacy duplicated Reading heading in the copied reading body", () => {
    const text = buildCopyForAiContext(
      "sentence-3",
      "Will my relationship improve?",
      [24, 21, 33].map((id, position) => ({ id, position })),
      "both",
      {
        modelReading: {
          answer: "Yes, with conditions.",
          reading: "Reading\n\n### Horizontal lines\n\n- **Heart with Mountain**: An obstacle before the heart.",
        },
      },
    );
    expect(text).toContain("## Reading");
    expect(text).not.toContain("## Reading\n\nReading");
    expect(text).toContain("### Horizontal lines");
  });

  it("includes both significators and keeps subject gender for pronouns only", () => {
    const text = buildCopyForAiContext(
      "sentence-3",
      "Q?",
      [29, 28, 24].map((id, position) => ({ id, position })),
      undefined,
      { subjectGender: "female" },
    );
    expect(text).toContain("Significator: Woman at position 1 (anima)");
    expect(text).toContain("Significator: Man at position 2 (animus)");
    expect(text).toContain("Subject gender of the person asked about: female");
  });

  it("sends nothing anywhere: the context is only built for pasting", () => {
    expect(buildCopyForAiContext.toString()).not.toMatch(/fetch\(|XMLHttpRequest/);
  });
});
