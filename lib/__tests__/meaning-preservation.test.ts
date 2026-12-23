import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { contextualMeaning, meaningDomain } from "@/lib/interpretation/knowledge/context";
import { isAdverseCard } from "@/lib/interpretation/engine-relations";
import { buildCopyForAiContext } from "@/lib/copy-for-ai";

const CARDS = [33, 16, 34, 19, 18];
const QUESTION = "Wat windt Mahican op?";

describe("fixed traditional base", () => {
  it("keeps traditional card polarity fixed in every domain", () => {
    expect(CARD_PROFILES[19]!.polarity).toBe("mixed");
    expect(CARD_PROFILES[19]!.effects).toContain("obstruction");
    expect(CARD_PROFILES[19]!.effects).toContain("stabilisation");
    expect(isAdverseCard(CARD_PROFILES[19]!, ["attraction"])).toBe(true);
    expect(isAdverseCard(CARD_PROFILES[19]!, ["career"])).toBe(true);
  });

  it("uses contextual meanings without rewriting traditional polarity", () => {
    expect(meaningDomain("attraction")).toBe("attraction");
    expect(contextualMeaning(33, "attraction").noun).toMatch(/opened|reached|touched/i);
    expect(contextualMeaning(16, "attraction").noun).toMatch(/fantasy|imagination/i);
    expect(contextualMeaning(34, "attraction").noun).toMatch(/pleasure|abundance|spontaneity/i);
    expect(contextualMeaning(19, "attraction").noun).toMatch(/autonomy|personal space|boundaries/i);
    expect(contextualMeaning(18, "attraction").noun).toMatch(/trust|familiarity|intimacy/i);
    // Profile is unchanged by asking for a contextual meaning.
    expect(CARD_PROFILES[34]!.polarity).toBe("supportive");
    expect(CARD_PROFILES[19]!.polarity).toBe("mixed");
  });
});

describe("NLG realises the actual plan and only the drawn cards", () => {
  it("includes only themes present in the drawn cards and states the plan direction", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "Is he attracted to me?",
      cardIds: CARDS,
    });
    expect(reading.plan.analysis.subject).toBe("attraction");
    expect(reading.plan.direction).toBe("mixed");
    expect(`${reading.answer}\n${reading.reading}`).toMatch(/attraction/i);
    expect(`${reading.answer}\n${reading.reading}`).toMatch(/opened, reached or touched/i);
    expect(`${reading.answer}\n${reading.reading}`).toMatch(/fantasy, imagination/i);
    expect(`${reading.answer}\n${reading.reading}`).toMatch(/pleasure, abundance and spontaneity/i);
    expect(`${reading.answer}\n${reading.reading}`).toMatch(/autonomy, personal space/i);
    expect(`${reading.answer}\n${reading.reading}`).toMatch(/familiar trust/i);
    expect(`${reading.answer}\n${reading.reading}`).toMatch(/carries both constructive and obstructive evidence/i);
    // No unconditional thematic synthesis beyond the actual card meanings.
    expect(`${reading.answer}\n${reading.reading}`).not.toMatch(/fantasy, freedom, autonomy and trusted familiarity/i);
    expect(reading.reading).not.toMatch(/fantasy, freedom, autonomy and trusted familiarity/i);
  });

  it("produces different answers for different attraction card combinations", async () => {
    const other = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Is he attracted to me?",
      cardIds: [24, 12, 9],
    });
    const first = await buildNativeReading({
      spreadId: "sentence-5",
      question: "Is he attracted to me?",
      cardIds: CARDS,
    });
    expect(other.answer).not.toBe(first.answer);
    expect(other.answer).not.toMatch(/free-flowing pleasure|being opened, reached/i);
    expect(first.answer).not.toMatch(/compliments|admiration/i);
  });

  it("keeps native answer, extended reading, contextual meanings and Copy for AI aligned", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "Is he attracted to me?",
      cardIds: CARDS,
    });
    const copy = buildCopyForAiContext(
      "sentence-5",
      "Is he attracted to me?",
      CARDS.map((id, position) => ({ id, position })),
      "both",
      {
        nativeReading: { answer: reading.answer, reading: reading.reading },
        analysis: reading.plan.analysis as never,
        plan: reading.plan,
      },
    );
    expect(copy).toContain(reading.answer);
    expect(copy).toContain(reading.reading);
    expect(copy).toContain("Card meanings (traditional and effective contextual)");
    expect(copy).toContain("fixed traditional base");
    expect(copy).toContain("Effective contextual [attraction and intimacy]");
    expect(copy).toContain("fixed traditional card profile; contextual meaning does not change polarity or effects");
    expect(copy).toContain("effective polarity mixed");
    expect(copy).toContain("Direction: mixed");
  });
});
