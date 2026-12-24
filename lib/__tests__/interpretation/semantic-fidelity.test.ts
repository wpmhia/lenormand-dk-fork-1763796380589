import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildNativeReading, applyResultsNarrative, buildNarrativeFindings } from "@/lib/interpretation/narrative";
import { buildInterpretationPlan } from "@/lib/interpretation/engine";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import { buildRelationGraph } from "@/lib/interpretation/relation-graph";
import { classifyPairRelation, classifyTriple, relationDirection } from "@/lib/interpretation/engine-relations";
import { interpretPairContext, interpretTripleContext } from "@/lib/interpretation/contextual";
import { buildAiContext, buildContextualCombinationMeanings } from "@/lib/interpretation/ai-context";
import { contextualMeaning, meaningDomain } from "@/lib/interpretation/knowledge/context";
import { QUESTION_INTENTS, type QuestionIntent, type QuestionSubject } from "@/lib/interpretation/schema";
import { generateResultsNarrative } from "@/lib/results-narrative-service";
import { readQuestionUnderstandingConfig } from "@/lib/question-understanding-service";
import { parseQuestionUnderstandingContent } from "@/lib/interpretation/question-understanding";
import type { SpreadId } from "@/lib/spread-definitions";

const GT_CARDS = [24, 6, 14, 31, 3, 18, 27, 21, 10, 29, 33, 5, 16, 11, 25, 2, 34, 19, 8, 22, 15, 26, 13, 35, 30, 12, 17, 7, 32, 28, 20, 23, 9, 36, 4, 1];
const SPREAD_CARDS: Record<SpreadId, number[]> = {
  "single-card": [16],
  "daily-card": [9],
  "sentence-3": [24, 21, 33],
  "sentence-5": [11, 14, 15, 12, 10],
  comprehensive: [4, 22, 17, 8, 33, 2, 25, 31, 35],
  "grand-tableau": GT_CARDS,
};

const REGRESSION = {
  spreadId: "sentence-5" as const,
  question: "What should I understand about this conflict at work?",
  cardIds: [11, 14, 15, 12, 10],
};

describe("semantic fidelity: Whip → Fox → Bear → Birds → Scythe", () => {
  it("preserves conflict, caution/self-interest, authority/protection, strained communication and abrupt escalation", async () => {
    const reading = await buildNativeReading({
      ...REGRESSION,
      understanding: {
        normalizedQuestion: REGRESSION.question,
        subject: "communication",
        intent: "advice",
        source: "ai",
      },
    });
    const full = `${reading.answer}\n${reading.reading}`.toLowerCase();
    expect(full).toMatch(/conflict|friction|argument/);
    expect(full).toMatch(/caution|self-interest|strategy|guarded/);
    expect(full).toMatch(/authority|protect/);
    expect(full).toMatch(/nervous talk|anxious|nervous conversation|strained/);
    expect(full).toMatch(/sudden|abrupt|sharp cut|sudden-cut/);

    const pairs = [...reading.plan.combinations, ...reading.plan.supporting, ...reading.plan.contradicting]
      .filter((item) => item.relationType === "directed-pair")
      .sort((a, b) => a.positions[0]! - b.positions[0]!);
    expect(pairs).toHaveLength(4);
    expect(pairs.map((pair) => pair.positions)).toEqual([[1, 2], [2, 3], [3, 4], [4, 5]]);
    expect(pairs.every((pair) => pair.meaning.length > 80)).toBe(true);
    expect(pairs.every((pair) => pair.provenance.includes("traditional card meanings"))).toBe(true);
  });

  it("never treats Fox as a mitigating card merely because it is neutral", async () => {
    const reading = await buildNativeReading({
      ...REGRESSION,
      understanding: {
        normalizedQuestion: REGRESSION.question,
        subject: "communication",
        intent: "advice",
        source: "ai",
      },
    });
    const full = `${reading.answer}\n${reading.reading}`;
    expect(full).not.toMatch(/mitigat|soften|softened|erased|counterweight|offsets/i);
    expect(full).not.toMatch(/resolution|resolved/i);
    const foxBear = interpretPairContext(14, 15, classifyPairRelation(14, 15, ["communication"]), meaningDomain("communication"));
    expect(foxBear.relation).toBe("modification");
    expect(foxBear.text).not.toMatch(/mitigat|soften|resolved|resolution/i);
  });

  it("keeps one authoritative meaning for each pair and triple through every layer", () => {
    const facts = buildSpreadFacts(REGRESSION.spreadId, REGRESSION.cardIds);
    const domain = meaningDomain("communication");
    const rel = buildRelationGraph(facts, ["communication"], domain);
    const directPair = interpretPairContext(11, 14, classifyPairRelation(11, 14, ["communication"]), domain);
    const edge = rel.edges.find((item) => item.evidence.positions.join("-") === "1-2")!;
    expect(edge.meaning).toBe(directPair.text);
    expect(edge.provenance).toBe(directPair.provenance);

    const { plan, rel: planRel } = buildInterpretationPlan({
      ...REGRESSION,
      understanding: { normalizedQuestion: REGRESSION.question, subject: "communication", intent: "advice", source: "ai" },
    });
    const plannedPair = [...plan.combinations, ...plan.supporting, ...plan.contradicting].find(
      (item) => item.positions.join("-") === "1-2",
    )!;
    expect(plannedPair.meaning).toBe(edge.meaning);
    expect(plannedPair.provenance).toBe(edge.provenance);
    expect(planRel.edges.find((item) => item.evidence.positions.join("-") === "1-2")!.meaning).toBe(edge.meaning);

    const exported = buildContextualCombinationMeanings({
      spreadId: REGRESSION.spreadId,
      cardIds: REGRESSION.cardIds,
      analysis: plan.analysis,
      plan,
    });
    expect(exported.find((item) => item.positions === "1-2")!.meaning).toBe(edge.meaning);
    const context = buildAiContext({
      spreadId: REGRESSION.spreadId,
      question: REGRESSION.question,
      cardIds: REGRESSION.cardIds,
      analysis: plan.analysis as never,
      plan,
    });
    expect(context.combinationMeanings.find((item) => item.positions === "1-2")!.meaning).toBe(edge.meaning);

    const triple = planRel.triples.find((item) => item.positions.join("-") === "1-2-3")!;
    const directTriple = interpretTripleContext(
      triple.cardIds,
      classifyTriple(triple.cardIds, ["communication"]),
      domain,
    );
    expect(triple.meaning).toBe(directTriple.text);
    expect(plannedPair.relationType).toBe("directed-pair");
  });

  it("keeps the same combination meaning in answer and extended explanation", async () => {
    const reading = await buildNativeReading({
      ...REGRESSION,
      understanding: { normalizedQuestion: REGRESSION.question, subject: "communication", intent: "advice", source: "ai" },
    });
    const pair = reading.relationGraph!.edges.find((item) => item.evidence.positions.join("-") === "1-2")!;
    expect(reading.reading.toLowerCase()).toContain(pair.meaning.toLowerCase());
    for (const cardId of REGRESSION.cardIds) {
      const name = reading.facts.cards.find((card) => card.cardId === cardId)!.name;
      expect(reading.reading).toContain(name);
      expect(reading.answer).toContain(name);
    }
  });
});

describe("semantic invariants", () => {
  it("does not turn support into automatic resolution", async () => {
    const support = interpretPairContext(20, 9, "reinforcement", meaningDomain("friendship"));
    expect(support.relation).toBe("reinforcement");
    expect(relationDirection(support.relation)).toBe("favourable");
    expect(support.text).not.toMatch(/resolved|resolution|settles? the/i);

    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "How will the friendship develop?",
      cardIds: [20, 9, 25],
      understanding: { normalizedQuestion: "How will the friendship develop?", subject: "friendship", intent: "prediction", source: "ai" },
    });
    expect(reading.plan.direction).toBe("favourable");
    expect(`${reading.answer}\n${reading.reading}`).not.toMatch(/resolved|resolution|settles? the/i);
  });

  it("neutrality does not imply mitigation", () => {
    const neutral = interpretPairContext(14, 15, "modification", meaningDomain("general"));
    expect(neutral.direction).toBe("unclear");
    expect(neutral.text).not.toMatch(/mitigat|soften|erased|resolved/);
  });

  it("produces meaningfully different readings for different combinations", async () => {
    const understanding = { normalizedQuestion: "What is happening here?", subject: "communication" as const, intent: "advice" as const, source: "ai" as const };
    const a = await buildNativeReading({ spreadId: "sentence-5", question: "What is happening here?", cardIds: [11, 14, 15, 12, 10], understanding });
    const b = await buildNativeReading({ spreadId: "sentence-5", question: "What is happening here?", cardIds: [27, 12, 18, 4, 31], understanding });
    expect(a.answer).not.toBe(b.answer);
    expect(a.reading).not.toBe(b.reading);
    expect(a.answer).toContain("Whip");
    expect(b.answer).toContain("Letter");
  });

  it("distinguishes documented traditional meanings from original compositional interpretations", async () => {
    const reading = await buildNativeReading({
      ...REGRESSION,
      understanding: { normalizedQuestion: REGRESSION.question, subject: "communication", intent: "advice", source: "ai" },
    });
    const pair = reading.plan.supporting.find((item) => item.positions.join("-") === "1-2")!;
    expect(pair.meaning).toContain("Conflict at work.");
    expect(pair.meaning).toContain("In sequence,");
    expect(pair.provenance).toMatch(/traditional card meanings/);
    expect(pair.provenance).toMatch(/original contextual interpretation/);
  });
});

describe("all spreads, intents, languages and geometry", () => {
  it("covers every supported spread and intent with traceable non-empty interpretation", async () => {
    for (const [spreadId, cardIds] of Object.entries(SPREAD_CARDS) as [SpreadId, number[]][]) {
      for (const intent of QUESTION_INTENTS) {
        const reading = await buildNativeReading({
          spreadId,
          question: "What should I understand?",
          cardIds,
          understanding: {
            normalizedQuestion: "What should I understand?",
            subject: "general",
            intent,
            source: "ai",
          },
        });
        expect(reading.answer.trim(), `${spreadId}/${intent}`).not.toBe("");
        expect(reading.reading.trim(), `${spreadId}/${intent}`).not.toBe("");
        expect(reading.plan.coverage.selected, `${spreadId}/${intent}`).toBeGreaterThan(0);
        const all = [
          ...reading.plan.combinations,
          ...reading.plan.supporting,
          ...reading.plan.contradicting,
          ...reading.plan.secondary,
        ];
        expect(all.length, `${spreadId}/${intent}`).toBeGreaterThan(0);
        for (const combination of all) {
          expect(combination.meaning.trim(), `${spreadId}/${intent}:${combination.key}`).not.toBe("");
          expect(combination.provenance.trim(), `${spreadId}/${intent}:${combination.key}`).not.toBe("");
        }
      }
    }
  });

  it("preserves original and normalized questions across languages", async () => {
    const languages = [
      ["Dutch", "Worden we gelukkig in Nederland?"],
      ["Spanish", "¿Seremos felices en los Países Bajos?"],
      ["French", "Serons-nous heureux aux Pays-Bas ?"],
      ["German", "Werden wir in den Niederlanden glücklich sein?"],
      ["Japanese", "私たちはオランダで幸せになれますか？"],
    ] as const;
    for (const [language, question] of languages) {
      for (const [spreadId, cardIds] of Object.entries(SPREAD_CARDS) as [SpreadId, number[]][]) {
        const reading = await buildNativeReading({
          spreadId,
          question,
          cardIds,
          understanding: {
            normalizedQuestion: "Will we be happy in the Netherlands?",
            subject: "development",
            intent: "yes-no",
            source: "ai",
          },
        });
        expect(reading.plan.analysis.originalQuestion, `${language}/${spreadId}`).toBe(question);
        expect(reading.plan.analysis.normalizedQuestion, `${language}/${spreadId}`).toBe("Will we be happy in the Netherlands?");
        expect(reading.answer.trim(), `${language}/${spreadId}`).not.toBe("");
      }
      const sentence = await buildNativeReading({
        spreadId: "sentence-3",
        question,
        cardIds: [36, 32, 26],
        understanding: {
          normalizedQuestion: "Will we be happy in the Netherlands?",
          subject: "development",
          intent: "yes-no",
          source: "ai",
        },
      });
      expect(`${sentence.answer}\n${sentence.reading}`, language).toContain("Cross");
    }
  });

  it("preserves centre cards, significators and houses in the Grand Tableau", async () => {
    const reading = await buildNativeReading({
      spreadId: "grand-tableau",
      question: "What should I understand about the partnership?",
      cardIds: GT_CARDS,
      understanding: { normalizedQuestion: "What should I understand about the partnership?", subject: "business", intent: "advice", source: "ai" },
    });
    expect(reading.plan.secondary.length).toBeGreaterThan(0);
    expect(reading.plan.secondary.every((item) => item.group === "houses" && item.meaning.length > 20)).toBe(true);
    expect(reading.sections.some((section) => section.id === "houses")).toBe(true);
    expect(reading.reading).toContain("Woman");
    expect(reading.reading).toContain("Man");
    expect(reading.sections.find((section) => section.id === "houses")?.paragraphs.join(" ")).toContain("falls in house");
    expect(reading.plan.gridLines && reading.plan.gridLines.length).toBeGreaterThan(0);
  });
});

describe("DeepSeek answer rewriting preserves the native interpretation", () => {
  it("sends only the native answer and applies only a plain-text rewrite", async () => {
    const reading = await buildNativeReading({
      ...REGRESSION,
      understanding: { normalizedQuestion: REGRESSION.question, subject: "communication", intent: "advice", source: "ai" },
    });
    const findings = buildNarrativeFindings(reading);
    expect(findings).toBe(reading.answer);
    expect(findings).toMatch(/conflict/i);
    expect(findings).toMatch(/self-interest|caution/i);
    expect(findings).toMatch(/authority|protect/i);

    let body: any = null;
    const rewritten = "Conflict and guarded self-interest meet strength and authority, while anxious talk ends in an abrupt cut.";
    const result = await generateResultsNarrative(
      { question: "Wat betekent dit conflict op het werk?", findings },
      {
        config: readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key", DEEPSEEK_MODEL: "deepseek-flash" }),
        fetchImpl: async (_url, init) => {
          body = JSON.parse(String(init?.body));
          return new Response(
            JSON.stringify({ choices: [{ message: { content: rewritten }, finish_reason: "stop" }], usage: { prompt_tokens: 200, completion_tokens: 40 } }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        },
      },
    );
    expect(result.source).toBe("ai");
    expect(body.messages[1].content).toContain("Question: Wat betekent dit conflict op het werk?");
    expect(body.messages[1].content).toContain(findings);

    const applied = applyResultsNarrative(reading, { answer: rewritten });
    expect(applied.answer).toBe(rewritten);
    expect(applied.reading).toBe(reading.reading);
    expect(applied.plan).toBe(reading.plan);
    expect(applied.plan.combinations[0]?.meaning).toBe(reading.plan.combinations[0]?.meaning);
  });
});

describe("follow-up correction: complete Grand Tableau, traditional fidelity, direct answers", () => {
  it("preserves every geometrically valid Grand Tableau combination and house without selection limits", () => {
    const { plan, rel } = buildInterpretationPlan({
      spreadId: "grand-tableau",
      question: "What does the future hold?",
      cardIds: GT_CARDS,
      understanding: { normalizedQuestion: "What does the future hold?", subject: "love", intent: "general", source: "ai" },
    });
    const all = [
      ...plan.combinations,
      ...plan.supporting,
      ...plan.contradicting,
      ...plan.secondary,
    ];
    expect(all).toHaveLength(rel.edges.length + rel.triples.length + rel.houses.length);
    expect(plan.secondary).toHaveLength(36);
    expect(plan.coverage.selected).toBe(all.length);
    const keys = new Set(all.map((item) => `${item.cardIds.join(",")}@${item.positions.join("-")}@${item.relationType}`));
    for (const edge of rel.edges) {
      expect(keys.has(`${edge.evidence.cardIds.join(",")}@${edge.evidence.positions.join("-")}@adjacent-pair`)).toBe(true);
    }
    for (const triple of rel.triples) {
      expect(keys.has(`${triple.cardIds.join(",")}@${triple.positions.join("-")}@${triple.positions.length === 3 ? (triple.positions[1] === triple.positions[0]! + 1 ? "row" : "column") : "sequence"}`)).toBe(true);
    }
    for (const house of rel.houses) {
      expect(keys.has(`${house.cardId}@${house.position}@house-relation`)).toBe(true);
    }
    expect(new Set(all.map((item) => item.key)).size).toBe(all.length);
  });

  it("keeps traditional card meanings authoritative across every life domain", () => {
    const domains = ["general", "relationships", "attraction", "marriage", "career", "money"] as const;
    for (const domain of domains) {
      const ring = contextualMeaning(25, domain);
      expect(ring.noun).toContain("commitment");
      expect(ring.noun).toContain("agreement");
      expect(ring.noun).not.toMatch(/reciprocity/i);
      const bear = contextualMeaning(15, domain);
      expect(bear.noun).toMatch(/strength.*authority.*resources/);
      expect(bear.noun).not.toMatch(/appetite/i);
      const fox = contextualMeaning(14, domain);
      expect(fox.noun).toMatch(/work.*self-interest.*caution/);
      expect(fox.noun).not.toMatch(/flirt/i);
      const tower = contextualMeaning(19, domain);
      expect(tower.noun).toMatch(/institution.*isolation.*boundaries/);
      expect(tower.noun).not.toMatch(/autonomy|personal space/i);
    }
    const pair = interpretPairContext(14, 15, "modification", "caster" as never);
    const pairAttraction = interpretPairContext(14, 15, "modification", "attraction");
    expect(pair.text).toBe(pairAttraction.text);
    expect(pair.text).toContain("Work backed by strength.");
    expect(pair.text).not.toContain("qualified movement");
    expect(pair.provenance).toContain("applied to");
  });

  it("answers an explanation question with symbolic causes rather than a verdict or advice", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "Why is Mahican being so awful to me this week?",
      cardIds: [11, 14, 15, 12, 10],
      understanding: {
        normalizedQuestion: "Why is Mahican being so awful to me this week?",
        subject: "communication",
        intent: "explanation",
        source: "ai",
      },
    });
    expect(reading.answer).toMatch(/^Regarding "Why is Mahican being so awful to me this week/);
    expect(reading.answer).toMatch(/symbolically/i);
    expect(reading.answer).toMatch(/conflict|self-interest|authority|anxiety|sudden-cut/);
    expect(reading.answer).not.toMatch(/^Yes|^No|you should|leave her|therapy/i);
  });

  it("answers the requested outcome rather than substituting a different subject", async () => {
    const happy = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Will Mahican ultimately be happy after a divorce?",
      cardIds: [8, 33, 2],
      understanding: {
        normalizedQuestion: "Will Mahican ultimately be happy after a divorce?",
        subject: "marriage",
        intent: "yes-no",
        outcome: "Mahican is happy after a divorce",
        orientation: "positive",
        source: "ai",
      },
    });
    expect(happy.plan.direction).toBe("favourable");
    expect(happy.answer).toMatch(/^Yes/);
    expect(happy.answer).toContain("happy after a divorce");
    expect(happy.answer).not.toMatch(/marriage will survive|whether the marriage survives/i);

    const mixed = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Will Mahican ultimately be happy after a divorce?",
      cardIds: [24, 21, 33],
      understanding: {
        normalizedQuestion: "Will Mahican ultimately be happy after a divorce?",
        subject: "marriage",
        intent: "yes-no",
        outcome: "Mahican is happy after a divorce",
        orientation: "positive",
        source: "ai",
      },
    });
    expect(mixed.plan.direction).toBe("mixed");
    expect(mixed.answer).toMatch(/genuinely mixed|both ways/i);
    expect(mixed.answer).toMatch(/happy after a divorce/);
    expect(mixed.answer).toMatch(/Heart|Mountain|Key/);
  });

  it("gives direct yes/no guidance without inventing another person", async () => {
    const yes = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Should I look for another woman?",
      cardIds: [20, 2, 25],
      understanding: {
        normalizedQuestion: "Should I look for another woman?",
        subject: "love",
        intent: "advice",
        source: "ai",
      },
    });
    expect(yes.answer).toMatch(/^Yes/);
    expect(yes.answer).toContain("Should I look for another woman");
    expect(yes.answer).not.toMatch(/soulmate|she is waiting|guaranteed/i);

    const no = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Should I look for another woman?",
      cardIds: [24, 21, 23],
      understanding: {
        normalizedQuestion: "Should I look for another woman?",
        subject: "love",
        intent: "advice",
        source: "ai",
      },
    });
    expect(no.plan.direction).toBe("unfavourable");
    expect(no.answer).toMatch(/^No/);
  });

  it("addresses both sides of an alternative question directly", async () => {
    const question = "Will maintaining my boundary lead to divorce or restoration of the marriage?";
    const clear = await buildNativeReading({
      spreadId: "sentence-3",
      question,
      cardIds: [8, 33, 2],
      understanding: {
        normalizedQuestion: question,
        subject: "marriage",
        intent: "prediction",
        outcome: "maintaining the boundary leads to divorce or restoration of the marriage",
        orientation: "neutral",
        options: ["restoration of the marriage", "divorce"],
        source: "ai",
      },
    });
    expect(clear.plan.direction).toBe("favourable");
    expect(clear.answer).toContain("divorce or restoration of the marriage");
    expect(clear.answer).toMatch(/lean toward restoration of the marriage rather than divorce/i);
    expect(clear.answer).not.toMatch(/^Yes/);

    const mixed = await buildNativeReading({
      spreadId: "sentence-3",
      question,
      cardIds: [24, 21, 33],
      understanding: {
        normalizedQuestion: question,
        subject: "marriage",
        intent: "prediction",
        outcome: "maintaining the boundary leads to divorce or restoration of the marriage",
        orientation: "neutral",
        options: ["restoration of the marriage", "divorce"],
        source: "ai",
      },
    });
    expect(mixed.answer).toMatch(/hold both restoration of the marriage and divorce/i);
    expect(mixed.answer).toContain("divorce or restoration of the marriage");
    expect(mixed.answer).toMatch(/Heart|Mountain|Key/);
  });
});

describe("audit correction: exact regression spreads, authoritative meanings, proposition relation", () => {
  const REG_A = {
    spreadId: "sentence-5" as const,
    question: "Why is Mahican being so awful to me this week?",
    cardIds: [11, 14, 15, 12, 10],
  };
  const REG_B = {
    spreadId: "comprehensive" as const,
    question: "Will Mahican ultimately be happy after a divorce?",
    cardIds: [6, 34, 30, 35, 16, 8, 21, 32, 11],
  };
  const REG_C = {
    spreadId: "comprehensive" as const,
    question: "Should I look for another woman?",
    cardIds: [15, 25, 29, 33, 28, 7, 34, 30, 2],
  };
  const REG_D = {
    spreadId: "grand-tableau" as const,
    question: "Will maintaining my boundary lead to divorce or restoration of the marriage?",
    cardIds: [7, 8, 22, 17, 30, 35, 18, 25, 32, 20, 29, 27, 23, 34, 21, 24, 33, 12, 1, 4, 15, 3, 2, 26, 11, 10, 13, 9, 6, 16, 5, 14, 19, 31, 28, 36],
  };

  it("Case A uses authoritative pair meanings, not card concept labels or technical class phrases", async () => {
    const reading = await buildNativeReading({
      ...REG_A,
      understanding: {
        normalizedQuestion: REG_A.question,
        subject: "communication",
        intent: "explanation",
        outcome: "Mahican is being awful to me this week",
        orientation: "negative",
        options: [],
        source: "ai",
      },
    });
    expect(reading.answer).toContain("Conflict at work.");
    expect(reading.answer).toContain("Nervous talk before authority.");
    expect(reading.answer).toContain("A sudden decision amid anxious talk.");
    expect(reading.answer).not.toMatch(/qualified movement|neither replaces the other|\(conflict, repetition/);
    expect(reading.answer).not.toMatch(/^Yes|^No/);
    expect(reading.plan.direction).toBe("unclear");
  });

  it("Case B answers happiness after divorce using the authoritative Petit Tableau meanings", async () => {
    const reading = await buildNativeReading({
      ...REG_B,
      understanding: {
        normalizedQuestion: REG_B.question,
        subject: "marriage",
        intent: "yes-no",
        outcome: "Mahican is happy after a divorce",
        orientation: "positive",
        options: [],
        source: "ai",
      },
    });
    expect(reading.answer).toMatch(/happy after a divorce/);
    expect(reading.answer).not.toMatch(/marriage will survive|whether the marriage survives/i);
    expect(reading.plan.coverage.selected).toBeGreaterThan(20);
    expect(reading.answer).toMatch(/Hope is stable rather than flighty|The obstacle casts emotional shadow|A light remains after closure/);
    expect(reading.answer).not.toMatch(/qualified movement|neither replaces the other/);
  });

  it("Case C answers the advice question from the Petit Tableau, not from invented identities", async () => {
    const reading = await buildNativeReading({
      ...REG_C,
      understanding: {
        normalizedQuestion: REG_C.question,
        subject: "love",
        intent: "advice",
        outcome: "looking for another woman",
        orientation: "neutral",
        options: [],
        source: "ai",
      },
    });
    expect(reading.answer).toMatch(/look(?:ing)? for another woman/);
    expect(reading.answer).toMatch(/^Yes|^No|do not support|do not point/);
    expect(reading.answer).not.toMatch(/soulmate|she is waiting|guaranteed|another woman is named/i);
    expect(reading.answer).toMatch(/A man holds the key|A man bound by agreement|A woman and a winding path/);
  });

  it("Case D preserves all 189 relations, considers houses in direction, and uses Ring's house in the answer", async () => {
    const { plan, rel } = buildInterpretationPlan({
      ...REG_D,
      understanding: {
        normalizedQuestion: REG_D.question,
        subject: "marriage",
        intent: "prediction",
        outcome: "maintaining the boundary leads to divorce or restoration of the marriage",
        orientation: "neutral",
        options: ["restoration of the marriage", "divorce"],
        source: "ai",
      },
    });
    const all = [...plan.combinations, ...plan.supporting, ...plan.contradicting, ...plan.secondary];
    expect(all).toHaveLength(rel.edges.length + rel.triples.length + rel.houses.length);
    expect(rel.houses).toHaveLength(36);
    expect(rel.houses.find((house) => house.house === 25)!.direction).toBe("unfavourable");
    expect(rel.houses.find((house) => house.house === 36)!.direction).toBe("favourable");

    const reading = await buildNativeReading({
      ...REG_D,
      understanding: {
        normalizedQuestion: REG_D.question,
        subject: "marriage",
        intent: "prediction",
        outcome: "maintaining the boundary leads to divorce or restoration of the marriage",
        orientation: "neutral",
        options: ["restoration of the marriage", "divorce"],
        source: "ai",
      },
    });
    expect(reading.answer).toMatch(/restoration of the marriage/);
    expect(reading.answer).toMatch(/divorce/);
    expect(reading.answer).toContain("Ring falls in house 8");
    expect(reading.answer).not.toMatch(/qualified movement|neither replaces the other/);
  });

  it("same cards answer opposing propositions differently instead of mapping favourable to Yes", async () => {
    const cards = [8, 33, 2];
    const stay = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Will we stay married?",
      cardIds: cards,
      understanding: {
        normalizedQuestion: "Will we stay married?",
        subject: "marriage",
        intent: "yes-no",
        outcome: "we stay married",
        orientation: "positive",
        source: "ai",
      },
    });
    const divorce = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Will we get divorced?",
      cardIds: cards,
      understanding: {
        normalizedQuestion: "Will we get divorced?",
        subject: "marriage",
        intent: "yes-no",
        outcome: "we get divorced",
        orientation: "negative",
        source: "ai",
      },
    });
    expect(stay.plan.direction).toBe("favourable");
    expect(divorce.plan.direction).toBe("favourable");
    expect(stay.answer).toMatch(/^Yes/);
    expect(stay.answer).toContain("we stay married");
    expect(divorce.answer).toMatch(/^No/);
    expect(divorce.answer).toContain("we get divorced");
  });

  it("without authoritative proposition metadata, symmetric questions never invent Yes/No", async () => {
    const base = { spreadId: "sentence-3" as const, cardIds: [8, 33, 2] };
    const stay = await buildNativeReading({
      ...base,
      question: "Will we stay married?",
      understanding: { normalizedQuestion: "Will we stay married?", subject: "marriage", intent: "yes-no", source: "ai" },
    });
    const divorce = await buildNativeReading({
      ...base,
      question: "Will we get divorced?",
      understanding: { normalizedQuestion: "Will we get divorced?", subject: "marriage", intent: "yes-no", source: "ai" },
    });
    expect(stay.answer).not.toMatch(/^Yes|^No/);
    expect(divorce.answer).not.toMatch(/^Yes|^No/);
    expect(stay.answer).not.toBe(divorce.answer);
  });

  it("question understanding parses the authoritative outcome, orientation and options", () => {
    const parsed = parseQuestionUnderstandingContent([
      "question: Will maintaining my boundary lead to divorce or restoration?",
      "subject: marriage",
      "intent: prediction",
      "outcome: maintaining the boundary leads to divorce or restoration",
      "orientation: neutral",
      "options: restoration | divorce",
    ].join("\n"));
    expect(parsed?.outcome).toBe("maintaining the boundary leads to divorce or restoration");
    expect(parsed?.orientation).toBe("neutral");
    expect(parsed?.options).toEqual(["restoration", "divorce"]);
    const framed = parseQuestionUnderstandingContent([
      "question: Will we get divorced?",
      "subject: marriage",
      "intent: yes-no",
      "frame: negative | we get divorced | none | none",
    ].join("\n"));
    expect(framed?.orientation).toBe("negative");
    expect(framed?.outcome).toBe("we get divorced");
    expect(framed?.options).toEqual([]);
  });

  it("engine contains no English question-classification regex or concept reconstruction", () => {
    const source = readFileSync(resolve(process.cwd(), "lib/interpretation/engine.ts"), "utf8");
    expect(source).not.toMatch(/hasAlternatives|startsAsChoiceQuestion|compactLabel|qualified movement/);
    expect(source).not.toMatch(/\\b(?:will|would|can|could|should)\\b/);
  });
});
