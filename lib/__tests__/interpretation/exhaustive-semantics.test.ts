import { describe, expect, it } from "vitest";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import { contextualMeaning } from "@/lib/interpretation/knowledge/context";
import { classifyPairRelation, classifyTriple, RELATION_DIRECTION, tripleText } from "@/lib/interpretation/engine-relations";
import { interpretTripleContext } from "@/lib/interpretation/contextual";
import { QUESTION_SUBJECTS } from "@/lib/interpretation/schema";
import { meaningDomain } from "@/lib/interpretation/knowledge/context";
import { interpretPairContext } from "@/lib/interpretation/contextual";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { buildCopyForAiContext } from "@/lib/copy-for-ai";
import { REFERENCE_CORPUS } from "./reference-corpus";
import type { QuestionUnderstanding } from "@/lib/interpretation/question-understanding";

const CARDS = Array.from({ length: 36 }, (_, index) => index + 1);

function mulberry32(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = Math.imul(value ^ (value >>> 15), 1 | value);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(seed: number): number[] {
  const random = mulberry32(seed);
  const deck = [...CARDS];
  for (let index = deck.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [deck[index], deck[other]] = [deck[other]!, deck[index]!];
  }
  return deck;
}

describe("exhaustive semantic model checks", () => {
  it("covers all 36 cards, 1,260 ordered pairs and 42,840 ordered triples", () => {
    expect(CARDS).toHaveLength(36);
    for (const id of CARDS) {
      expect(CARD_PROFILES[id]?.id).toBe(id);
      expect(contextualMeaning(id, "general").noun.length).toBeGreaterThan(3);
    }
    let pairs = 0;
    for (const a of CARDS) {
      for (const b of CARDS) {
        if (a === b) continue;
        pairs += 1;
        const relation = classifyPairRelation(a, b);
        expect(RELATION_DIRECTION[relation], `${a}>${b}:${relation}`).toBeTruthy();
        const context = interpretPairContext(a, b, relation, "general");
        expect(context.text.length).toBeGreaterThan(20);
      }
    }
    expect(pairs).toBe(1260);

    let triples = 0;
    for (const a of CARDS) {
      for (const b of CARDS) {
        if (b === a) continue;
        for (const c of CARDS) {
          if (c === a || c === b) continue;
          triples += 1;
          const semantics = classifyTriple([a, b, c]);
          const key = `${a}-${b}-${c}`;
          expect(RELATION_DIRECTION[semantics.relation], `${key}:${semantics.relation}`).toBeTruthy();
          // Semantic invariants: composition, role consistency and non-contradiction.
          expect(semantics.adjacentRelations).toEqual([
            classifyPairRelation(a, b),
            classifyPairRelation(b, c),
          ]);
          expect(semantics.hasDifficulty, key).toBe(semantics.adverseAt.length > 0);
          expect(semantics.hasResolution, key).toBe(semantics.resolutionAt !== null);
          expect(semantics.hasMitigation, key).toBe(semantics.relation === "triple-adverse-mitigated");
          expect(semantics.difficultyConcept === null, key).toBe(!semantics.hasDifficulty);
          expect(semantics.resolutionConcept === null, key).toBe(!semantics.hasResolution);
          expect(semantics.adverseAt.every((index) => index >= 0 && index < 3), key).toBe(true);
          if (semantics.relation === "triple-compounds" || semantics.relation === "triple-closure") {
            expect(semantics.hasDifficulty, key).toBe(true);
            expect(semantics.hasResolution, key).toBe(false);
            expect(semantics.hasMitigation, key).toBe(false);
          }
          if (semantics.relation === "triple-adverse-mitigated") {
            expect(semantics.hasDifficulty, key).toBe(true);
            expect(semantics.hasMitigation, key).toBe(true);
            expect(semantics.hasResolution, key).toBe(false);
          }
          if (semantics.relation === "triple-resolves") {
            expect(semantics.hasResolution, key).toBe(true);
          }
          const text = tripleText(semantics, [a, b, c]);
          expect(text.length, key).toBeGreaterThan(20);
          expect(text, key).not.toMatch(/undefined|null|\[object/);
          if (!semantics.hasResolution) {
            expect(text, `${key}: must not claim resolution`).not.toMatch(/\breleases\b|sustained resolution|is fully resolved|resolves cleanly/i);
          }
          if (semantics.hasMitigation) {
            expect(text, `${key}: mitigation must be stated as partial`).toMatch(/partial counterweight|softened/i);
          }
          if (semantics.relation === "triple-closure") {
            expect(text, key).toMatch(/clos|ending/i);
          }
        }
      }
    }
    expect(triples).toBe(42840);
  }, 30_000);

  it("evaluates every pair and triple across every life domain with semantic invariants", () => {
    for (const subject of QUESTION_SUBJECTS) {
      const domain = meaningDomain(subject);
      for (const a of CARDS) {
        for (const b of CARDS) {
          if (a === b) continue;
          const pair = interpretPairContext(a, b, classifyPairRelation(a, b), domain);
          expect(pair.text.length, `${domain}:${a}>${b}`).toBeGreaterThan(20);
          expect(pair.text, `${domain}:${a}>${b}`).not.toMatch(/undefined|null|\[object/);
        }
      }
      for (const a of CARDS) {
        for (const b of CARDS) {
          if (b === a) continue;
          for (const c of CARDS) {
            if (c === a || c === b) continue;
            const semantics = classifyTriple([a, b, c]);
            const text = interpretTripleContext([a, b, c], semantics, domain).text;
            expect(text.length, `${domain}:${a}-${b}-${c}`).toBeGreaterThan(20);
            expect(text, `${domain}:${a}-${b}-${c}`).not.toMatch(/undefined|null|\[object/);
            if (semantics.hasMitigation) expect(text, `${domain}:${a}-${b}-${c}`).toMatch(/partial counterweight|softened/i);
            if (semantics.relation === "triple-compounds" || semantics.relation === "triple-closure") {
              expect(text, `${domain}:${a}-${b}-${c}`).not.toMatch(/sustained resolution|fully resolved/i);
            }
          }
        }
      }
    }
  }, 180_000);

  it("composes triple semantics from the adjacent pair relations and keeps mitigation distinct", () => {
    expect(classifyPairRelation(7, 2)).toBe("adverse-mitigated");
    const semantics = classifyTriple([36, 7, 2]);
    expect(semantics.relation).toBe("triple-adverse-mitigated");
    expect(semantics.hasMitigation).toBe(true);
    expect(semantics.hasResolution).toBe(false);
    expect(semantics.adjacentRelations[1]).toBe("adverse-mitigated");
  });

  it("keeps symbolic direction, desirability and proposition support separate", async () => {
    const positive = await buildNativeReading({ spreadId: "sentence-3", question: "Is my relationship falling apart?", cardIds: [2, 31, 33] });
    expect(positive.plan.direction).toBe("favourable");
    expect(positive.plan.proposition.desirability).toBe("undesirable");
    expect(positive.plan.proposition.support).toBe("contradicted");
    const negative = await buildNativeReading({ spreadId: "sentence-3", question: "Is my relationship falling apart?", cardIds: [21, 23, 36] });
    expect(negative.plan.direction).toBe("unfavourable");
    expect(negative.plan.proposition.support).toBe("supported");
    expect(negative.answer).not.toMatch(/falling apart|it is over/i);
  });

  it("derives proposition support from the one coherent native direction and ask desirability, not keyword evidence", async () => {
    const favourable = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Will I move house?",
      cardIds: [2, 31, 33],
    });
    expect(favourable.plan.direction).toBe("favourable");
    expect(favourable.plan.proposition.support).toBe("supported");
    expect(favourable.answer).toMatch(/^yes\b/i);

    const hard = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Will I move house?",
      cardIds: [21, 23, 36],
    });
    expect(hard.plan.direction).toBe("unfavourable");
    expect(hard.plan.proposition.support).toBe("contradicted");
  });

  it("uses the central card as primary theme and never defaults a significator by gender", () => {
    const fixture = [10, 1, 12, 5, 19, 11, 26, 32, 9, 15, 35, 14, 36, 2, 30, 21, 27, 4, 22, 17, 7, 31, 6, 3, 16, 28, 34, 18, 33, 8, 20, 13, 24, 25, 23, 29];
    return buildNativeReading({ spreadId: "grand-tableau", question: "Should I contact my partner what should I do about our relationship?", cardIds: fixture }).then((reading) => {
      expect(reading.plan.focalCard.basis).toBe("centre");
      expect(reading.plan.focalCard.position).toBe(reading.facts.centre?.position);
      expect(reading.plan.primaryTheme.label).toBe(reading.facts.centre?.name);
      const both = buildSpreadFacts("comprehensive", [28, 29, 1, 2, 3, 4, 5, 6, 7]);
      expect(both.significators.map((sig) => sig.position)).toEqual([1, 2]);
      expect(both.significator?.role).toBe("animus");
      const reverse = buildSpreadFacts("comprehensive", [29, 28, 1, 2, 3, 4, 5, 6, 7]);
      expect(reverse.significator?.role).toBe("anima");
    });
  });
});

describe("seeded reproducible spread properties", () => {
  const spreads = [
    { spreadId: "sentence-5" as const, count: 5 },
    { spreadId: "comprehensive" as const, count: 9 },
    { spreadId: "grand-tableau" as const, count: 36 },
  ];

  it("produces deterministic authoritative plans for seeded five-card, Petit and Grand Tableau draws", async () => {
    for (const spread of spreads) {
      for (const seed of [7, 11, 19, 21, 33, 42, 57, 64, 71, 88, 99, 123]) {
        const cardIds = shuffled(seed).slice(0, spread.count);
        const first = await buildNativeReading({ spreadId: spread.spreadId, question: "What is the outlook for my relationship?", cardIds });
        const second = await buildNativeReading({ spreadId: spread.spreadId, question: "What is the outlook for my relationship?", cardIds });
        expect(second.answer).toBe(first.answer);
        expect(second.reading).toBe(first.reading);
        expect(first.plan.focalCard.position).toBeGreaterThan(0);
        expect(first.plan.proposition.support).toBeTruthy();
        expect(first.plan.evidenceRoles).toBeTruthy();
        const exported = buildCopyForAiContext(spread.spreadId, "What is the outlook for my relationship?", cardIds.map((id, position) => ({ id, position })), "both", {
          nativeReading: { answer: first.answer, reading: first.reading },
          analysis: first.plan.analysis as never,
          plan: first.plan,
        });
        expect(exported).toContain(first.answer);
        expect(exported).toContain(first.reading);
        expect(exported).toContain(first.plan.primaryTheme.label);
      }
    }
  }, 120_000);
});

describe("semantic reference corpus", () => {
  it("keeps spread, target, polarity, temporal context and multilingual meaning consistent", async () => {
    expect(new Set(REFERENCE_CORPUS.map((item) => item.id)).size).toBe(REFERENCE_CORPUS.length);
    for (const item of REFERENCE_CORPUS) {
      const understanding: QuestionUnderstanding = {
        source: "ai",
        originalQuestion: item.originalQuestion,
        normalizedQuestion: item.normalizedQuestion,
        language: item.originalQuestion === item.normalizedQuestion ? "English" : "Dutch",
        isEnglish: item.originalQuestion === item.normalizedQuestion,
        subject: item.subject,
        subjects: item.subjects,
        intent: item.intent,
        intents: item.intents,
        semanticTarget: item.semanticTarget,
        temporalOrientation: item.temporalOrientation,
        temporalContext: null,
        timeframe: null,
        referencedEvents: item.referencedEvents ?? [],
        implicitSubjects: [],
        embeddedAssumptions: [],
        unresolvedAmbiguities: [],
        missingInformation: [],
        semanticConfidence: 0.95,
        uncertain: false,
        negation: Boolean(item.negation),
        conditional: false,
        stakes: null,
        alternatives: item.alternatives ?? [],
        entities: item.entities ?? [],
        assumption: item.assumption ?? null,
        semanticRoles: item.semanticRoles ?? null,
        isProposition: item.isProposition ?? false,
        propositionDesirability: item.propositionDesirability ?? "neutral",
        propositionConcepts: item.propositionConcepts ?? [],
        cached: false,
        fallback: false,
      };
      const reading = await buildNativeReading({
        spreadId: item.spreadId,
        question: item.originalQuestion,
        cardIds: item.cardIds,
        understanding,
      });
      expect(reading.missing, item.id).toEqual([]);
      expect(reading.plan.analysis.semanticTarget, item.id).toBe(item.semanticTarget);
      expect(reading.answer.length, item.id).toBeGreaterThan(30);
      expect(reading.reading.length, item.id).toBeGreaterThan(100);
      if (item.expectedSupport) expect(reading.plan.proposition.support, item.id).toBe(item.expectedSupport);
      if (item.expectedAnswerPattern) expect(reading.answer, item.id).toMatch(item.expectedAnswerPattern);
      const text = `${reading.answer}\n${reading.reading}`;
      expect(text, item.id).not.toMatch(/undefined|null|\[object|NaN|\{[^}]+\}/);
      expect(text, item.id).not.toMatch(/[ \t]{2,}|\b(\w+) \1\b/i);
      expect(reading.answer, item.id).not.toMatch(/nothing in the sequence offers a resolution or a counterweight/i);
      if (item.semanticTarget === "state") {
        expect(reading.answer, item.id).not.toMatch(/stance toward you|toward you/i);
      }
      if (item.semanticTarget === "person") {
        expect(reading.answer, item.id).toMatch(/toward you|about you/i);
      }
      if (item.semanticTarget === "event" && item.referencedEvents?.length) {
        expect(reading.answer, item.id).toContain(item.referencedEvents[0]!);
      }
      if (item.normalizedQuestion.includes("falling apart")) {
        expect(reading.answer, item.id).not.toMatch(/falling apart|it is over/i);
      }
      const exported = buildCopyForAiContext(item.spreadId, item.originalQuestion, item.cardIds.map((id, position) => ({ id, position })), "both", {
        nativeReading: { answer: reading.answer, reading: reading.reading },
        analysis: reading.plan.analysis as never,
        plan: reading.plan,
      });
      expect(exported, item.id).toContain(reading.answer);
      expect(exported, item.id).toContain(reading.reading);
    }
  });
});
