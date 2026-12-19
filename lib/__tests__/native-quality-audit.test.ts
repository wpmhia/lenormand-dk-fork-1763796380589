import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { readEditorialConfig, editorialStatus } from "@/lib/editorial/config";
import { buildNativeReading, buildFollowUpReading } from "@/lib/interpretation/narrative";
import { routeQuestion, resolveQuestionAnalysis, extractAlternatives } from "@/lib/interpretation/question-router";
import { extractNamedEntities } from "@/lib/interpretation/entities";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import { buildRelationGraph } from "@/lib/interpretation/relation-graph";
import { classifyPairRelation, RELATION_DIRECTION, RELATION_PRIORITY, RELATION_PROVENANCE } from "@/lib/interpretation/engine-relations";
import { interpretPairContext, interpretTripleContext } from "@/lib/interpretation/contextual";
import { classifyTriple } from "@/lib/interpretation/engine-relations";
import { PAIR_OVERRIDES } from "@/lib/interpretation/knowledge/pairs/overrides";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { contextualMeaning } from "@/lib/interpretation/knowledge/context";
import { buildCopyForAiContext } from "@/lib/copy-for-ai";
import { enhanceReadingWithEditorial } from "@/lib/editorial/service";
import { normalizeQuestionWithDeepSeek } from "@/lib/editorial/question-understanding";
import { buildInterpretationPlan } from "@/lib/interpretation/engine";
import { rankSignificatorNeighbours, buildContextualNarrative } from "@/lib/interpretation/contextual-narrative";
import { enhanceReadingWithEditorial as enhance } from "@/lib/editorial/service";
import { normalizeQuestionWithDeepSeek as normalizeQ } from "@/lib/editorial/question-understanding";
import { resetQuestionUnderstandingCache } from "@/lib/editorial/question-understanding";

const GT_IDS = [19,3,10,18,16,21,5,15,25,17,11,20,34,29,31,6,2,24,1,7,26,27,22,14,28,36,4,8,12,30,23,32,33,35,13,9];
const BANNED = [/the situation moves forward/i, /neither keeps its own shape/i, /the lines do not all pull one way/i, /the spread holds an opening and a real obstacle together/i, /holds its centre with/i, /completes the grid with/i];

describe("native-first zero-cost default", () => {
  it("requires explicit opt-in and native-only mode blocks existing flags/keys", () => {
    expect(readEditorialConfig({}).enabled).toBe(false);
    expect(readEditorialConfig({ NODE_ENV: "production", DEEPSEEK_API_KEY: "key" }).enabled).toBe(false);
    expect(readEditorialConfig({ NODE_ENV: "production", DEEPSEEK_API_KEY: "key", EDITORIAL_AI_ENABLED: "true" }).enabled).toBe(true);
    expect(readEditorialConfig({ DEEPSEEK_API_KEY: "key", EDITORIAL_AI_ENABLED: "true" }).enabled).toBe(true);
    expect(readEditorialConfig({ DEEPSEEK_API_KEY: "key", EDITORIAL_AI_ENABLED: "true", LENORMAND_NATIVE_ONLY: "true" }).enabled).toBe(false);
    expect(readEditorialConfig({ DEEPSEEK_API_KEY: "key", EDITORIAL_AI_ENABLED: "true", NATIVE_ONLY_MODE: "true" }).enabled).toBe(false);
    expect(readEditorialConfig({ DEEPSEEK_API_KEY: "key", EDITORIAL_AI_ENABLED: "true", EDITORIAL_AI_KILL_SWITCH: "true" }).enabled).toBe(false);
    const status = editorialStatus(readEditorialConfig({ DEEPSEEK_API_KEY: "key", EDITORIAL_AI_ENABLED: "true", LENORMAND_NATIVE_ONLY: "true" }));
    expect(status.enabled).toBe(false);
    expect(status.nativeOnly).toBe(true);
  });

  it("native-only mode makes zero provider calls even when legacy flags and keys are present", async () => {
    let calls = 0;
    const config = readEditorialConfig({
      NODE_ENV: "production",
      DEEPSEEK_API_KEY: "key",
      EDITORIAL_AI_ENABLED: "true",
      LENORMAND_NATIVE_ONLY: "true",
    });
    const editorial = await enhanceReadingWithEditorial(
      {
        question: "Will my relationship improve?",
        spreadId: "sentence-3",
        cardIds: [24, 21, 33],
        native: { answer: "Native answer.", reading: "Native reading." },
      },
      {
        config,
        fetchImpl: (async () => { calls += 1; throw new Error("must not call provider"); }) as unknown as typeof fetch,
      },
    );
    expect(calls).toBe(0);
    expect(editorial.enhanced).toBe(false);
    expect(editorial.fallback).toBe(true);
    expect(editorial.meta?.providerCalled).toBe(false);
    const normalization = await normalizeQuestionWithDeepSeek(
      { question: "Worden we gelukkig in Nederland?" },
      { config, fetchImpl: (async () => { calls += 1; throw new Error("must not call provider"); }) as unknown as typeof fetch },
    );
    expect(calls).toBe(0);
    expect(normalization.source).toBe("native-neutral");
    expect(normalization.fallback).toBe(true);
  });

  it("full native reading works with no AI configuration", async () => {
    const reading = await buildNativeReading({ spreadId: "sentence-3", question: "Will my relationship improve?", cardIds: [24, 21, 33] });
    expect(reading.answer.length).toBeGreaterThan(40);
    expect(reading.reading.length).toBeGreaterThan(100);
    expect(reading.missing).toEqual([]);
  });
});

describe("question understanding and authoritative analysis", () => {
  it("recognises explanatory questions as explanations", () => {
    const distant = routeQuestion("Why is she emotionally distant?");
    expect(distant.intent).toBe("explanation");
    expect(distant.subject).toBe("love");
    expect(distant.understood).toBe(true);
    const driving = routeQuestion("Why is she driving around?");
    expect(driving.intent).toBe("explanation");
    expect(driving.subject).toBe("travel");
  });

  it("extracts explicit alternatives and answers them without reducing to generic yes/no", async () => {
    expect(extractAlternatives("Should I collect her alone or with the children?")).toEqual(["collect her alone", "with the children"]);
    expect(extractAlternatives("Is she showing off her Tesla or is there a deeper reason?")).toEqual(["showing off her Tesla", "a deeper reason"]);
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Should I collect her alone or with the children?",
      cardIds: [17, 22, 4],
    });
    expect(reading.plan.analysis.alternatives?.length).toBe(2);
    expect(reading.answer).toMatch(/collecting her alone/i);
    expect(reading.answer).toMatch(/going with the children/i);
    expect(reading.answer).not.toMatch(/simple yes or no/i);
    expect(reading.answer).toMatch(/does not assign fixed cards to either option|conditional guidance/i);
  });

  it("preserves follow-up context only when originalQuestion is supplied", async () => {
    const original = await buildNativeReading({
      spreadId: "sentence-5",
      question: "What does that new relationship look like?",
      cardIds: [17, 26, 29, 33, 27],
    });
    expect(original.plan.analysis.subject).toBe("love");
    const followUp = await buildFollowUpReading({
      spreadId: "sentence-5",
      question: "Why is she not ready for it?",
      originalQuestion: "What does that new relationship look like?",
      cardIds: [17, 26, 29, 33, 27],
    });
    expect(followUp.plan.analysis.subject).toBe("love");
    expect(followUp.plan.analysis.intent).toBe("explanation");
    expect(followUp.technical.join(" ")).toMatch(/Follow-up on the original spread/);

    const independent = await buildNativeReading({
      spreadId: "sentence-5",
      question: "Why is she not ready for it?",
      cardIds: [17, 26, 29, 33, 27],
    });
    expect([null, "general"]).toContain(independent.plan.analysis.subject);
  });

  it("keeps family and relationships primary for mixed stress/tension questions", () => {
    const analysis = routeQuestion("How can we reduce tension and stress in the family?");
    expect(analysis.subject).toBe("family");
    expect(analysis.subjects).not.toContain("health");
    expect(analysis.stakes).toBeNull();
    expect(analysis.intent).toBe("advice");
  });

  it("uses conservative named-entity recognition", () => {
    expect(extractNamedEntities("Is she showing off her Tesla or is there a deeper reason?")).toEqual([{ text: "Tesla", type: "brand" }]);
    expect(extractNamedEntities("Is she on Snap or hiding something?")).toEqual([{ text: "Snap", type: "platform" }]);
    expect(extractNamedEntities("Is Snapp showing off her Tesla?")).toEqual([{ text: "Tesla", type: "brand" }]);
    expect(extractNamedEntities("How does Casey feel about me?")).toEqual([{ text: "Casey", type: "person" }]);
    expect(extractNamedEntities("How does Nova feel about me?")).toEqual([{ text: "Nova", type: "person" }]);
    expect(extractNamedEntities("Why is she mentally distant?")).toEqual([]);
  });

  it("propagates authoritative analysis and normalized fields into the plan", () => {
    const analysis = resolveQuestionAnalysis("How does Casey feel about me?");
    expect(analysis.originalQuestion).toBe("How does Casey feel about me?");
    expect(analysis.detectedLanguage).toBe("eng");
    expect(analysis.entities).toEqual([{ text: "Casey", type: "person" }]);
    expect(analysis.understandingSource).toBe("rules");
    const plan = buildInterpretationPlan({ spreadId: "sentence-3", question: "How does Casey feel about me?", cardIds: [24, 18, 25] });
    expect(plan.plan.analysis.originalQuestion).toBe("How does Casey feel about me?");
    expect(plan.plan.analysis.entities).toEqual([{ text: "Casey", type: "person" }]);
  });
});

describe("spread geometry", () => {
  it("fixes the Grand Tableau centre axis and treats the four-cell block as a convention", () => {
    const facts = buildSpreadFacts("grand-tableau", GT_IDS);
    expect(facts.centre?.position).toBe(14);
    expect(facts.centreAxis.map((card) => card.position)).toEqual([14, 23]);
    expect(facts.centreConvention.map((card) => card.position)).toEqual([14, 15, 23, 24]);
    expect(facts.centre?.position).not.toBe(19);
    expect(facts.centreAxis.map((card) => card.position)).not.toContain(19);
    expect(facts.houses).toHaveLength(36);
    expect(facts.groups.filter((group) => group.kind === "row")).toHaveLength(4);
    expect(facts.groups.filter((group) => group.kind === "column")).toHaveLength(9);
  });

  it("does not call position 19 central in the Grand Tableau narrative", async () => {
    const reading = await buildNativeReading({ spreadId: "grand-tableau", question: "What matters most for my relationship?", cardIds: GT_IDS });
    expect(reading.reading).toContain("position 14");
    expect(reading.reading).toContain("position 23");
    expect(reading.reading).not.toMatch(/position 19[^.]{0,40}(centre|center)/i);
    expect(reading.reading).toMatch(/four-cell reference block/i);
    expect(reading.facts.centre?.position).toBe(14);
  });

  it("uses peripheral rows and columns in a Petit Tableau", async () => {
    const reading = await buildNativeReading({
      spreadId: "comprehensive",
      question: "What is happening in our family?",
      cardIds: [4, 23, 8, 18, 20, 9, 21, 13, 28],
    });
    const text = `${reading.answer}\n${reading.reading}`;
    for (const name of ["House", "Mice", "Coffin", "Dog", "Garden", "Bouquet", "Mountain", "Child", "Man"]) {
      expect(text).toContain(name);
    }
    expect(reading.reading).toMatch(/House.*Mice.*Coffin|closure/i);
    expect(reading.reading).toMatch(/Mountain.*Child.*Man|Mountain/i);
  });
});

describe("directed combination semantics and registry", () => {
  it("keeps card order distinct for all reference pairs", () => {
    const pairs: [number, number][] = [[6,31],[6,33],[36,33],[8,33],[21,3],[8,13]];
    for (const [a, b] of pairs) {
      expect(classifyPairRelation(a, b), `${a}->${b}`).toBeTruthy();
      expect(RELATION_DIRECTION[classifyPairRelation(a, b)]).toBeTruthy();
      expect(classifyPairRelation(a, b), `${a}->${b} differs from reverse`).not.toBe(classifyPairRelation(b, a));
      expect(interpretPairContext(a, b, classifyPairRelation(a, b), "general").text)
        .not.toBe(interpretPairContext(b, a, classifyPairRelation(b, a), "general").text);
    }
    expect(classifyPairRelation(6, 31)).toBe("clarity-after-doubt");
    expect(classifyPairRelation(36, 33)).toBe("adverse-resolved");
    expect(classifyPairRelation(33, 36)).toBe("resolution-blocked");
    expect(classifyPairRelation(8, 33)).toBe("reopening");
    expect(classifyPairRelation(33, 8)).toBe("closure-threat");
  });

  it("has a complete relation registry, narrative frames and provenance for every override", () => {
    const relations = [...new Set(Object.values(PAIR_OVERRIDES).map((override) => override.relation).filter(Boolean))] as string[];
    for (const relation of relations) {
      expect(RELATION_DIRECTION[relation], relation).toBeTruthy();
      expect(RELATION_PRIORITY, relation).toContain(relation);
      expect(RELATION_PROVENANCE[relation], relation).toBeTruthy();
      const sample = interpretPairContext(10, 33, relation, "decisions");
      expect(sample.direction).toBe(RELATION_DIRECTION[relation]);
      expect(sample.text, relation).not.toMatch(/not a registered relation class/);
    }
    const unknown = interpretPairContext(1, 2, "not-a-real-relation", "general");
    expect(unknown.text).toMatch(/not a registered relation class/);
    expect(unknown.direction).toBe("unclear");
  });

  it("does not let a person card automatically extend adversity", () => {
    expect(classifyPairRelation(6, 28)).toBe("person-context");
    expect(RELATION_DIRECTION["person-context"]).toBe("unclear");
    const pair = interpretPairContext(6, 28, "person-context", "relationships");
    expect(pair.text).toMatch(/focal participant|does not add adversity/i);
    expect(pair.text).not.toMatch(/reinforces it with/i);
    expect(CARD_PROFILES[28]!.polarity).toBe("neutral");
    expect(CARD_PROFILES[29]!.polarity).toBe("neutral");
  });
});

describe("contextual semantics and evidence-based synthesis", () => {
  it("keeps card meanings contextual, not mechanically fixed", () => {
    expect(contextualMeaning(12, "relationships").noun).toMatch(/conversation|nervous/i);
    expect(contextualMeaning(20, "family").noun).toMatch(/gathering|social|family/i);
    expect(contextualMeaning(26, "relationships").noun).toMatch(/unspoken|not yet known/i);
    expect(contextualMeaning(8, "relationships").noun).toMatch(/ending|pause|withdrawal/i);
    expect(contextualMeaning(8, "relationships").noun).not.toMatch(/permanent/i);
    expect(contextualMeaning(5, "family").noun).toMatch(/roots|growth|history/i);
    expect(contextualMeaning(5, "family").noun).not.toMatch(/disease/i);
    expect(contextualMeaning(1, "travel").noun).toMatch(/journey|departure|arrival/i);
    expect(contextualMeaning(19, "relationships").noun).toMatch(/distance|boundary|boundaries/i);
  });

  it("distinguishes partial mitigation and does not turn local resolution into global resolution", async () => {
    const partial = classifyTriple([12, 1, 4]);
    expect(partial.relation).toBe("triple-adverse-mitigated");
    expect(partial.hasResolution).toBe(false);
    expect(partial.direction).not.toBe("favourable");
    const partialText = interpretTripleContext([12, 1, 4], partial, "family").text;
    expect(partialText).toMatch(/partial counterweight|softened/i);

    const local = await buildNativeReading({
      spreadId: "comprehensive",
      question: "What is happening in our family?",
      cardIds: [4, 23, 8, 18, 20, 9, 21, 13, 28],
    });
    const hasResolved = local.plan.direction === "favourable";
    const hasClosure = local.plan.contradicting.length > 0;
    expect(hasClosure || !hasResolved).toBe(true);
  });

  it("removes weak generic constructions across representative spreads", async () => {
    const cases = [
      { spreadId: "sentence-3" as const, cardIds: [24, 21, 33] },
      { spreadId: "sentence-5" as const, cardIds: [27, 33, 12, 1, 4] },
      { spreadId: "comprehensive" as const, cardIds: [4, 23, 8, 18, 20, 9, 21, 13, 28] },
      { spreadId: "grand-tableau" as const, cardIds: GT_IDS },
    ];
    for (const item of cases) {
      const reading = await buildNativeReading({ ...item, question: "Will my relationship improve?" });
      const text = `${reading.answer}\n${reading.reading}`;
      for (const pattern of BANNED) expect(text, item.spreadId).not.toMatch(pattern);
      expect(reading.reading).not.toMatch(/does not all pull/i);
    }
  });

  it("builds a connected five-card interpretation without letting Birds erase Key", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "Will my message reach her and help the household?",
      cardIds: [27, 33, 12, 1, 4],
    });
    const text = `${reading.answer}\n${reading.reading}`;
    for (const name of ["Letter", "Key", "Birds", "Rider", "House"]) expect(text).toContain(name);
    expect(text).toMatch(/opening remains real|not cancelled|constructive/i);
    expect(text).not.toMatch(/Birds (invalidates|cancels) Key/i);
    const keyBirds = classifyTriple([33, 12, 1]);
    expect(keyBirds.hasResolution).toBe(true);
    expect(keyBirds.direction).not.toBe("unfavourable");
  });

  it("reads unknown change and focal person through written communication on 17–26–29–33–27", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "What does that new relationship look like?",
      cardIds: [17, 26, 29, 33, 27],
    });
    const text = `${reading.answer}\n${reading.reading}`;
    expect(text).toContain("Stork");
    expect(text).toContain("Book");
    expect(text).toContain("Woman");
    expect(text).toContain("Key");
    expect(text).toContain("Letter");
    expect(text).not.toMatch(/guarantee(s|d)? (a )?(message|letter|reply)/i);
    expect(text).not.toMatch(/her private motive is/i);
  });
});

describe("mandatory regression corpus invariants", () => {
  const cases: { name: string; spreadId: "comprehensive" | "sentence-5"; ids: number[]; question: string }[] = [
    { name: "family vs social", spreadId: "comprehensive", ids: [4,23,8,18,20,9,21,13,28], question: "What is happening in our family?" },
    { name: "closure vs renewal", spreadId: "comprehensive", ids: [16,19,4,22,8,33,11,13,28], question: "Will a new chapter hold?" },
    { name: "stability and both significators", spreadId: "comprehensive", ids: [3,15,6,36,33,35,23,29,28], question: "What is stable and uncertain in the relationship?" },
    { name: "decision travel", spreadId: "comprehensive", ids: [17,21,22,15,3,18,9,10,20], question: "Should I travel alone or with someone?" },
    { name: "tesla alternative", spreadId: "comprehensive", ids: [23,2,26,1,5,30,27,34,31], question: "Is she showing off her Tesla or is there a deeper reason?" },
  ];

  it.each(cases)("$name: card-grounded, complete and free of banned generic prose", async ({ spreadId, ids, question }) => {
    const reading = await buildNativeReading({ spreadId, question, cardIds: ids });
    const text = `${reading.answer}\n${reading.reading}`;
    expect(reading.missing).toEqual([]);
    for (const id of ids) {
      const name = CARD_PROFILES[id]!.name;
      expect(text, name).toContain(name);
    }
    for (const pattern of BANNED) expect(text).not.toMatch(pattern);
    for (const phrase of ["holds its place", "without relief", "the way through arrives", "the other positions make room"]) {
      expect(text.toLowerCase()).not.toContain(phrase);
    }
    expect(reading.answer.split(/(?<=[.!?])\s+/).filter(Boolean).length).toBeLessThanOrEqual(6);
  });

  it("keeps significators as focal person cards and handles alternatives without inventing assignments", async () => {
    const travel = await buildNativeReading({
      spreadId: "comprehensive",
      question: "Should I travel alone or with someone?",
      cardIds: [17,21,22,15,3,18,9,10,20],
    });
    expect(travel.plan.analysis.alternatives?.length).toBe(2);
    expect(travel.answer).toMatch(/travel alone/i);
    expect(travel.answer).toMatch(/going with someone/i);
    expect(travel.answer).toMatch(/does not assign fixed cards to either option|conditional guidance/i);

    const tesla = await buildNativeReading({
      spreadId: "comprehensive",
      question: "Is she showing off her Tesla or is there a deeper reason?",
      cardIds: [23,2,26,1,5,30,27,34,31],
    });
    expect(tesla.plan.analysis.entities).toEqual([{ text: "Tesla", type: "brand" }]);
    expect(tesla.answer).not.toMatch(/Tesla (is|gives) (a )?(woman|man|person)/i);
    expect(tesla.answer).toMatch(/private motive|either explanation/i);
  });
});



describe("review follow-up fixes", () => {
  it("ranks Grand Tableau significator neighbours semantically instead of taking insertion order", () => {
    const facts = buildSpreadFacts("grand-tableau", GT_IDS, "both");
    const rel = buildRelationGraph(facts, ["love"]);
    expect(facts.significators.length).toBeGreaterThan(0);
    for (const sig of facts.significators) {
      const ranked = rankSignificatorNeighbours(rel.edges, sig.position, facts.significators.map((item) => item.position));
      expect(ranked.length).toBeGreaterThan(0);
      expect(ranked.every((edge) => edge.evidence.positions.includes(sig.position))).toBe(true);
      const score = (edge: (typeof ranked)[number]) => {
        const index = RELATION_PRIORITY.indexOf(edge.relation);
        const strength = index === -1 ? 0 : Math.max(1, RELATION_PRIORITY.length - index);
        return edge.evidence.relevance * 5 + edge.evidence.focal * 3 + edge.evidence.positions.filter((p) => facts.significators.some((s) => s.position === p)).length * 2 + strength * 2 + (edge.direction === "unclear" ? 0 : 2);
      };
      for (let index = 1; index < ranked.length; index += 1) {
        expect(score(ranked[index - 1]!)).toBeGreaterThanOrEqual(score(ranked[index]!));
      }
    }
  });

  it("uses positions 2-3-4 as the five-card central triple", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "Will my message reach her and help the household?",
      cardIds: [27, 33, 12, 1, 4],
    });
    const central = reading.plan.combinations.find((item) => item.positions.join("-") === "2-3-4");
    expect(central, "central triple 2-3-4 should exist in the plan").toBeTruthy();
    // The answer includes the central Key-Birds-Rider sequence (Rider is position 4, not in 1-2-3).
    expect(reading.answer).toContain("Rider");
    expect(reading.answer).toMatch(/Key|Birds/);
  });

  it("keeps directed combination export meaning, relation, direction and provenance consistent", () => {
    const forward = buildCopyForAiContext("sentence-3", "Q", [{ id: 6, position: 0 }, { id: 31, position: 1 }, { id: 33, position: 2 }]);
    const reverse = buildCopyForAiContext("sentence-3", "Q", [{ id: 31, position: 0 }, { id: 6, position: 1 }, { id: 33, position: 2 }]);
    const combos = (text: string) => text.slice(text.indexOf("## Combination meanings used by the engine"));
    const forwardLine = combos(forward).split("\n").find((line) => line.includes("Clouds → Sun —")) ?? "";
    const reverseLine = combos(reverse).split("\n").find((line) => line.includes("Sun → Clouds —")) ?? "";
    expect(forwardLine).toContain("clarity-after-doubt");
    expect(reverseLine).toContain("resolution-blocked");
    expect(reverseLine).not.toContain("uncertainty is answered");
    expect(forwardLine).not.toBe(reverseLine);
    expect(forwardLine).toMatch(/Clouds leaves doubt/i);
    expect(forwardLine).toMatch(/Sun follows with/i);
    expect(reverseLine).toMatch(/success.*from Sun/i);
    expect(reverseLine).toMatch(/doubt.*in Clouds/i);
    expect(reverseLine).toMatch(/held back|block|out of reach/i);
    expect(forwardLine).toContain("not a historical source claim");
  });

  it("compares alternatives with per-option evidence and acknowledges indistinguishability", async () => {
    const travel = await buildNativeReading({
      spreadId: "comprehensive",
      question: "Should I travel alone or with someone?",
      cardIds: [17, 21, 22, 15, 3, 18, 9, 10, 20],
    });
    expect(travel.answer).toMatch(/For travel alone, the nearest placed evidence is/i);
    expect(travel.answer).toMatch(/For going with someone, the nearest placed evidence is/i);
    expect(travel.answer).toMatch(/symbolic resonance|emphasis and condition|conditional guidance/i);
    expect(travel.answer).toMatch(/Ship|Mountain/);
    expect(travel.answer).toMatch(/Garden|Dog/);

    const collect = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Should I collect her alone or with the children?",
      cardIds: [17, 22, 4],
    });
    expect(collect.answer).toMatch(/No placed card maps directly to collecting her alone/i);
    expect(collect.answer).toMatch(/For going with the children, the nearest placed evidence/i);
    expect(collect.answer).toMatch(/House|Stork/);

    const tesla = await buildNativeReading({
      spreadId: "comprehensive",
      question: "Is she showing off her Tesla or is there a deeper reason?",
      cardIds: [23, 2, 26, 1, 5, 30, 27, 34, 31],
    });
    expect(tesla.answer).toMatch(/cannot distinguish between these options|shared conditions of the decision/i);
  });

  it("preserves original detected language separately from normalized English", () => {
    const dutch = "Moet ik bang zijn dat mijn partner weer vreemd zal gaan in de toekomst?";
    const analysis = resolveQuestionAnalysis(dutch, {
      understanding: {
        normalizedQuestion: "Should I be afraid that my partner will cheat again in the future?",
        subject: "love",
        subjects: ["love"],
        intent: "decision",
        intents: ["decision", "future"],
        uncertain: false,
      },
    });
    expect(analysis.originalQuestion).toBe(dutch);
    expect(analysis.normalizedQuestion).toBe("Should I be afraid that my partner will cheat again in the future?");
    expect(analysis.detectedLanguage).not.toBe("eng");
    expect(analysis.normalizedLanguage).toBe("eng");
    expect(analysis.understandingSource).toBe("understanding-service");
  });

  it("reports provider invocation status explicitly for normalization and editorial", async () => {
    resetQuestionUnderstandingCache();
    const enabled = readEditorialConfig({ EDITORIAL_AI_ENABLED: "true", DEEPSEEK_API_KEY: "key" });
    const created = new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ language: "nl", isEnglish: false, normalizedQuestion: "Will we be happy?", subject: null, subjects: [], intent: null, intents: [], uncertain: false }) } }],
      usage: { prompt_tokens: 200, completion_tokens: 50 },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
    const normalized = await normalizeQ({ question: "Zullen we gelukkig zijn?" }, { config: enabled, fetchImpl: async () => created });
    expect(normalized.source).toBe("ai");
    expect(normalized.meta?.providerCalled).toBe(true);
    resetQuestionUnderstandingCache();
    const disabled = await normalizeQ({ question: "Zullen we gelukkig zijn?" }, { config: readEditorialConfig({}) });
    expect(disabled.meta?.providerCalled).toBe(false);

    const editorial = await enhance({
      question: "Will my relationship improve?",
      spreadId: "sentence-3",
      cardIds: [24, 21, 33],
      native: { answer: "A.", reading: "B." },
    }, { config: readEditorialConfig({}), fetchImpl: async () => { throw new Error("must not call"); } });
    expect(editorial.meta?.providerCalled).toBe(false);
    expect(editorial.enhanced).toBe(false);
    expect(editorial.fallback).toBe(true);
  });

  it("removes identifiable personal names from the regression corpus and tests", () => {
    const files = [
      "lib/__tests__/editorial.test.ts",
      "lib/__tests__/modernization-regression.test.ts",
      "lib/__tests__/native-quality-audit.test.ts",
      "lib/__tests__/interpretation/nlu.test.ts",
      "lib/__tests__/interpretation/contextual-reading.test.ts",
      "lib/nlu/validation.ts",
      "lib/nlu/corpus.ts",
    ];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/\bRowan\b|\bAvery\b/);
    }
    expect(extractNamedEntities("How does Nova feel about me?")).toEqual([{ text: "Nova", type: "person" }]);
    expect(extractNamedEntities("How does Casey feel about me?")).toEqual([{ text: "Casey", type: "person" }]);
  });

  it("uses correction context from the authoritative plan for a follow-up and keeps the original language separate", async () => {
    const dutch = "Moet ik bang zijn dat mijn partner weer vreemd zal gaan in de toekomst?";
    const plan = buildInterpretationPlan({ spreadId: "comprehensive", question: dutch, cardIds: [29,31,11,10,13,8,12,32,28] });
    expect(plan.plan.analysis.detectedLanguage).not.toBe("eng");
    expect(plan.plan.analysis.normalizedLanguage).toBeNull();
  });
});

describe("Copy for AI uses the authoritative engine data", () => {
  it("exports real meanings, directed relations, triples, authoritative analysis, plan and displayed source", async () => {
    const question = "Is she showing off her Tesla or is there a deeper reason?";
    const cards = [23,2,26,1,5,30,27,34,31];
    const native = await buildNativeReading({ spreadId: "comprehensive", question, cardIds: cards });
    const local = buildInterpretationPlan({ spreadId: "comprehensive", question, cardIds: cards });
    const analysis = resolveQuestionAnalysis(question);
    const text = buildCopyForAiContext("comprehensive", question, cards.map((id, position) => ({ id, position })), "both", {
      nativeReading: { answer: native.answer, reading: native.reading },
      analysis,
      plan: local.plan,
      source: "enhanced",
    });
    expect(text).toContain("lenormand.ai-context.v3");
    expect(text).toContain("Displayed reading source: AI-enhanced editorial layer");
    // actual card meaning from the knowledge bank, not a placeholder key
    expect(text).not.toContain("paragraph from the native knowledge bank");
    expect(text).toContain("The Tree grows slowly");
    expect(text).toContain("Geometrical relationships (valid directed pairs only)");
    expect(text).toContain("Valid three-card sequences");
    expect(text).toContain("Spread lines and groups");
    expect(text).toContain("Tesla [brand]");
    expect(text).toContain("Alternatives:");
    expect(text).toContain("Interpretation plan (actual native plan)");
    expect(text).toContain(native.answer);
    expect(text).toContain("Copy for AI action itself sent nothing externally");
    expect(text).not.toContain("The application sent nothing anywhere");
  });

  it("exports exact directed relation classes that differ when order reverses", () => {
    const cardsOrderA = [{ id: 6, position: 0 }, { id: 31, position: 1 }, { id: 33, position: 2 }];
    const cardsOrderB = [{ id: 31, position: 0 }, { id: 6, position: 1 }, { id: 33, position: 2 }];
    const a = buildCopyForAiContext("sentence-3", "Q", cardsOrderA);
    const b = buildCopyForAiContext("sentence-3", "Q", cardsOrderB);
    expect(a).toContain("Clouds → Sun — clarity-after-doubt");
    expect(b).toContain("Sun → Clouds — resolution-blocked");
  });
});
