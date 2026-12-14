import { describe, expect, it } from "vitest";
import { buildNativeReading, buildFollowUpReading } from "@/lib/interpretation/narrative";
import type { SpreadId } from "@/lib/spread-definitions";

/**
 * Mandated regressions: the two reference spreads must be interpreted as wholes, and a
 * question-routing failure must never truncate the general reading.
 */

const FIVE: { spreadId: SpreadId; cardIds: number[]; label: string } = {
  spreadId: "sentence-5",
  cardIds: [31, 25, 29, 7, 2],
  label: "Sun, Ring, Woman, Snake, Clover",
};

const PETIT: { spreadId: SpreadId; cardIds: number[]; label: string } = {
  spreadId: "comprehensive",
  cardIds: [6, 29, 16, 2, 5, 28, 27, 34, 11],
  label: "Clouds|Woman|Stars / Clover|Tree|Man / Letter|Fish|Whip",
};

const CARD_NAMES_FIVE = ["Sun", "Ring", "Woman", "Snake", "Clover"];
const CARD_NAMES_PETIT = ["Clouds", "Woman", "Stars", "Clover", "Tree", "Man", "Letter", "Fish", "Whip"];

const MODES: { mode: string; question: string; original?: string }[] = [
  { mode: "no question", question: "" },
  { mode: "general question", question: "What do I need to know right now?" },
  { mode: "relationship question", question: "Will my relationship improve?" },
  { mode: "unrecognised question", question: "How is the weather on Mars?" },
  { mode: "follow-up question", question: "What stands in the way?", original: "Will my relationship improve?" },
];

function withCase(spread: typeof FIVE, mode: (typeof MODES)[number]) {
  const input = {
    spreadId: spread.spreadId,
    question: mode.question,
    cardIds: [...spread.cardIds],
    originalQuestion: mode.original,
  };
  return mode.mode === "follow-up question"
    ? buildFollowUpReading({ ...input, originalQuestion: mode.original! })
    : buildNativeReading(input);
}

describe("mandated regression: five-card sentence", () => {
  for (const mode of MODES) {
    it(`${mode.mode}: every card contributes and Clover is never a difficult closing card`, async () => {
      const reading = await withCase(FIVE, mode);
      expect(reading.missing).toEqual([]);
      for (const name of CARD_NAMES_FIVE) {
        expect(reading.reading, `${mode.mode}: ${name} must be interpreted`).toContain(name);
      }
      expect(reading.reading).not.toMatch(/closer.*difficulty|closing.*difficulty/i);
      expect(reading.reading).not.toMatch(/momentum thins, and what closes the line/i);
      expect(reading.reading.length).toBeGreaterThan(200);
      expect(reading.plan.direction === "unclear" && mode.mode === "unrecognised question").toBe(false);
    });
  }

  it("the shape narrative is scoped to the whole line", async () => {
    const reading = await buildNativeReading({ spreadId: FIVE.spreadId, question: "Will my relationship improve?", cardIds: [...FIVE.cardIds] });
    const shape = reading.plan.combinations.find((c) => c.key.startsWith("shape."));
    expect(shape?.positions).toEqual([1, 2, 3, 4, 5]);
    expect(shape?.evidence.description).toMatch(/whole/i);
  });

  it("the concluding Clover reads as an opportunity beside the complication", async () => {
    const reading = await buildNativeReading({ spreadId: FIVE.spreadId, question: "Will my relationship improve?", cardIds: [...FIVE.cardIds] });
    expect(reading.reading).toMatch(/Clover[^.]*opportunity/i);
    expect(reading.reading).toMatch(/Snake[^.]*(complication|winding)/i);
  });
});

describe("mandated regression: petit tableau", () => {
  for (const mode of MODES) {
    it(`${mode.mode}: the whole Tableau is interpreted`, async () => {
      const reading = await withCase(PETIT, mode);
      expect(reading.missing).toEqual([]);
      for (const name of CARD_NAMES_PETIT) {
        expect(reading.reading, `${mode.mode}: ${name} must be interpreted`).toContain(name);
      }
      expect(reading.reading.length).toBeGreaterThan(400);
    });
  }

  it("addresses the central Tree, uncertainty and hope, opportunity, communication, resources and tension", async () => {
    const reading = await buildNativeReading({ spreadId: PETIT.spreadId, question: "Will my relationship improve?", cardIds: [...PETIT.cardIds] });
    const text = reading.reading;
    expect(text).toMatch(/Tree/i);
    expect(text).toMatch(/Clouds/i);
    expect(text).toMatch(/Stars/i);
    expect(text).toMatch(/Clover/i);
    expect(text).toMatch(/Letter/i);
    expect(text).toMatch(/Fish/i);
    expect(text).toMatch(/Whip/i);
    expect(text).toMatch(/Woman|Man/i);
  });

  it("is never reduced to a single pair", async () => {
    const reading = await buildNativeReading({ spreadId: PETIT.spreadId, question: "Will my relationship improve?", cardIds: [...PETIT.cardIds] });
    const paragraphs = reading.reading.split(/\n\n/).filter(Boolean);
    expect(paragraphs.length).toBeGreaterThanOrEqual(4);
    const lineKeys = reading.sections.find((section) => section.id === "movement")?.keys ?? [];
    expect(lineKeys.filter((key) => key.startsWith("grid.line.")).length).toBeGreaterThanOrEqual(4);
  });

  it("renders the same card coverage for a recognised and an unrecognised question", async () => {
    const recognised = await buildNativeReading({ spreadId: PETIT.spreadId, question: "Will my relationship improve?", cardIds: [...PETIT.cardIds] });
    const unrecognised = await buildNativeReading({ spreadId: PETIT.spreadId, question: "How is the weather on Mars?", cardIds: [...PETIT.cardIds] });
    const strip = (text: string) => text.replace(/\s+/g, " ").trim();
    for (const name of CARD_NAMES_PETIT) {
      expect(strip(unrecognised.reading)).toContain(name);
      expect(strip(recognised.reading)).toContain(name);
    }
    expect(unrecognised.plan.analysis.understood).toBe(false);
    expect(unrecognised.answer).toMatch(/rephras/i);
    expect(recognised.plan.analysis.understood).toBe(true);
  });
});
