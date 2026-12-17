import { describe, expect, it } from "vitest";
import { classifyTriple, tripleText } from "@/lib/interpretation/engine-relations";
import { interpretTripleContext } from "@/lib/interpretation/contextual";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import { buildRelationGraph } from "@/lib/interpretation/relation-graph";
import { buildInterpretationPlan } from "@/lib/interpretation/engine";
import { buildEditorialBrief } from "@/lib/editorial/brief";
import { parseEditorialResponse, validateEditorialResponse } from "@/lib/editorial/validation";
import { normalizeQuestionWithDeepSeek, resetQuestionUnderstandingCache } from "@/lib/editorial/question-understanding";
import { readEditorialConfig } from "@/lib/editorial/config";
import { resetEditorialCache } from "@/lib/editorial/cache";
import { resetEditorialMetrics } from "@/lib/editorial/metrics";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";

const PETIT_MANDATORY = [29, 31, 11, 10, 13, 8, 12, 32, 28];
const ENGLISH_MANDATORY = "Should I be afraid that my partner will cheat again in the future?";
const DUTCH_MANDATORY = "Moet ik bang zijn dat mijn partner weer vreemd zal gaan in de toekomst?";

const BANNED_GENERIC = [
  /the cards give a divided answer/i,
  /the way through arrives after the obstacle/i,
  /the other positions make room for it/i,
  /the centre card remains the point to return to/i,
  /holds the centre with/i,
  /completes the grid with/i,
];

const enabledConfig = readEditorialConfig({
  EDITORIAL_AI_ENABLED: "true",
  DEEPSEEK_API: "test-key",
  DEEPSEEK_MODEL: "deepseek-flash",
});

function completion(content: string) {
  return new Response(JSON.stringify({
    choices: [{ message: { content } }],
    usage: { prompt_tokens: 250, completion_tokens: 55 },
  }), { status: 200, headers: { "Content-Type": "application/json" } });
}

describe("three-card semantics: ordered effects, all cards, no placeholder matching", () => {
  it("Scythe → Child → Coffin is closure, not resolution", () => {
    const ids = [10, 13, 8];
    const semantics = classifyTriple(ids);
    expect(semantics.relation).toBe("triple-closure");
    expect(semantics.direction).toBe("unfavourable");
    expect(semantics.hasResolution).toBe(false);
    expect(semantics.resolutionAt).toBeNull();
    expect(semantics.renewalAt).toBe(1);
    expect(semantics.adverseAt).toEqual([0, 2]);
    expect(semantics.adjacentRelations).toEqual(["closure-then-renewal", "adverse-standing"].map((_, index) => semantics.adjacentRelations[index]));
    const text = tripleText(semantics, ids);
    expect(text).not.toMatch(/answers it with|sustains the direction|resolution is sustained/i);
    expect(text).toMatch(/Scythe/);
    expect(text).toMatch(/Coffin/);
    expect(text).toMatch(/Child/);
    expect(text).toMatch(/closure/i);
  });

  it("Whip → Child → Birds is fragile renewal/unresolved tension, not resolution", () => {
    const ids = [11, 13, 12];
    const semantics = classifyTriple(ids);
    expect(semantics.relation).toBe("triple-fragile-renewal");
    expect(semantics.direction).toBe("mixed");
    expect(semantics.hasResolution).toBe(false);
    expect(semantics.renewalAt).toBe(1);
    expect(semantics.adverseAt).toEqual([0, 2]);
    const text = tripleText(semantics, ids);
    expect(text).not.toMatch(/sustained|resolves/i);
    expect(text).toMatch(/Child/);
    expect(text).toMatch(/Whip/);
    expect(text).toMatch(/Birds/);
  });

  it("Child is not automatically a resolving influence", () => {
    const semantics = classifyTriple([10, 13, 8]);
    expect(semantics.resolutionAt).toBeNull();
    expect(semantics.hasResolution).toBe(false);
    const pair = classifyTriple([24, 13, 33]);
    // Key is the resolver, not Child.
    expect(pair.resolutionAt).toBe(2);
  });

  it("does not treat emotional uncertainty on Moon/Book/Fox as an automatic adverse outcome", () => {
    expect(CARD_PROFILES[32]!.polarity).toBe("supportive");
    const withMoon = classifyTriple([31, 13, 32]);
    expect(withMoon.hasDifficulty).toBe(false);
    expect(withMoon.direction).toBe("favourable");
    expect(withMoon.relation).toBe("triple-confirms");
  });

  it("adverse → resolving → adverse is interrupted renewal, never sustained resolution", () => {
    const semantics = classifyTriple([21, 33, 8]);
    expect(semantics.relation).toBe("triple-interrupted-renewal");
    expect(semantics.direction).not.toBe("favourable");
    expect(semantics.hasResolution).toBe(true);
    expect(semantics.resolutionAt).toBe(1);
    expect(semantics.adverseAt).toEqual([0, 2]);
    const text = tripleText(semantics, [21, 33, 8]);
    expect(text).toMatch(/interrupted/i);
    expect(text).not.toMatch(/resolution is sustained/i);
  });

  it("adverse → adverse → resolving is a sustained resolution", () => {
    const semantics = classifyTriple([21, 23, 33]);
    expect(semantics.relation).toBe("triple-resolves");
    expect(semantics.direction).toBe("favourable");
    expect(semantics.resolutionAt).toBe(2);
    expect(semantics.adverseAt).toEqual([0, 1]);
    const text = tripleText(semantics, [21, 23, 33]);
    expect(text).toMatch(/obstacle/);
    expect(text).toMatch(/breakthrough/);
  });

  it("resolving → adverse → resolving resolves only because the final card answers the renewed difficulty", () => {
    const semantics = classifyTriple([33, 21, 31]);
    expect(semantics.relation).toBe("triple-resolves");
    expect(semantics.direction).toBe("favourable");
    expect(semantics.resolutionAt).toBe(2);
    expect(semantics.adverseAt).toEqual([1]);
  });

  it("neutral combinations remain developing/unclear and a shared theme alone is not favourable", () => {
    const neutral = classifyTriple([1, 3, 5]);
    expect(neutral.hasDifficulty).toBe(false);
    expect(neutral.hasResolution).toBe(false);
    expect(neutral.direction).toBe("unclear");
    expect(neutral.relation).toBe("triple-develops");
    const text = tripleText(neutral, [1, 3, 5]);
    expect(text).not.toMatch(/support one another|constructive movement|favourable/i);
  });

  it("reversed card sequences change the semantics", () => {
    const forward = classifyTriple([24, 21, 33]);
    const reversed = classifyTriple([33, 21, 24]);
    expect(forward.relation).toBe("triple-resolves");
    expect(forward.direction).toBe("favourable");
    expect(reversed.relation).toBe("triple-interrupted-renewal");
    expect(reversed.direction).toBe("mixed");
  });

  it("triple contextual meaning is domain-dependent", () => {
    const ids = [10, 13, 8];
    const semantics = classifyTriple(ids);
    const love = interpretTripleContext(ids, semantics, "relationships");
    const career = interpretTripleContext(ids, semantics, "career");
    expect(love.text).not.toBe(career.text);
    expect(career.text).toMatch(/work|career|employ|dismiss|profession/i);
    expect(love.text).not.toMatch(/workplace|employment|professional/i);
  });
});

describe("Petit Tableau: all eight lines evaluated, coherent ranked synthesis", () => {
  it("builds all eight lines and evaluates every one in the plan", () => {
    const facts = buildSpreadFacts("comprehensive", PETIT_MANDATORY);
    expect(facts.groups.filter((group) => group.positions.length === 3)).toHaveLength(8);
    expect(facts.triples).toHaveLength(8);
    const rel = buildRelationGraph(facts, ["love"]);
    expect(rel.triples).toHaveLength(8);
    const plan = buildInterpretationPlan({ spreadId: "comprehensive", question: ENGLISH_MANDATORY, cardIds: PETIT_MANDATORY });
    const tripleUnits = plan.units.filter((unit) => unit.relation.startsWith("triple-"));
    expect(tripleUnits.length).toBeGreaterThanOrEqual(8);
  });

  it("does not default to centre/last-card boilerplate or a chronological outcome", async () => {
    const reading = await buildNativeReading({ spreadId: "comprehensive", question: "Will my relationship improve?", cardIds: PETIT_MANDATORY });
    expect(reading.answer).not.toMatch(/holds the centre with|completes the grid with/i);
    for (const pattern of BANNED_GENERIC) expect(`${reading.answer}\n${reading.reading}`).not.toMatch(pattern);
    expect(reading.reading).not.toMatch(/left-to-right story/i);
    for (const card of PETIT_MANDATORY) expect(reading.reading).toContain(CARD_PROFILES[card]!.name);
  });

  it("integrates the central tension, supporting line and significators without inventing identities", async () => {
    const reading = await buildNativeReading({
      spreadId: "comprehensive",
      question: ENGLISH_MANDATORY,
      cardIds: PETIT_MANDATORY,
    });
    const text = `${reading.answer}\n${reading.reading}`;
    expect(text).toMatch(/Child/);
    expect(text).toMatch(/Scythe/);
    expect(text).toMatch(/Coffin/);
    expect(text).toMatch(/Whip/);
    expect(text).toMatch(/Birds/);
    expect(text).toMatch(/Sun/);
    expect(text).toMatch(/Moon/);
    expect(text).toMatch(/Woman/);
    expect(text).toMatch(/Man/);
    expect(text).toMatch(/without assigning identities|without inventing a third party/i);
    expect(text).not.toMatch(/third party (is|was|has|who)/i);
  });
});

describe("question distinctions survive into identical-card answers", () => {
  const cards = [24, 21, 33];
  const questions = [
    "Is my partner currently cheating?",
    "Will my partner cheat again?",
    "Should I be afraid my partner will cheat again?",
    "Can trust between us be restored?",
    "Will our relationship survive?",
    "Does my partner still love me?",
  ];

  it("produces materially different, question-specific answers for all six questions", async () => {
    const answers = await Promise.all(
      questions.map(async (question) => (await buildNativeReading({ spreadId: "sentence-3", question, cardIds: cards })).answer),
    );
    expect(new Set(answers).size).toBe(questions.length);

    expect(answers[0]).toMatch(/cannot establish|present quality of trust/i);
    expect(answers[0]).not.toMatch(/is cheating|unfaithful|affair/i);

    expect(answers[1]).toMatch(/repeat|again|repeating pattern/i);
    expect(answers[1]).not.toMatch(/will cheat/i);

    expect(answers[2]).toMatch(/fear|afraid|concern/i);
    expect(answers[2]).toMatch(/not.*proof|not.*prediction|concern rather than/i);

    expect(answers[3]).toMatch(/trust/i);
    expect(answers[3]).not.toMatch(/is unfaithful|will cheat/i);

    expect(answers[4]).toMatch(/relationship/i);
    expect(answers[4]).toMatch(/strain|resilience|continue|ending/i);

    expect(answers[5]).toMatch(/affection|warmth|feeling/i);
    expect(answers[5]).not.toMatch(/he loves you|he does not love you/i);
  });
});

describe("mandatory multilingual regression: fear of recurrence", () => {
  it("preserves meaning, addresses the fear, interprets Child in context and does not confirm recurrence", async () => {
    const reading = await buildNativeReading({
      spreadId: "comprehensive",
      question: ENGLISH_MANDATORY,
      cardIds: PETIT_MANDATORY,
    });
    const answer = reading.answer;
    const full = `${answer}\n${reading.reading}`;
    expect(reading.plan.analysis.subject).toBe("love");
    expect(reading.plan.analysis.intents).toContain("future");
    expect(answer).toMatch(/fear|afraid|concern/i);
    expect(answer).toMatch(/repeat|again|recurrence/i);
    expect(answer).toMatch(/does not establish|do not establish|cannot establish/i);
    expect(answer).not.toMatch(/will cheat again|will be unfaithful again/i);
    expect(full).toMatch(/Child/);
    expect(full).toMatch(/fragile|vulnerable|fresh start|new beginning/i);
    for (const pattern of BANNED_GENERIC) expect(full).not.toMatch(pattern);
    expect(reading.plan.direction).not.toBe("favourable");
  });

  it("keeps the editorial brief within budget and includes closure, fragile-renewal, supportive and terminal evidence", async () => {
    const reading = await buildNativeReading({ spreadId: "comprehensive", question: ENGLISH_MANDATORY, cardIds: PETIT_MANDATORY });
    const brief = buildEditorialBrief({
      question: DUTCH_MANDATORY,
      spreadId: "comprehensive",
      cardIds: PETIT_MANDATORY,
      native: { answer: reading.answer, reading: reading.reading, subjects: reading.plan.analysis.subjects, intents: reading.plan.analysis.intents },
      understanding: {
        normalizedQuestion: ENGLISH_MANDATORY,
        subject: "love",
        subjects: ["love"],
        intent: "decision",
        intents: ["decision", "future"],
        uncertain: false,
      },
    }, 800);
    expect(brief.withinBudget).toBe(true);
    expect(brief.inputTokens).toBeLessThanOrEqual(800);
    expect(brief.user).toContain(`QUESTION (verbatim): ${DUTCH_MANDATORY}`);
    expect(brief.user).toContain(`NORMALIZED ENGLISH QUESTION: ${ENGLISH_MANDATORY}`);
    expect(brief.user).toContain("TERMINAL INFLUENCES");
    expect(brief.user).toContain("4-5-6: Scythe / Child / Coffin (triple-closure");
    expect(brief.user).toContain("3-5-7: Whip / Child / Birds (triple-fragile-renewal");
    expect(brief.user).toContain("2-5-8: Sun / Child / Moon (triple-confirms");
    expect(brief.user).toContain("nuances=");
    expect(brief.user).toContain("fear-framed");
    expect(brief.user).toContain("recurrence");
  });

  it("accepts a grounded editorial rewrite and rejects generic or unsupported editorial output", async () => {
    const reading = await buildNativeReading({ spreadId: "comprehensive", question: ENGLISH_MANDATORY, cardIds: PETIT_MANDATORY });
    const brief = buildEditorialBrief({
      question: ENGLISH_MANDATORY,
      spreadId: "comprehensive",
      cardIds: PETIT_MANDATORY,
      native: { answer: reading.answer, reading: reading.reading, subjects: reading.plan.analysis.subjects, intents: reading.plan.analysis.intents },
    }, 800);
    const grounded = parseEditorialResponse(JSON.stringify({
      answer: "The strongest theme is how fragile renewed trust still feels; old tension could resurface, but the cards do not establish that the feared pattern will repeat.",
      reading: "Child sits between Scythe and Coffin, placing a vulnerable new beginning between disruption and closure. Whip and Birds add recurring friction and anxious conversation, while Sun and Moon keep warmth and emotional sensitivity in view. Together the lines describe fragile renewed trust rather than confirming that past unfaithfulness will repeat.",
    }));
    expect(grounded.ok).toBe(true);
    if (grounded.ok) {
      const result = validateEditorialResponse(grounded.value, brief);
      expect(result.ok, result.issues.join(", ")).toBe(true);
    }
    const generic = parseEditorialResponse(JSON.stringify({
      answer: "The cards give a divided answer to the fear around the relationship.",
      reading: "The way through arrives after the obstacle. The centre card remains the point to return to.",
    }));
    expect(generic.ok).toBe(true);
    if (generic.ok) {
      const result = validateEditorialResponse(generic.value, brief);
      expect(result.ok).toBe(false);
      expect(result.issues.join(" ")).toMatch(/banned-prose|missing-/);
    }
  });

  it("normalizes the Dutch mandatory question to English categories without communication and keeps English output", async () => {
    resetQuestionUnderstandingCache();
    resetEditorialCache();
    resetEditorialMetrics();
    const normalization = JSON.stringify({
      language: "Dutch",
      isEnglish: false,
      normalizedQuestion: ENGLISH_MANDATORY,
      subject: "love",
      subjects: ["love", "attraction"],
      intent: "decision",
      intents: ["decision", "future"],
      uncertain: false,
    });
    const understanding = await normalizeQuestionWithDeepSeek(
      { question: DUTCH_MANDATORY },
      { config: enabledConfig, fetchImpl: async () => completion(normalization) },
    );
    expect(understanding.source).toBe("ai");
    expect(understanding.normalizedQuestion).toBe(ENGLISH_MANDATORY);
    expect(understanding.originalQuestion).toBe(DUTCH_MANDATORY);
    expect(understanding.subjects).toContain("love");
    expect(understanding.subjects).not.toContain("communication");
    const reading = await buildNativeReading({
      spreadId: "comprehensive",
      question: DUTCH_MANDATORY,
      cardIds: PETIT_MANDATORY,
      understanding,
    });
    expect(reading.plan.analysis.subject).toBe("love");
    expect(reading.plan.analysis.intents).toContain("future");
    expect(reading.answer).toMatch(/fear|afraid|concern/i);
    expect(reading.answer).toMatch(/do(?:es)? not establish/i);
    expect(`${reading.answer}\n${reading.reading}`).not.toMatch(/\b(de|het|een|van|wordt|vreemd)\b/i);
    expect(`${reading.answer}\n${reading.reading}`).not.toMatch(/communication/i);
  });
});

describe("other spreads stay stable", () => {
  it("produces clean, card-grounded readings for line and Grand Tableau spreads", async () => {
    const cases = [
      { spreadId: "sentence-3" as const, cardIds: [24, 21, 33] },
      { spreadId: "sentence-5" as const, cardIds: [31, 25, 29, 7, 2] },
      { spreadId: "grand-tableau" as const, cardIds: Array.from({ length: 36 }, (_, index) => index + 1) },
    ];
    for (const item of cases) {
      const reading = await buildNativeReading({ ...item, question: "Will my relationship improve?" });
      const text = `${reading.answer}\n${reading.reading}`;
      expect(reading.missing).toEqual([]);
      for (const pattern of BANNED_GENERIC) expect(text, item.spreadId).not.toMatch(pattern);
      expect(text).not.toMatch(/the centre card remains|completes the grid/i);
      expect(reading.answer.length).toBeGreaterThan(40);
      expect(reading.reading.length).toBeGreaterThan(120);
    }
  });
});
