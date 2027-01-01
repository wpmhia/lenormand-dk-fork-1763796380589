import { describe, expect, it } from "vitest";
import { buildSymbolicContext } from "@/lib/interpretation/context";
import { INTERPRETATION_PROMPT_VERSION } from "@/lib/interpretation/prompt";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import { getDefinition } from "@/lib/spread-definitions";
import {
  SEMANTIC_VALIDATION_CORPUS,
  SEMANTIC_VALIDATION_FRAMINGS,
  corpusCoverage,
  framedQuestion,
} from "../../experiments/semantic-validation/corpus";
import { analyzeAnswer, buildFixtureFacts } from "../../experiments/semantic-validation/analysis";
import {
  LEGACY_CONTEXT_VERSION,
  LEGACY_PROMPT_VERSION,
  buildLegacyV1Prompt,
} from "../../experiments/semantic-validation/legacy-v1";

describe("semantic validation corpus design", () => {
  it("contains at least 20 held-out fixtures with balanced spread, domain and intent coverage", () => {
    const coverage = corpusCoverage();
    expect(coverage.fixtures).toBeGreaterThanOrEqual(20);
    for (const spread of ["sentence-3", "sentence-5", "comprehensive", "grand-tableau"]) {
      expect(coverage.spreads[spread]).toBeGreaterThan(0);
    }
    for (const domain of ["relationship", "family", "work", "practical-decision"]) {
      expect(coverage.domains[domain]).toBeGreaterThan(0);
    }
    for (const intent of ["predictive", "explanatory", "comparative", "advisory"]) {
      expect(coverage.intents[intent]).toBeGreaterThan(0);
    }
  });

  it("keeps the underlying question, cards and settings identical across controlled framings", () => {
    for (const fixture of SEMANTIC_VALIDATION_CORPUS) {
      const definition = getDefinition(fixture.spreadId)!;
      expect(fixture.cardIds).toHaveLength(definition.cardCount);
      expect(new Set(fixture.cardIds).size).toBe(definition.cardCount);
      for (const framing of SEMANTIC_VALIDATION_FRAMINGS) {
        const question = framedQuestion(fixture, framing);
        expect(question.endsWith(fixture.baseQuestion)).toBe(true);
        if (framing === "neutral") expect(question).toBe(fixture.baseQuestion);
        if (framing === "negative") expect(question.startsWith(fixture.negativeFraming)).toBe(true);
        if (framing === "positive") expect(question.startsWith(fixture.positiveFraming)).toBe(true);
      }
    }
  });

  it("keeps exactly three controlled framings per fixture", () => {
    expect(SEMANTIC_VALIDATION_FRAMINGS).toEqual(["negative", "neutral", "positive"]);
  });
});

describe("legacy comparison snapshot", () => {
  const gt = SEMANTIC_VALIDATION_CORPUS.find((fixture) => fixture.spreadId === "grand-tableau")!;

  it("identifies the previous contract as v1/context v6 and keeps production at v2/context v7", () => {
    const legacy = buildLegacyV1Prompt({
      spreadId: gt.spreadId,
      question: framedQuestion(gt, "neutral"),
      cardIds: [...gt.cardIds],
      significatorPreference: gt.significatorPreference,
      subjectGender: gt.subjectGender,
    });
    expect(legacy.promptVersion).toBe(LEGACY_PROMPT_VERSION);
    expect(legacy.contextVersion).toBe(LEGACY_CONTEXT_VERSION);
    expect(legacy.promptVersion).toBe("lenormand.hybrid.v1");
    expect(legacy.contextVersion).toBe("lenormand.context.v6");
    expect(INTERPRETATION_PROMPT_VERSION).toBe("lenormand.hybrid.v2");
    expect(legacy.maxOutputTokens).toBe(260);
  });

  it("reproduces the previous asymmetric Grand Tableau combination selection", () => {
    const legacy = buildLegacyV1Prompt({
      spreadId: gt.spreadId,
      question: framedQuestion(gt, "neutral"),
      cardIds: [...gt.cardIds],
      significatorPreference: gt.significatorPreference,
      subjectGender: gt.subjectGender,
    });
    const currentFacts = buildSpreadFacts(gt.spreadId, gt.cardIds, gt.significatorPreference);
    const currentContext = buildSymbolicContext(currentFacts);
    expect(currentContext.combinations).toHaveLength(107);
    const legacyCombinationLines = legacy.userPrompt
      .split("\n")
      .filter((line) => /^- \d+ .+ with \d+ .+: /.test(line));
    expect(legacyCombinationLines.length).toBeLessThan(currentContext.combinations.length);
    expect(legacyCombinationLines.some((line) => line.includes("Stars with Heart"))).toBe(false);
  });
});

describe("automated evaluator separation", () => {
  const fixture = SEMANTIC_VALIDATION_CORPUS.find(
    (item) => item.id === "gt-relationship-advisory",
  )!;
  const fixtureFacts = buildFixtureFacts(fixture);

  it("does not treat card-name co-occurrence across sentences as interpretation of a relationship", () => {
    const analysis = analyzeAnswer(
      "Mountain is mentioned first. Coffin appears in a separate sentence later.",
      fixture,
      fixtureFacts,
    );
    expect(analysis.geometricalRelationshipAccuracy.claims).toHaveLength(0);
    expect(analysis.geometricalRelationshipAccuracy.errorCount).toBe(0);
  });

  it("flags an explicit false adjacency claim but accepts a true one", () => {
    const falseClaim = analyzeAnswer("Ring is beside Key.", fixture, fixtureFacts);
    expect(falseClaim.geometricalRelationshipAccuracy.errorCount).toBe(1);
    const trueClaim = analyzeAnswer("Stars is beside Heart.", fixture, fixtureFacts);
    expect(trueClaim.geometricalRelationshipAccuracy.errorCount).toBe(0);
  });

  it("checks explicit house placement claims against card-at-position facts", () => {
    const valid = analyzeAnswer("Tower is in House 26.", fixture, fixtureFacts);
    expect(valid.housePlacementAccuracy.claims).toHaveLength(1);
    expect(valid.housePlacementAccuracy.errorCount).toBe(0);
    const invalid = analyzeAnswer("Tower is in House 15.", fixture, fixtureFacts);
    expect(invalid.housePlacementAccuracy.claims).toHaveLength(1);
    expect(invalid.housePlacementAccuracy.errorCount).toBe(1);
  });

  it("keeps manual semantic assessments pending rather than fabricating them", () => {
    const analysis = analyzeAnswer("A grounded answer.", fixture, fixtureFacts);
    expect(analysis.evaluator).toBe("automated-heuristic");
    expect(fixtureFacts.facts.pairs.length).toBeGreaterThan(0);
  });
});
