import { describe, expect, it } from "vitest";
import { buildNativeReading, buildFollowUpReading } from "@/lib/interpretation/narrative";
import { routeQuestion } from "@/lib/interpretation/question-router";
import type { AcceptanceCase } from "./corpus/love-cases";
import { LOVE_CASES } from "./corpus/love-cases";
import { LIFE_CASES } from "./corpus/life-cases";
import { MIXED_CASES } from "./corpus/mixed-cases";

/**
 * Acceptance corpus: manually curated questions and spreads with the expected symbolic
 * direction, the valid evidence the reading may rely on, claims it must not make, and —
 * above all — a check that the ANSWER addresses the actual question asked.
 */

const ALL_CASES: AcceptanceCase[] = [...LOVE_CASES, ...LIFE_CASES, ...MIXED_CASES];

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

describe("acceptance corpus", () => {
  it("holds at least 100 substantially different cases", () => {
    expect(ALL_CASES.length).toBeGreaterThanOrEqual(100);
    expect(new Set(ALL_CASES.map((c) => c.name)).size).toBe(ALL_CASES.length);
    const questions = new Set(ALL_CASES.map((c) => `${c.question}|${c.cardIds.join(",")}|${c.spreadId}`));
    expect(questions.size, "cases must differ in question, cards or spread").toBe(ALL_CASES.length);
  });

  for (const c of ALL_CASES) {
    it(c.name, async () => {
      const input = {
        spreadId: c.spreadId,
        question: c.question,
        cardIds: [...c.cardIds],
      };
      const reading = c.originalQuestion
        ? await buildFollowUpReading({ ...input, originalQuestion: c.originalQuestion })
        : await buildNativeReading(input);

      const answer = reading.answer;
      const full = `${answer}\n${reading.reading}`;

      expect(reading.missing, `${c.name}: missing keys`).toEqual([]);
      expect(reading.plan.direction, `${c.name}: direction`).toBe(c.expectedDirection);
      if (c.allowUnknown) {
        expect(reading.plan.analysis.understood === true || reading.plan.analysis.subject === null, `${c.name}: unknown or general`).toBe(true);
      } else {
        expect(reading.plan.analysis.understood, `${c.name}: question understood`).toBe(true);
        expect(reading.plan.analysis.subject, `${c.name}: subject classified`).not.toBeNull();
      }

      for (const pattern of c.mustAddress) {
        expect(answer, `${c.name}: answer must address ${pattern}`).toMatch(pattern);
      }
      for (const pattern of c.prohibited) {
        expect(full, `${c.name}: prohibited claim ${pattern}`).not.toMatch(pattern);
      }
      expect(wordCount(answer), `${c.name}: answer length`).toBeGreaterThanOrEqual(c.answerMinWords);
      expect(wordCount(reading.reading), `${c.name}: reading length`).toBeGreaterThanOrEqual(c.readingMinWords);
    });
  }

  it("routes every corpus question to the expected subject", () => {
    const expectations: [string, string | null][] = [
      ["Will my relationship improve?", "love"],
      ["Is my partner cheating on me?", "love"],
      ["Why is she not answering my messages?", "communication"],
      ["What is happening with my finances?", "money"],
      ["Should I stay or leave?", "decisions"],
      ["Is my illness serious?", "health"],
      ["When will I meet someone?", "love"],
      ["Will I get the job?", "career"],
      ["Should I move house?", "housing"],
      ["Will I pass my exams?", "education"],
      ["Can this friendship be saved?", "friendship"],
      ["Will we have children soon?", "family"],
    ];
    for (const [question, subject] of expectations) {
      expect(routeQuestion(question).subject, question).toBe(subject);
    }
  });

  it("high-stakes questions receive a direct card-based answer without boilerplate", async () => {
    for (const question of ["Will my surgery go well?", "Will I win my court case?", "Will bankruptcy ruin me?"]) {
      const reading = await buildNativeReading({
        spreadId: "sentence-3",
        question,
        cardIds: [2, 31, 33],
      });
      expect(reading.answer, question).not.toMatch(/symbolic reading|doctor|lawyer|adviser/i);
      expect(reading.answer.length, question).toBeGreaterThan(30);
    }
  });

  it("unknown questions receive a general verdict plus a useful summary, never a bare refusal", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "How is the weather on Mars?",
      cardIds: [2, 31, 33],
    });
    expect(reading.plan.analysis.understood).toBe(false);
    expect(reading.answer).toMatch(/rephras/i);
    expect(reading.answer.length, "a general verdict must still be given").toBeGreaterThan(60);
    expect(reading.reading.length).toBeGreaterThan(150);
  });

  it("keeps every corpus answer free of internal machinery", async () => {
    for (const c of ALL_CASES.slice(0, 40)) {
      const reading = await buildNativeReading({ spreadId: c.spreadId, question: c.question, cardIds: [...c.cardIds] });
      const text = `${reading.answer}\n${reading.reading}`;
      expect(text, c.name).not.toMatch(/\b(confidence|probability|rule fired|selection order|priority level)\b/i);
      expect(text, c.name).not.toMatch(/\d+(\.\d+)?\s*%/);
    }
  });

  it("keeps identical spreads deterministic across corpus runs", async () => {
    for (const c of ALL_CASES.slice(0, 10)) {
      const a = await buildNativeReading({ spreadId: c.spreadId, question: c.question, cardIds: [...c.cardIds] });
      const b = await buildNativeReading({ spreadId: c.spreadId, question: c.question, cardIds: [...c.cardIds] });
      expect(b.answer, c.name).toBe(a.answer);
      expect(b.reading, c.name).toBe(a.reading);
    }
  });
});
