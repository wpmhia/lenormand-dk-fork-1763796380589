import { describe, expect, it } from "vitest";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { routeQuestion } from "@/lib/interpretation/question-router";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import { buildRelationGraph } from "@/lib/interpretation/relation-graph";
import { rankSignificatorNeighbours } from "@/lib/interpretation/contextual-narrative";
import { buildCopyForAiContext } from "@/lib/copy-for-ai";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";

const FIXTURE = [
  10, 1, 12, 5, 19, 11, 26, 32, 9,
  15, 35, 14, 36, 2, 30, 21, 27, 4,
  22, 17, 7, 31, 6, 3, 16, 28, 34,
  18, 33, 8, 20, 13, 24, 25, 23, 29,
];

const QUESTION =
  "Should I contact my partner tonight or tomorrow? Will she explain what happened, and what should I do about our relationship?";

describe("final narrative and methodology audit", () => {
  it("recognises the compound decision, communication and relationship question without swallowing later clauses", () => {
    const analysis = routeQuestion(QUESTION);
    expect(analysis.subject).toBe("love");
    expect(analysis.subjects).toContain("love");
    expect(analysis.subjects).toContain("communication");
    expect(analysis.intents).toContain("decision");
    expect(analysis.intents).toContain("advice");
    expect(analysis.intents).toContain("explanation");
    expect(analysis.understood).toBe(true);
    expect(analysis.alternatives).toEqual(["contact my partner tonight", "tomorrow"]);
    expect(analysis.alternatives?.join(" ")).not.toMatch(/will she explain|relationship/i);
    expect(analysis.timeframe).toBeNull();
  });

  it("keeps Grand Tableau geometry strict: centre axis 14/23, no out-of-range row or column windows", () => {
    const facts = buildSpreadFacts("grand-tableau", FIXTURE);
    expect(facts.centre?.position).toBe(14);
    expect(facts.centreAxis.map((card) => card.position)).toEqual([14, 23]);
    expect(facts.centreAxis.map((card) => card.position)).not.toContain(19);
    expect(facts.triples).toHaveLength(46);
    for (const triple of facts.triples) {
      expect(triple.positions.every((position) => position >= 1 && position <= 36)).toBe(true);
      expect(triple.cardIds.every((id) => Boolean(CARD_PROFILES[id]))).toBe(true);
      expect(new Set(triple.positions).size).toBe(3);
    }
  });

  it("prioritises Ring–Mice–Woman around the selected significator and relevant communication evidence", async () => {
    const reading = await buildNativeReading({ spreadId: "grand-tableau", question: QUESTION, cardIds: FIXTURE });
    const facts = buildSpreadFacts("grand-tableau", FIXTURE);
    const rel = buildRelationGraph(facts, ["love", "communication"]);
    const woman = facts.significators.find((sig) => sig.role === "anima")!;
    const neighbours = rankSignificatorNeighbours(
      rel.edges,
      woman.position,
      facts.significators.map((sig) => sig.position),
    );
    const topTwo = neighbours.slice(0, 2).map((edge) => edge.evidence.positions.slice().sort((a, b) => a - b).join("-"));
    expect(topTwo).toContain("35-36");

    expect(reading.plan.dominant?.positions.join("-")).toBe("34-35-36");
    expect(reading.plan.dominant?.cardIds).toEqual([25, 23, 29]);
    expect(reading.answer).toMatch(/Ring/);
    expect(reading.answer).toMatch(/Mice/);
    expect(reading.answer).toMatch(/Woman/);
    expect(reading.answer).toMatch(/worn down|strain|pressure/i);
    expect(reading.answer).toMatch(/Letter|Man|message|communication/i);
  });

  it("answers every part of the compound question with conditional guidance and honest limits", async () => {
    const reading = await buildNativeReading({ spreadId: "grand-tableau", question: QUESTION, cardIds: FIXTURE });
    const answer = reading.answer;
    expect(answer).toMatch(/contact/i);
    expect(answer).toMatch(/time|moment|calm/i);
    expect(answer).toMatch(/explanation.*not guaranteed|not guaranteed.*explanation/i);
    expect(answer).toMatch(/obstacle|strain/i);
    expect(answer).toMatch(/For the relationship/i);
    expect(answer).toMatch(/cannot establish what happened/i);
    expect(answer).toMatch(/guarantee an explanation/i);
    expect(answer).toMatch(/not by itself prove wrongdoing/i);
    expect(answer).toMatch(/ask whether|whether they|choose a calm|let the response/i);
    expect(answer.split(/(?<=[.!?])\s+/).filter(Boolean).length).toBeLessThanOrEqual(6);
    expect(answer).not.toMatch(/triple-compounds|relationType|priority|position \d+/i);
    expect(`${answer}\n${reading.reading}`).not.toMatch(/\b(?:cheat\w*|infidelity|unfaithful|affair)\b/i);
    expect(answer).not.toMatch(/(?:will|does|is)\s+guarantee|guarantees that|guaranteed to/i);
  });

  it("never treats the Grand Tableau as a chronological sentence or invents a temporal card assignment", async () => {
    const reading = await buildNativeReading({ spreadId: "grand-tableau", question: QUESTION, cardIds: FIXTURE });
    const text = `${reading.answer}\n${reading.reading}`;
    expect(text).not.toMatch(/position 19[^.]{0,40}(?:centre|center)/i);
    expect(text).not.toMatch(/Scythe[^.]{0,80}(?:tonight|tomorrow)/i);
    expect(text).not.toMatch(/\b(?:tonight|tomorrow)\b/i);
    expect(text).not.toMatch(
      /Woman[^.]{0,100}(?:closing card|final card|end of the sequence|chronological)/i,
    );
    expect(text).not.toMatch(/closing card|chronological|linear 36-card|as a timeline/i);
    expect(reading.reading).toMatch(/centre axis/i);
    expect(reading.reading).toMatch(/position 14/i);
    expect(reading.reading).toMatch(/position 23/i);
  });

  it("derives the answer from the actual cards rather than a fixture-specific template", async () => {
    const first = await buildNativeReading({ spreadId: "grand-tableau", question: QUESTION, cardIds: FIXTURE });
    const differentCards = await buildNativeReading({
      spreadId: "sentence-3",
      question: QUESTION,
      cardIds: [2, 31, 33],
    });
    expect(differentCards.answer).not.toBe(first.answer);
    expect(differentCards.answer).not.toMatch(/Ring|Mice|Woman/);
    expect(differentCards.plan.analysis.subject).toBe("love");
  });

  it("exports the authoritative v3 context with the selected combination, analysis and displayed reading", async () => {
    const reading = await buildNativeReading({ spreadId: "grand-tableau", question: QUESTION, cardIds: FIXTURE });
    const text = buildCopyForAiContext(
      "grand-tableau",
      QUESTION,
      FIXTURE.map((id, position) => ({ id, position })),
      "both",
      {
        nativeReading: { answer: reading.answer, reading: reading.reading },
        analysis: reading.plan.analysis as never,
        plan: reading.plan,
        source: "native",
      },
    );
    expect(text).toContain("lenormand.ai-context.v3");
    expect(text).toContain("Positions 34-35-36: Ring → Mice → Woman");
    expect(text).toContain("triple-compounds");
    expect(text).toContain("contact my partner tonight");
    expect(text).toContain("Displayed reading source: native deterministic engine");
    expect(text).toContain(reading.answer);
    expect(text).not.toContain("No reviewed combination text is catalogued");
  });
});
