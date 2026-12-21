import { describe, expect, it } from "vitest";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { analyzeQuestionParts } from "@/lib/interpretation/question-parts";
import { resolveQuestionAnalysis } from "@/lib/interpretation/question-router";
import type { QuestionUnderstanding } from "@/lib/interpretation/question-understanding";

const ORIGINAL =
  "Gaat Mahican nu helemaal voor ons en de kinderen? Is het getwijfel, en de afzondering afgelopen?";
const NORMALIZED =
  "Is Mahican now fully committed to us and the children? Is the doubt and the withdrawal over?";
const CARDS = [22, 2, 33, 3, 17, 12, 15, 13, 25];

const UNDERSTANDING: QuestionUnderstanding = {
  source: "ai",
  originalQuestion: ORIGINAL,
  normalizedQuestion: NORMALIZED,
  language: "nl",
  isEnglish: false,
  subject: "family",
  subjects: ["family", "love", "communication"],
  intent: "yes-no",
  intents: ["yes-no", "relationship-dynamics"],
  requestedAnswerType: "yes-no",
  temporalOrientation: "present",
  temporalContext: null,
  timeframe: null,
  referencedEvents: [],
  implicitSubjects: [],
  embeddedAssumptions: [],
  unresolvedAmbiguities: [],
  missingInformation: [],
  semanticConfidence: 0.9,
  uncertain: false,
  negation: false,
  conditional: false,
  stakes: null,
  alternatives: [],
  entities: [{ text: "Mahican", type: "person" }],
  assumption: null,
  cached: false,
  fallback: false,
};

describe("native answer alignment: present family commitment question", () => {
  it("routes the two Is-clauses as yes/no asks, not as an action/explanation compound", () => {
    const parts = analyzeQuestionParts(NORMALIZED);
    expect(parts).toHaveLength(2);
    expect(parts.every((part) => part.yesNo)).toBe(true);
    expect(parts.some((part) => part.explanationRequested)).toBe(false);
    expect(parts.some((part) => part.otherPersonDevelopment)).toBe(false);
    expect(parts.some((part) => part.action)).toBe(false);

    const analysis = resolveQuestionAnalysis(ORIGINAL, { understanding: UNDERSTANDING });
    expect(analysis.subject).toBe("family");
    expect(analysis.subjects).toEqual(["family", "love", "communication"]);
    expect(analysis.intent).toBe("yes-no");
    expect(analysis.temporalOrientation).toBe("present");
    expect(analysis.assumption).toBeNull();
    expect(analysis.referencedEvents).toEqual([]);
    expect(analysis.uncertain).toBe(false);
  });

  it("answers commitment and doubt/withdrawal directly with question-relevant cards and no irrelevant past-event/wrongdoing prose", async () => {
    const reading = await buildNativeReading({
      spreadId: "comprehensive",
      question: ORIGINAL,
      cardIds: CARDS,
      understanding: UNDERSTANDING,
    });
    const answer = reading.answer;

    expect(answer).toMatch(/qualified|mixed|partial/i);
    expect(answer).toMatch(/Mahican now fully committed to us and the children/i);
    expect(answer).toMatch(/doubt and the withdrawal over/i);
    expect(answer).toMatch(/Ring|Bear|Child/);
    expect(answer).toMatch(/weigh toward yes|weighs toward yes/i);
    expect(answer).toMatch(/Birds|Ship/);
    expect(answer).toMatch(/still active|not show the matter fully settled|partial/i);
    expect(answer).not.toMatch(/cannot establish what happened|guarantee an explanation|prove wrongdoing|wrongdoing|retrospective|past event/i);
    expect(answer).not.toMatch(/Gaat|getwijfel|afzondering|autorit/i);
    expect(answer.split(/(?<=[.!?])\s+/).filter(Boolean).length).toBeLessThanOrEqual(6);

    const text = `${answer}\n${reading.reading}`;
    expect(text).toContain("Birds");
    expect(text).toContain("Ring");
    expect(text).toContain("Child");
    expect(text).not.toMatch(/cannot establish what happened|prove wrongdoing/i);
    expect(reading.plan.analysis.temporalOrientation).toBe("present");
    expect(reading.plan.analysis.assumption).toBeNull();
  });

  it("is deterministic and card-grounded rather than a fixture-specific template", async () => {
    const first = await buildNativeReading({
      spreadId: "comprehensive",
      question: ORIGINAL,
      cardIds: CARDS,
      understanding: UNDERSTANDING,
    });
    const second = await buildNativeReading({
      spreadId: "comprehensive",
      question: ORIGINAL,
      cardIds: CARDS,
      understanding: UNDERSTANDING,
    });
    expect(second.answer).toBe(first.answer);
    expect(second.reading).toBe(first.reading);

    const differentCards = [6, 8, 36, 21, 3, 12, 23, 14, 10];
    const other = await buildNativeReading({
      spreadId: "comprehensive",
      question: ORIGINAL,
      cardIds: differentCards,
      understanding: UNDERSTANDING,
    });
    expect(other.answer).not.toBe(first.answer);
    expect(other.answer).not.toMatch(/Ring \(|Bear \(|Child \(/);
    expect(other.answer).not.toMatch(/cannot establish what happened|prove wrongdoing/i);
  });
});

describe("epistemic qualification selection", () => {
  it("distinguishes referenced past context from a retrospective question through the understanding contract", () => {
    const present = resolveQuestionAnalysis("How moet ik me vandaag gedragen na de autorit?", {
      understanding: {
        ...UNDERSTANDING,
        normalizedQuestion: "How should I react today after the car ride?",
        subject: "communication",
        subjects: ["communication"],
        intent: "behavioral-guidance",
        intents: ["behavioral-guidance"],
        requestedAnswerType: "guidance",
        temporalOrientation: "mixed",
        temporalContext: "the car ride",
        referencedEvents: ["the car ride"],
        entities: [],
      },
    });
    expect(present.temporalOrientation).toBe("mixed");
    expect(present.referencedEvents).toEqual(["the car ride"]);

    const future = resolveQuestionAnalysis("Will my relationship improve after the car ride?", {
      understanding: {
        ...UNDERSTANDING,
        normalizedQuestion: "Will my relationship improve after the car ride?",
        subject: "love",
        subjects: ["love"],
        intent: "yes-no",
        intents: ["yes-no", "future"],
        requestedAnswerType: "yes-no",
        temporalOrientation: "future",
        temporalContext: "the car ride",
        referencedEvents: ["the car ride"],
        entities: [],
      },
    });
    expect(future.temporalOrientation).toBe("future");

    const past = resolveQuestionAnalysis("What happened after the car ride?", {
      understanding: {
        ...UNDERSTANDING,
        normalizedQuestion: "What happened after the car ride?",
        subject: null,
        subjects: [],
        intent: "event-interpretation",
        intents: ["event-interpretation", "retrospective"],
        requestedAnswerType: "interpretation",
        temporalOrientation: "past",
        temporalContext: "the car ride",
        referencedEvents: ["the car ride"],
        entities: [],
      },
    });
    expect(past.temporalOrientation).toBe("past");
    expect(past.intent).toBe("event-interpretation");
  });
});
