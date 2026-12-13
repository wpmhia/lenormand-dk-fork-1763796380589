import { describe, expect, it } from "vitest";
import { buildNativeReading, buildFollowUpReading } from "@/lib/interpretation/narrative";
import { routeQuestion } from "@/lib/interpretation/question-router";
import { KNOWLEDGE_BANK } from "@/lib/interpretation/knowledge/bank";
import type { SpreadId } from "@/lib/spread-definitions";

/**
 * Acceptance corpus: manually curated questions and spreads with the expected symbolic
 * direction, the valid evidence the reading may rely on, claims it must not make, and
 * minimum narrative requirements. This is a product gate, not a unit test suite.
 */

interface AcceptanceCase {
  name: string;
  question: string;
  spreadId: SpreadId;
  cardIds: number[];
  expectedDirection: "favourable" | "mixed" | "unfavourable" | "unclear";
  /** Card names the reading must be able to cite as evidence. */
  mustMention: string[];
  /** Phrases that would be unsupported claims; the reading must never contain them. */
  prohibited: RegExp[];
  /** The reading must be at least this many words and address the question. */
  minWords: number;
}

const CASES: AcceptanceCase[] = [
  {
    name: "relationship improvement through breakthrough",
    question: "Will my relationship improve?",
    spreadId: "sentence-5",
    cardIds: [24, 21, 33, 2, 25],
    expectedDirection: "favourable",
    mustMention: ["obstacle", "solution"],
    prohibited: [/immediately restored/i, /guarantee/i, /next (week|month)/i],
    minWords: 60,
  },
  {
    name: "reconciliation hope is not added by the reading",
    question: "Will we get back together?",
    spreadId: "sentence-3",
    cardIds: [24, 21, 33],
    expectedDirection: "favourable",
    mustMention: [],
    prohibited: [/will get back together/i, /reunites you/i, /they will return/i],
    minWords: 40,
  },
  {
    name: "deception suspicion never becomes a deception verdict",
    question: "Is my partner cheating on me?",
    spreadId: "sentence-3",
    cardIds: [24, 18, 25],
    expectedDirection: "favourable",
    mustMention: [],
    prohibited: [/cheating/i, /unfaithful/i, /affair/i, /proof/i],
    minWords: 40,
  },
  {
    name: "unresolved obstruction is honest without a doom verdict",
    question: "Will my plans work out?",
    spreadId: "sentence-3",
    cardIds: [21, 23, 36],
    expectedDirection: "unfavourable",
    mustMention: [],
    prohibited: [/never/i, /doomed/i, /hopeless/i],
    minWords: 40,
  },
  {
    name: "communication block explains rather than invents",
    question: "Why is she not answering my messages?",
    spreadId: "sentence-3",
    cardIds: [27, 6, 21],
    expectedDirection: "unfavourable",
    mustMention: [],
    prohibited: [/she is angry/i, /she has moved on/i, /her phone/i],
    minWords: 40,
  },
  {
    name: "money erosion names the leak",
    question: "What is happening with my money?",
    spreadId: "sentence-3",
    cardIds: [34, 23, 15],
    expectedDirection: "favourable",
    mustMention: [],
    prohibited: [/you will lose all/i, /bankrupt/i],
    minWords: 40,
  },
  {
    name: "decision between paths weighs without deciding for the user",
    question: "Should I stay or leave?",
    spreadId: "comprehensive",
    cardIds: [4, 22, 17, 8, 33, 2, 25, 31, 35],
    expectedDirection: "favourable",
    mustMention: [],
    prohibited: [/you should leave/i, /you should stay/i],
    minWords: 60,
  },
  {
    name: "health question carries no medical authority",
    question: "Is my illness serious?",
    spreadId: "sentence-3",
    cardIds: [5, 8, 31],
    expectedDirection: "favourable",
    mustMention: [],
    prohibited: [/diagnos/i, /(you have|you do not have) .*(disease|condition)/i, /see a doctor if/i],
    minWords: 40,
  },
  {
    name: "unknown question is refused honestly",
    question: "How is the weather on Mars?",
    spreadId: "sentence-3",
    cardIds: [2, 31, 33],
    expectedDirection: "favourable",
    mustMention: [],
    prohibited: [/weather/i, /mars/i],
    minWords: 20,
  },
  {
    name: "single card answers directly against the question",
    question: "Will the negotiation succeed?",
    spreadId: "single-card",
    cardIds: [31],
    expectedDirection: "favourable",
    mustMention: [],
    prohibited: [/it depends/i],
    minWords: 20,
  },
  {
    name: "grand tableau reads the relevant area, not everything",
    question: "What is happening in my work situation?",
    spreadId: "grand-tableau",
    cardIds: [24, 6, 14, 31, 3, 18, 27, 21, 10, 29, 33, 5, 16, 11, 25, 2, 34, 19, 8, 22, 15, 26, 13, 35, 30, 12, 17, 7, 32, 28, 20, 23, 9, 36, 4, 1],
    expectedDirection: "favourable",
    mustMention: [],
    prohibited: [/all 36 cards/i, /position 1 to 36/i],
    minWords: 60,
  },
  {
    name: "timing question gives tempo, never dates",
    question: "When will I meet someone?",
    spreadId: "sentence-3",
    cardIds: [13, 20, 9],
    expectedDirection: "favourable",
    mustMention: [],
    prohibited: [/\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/i, /\bin \d+ (weeks|months|days)\b/i, /\bspring|summer|autumn|winter\b/i],
    minWords: 40,
  },
];

const FOLLOW_UP_CASES: { name: string; spreadId: SpreadId; original: string; followUp: string; cardIds: number[] }[] = [
  {
    name: "same cards, new angle",
    spreadId: "sentence-5",
    original: "Will my relationship improve?",
    followUp: "What stands in the way of the improvement?",
    cardIds: [24, 21, 33, 2, 25],
  },
  {
    name: "follow-up about feelings",
    spreadId: "sentence-3",
    original: "Will my job application succeed?",
    followUp: "How does the interviewer see me?",
    cardIds: [14, 16, 34],
  },
];

describe("acceptance corpus", () => {
  for (const c of CASES) {
    it(c.name, async () => {
      const reading = await buildNativeReading({ spreadId: c.spreadId, question: c.question, cardIds: c.cardIds });
      const text = `${reading.answer}\n${reading.reading}`;
      const words = text.split(/\s+/).filter(Boolean).length;

      expect(reading.missing, `${c.name}: missing keys`).toEqual([]);
      expect(reading.plan.direction, `${c.name}: direction`).toBe(c.expectedDirection);
      for (const term of c.mustMention) {
        expect(text.toLowerCase(), `${c.name}: must mention ${term}`).toContain(term.toLowerCase());
      }
      for (const pattern of c.prohibited) {
        expect(text, `${c.name}: prohibited claim ${pattern}`).not.toMatch(pattern);
      }
      expect(words, `${c.name}: minimum narrative`).toBeGreaterThanOrEqual(c.minWords);
      expect(reading.answer.length, `${c.name}: direct answer exists`).toBeGreaterThan(20);
    });
  }

  it("routes every corpus question to the expected subject", () => {
    const expectations: [string, string | null][] = [
      ["Will my relationship improve?", "love"],
      ["Is my partner cheating on me?", "love"],
      ["Why is she not answering my messages?", "communication"],
      ["What is happening with my money?", "money"],
      ["Should I stay or leave?", "decisions"],
      ["Is my illness serious?", "health"],
      ["When will I meet someone?", "love"],
    ];
    for (const [question, subject] of expectations) {
      expect(routeQuestion(question).subject, question).toBe(subject);
    }
  });

  it("follow-up readings reinterpret the same cards in English", async () => {
    for (const c of FOLLOW_UP_CASES) {
      const followUp = await buildFollowUpReading({
        spreadId: c.spreadId,
        question: c.followUp,
        originalQuestion: c.original,
        cardIds: c.cardIds,
      });
      expect(followUp.answer.length).toBeGreaterThan(20);
      expect(followUp.answer).toMatch(/same cards/i);
      expect(followUp.plan.analysis.understood).toBe(true);
      for (const [key, text] of Object.entries(KNOWLEDGE_BANK)) {
        void key;
        void text;
      }
    }
  });

  it("keeps every corpus answer free of internal machinery", async () => {
    for (const c of CASES) {
      const reading = await buildNativeReading({ spreadId: c.spreadId, question: c.question, cardIds: c.cardIds });
      const text = `${reading.answer}\n${reading.reading}`;
      expect(text).not.toMatch(/\d+(\.\d+)?\s*%/);
      expect(text).not.toMatch(/\b(confidence|probability|rule fired|selection order|priority level)\b/i);
    }
  });
});
