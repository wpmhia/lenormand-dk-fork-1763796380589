import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildNativeReading, applyResultsNarrative, buildNarrativeFindings } from "@/lib/interpretation/narrative";
import { buildInterpretationPlan } from "@/lib/interpretation/engine";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import { buildRelationGraph } from "@/lib/interpretation/relation-graph";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { KNOWLEDGE_BANK, KNOWLEDGE_PROVENANCE } from "@/lib/interpretation/knowledge/bank";
import { HOUSE_DEFINITIONS } from "@/lib/interpretation/knowledge/houses";
import { TOPIC_CARDS } from "@/lib/interpretation/card-subjects";
import { QUESTION_INTENTS, QUESTION_SUBJECTS, type QuestionIntent, type QuestionSubject } from "@/lib/interpretation/schema";
import { parseQuestionUnderstandingContent } from "@/lib/interpretation/question-understanding";
import { parseQuestionUnderstandingContent as parseUnderstanding } from "@/lib/interpretation/question-understanding";
import { generateResultsNarrative } from "@/lib/results-narrative-service";
import { readQuestionUnderstandingConfig } from "@/lib/question-understanding-service";
import type { SpreadId } from "@/lib/spread-definitions";

const GT_CARDS = [7, 8, 22, 17, 30, 35, 18, 25, 32, 20, 29, 27, 23, 34, 21, 24, 33, 12, 1, 4, 15, 3, 2, 26, 11, 10, 13, 9, 6, 16, 5, 14, 19, 31, 28, 36];
const SPREAD_CARDS: Record<SpreadId, number[]> = {
  "single-card": [16],
  "daily-card": [9],
  "sentence-3": [24, 21, 33],
  "sentence-5": [11, 14, 15, 12, 10],
  comprehensive: [15, 25, 29, 33, 28, 7, 34, 30, 2],
  "grand-tableau": GT_CARDS,
};
const CASES = {
  A: { spreadId: "sentence-5" as const, question: "Why is Mahican being so awful to me this week?", cardIds: [11, 14, 15, 12, 10], subject: "communication" as const, intent: "explanation" as const, outcome: "Mahican's awful treatment of me", options: [] as string[] },
  B: { spreadId: "comprehensive" as const, question: "Will Mahican ultimately be happy after a divorce?", cardIds: [6, 34, 30, 35, 16, 8, 21, 32, 11], subject: "marriage" as const, intent: "prediction" as const, outcome: "happiness after divorce", options: [] as string[] },
  C: { spreadId: "comprehensive" as const, question: "Should I look for another woman?", cardIds: [15, 25, 29, 33, 28, 7, 34, 30, 2], subject: "love" as const, intent: "advice" as const, outcome: "finding another woman", options: [] as string[] },
  D: { spreadId: "grand-tableau" as const, question: "Will maintaining my boundary lead to divorce or restoration of the marriage?", cardIds: GT_CARDS, subject: "marriage" as const, intent: "prediction" as const, outcome: "divorce or restoration of the marriage", options: ["restoration of the marriage", "divorce"] },
};
function understandingOf(c: typeof CASES[keyof typeof CASES]) {
  return {
    normalizedQuestion: c.question,
    subject: c.subject,
    intent: c.intent,
    outcome: c.outcome,
    options: c.options,
    source: "ai" as const,
  };
}
async function reading(c: (typeof CASES)[keyof typeof CASES]) {
  return buildNativeReading({ spreadId: c.spreadId, question: c.question, cardIds: c.cardIds, understanding: understandingOf(c) });
}

describe("subtractive architecture: removed invented semantics", () => {
  it("removes obsolete relation, context, override and reconstruction modules", () => {
    for (const path of [
      "lib/interpretation/engine-relations.ts",
      "lib/interpretation/contextual.ts",
      "lib/interpretation/knowledge/context.ts",
      "lib/interpretation/knowledge/pairs/overrides.ts",
      "lib/interpretation/knowledge/answers.ts",
    ]) {
      expect(existsSync(resolve(process.cwd(), path)), path).toBe(false);
    }
  });

  it("has no semantic relation, direction, effect, orientation or verdict fields in the schema", () => {
    const schema = readFileSync(resolve(process.cwd(), "lib/interpretation/schema.ts"), "utf8");
    expect(schema).not.toMatch(/SymbolicDirection|symbolicDirection|SEMANTIC_EFFECTS|effects|orientation|supporting|contradicting|unresolved/);
    const engine = readFileSync(resolve(process.cwd(), "lib/interpretation/engine.ts"), "utf8");
    expect(engine).not.toMatch(/classifyPairRelation|classifyTriple|directionOf|houseAffinity|favourable|unfavourable|orientation/);
  });

  it("keeps only documented card, pair and house knowledge with honest provenance", () => {
    expect(Object.keys(CARD_PROFILES)).toHaveLength(36);
    for (let id = 1; id <= 36; id += 1) {
      expect(CARD_PROFILES[id]!.sourceIds.length).toBeGreaterThan(0);
      expect(KNOWLEDGE_BANK[`card.${id}`]).toBeTruthy();
      expect(KNOWLEDGE_PROVENANCE.card(CARD_PROFILES[id]!.sourceIds)).toContain("expert review pending");
    }
    let pairs = 0;
    for (let a = 1; a <= 36; a += 1) for (let b = a + 1; b <= 36; b += 1) {
      expect(KNOWLEDGE_BANK[`pair.${a}.${b}`], `${a}.${b}`).toBeTruthy();
      pairs += 1;
    }
    expect(pairs).toBe(630);
    expect(HOUSE_DEFINITIONS).toHaveLength(36);
    expect(KNOWLEDGE_PROVENANCE.pair).toContain("original-contextual");
    expect(KNOWLEDGE_PROVENANCE.pair).toContain("no historical source claim");
    expect(KNOWLEDGE_PROVENANCE.house).toContain("original-contextual");
  });

  it("identifies traditional topic cards explicitly rather than by relevance scores", () => {
    for (const subject of QUESTION_SUBJECTS) expect(Array.isArray(TOPIC_CARDS[subject])).toBe(true);
    expect(TOPIC_CARDS.marriage).toEqual(expect.arrayContaining([25, 24, 28, 29]));
    expect(TOPIC_CARDS.housing).toContain(4);
    expect(TOPIC_CARDS.money).toContain(34);
    expect(TOPIC_CARDS.friendship).toContain(18);
  });
});

describe("native engine answers from documented meanings, not polarity verdicts", () => {
  it("Case A preserves the exact regression arrangement and all four documented pair meanings", async () => {
    const r = await reading(CASES.A);
    expect(r.plan.combinations).toHaveLength(4);
    expect(r.answer).toContain("Whip → Fox:");
    expect(r.answer).toContain("Conflict at work.");
    expect(r.answer).toContain("Fox → Bear:");
    expect(r.answer).toContain("Work backed by strength.");
    expect(r.answer).toContain("Bear → Birds:");
    expect(r.answer).toContain("Nervous talk before authority.");
    expect(r.answer).toContain("Birds → Scythe:");
    expect(r.answer).toContain("A sudden decision amid anxious talk.");
    expect(r.answer).not.toMatch(/^Yes|^No|qualified movement|neither replaces/);
    expect(r.reading).toContain("The Bear carries weight.");
    expect(r.reading).toContain("Centre card: Bear");
  });

  it("Case B preserves the complete Petit Tableau and answers happiness after divorce from the centre lines", async () => {
    const r = await reading(CASES.B);
    expect(r.facts.cardCount).toBe(9);
    expect(r.plan.combinations).toHaveLength(20);
    expect(r.facts.triples).toHaveLength(8);
    expect(r.answer).toContain("Stars");
    expect(r.answer).toContain("Hope survives an ending.");
    expect(r.answer).not.toMatch(/^Yes|^No|marriage will survive/i);
    expect(r.reading).toContain("Stars at position 5");
    expect(r.reading).toContain("Centre card: Stars");
  });

  it("Case C answers the advice question from documented pairs and topic cards without inventing a person", async () => {
    const r = await reading(CASES.C);
    expect(r.plan.combinations).toHaveLength(20);
    expect(r.answer).toContain("A man holds the key.");
    expect(r.answer).toContain("A man bound by agreement.");
    expect(r.answer).not.toMatch(/^Yes|^No|soulmate|guaranteed|she is waiting/i);
    const topic = TOPIC_CARDS.love;
    expect(r.facts.cards.some((card) => topic.includes(card.cardId))).toBe(true);
  });

  it("Case D preserves complete Grand Tableau geometry, all houses and the Ring in House 8", async () => {
    const { plan, facts, rel } = buildInterpretationPlan({ ...CASES.D, understanding: understandingOf(CASES.D) });
    expect(facts.pairs).toHaveLength(107);
    expect(facts.triples).toHaveLength(46);
    expect(facts.houses).toHaveLength(36);
    expect(rel.edges).toHaveLength(107);
    expect(rel.houses).toHaveLength(36);
    expect(plan.combinations).toHaveLength(143);
    expect(plan.combinations.every((item) => item.meaning.length > 20)).toBe(true);

    const r = await reading(CASES.D);
    expect(r.answer).toContain("restoration of the marriage");
    expect(r.answer).toContain("divorce");
    expect(r.answer).toContain("House 8 (endings and rest): Ring");
    expect(r.answer).not.toMatch(/^Yes|^No|favourable|unfavourable/i);
    expect(r.reading).toContain("centre axis");
    expect(r.reading).toContain("House 8 (endings and rest): Ring");
    expect(r.reading).toContain("All 36 house placements are preserved");
  });

  it("uses the same documented meanings in native answer, extended explanation, viewer and AI context", async () => {
    const c = CASES.A;
    const { plan, facts, rel } = buildInterpretationPlan({ ...c, understanding: understandingOf(c) });
    const firstPair = rel.edges[0]!;
    const planned = plan.combinations[0]!;
    expect(planned.meaning).toBe(firstPair.meaning);
    expect(planned.meaning).toBe(KNOWLEDGE_BANK[`pair.${Math.min(firstPair.pair.cardA, firstPair.pair.cardB)}.${Math.max(firstPair.pair.cardA, firstPair.pair.cardB)}`]);
    const r = await reading(c);
    expect(r.answer).toContain(firstPair.meaning);
    expect(r.reading).toContain(firstPair.meaning);
  });
});

describe("opposing questions and all intents/languages", () => {
  it("does not turn identical cards into an automatic Yes or No for opposing propositions", async () => {
    const cards = [8, 33, 2];
    const stay = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Will we stay married?",
      cardIds: cards,
      understanding: { normalizedQuestion: "Will we stay married?", subject: "marriage", intent: "yes-no", outcome: "staying married", options: [], source: "ai" },
    });
    const divorce = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Will we get divorced?",
      cardIds: cards,
      understanding: { normalizedQuestion: "Will we get divorced?", subject: "marriage", intent: "yes-no", outcome: "divorce", options: [], source: "ai" },
    });
    expect(stay.answer).not.toMatch(/^Yes|^No/);
    expect(divorce.answer).not.toMatch(/^Yes|^No/);
    expect(stay.answer).toContain('Will we stay married?');
    expect(divorce.answer).toContain('Will we get divorced?');
    expect(stay.answer).not.toBe(divorce.answer);
    expect(stay.answer).toContain("The key to what is closed.");
    expect(divorce.answer).toContain("The key to what is closed.");
  });

  it("covers every supported spread and intent with authoritative meanings and provenance", async () => {
    for (const [spreadId, cardIds] of Object.entries(SPREAD_CARDS) as [SpreadId, number[]][]) {
      for (const intent of QUESTION_INTENTS) {
        const r = await buildNativeReading({
          spreadId,
          question: "What should I understand?",
          cardIds,
          understanding: { normalizedQuestion: "What should I understand?", subject: "general", intent, source: "ai" },
        });
        expect(r.answer.trim(), `${spreadId}/${intent}`).not.toBe("");
        expect(r.reading.trim(), `${spreadId}/${intent}`).not.toBe("");
        expect(r.plan.combinations.length, `${spreadId}/${intent}`).toBeGreaterThan(0);
        for (const combination of r.plan.combinations) {
          expect(combination.meaning.trim(), `${spreadId}/${intent}:${combination.key}`).not.toBe("");
          expect(combination.provenance.trim(), `${spreadId}/${intent}:${combination.key}`).not.toBe("");
        }
      }
    }
  });

  it("preserves original and normalized questions across languages and all spreads", async () => {
    const languages = [
      ["Dutch", "Worden we gelukkig in Nederland?"],
      ["Spanish", "¿Seremos felices en los Países Bajos?"],
      ["French", "Serons-nous heureux aux Pays-Bas ?"],
      ["German", "Werden wir in den Niederlanden glücklich sein?"],
      ["Japanese", "私たちはオランダで幸せになれますか？"],
    ] as const;
    for (const [language, question] of languages) {
      for (const [spreadId, cardIds] of Object.entries(SPREAD_CARDS) as [SpreadId, number[]][]) {
        const r = await buildNativeReading({
          spreadId,
          question,
          cardIds,
          understanding: { normalizedQuestion: "Will we be happy in the Netherlands?", subject: "development", intent: "yes-no", outcome: "being happy in the Netherlands", options: [], source: "ai" },
        });
        expect(r.plan.analysis.originalQuestion, `${language}/${spreadId}`).toBe(question);
        expect(r.plan.analysis.normalizedQuestion, `${language}/${spreadId}`).toBe("Will we be happy in the Netherlands?");
        expect(r.answer.trim(), `${language}/${spreadId}`).not.toBe("");
      }
      const sentence = await buildNativeReading({
        spreadId: "sentence-3",
        question,
        cardIds: [36, 32, 26],
        understanding: { normalizedQuestion: "Will we be happy in the Netherlands?", subject: "development", intent: "yes-no", outcome: "being happy in the Netherlands", options: [], source: "ai" },
      });
      expect(`${sentence.answer}\n${sentence.reading}`, language).toContain("Cross");
    }
  });
});

describe("formulation-only DeepSeek rewrite and understanding frame", () => {
  it("parses outcome and options without any polarity orientation", () => {
    const parsed = parseQuestionUnderstandingContent([
      "question: Will maintaining my boundary lead to divorce or restoration of the marriage?",
      "subject: marriage",
      "intent: prediction",
      "frame: divorce or restoration of the marriage | restoration of the marriage | divorce",
    ].join("\n"));
    expect(parsed?.outcome).toBe("divorce or restoration of the marriage");
    expect(parsed?.options).toEqual(["restoration of the marriage", "divorce"]);
    expect(parsed).not.toHaveProperty("orientation");
    expect(parseUnderstanding).toBe(parseQuestionUnderstandingContent);
  });

  it("sends only the native answer to the second call and applies only a plain-text rewrite", async () => {
    const r = await reading(CASES.A);
    const findings = buildNarrativeFindings(r);
    expect(findings).toBe(r.answer);

    let body: { messages: { role: string; content: string }[] } | null = null;
    const rewritten = "Conflict and self-interest meet strength and nervous talk, ending in a sudden decision.";
    const result = await generateResultsNarrative(
      { question: CASES.A.question, findings },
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
    expect(body!.messages[1]!.content).toContain(findings);
    expect(body!.messages[1]!.content).not.toContain("pair.11.14");
    const applied = applyResultsNarrative(r, { answer: rewritten });
    expect(applied.answer).toBe(rewritten);
    expect(applied.reading).toBe(r.reading);
    expect(applied.plan).toBe(r.plan);
  });

  it("question-understanding prompt is a four-line contract with no orientation or local classification", () => {
    const p = readFileSync(resolve(process.cwd(), "lib/interpretation/question-understanding.ts"), "utf8");
    expect(p).toContain("Return only these four lines:");
    expect(p).not.toMatch(/orientation|positive\|negative|favourable|unfavourable/);
    const engine = readFileSync(resolve(process.cwd(), "lib/interpretation/engine.ts"), "utf8");
    expect(engine).not.toMatch(/hasAlternatives|startsAsChoiceQuestion|\bor\b.*test\(/);
  });
});
