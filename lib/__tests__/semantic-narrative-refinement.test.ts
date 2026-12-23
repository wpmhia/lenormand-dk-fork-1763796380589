import { describe, expect, it } from "vitest";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { classifyTriple, isAdverseCard } from "@/lib/interpretation/engine-relations";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { RESULTS_NARRATIVE_SYSTEM_PROMPT } from "@/lib/interpretation/results-narrative";

describe("obstruction and fragile renewal synthesis", () => {
  it("does not describe a supportive card as contributing to obstruction pressure", async () => {
    const ids = [6, 4, 1];
    expect(ids.map((id) => CARD_PROFILES[id]!.polarity)).toEqual(["challenging", "supportive", "neutral"]);
    expect(ids.map((id) => isAdverseCard(CARD_PROFILES[id]!))).toEqual([true, false, false]);
    expect(classifyTriple(ids).relation).toBe("triple-compounds");
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Will this situation improve?",
      cardIds: ids,
      understanding: {
        normalizedQuestion: "Will this situation improve?",
        subject: "development",
        subjects: ["development"],
        requestedAnswerType: "yes-no",
        intent: "yes-no",
        intents: ["yes-no"],
        isProposition: false,
        propositionDesirability: "neutral",
        propositionConcepts: [],
        uncertain: false,
        negation: false,
        conditional: false,
      } as never,
    });
    const plan = reading.plan;
    expect(plan.synthesis?.kind).toBe("obstruction");
    expect(plan.synthesis?.summary).not.toMatch(/Clouds.*House|House.*Clouds/i);
    expect(plan.synthesis?.summary).toMatch(/Clouds/);
    expect(`${reading.answer}\n${reading.reading}`).toContain("House");
  });

  it("classifies unresolved adversity followed by genuine renewal as fragile renewal, not favourable resolution", async () => {
    const ids = [6, 8, 13];
    const semantics = classifyTriple(ids);
    expect(semantics.relation).toBe("triple-fragile-renewal");
    expect(semantics.direction).toBe("mixed");
    expect(semantics.renewalAt).toBe(2);
    expect(semantics.adverseAt).toEqual([0, 1]);
    expect(semantics.hasResolution).toBe(false);
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Will the romance renew after this difficult chapter?",
      cardIds: ids,
      understanding: {
        normalizedQuestion: "Will the romance renew after this difficult chapter?",
        subject: "love",
        subjects: ["love"],
        intent: "yes-no",
        intents: ["yes-no", "future"],
        requestedAnswerType: "yes-no",
        semanticTarget: "relationship",
        propositionText: "the romance will renew",
        propositionKind: "event",
        isProposition: true,
        propositionDesirability: "desirable",
        propositionConcepts: ["romance", "renewal"],
        modality: "prediction",
        temporalOrientation: "future",
        uncertain: false,
        negation: false,
        conditional: false,
      } as never,
    });
    expect(reading.plan.direction).not.toBe("favourable");
    expect(reading.plan.synthesis?.kind).toBe("mixed");
    const text = `${reading.answer}\n${reading.reading}`;
    expect(text).toMatch(/Child|fragile|beginning|opening/i);
    expect(text).not.toMatch(/resolution is sustained|fully resolved/i);
  });
});

describe("narrative rewrite prompt preserves meaning without local interpretation", () => {
  it("instructs DeepSeek to polish only naturalness and elegance and return plain text", () => {
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/natural, concise language/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/Preserve its meaning and certainty/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/Remove jargon and repetition/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/Return only the answer/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).not.toMatch(/JSON/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT.split(/\s+/).length).toBeLessThan(60);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).not.toMatch(/two or three sentences/i);
  });


});
