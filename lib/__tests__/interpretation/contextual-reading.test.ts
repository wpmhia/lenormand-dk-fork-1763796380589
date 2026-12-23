import { describe, expect, it } from "vitest";
import { buildNativeReading, buildFollowUpReading } from "@/lib/interpretation/narrative";
import { interpretPairContext } from "@/lib/interpretation/contextual";
import { CARD_CONTEXT, contextualMeaning, meaningDomain } from "@/lib/interpretation/knowledge/context";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { resolveQuestionAnalysis } from "@/lib/interpretation/question-router";
import type { QuestionSubject } from "@/lib/interpretation/schema";

const BANNED_NARRATIVE = [
  /the matter/i,
  /the forces at work/i,
  /more support than resistance/i,
  /the friendly side/i,
  /the weight of the story/i,
  /within these three positions/i,
];

const DOMAINS: QuestionSubject[] = [
  "love", "marriage", "attraction", "communication", "family", "friendship", "career",
  "business", "money", "housing", "education", "travel", "development", "health", "decisions",
];

async function reading(question: string, cardIds: number[], spreadId: "sentence-3" | "sentence-5" | "single-card" | "comprehensive" | "grand-tableau" = "sentence-3") {
  return buildNativeReading({ spreadId, question, cardIds });
}

describe("contextual card and combination semantics", () => {
  it("gives every card a structured meaning in every life domain", () => {
    for (let id = 1; id <= 36; id += 1) {
      expect(CARD_CONTEXT[id], `card ${id}`).toBeDefined();
      for (const subject of ["general", ...DOMAINS] as (QuestionSubject | "general")[]) {
        const meaning = contextualMeaning(id, subject === "general" ? "general" : meaningDomain(subject));
        expect(meaning.noun.length, `${id}/${subject} noun`).toBeGreaterThan(4);
        expect(meaning.clause.length, `${id}/${subject} clause`).toBeGreaterThan(12);
      }
    }
  });

  it("produces contextual combinations for all 630 pairs across domains without fixed domain leakage", () => {
    const domains = ["relationships", "communication", "career", "business", "money", "housing", "family", "wellbeing"] as const;
    for (let a = 1; a <= 36; a += 1) {
      for (let b = a + 1; b <= 36; b += 1) {
        for (const domain of domains) {
          const result = interpretPairContext(a, b, "modification", domain);
          expect(result.text.length, `${a}+${b} ${domain}`).toBeGreaterThan(50);
          expect(result.proposition).toContain(domain);
          for (const pattern of BANNED_NARRATIVE) expect(result.text).not.toMatch(pattern);
        }
      }
    }
    const love = interpretPairContext(14, 19, "continuation", "relationships");
    const career = interpretPairContext(14, 19, "continuation", "career");
    expect(love.text).not.toMatch(/work|employment|job|career|hierarchy|institution/i);
    expect(career.text).toMatch(/work|employment|employer|hierarchy|institution/i);
    expect(love.text).not.toBe(career.text);
  });
});

describe("controlled readings: the question and the cards both change the result", () => {
  it("reads the same Fox + Tower cards differently in love and career", async () => {
    const love = await reading("Will my relationship improve?", [14, 19, 16, 35, 31], "sentence-5");
    const career = await reading("Will my career improve?", [14, 19, 16, 35, 31], "sentence-5");
    expect(love.reading).not.toMatch(/employment|workplace|professional|institution|hierarchy|career/i);
    expect(love.answer).toMatch(/relationship/i);
    expect(career.reading).toMatch(/work|employment|career|professional|institution|hierarchy/i);
    expect(career.answer).toMatch(/work matter/i);
    expect(love.reading).not.toBe(career.reading);
    expect(love.answer).not.toBe(career.answer);
  });

  it("reads the same question differently when the cards change", async () => {
    const bright = await reading("Will my relationship improve?", [2, 31, 33]);
    const heavy = await reading("Will my relationship improve?", [21, 23, 36]);
    expect(bright.plan.direction).toBe("favourable");
    expect(heavy.plan.direction).toBe("unfavourable");
    expect(bright.reading).not.toBe(heavy.reading);
    expect(bright.answer).not.toBe(heavy.answer);
    expect(bright.answer).toMatch(/yes/i);
    expect(heavy.answer).toMatch(/no|difficulty/i);
  });

  it("reads reversed card sequences differently", async () => {
    const forward = await reading("Will my relationship improve?", [24, 21, 33]);
    const reversed = await reading("Will my relationship improve?", [33, 21, 24]);
    expect(forward.plan.direction).toBe("favourable");
    expect(reversed.plan.direction).toBe("mixed");
    expect(forward.reading).not.toBe(reversed.reading);
  });

  it("makes the central card change the reading", async () => {
    const mountainCentre = await reading("Will my relationship improve?", [24, 21, 33]);
    const birdsCentre = await reading("Will my relationship improve?", [24, 12, 33]);
    expect(mountainCentre.reading).toMatch(/Mountain[^.]*(distance|wall|delay)/i);
    expect(birdsCentre.reading).toMatch(/Birds[^.]*(conversation|talk|nerves)/i);
    expect(mountainCentre.reading).not.toBe(birdsCentre.reading);
  });

  it("handles positive and negative formulations without turning polarity into fact", async () => {
    const positive = await reading("Will my relationship improve?", [24, 21, 33]);
    const negative = await reading("Is my relationship falling apart?", [24, 21, 33]);
    expect(positive.plan.analysis.assumption).not.toBe("loss-feared");
    expect(negative.plan.analysis.assumption).toBe("loss-feared");
    expect(negative.answer).toMatch(/loss|ending|fear/i);
    expect(negative.answer).not.toMatch(/you will lose|it is over/i);
  });

  it("keeps ambiguous references and unseen names honest", async () => {
    const ambiguous = await reading("Will it work out?", [2, 31, 33]);
    expect([null, "general"]).toContain(ambiguous.plan.analysis.subject);
    expect(ambiguous.answer).toMatch(/the situation/i);

    const named = await reading("How does Casey feel about me?", [24, 18, 25]);
    expect(named.plan.analysis.intent).toMatch(/emotional|yes-no/);
    expect(named.answer).toMatch(/relationship|connection|feelings/i);
    expect(named.answer).toMatch(/stance|feeling|connection/i);
    expect(named.answer).not.toMatch(/private thoughts|rather than confirming/i);
    expect(named.reading).toMatch(/Casey/);
  });

  it("keeps a follow-up on the same cards and inherits context", async () => {
    const original = await reading("Will my relationship improve?", [24, 21, 33, 2, 25], "sentence-5");
    const followUp = await buildFollowUpReading({
      spreadId: "sentence-5",
      question: "What stands in the way?",
      originalQuestion: "Will my relationship improve?",
      cardIds: [24, 21, 33, 2, 25],
    });
    expect(followUp.plan.analysis.subject).toBe("love");
    expect(followUp.facts.cards.map((card) => card.cardId)).toEqual(original.facts.cards.map((card) => card.cardId));
    expect(followUp.answer).toMatch(/same cards/i);
    expect(followUp.answer).not.toBe(original.answer);
    expect(followUp.reading).toMatch(/Mountain|obstacle|delay/i);
  });
});

describe("authoritative analysis and manual correction", () => {
  it("uses one consistent analysis when a manual focus resolves an unknown question", async () => {
    const result = await buildNativeReading({
      spreadId: "sentence-3",
      question: "How is the weather on Mars?",
      cardIds: [2, 31, 33],
      focus: { subject: "money", intent: "yes-no" },
    });
    expect(result.plan.analysis.subject).toBe("money");
    expect(result.plan.analysis.intent).toBe("yes-no");
    expect(result.plan.analysis.understood).toBe(true);
    expect(result.plan.unresolved.join(" ")).not.toMatch(/does not name a subject/i);
    expect(result.answer).toMatch(/the money matter/i);
  });

  it("changes only the corrected dimension in a partial manual focus", () => {
    const base = resolveQuestionAnalysis("What should I do about my neighbour?");
    expect(base.intent).toBe("advice");
    const corrected = resolveQuestionAnalysis("What should I do about my neighbour?", {
      focus: { subject: "housing" },
    });
    expect(corrected.subject).toBe("housing");
    expect(corrected.intent).toBe("advice");
  });
});

describe("narrative quality and spread synthesis", () => {
  it("avoids banned generic phrases and internal machinery across spread types", async () => {
    const cases: Parameters<typeof buildNativeReading>[0][] = [
      { spreadId: "single-card", question: "Does he still love me?", cardIds: [16] },
      { spreadId: "daily-card", question: "What does today hold for me?", cardIds: [9] },
      { spreadId: "sentence-3", question: "Will my relationship improve?", cardIds: [24, 21, 33] },
      { spreadId: "sentence-5", question: "Will my relationship improve?", cardIds: [31, 25, 29, 7, 2] },
      { spreadId: "comprehensive", question: "Will my relationship improve?", cardIds: [6, 29, 16, 2, 5, 28, 27, 34, 11] },
      { spreadId: "grand-tableau", question: "What is the outlook for my finances?", cardIds: Array.from({ length: 36 }, (_, index) => index + 1) },
    ];
    for (const input of cases) {
      const result = await buildNativeReading(input);
      const text = `${result.answer}\n${result.reading}`;
      for (const pattern of BANNED_NARRATIVE) expect(text, input.spreadId).not.toMatch(pattern);
      expect(text).not.toMatch(/\b(confidence|probability|rule fired|selection order|priority level)\b/i);
      expect(text).not.toMatch(/\d+(\.\d+)?\s*%/);
      expect(result.answer.length).toBeGreaterThan(40);
      expect(result.reading.length).toBeGreaterThan(120);
      for (const profile of Object.values(CARD_PROFILES)) {
        if (new RegExp(`\\b${profile.name}\\b`).test(text)) {
          expect(input.cardIds, `${profile.name} must be drawn`).toContain(profile.id);
        }
      }
    }
  });

  it("synthesizes the whole line rather than concatenating isolated pair paragraphs", async () => {
    const result = await reading("Will my relationship improve?", [31, 25, 29, 7, 2], "sentence-5");
    const paragraphStarts = result.reading.split(/\n\n/).filter(Boolean);
    expect(paragraphStarts.length).toBeGreaterThanOrEqual(4);
    expect(result.reading).not.toMatch(/\b[A-Z][a-z]+ \+ [A-Z][a-z]+\./);
    expect(result.reading).toMatch(/Taken as a whole/i);
    expect(result.reading).toMatch(/completes the line/i);
    expect(result.sections.find((section) => section.id === "overview")?.paragraphs.join(" ")).toMatch(/five-card line/i);
  });

  it("produces distinct readings across a small corpus instead of repeated templates", async () => {
    const questions: [string, number[], "sentence-3" | "sentence-5"][] = [
      ["Will my relationship improve?", [24, 21, 33], "sentence-3"],
      ["Will I get the job?", [2, 31, 33], "sentence-3"],
      ["Will we sell our house soon?", [4, 17, 25], "sentence-3"],
      ["Should I send him a message?", [27, 6, 21], "sentence-3"],
      ["Is my business in trouble?", [34, 23, 2, 15, 27], "sentence-5"],
      ["Will we have children soon?", [13, 9, 31], "sentence-3"],
    ];
    const results = await Promise.all(questions.map(([question, cardIds, spreadId]) => reading(question, cardIds, spreadId)));
    const unique = new Set(results.map((result) => result.reading));
    expect(unique.size).toBe(results.length);
    const answers = new Set(results.map((result) => result.answer));
    expect(answers.size).toBe(results.length);
    const openers = new Set(results.map((result) => result.reading.slice(0, 24)));
    expect(openers.size).toBeGreaterThanOrEqual(3);
  });
});
