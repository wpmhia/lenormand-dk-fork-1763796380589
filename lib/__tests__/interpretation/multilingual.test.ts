import { describe, expect, it } from "vitest";
import { routeQuestion } from "@/lib/interpretation/question-router";
import { buildNativeReading } from "@/lib/interpretation/narrative";

/**
 * Question recognition is multilingual; the reading itself is always English. A reader who
 * asks in Dutch or Danish must get a real reading, not a refusal — and the engine output
 * stays English.
 */

const DUTCH: [string, string | null][] = [
  ["Wordt onze relatie beter?", "love"],
  ["Kan ik beter een andere baan nemen?", "career"],
  ["Gaat hij me berichten sturen?", "communication"],
  ["Heb ik genoeg geld?", "money"],
  ["Krijg ik mijn examens gehaald?", "education"],
  ["Verhuizen we naar een ander huis?", "housing"],
  ["Hoe gaat het met mijn gezondheid?", "health"],
  ["Blijven we bij elkaar?", "love"],
  ["Wat zijn de kansen op een nieuwe baan?", "career"],
];

const DANISH: [string, string | null][] = [
  ["Får jeg jobbet?", "career"],
  ["Bliver vi sammen?", "love"],
  ["Hvad sker der med min økonomi?", "money"],
  ["Flytter vi til et nyt hus?", "housing"],
  ["Hvordan går det med mit helbred?", "health"],
  ["Får jeg gode resultater på eksamen?", "education"],
];

describe("multilingual question recognition", () => {
  it.each(DUTCH)("Dutch: %s", (question, subject) => {
    const analysis = routeQuestion(question);
    expect(analysis.subject, question).toBe(subject);
    expect(analysis.understood, question).toBe(true);
  });

  it.each(DANISH)("Danish: %s", (question, subject) => {
    const analysis = routeQuestion(question);
    expect(analysis.subject, question).toBe(subject);
    expect(analysis.understood, question).toBe(true);
  });

  it("a Dutch question still produces a complete English reading", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Wordt onze relatie beter?",
      cardIds: [24, 21, 33],
    });
    expect(reading.plan.analysis.subject).toBe("love");
    expect(reading.reading.length).toBeGreaterThan(150);
    expect(reading.answer.length).toBeGreaterThan(40);
    expect(reading.answer).toMatch(/the relationship/i);
    expect(reading.reading).not.toMatch(/relatie beter\?|Wordt onze/i);
  });

  it("a Danish question still produces a complete English reading", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Får jeg jobbet?",
      cardIds: [14, 16, 34],
    });
    expect(reading.plan.analysis.subject).toBe("career");
    expect(reading.reading.length).toBeGreaterThan(150);
    expect(reading.answer).toMatch(/the work matter/i);
  });
});

describe("manual focus overrides automatic recognition", () => {
  it("an explicit focus is used when the question cannot be classified", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "How is the weather on Mars?",
      cardIds: [2, 31, 33],
      focus: { subject: "money", intent: "yes-no" },
    });
    expect(reading.plan.analysis.subject).toBe("money");
    expect(reading.plan.analysis.intent).toBe("yes-no");
    expect(reading.answer).toMatch(/the money matter/i);
    expect(reading.reading.length).toBeGreaterThan(150);
  });

  it("without a focus the same question still gets a general reading with a useful summary", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "How is the weather on Mars?",
      cardIds: [2, 31, 33],
    });
    expect(reading.plan.analysis.subject).toBeNull();
    expect(reading.answer.length).toBeGreaterThan(60);
    expect(reading.reading.length).toBeGreaterThan(150);
  });
});
