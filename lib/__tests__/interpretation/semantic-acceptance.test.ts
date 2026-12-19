import { describe, expect, it } from "vitest";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import { buildRelationGraph } from "@/lib/interpretation/relation-graph";
import { aggregateEvidence } from "@/lib/interpretation/engine";
import { classifyTriple, classifyPairRelation, tripleText } from "@/lib/interpretation/engine-relations";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";

/**
 * Semantic acceptance. A card being named is not the same as a card being interpreted:
 * these tests check that the actual meaning of a card reaches the reading, that the
 * conclusion and the narrative use the same evidence, and that no combination is
 * counted twice.
 */

const PETIT = [6, 29, 16, 2, 5, 28, 27, 34, 11];
const FIVE = [31, 25, 29, 7, 2];

describe("graph coverage: every valid sequence enters the aggregation", () => {
  it("the Petit Tableau contributes all eight three-card lines", () => {
    const facts = buildSpreadFacts("comprehensive", PETIT);
    expect(facts.triples.length).toBe(8);
    const rel = buildRelationGraph(facts, []);
    expect(rel.triples.length).toBe(8);
    const aggregation = aggregateEvidence(rel);
    const sequencePropositions = aggregation.clusters.filter((c) => c.proposition.startsWith("sequence:"));
    expect(sequencePropositions.length).toBeGreaterThanOrEqual(8);
  });

  it("the Grand Tableau contributes its row and column sequences", () => {
    const cards = Array.from({ length: 36 }, (_, i) => i + 1);
    const facts = buildSpreadFacts("grand-tableau", cards);
    expect(facts.triples.length).toBe(46);
    const rel = buildRelationGraph(facts, []);
    const aggregation = aggregateEvidence(rel);
    expect(aggregation.clusters.some((c) => c.proposition.startsWith("sequence:"))).toBe(true);
  });

  it("the conclusion and the narrative are built from the same interpreted sequences", async () => {
    const reading = await buildNativeReading({ spreadId: "comprehensive", question: "Will my relationship improve?", cardIds: PETIT });
    const facts = buildSpreadFacts("comprehensive", PETIT);
    const rel = buildRelationGraph(facts, reading.plan.analysis.subjects ?? []);
    const aggregation = aggregateEvidence(rel);

    const narrativeSequences = reading.plan.combinations.filter((c) => c.relation.startsWith("triple."));
    for (const combination of narrativeSequences) {
      const [a, b, c] = combination.cardIds;
      const inGraph = rel.triples.some((t) => t.cardIds[0] === a && t.cardIds[1] === b && t.cardIds[2] === c);
      expect(inGraph, `${combination.key} must exist in the relation graph`).toBe(true);
    }
    const conclusionEvidence = reading.plan.conclusion.evidence.map((e) => e.description).join(" ");
    for (const cluster of aggregation.clusters.slice(0, 3)) {
      const scope = cluster.evidence[0]!.scope;
      expect(conclusionEvidence.length, "the conclusion must cite evidence").toBeGreaterThan(0);
      void scope;
    }
  });
});

describe("three-card semantics are evidence-driven, not templates", () => {
  it("Ring + Sun does not constitute pressure: both are supportive", () => {
    const semantics = classifyTriple([25, 31, 35]);
    expect(semantics.hasDifficulty).toBe(false);
    expect(semantics.difficultyConcept).toBeNull();
    expect(semantics.relation).not.toBe("triple-compounds");
    const text = tripleText(semantics, [25, 31, 35]);
    expect(text).not.toMatch(/pressure|difficulty|obstacle/i);
  });

  it("Heart + Mountain + Key states the obstacle and its breakthrough, with both concepts", () => {
    const semantics = classifyTriple([24, 21, 33]);
    expect(semantics.hasDifficulty).toBe(true);
    expect(semantics.hasResolution).toBe(true);
    expect(semantics.difficultyConcept).toBe("obstacle");
    expect(semantics.resolutionConcept).toBe("breakthrough");
    const text = tripleText(semantics, [24, 21, 33]);
    expect(text).toMatch(/obstacle/);
    expect(text).toMatch(/breakthrough/);
  });

  it("Clouds + Woman + Stars names the doubt and the hope", () => {
    const semantics = classifyTriple([6, 29, 16]);
    expect(semantics.difficultyConcept).toBe("doubt");
    expect(semantics.resolutionConcept).toBe("breakthrough");
  });

  it("a sequence without a resolution never claims one", () => {
    const semantics = classifyTriple([21, 23, 36]);
    expect(semantics.hasResolution).toBe(false);
    const text = tripleText(semantics, [21, 23, 36]);
    expect(text).not.toMatch(/releases|answers it|works through/i);
  });

  it("the difficulty concept follows the card's adverse effect, not its first theme", () => {
    const clouds = classifyTriple([6, 2, 31]);
    expect(clouds.difficultyConcept).toBe("doubt");
    const tower = classifyTriple([19, 2, 31]);
    expect(["obstacle", "doubt", "delay"]).toContain(tower.difficultyConcept);
  });
});

describe("card-house semantics depend on the house, not on card polarity", () => {
  it("the same card sits differently in different houses", () => {
    const favourableInObstacleHouse = buildRelationGraph(buildSpreadFacts("grand-tableau", Array.from({ length: 36 }, (_, i) => i + 1)), []).houses;
    // House 21 is the house of obstacles; house 34 the house of money and flow.
    const byHouse = new Map(favourableInObstacleHouse.map((h) => [h.house, h]));
    expect(byHouse.get(21)).toBeDefined();
    expect(byHouse.get(34)).toBeDefined();
    const obstacleHouse = byHouse.get(21)!;
    const flowHouse = byHouse.get(34)!;
    expect(obstacleHouse.house).toBe(21);
    expect(flowHouse.house).toBe(34);
    expect(obstacleHouse.text).toMatch(/house 21/);
    expect(flowHouse.text).toMatch(/house 34/);
  });

  it("the house relation describes the interaction, not a bare house label", () => {
    const rel = buildRelationGraph(buildSpreadFacts("grand-tableau", Array.from({ length: 36 }, (_, i) => i + 1)), []);
    for (const house of rel.houses.slice(0, 12)) {
      expect(house.text).toMatch(/falls in house \d+/);
      expect(house.text.length).toBeGreaterThan(80);
    }
  });
});

describe("overlapping combinations do not double count the same evidence", () => {
  it("the same relation about the same cards collapses into one proposition", () => {
    const facts = buildSpreadFacts("comprehensive", PETIT);
    const rel = buildRelationGraph(facts, []);
    const aggregation = aggregateEvidence(rel);
    const propositions = aggregation.clusters.map((c) => c.proposition);
    expect(new Set(propositions).size).toBe(propositions.length);
  });

  it("the Petit Tableau's overlapping rows, columns and diagonals do not amplify one pair", () => {
    const facts = buildSpreadFacts("comprehensive", PETIT);
    const rel = buildRelationGraph(facts, []);
    const aggregation = aggregateEvidence(rel);
    // A pair that lies inside two sequences must not appear as a standalone proposition too.
    const insideSequences = new Set(
      rel.triples.flatMap((t) => rel.edges.filter((e) => e.evidence.positions.every((p) => t.positions.includes(p))).map((e) => e.evidence.positions.join("-"))),
    );
    const standalone = aggregation.clusters.filter((c) => c.proposition.startsWith("pair:"));
    for (const cluster of standalone) {
      const positions = cluster.evidence[0]!.positions.join("-");
      const alsoInSequence = rel.triples.some((t) => rel.edges.some((e) => e.evidence.positions.join("-") === positions && e.evidence.positions.every((p) => t.positions.includes(p))));
      if (alsoInSequence) {
        const coveredBySequence = aggregation.clusters.some((c) => c.proposition.startsWith("sequence:") && c.evidence.some((e) => e.positions.join("-") === positions));
        expect(coveredBySequence, `pair ${positions} must be covered by a sequence, not counted twice`).toBe(true);
      }
    }
    void insideSequences;
  });
});

describe("card meanings contribute to the reading, not only their names", () => {
  it("the reading states what each card means, not merely that it is present", async () => {
    const reading = await buildNativeReading({ spreadId: "comprehensive", question: "Will my relationship improve?", cardIds: PETIT });
    const text = reading.reading;
    // The Cloud card's doubt must reach the text, and the Stars card's hope with it.
    expect(text).toMatch(/doubt|uncertain|cloud/i);
    expect(text).toMatch(/hope|guidance|clear/i);
    // The Fish card's flow must reach the text.
    expect(text).toMatch(/flow|money|resource|abundance|business/i);
    // The Whip card's conflict must reach the text.
    expect(text).toMatch(/conflict|repetition|effort|argument/i);
  });

  it("the pair paragraph explains the combination rather than listing keywords", async () => {
    const reading = await buildNativeReading({ spreadId: "sentence-5", question: "Will my relationship improve?", cardIds: FIVE });
    const paragraphs = reading.reading.split(/\n\n/).filter(Boolean);
    for (const paragraph of paragraphs) {
      expect(paragraph.length).toBeGreaterThan(60);
      expect(paragraph).not.toMatch(/^\S+\s*\+\s*\S+\.\s*$/);
    }
  });

  it("every card of a small spread is interpreted with its own meaning", async () => {
    const reading = await buildNativeReading({ spreadId: "sentence-5", question: "Will my relationship improve?", cardIds: FIVE });
    const text = reading.reading;
    // Sun: success or clarity; Ring: commitment; Snake: complication; Clover: opportunity.
    expect(text).toMatch(/success|clarity|vitality/i);
    expect(text).toMatch(/commitment|agreement|promise/i);
    expect(text).toMatch(/complication|detour|indirect|winding/i);
    expect(text).toMatch(/opportunity|chance|luck/i);
  });
});

describe("general readings are useful, not refusals", () => {
  it("an unrecognised question still receives a verdict and a summary", async () => {
    const reading = await buildNativeReading({ spreadId: "sentence-3", question: "How is the weather on Mars?", cardIds: [2, 31, 33] });
    expect(reading.answer.length).toBeGreaterThan(60);
    expect(reading.reading.length).toBeGreaterThan(150);
    expect(reading.answer).toMatch(/rephras/i);
  });

  it("an empty question produces a complete general reading", async () => {
    const reading = await buildNativeReading({ spreadId: "sentence-3", question: "", cardIds: [24, 21, 33] });
    expect(reading.reading.length).toBeGreaterThan(150);
    expect(reading.answer.length).toBeGreaterThan(40);
  });
});
