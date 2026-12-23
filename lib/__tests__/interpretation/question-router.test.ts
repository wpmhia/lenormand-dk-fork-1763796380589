import { describe, expect, it } from "vitest";
import { resolveQuestionAnalysis, routeQuestion, SUBJECT_CARD_RELEVANCE } from "@/lib/interpretation/question-router";

interface GoldenCase {
  question: string;
  subject: string | null;
  intent: string | null;
  understood?: boolean;
}

const GOLDEN: GoldenCase[] = [
  { question: "Will my relationship improve?", subject: "love", intent: "yes-no" },
  { question: "Does he still love me?", subject: "love", intent: "yes-no" },
  { question: "Is my partner cheating on me?", subject: "love", intent: "yes-no" },
  { question: "Will we get back together?", subject: "love", intent: "yes-no" },
  { question: "What does he feel for me?", subject: "love", intent: "emotional" },
  { question: "Should I marry him?", subject: "marriage", intent: "decision" },
  { question: "Is he attracted to me?", subject: "attraction", intent: "yes-no" },
  { question: "Will he contact me again?", subject: "communication", intent: "yes-no" },
  { question: "Why is she not answering my messages?", subject: "communication", intent: "explanation" },
  { question: "Will my ex come back?", subject: "love", intent: "yes-no" },
  { question: "Is my mother going to be okay?", subject: "family", intent: "yes-no" },
  { question: "Will we have children soon?", subject: "family", intent: "yes-no" },
  { question: "Is my friendship with her falling apart?", subject: "friendship", intent: "yes-no" },
  { question: "Will I get the job?", subject: "career", intent: "yes-no" },
  { question: "Should I quit my job?", subject: "career", intent: "decision" },
  { question: "Will my business succeed?", subject: "business", intent: "yes-no" },
  { question: "Will money come to me this year?", subject: "money", intent: "yes-no" },
  { question: "Should I move house?", subject: "housing", intent: "decision" },
  { question: "Will I pass my exams?", subject: "education", intent: "yes-no" },
  { question: "Is this trip safe?", subject: "travel", intent: "yes-no" },
  { question: "What is my life purpose?", subject: "development", intent: "explanation" },
  { question: "Is my illness serious?", subject: "health", intent: "yes-no" },
  { question: "What stands in the way of my promotion?", subject: "career", intent: "obstacles" },
  { question: "When will I meet someone?", subject: "love", intent: "timing" },
  { question: "What should I do about my neighbour?", subject: "friendship", intent: "advice" },
  { question: "How is my career doing right now?", subject: "career", intent: "current" },
  { question: "What does the future hold for my family?", subject: "family", intent: "prediction" },
  { question: "What are his intentions?", subject: "love", intent: "intentions" },
  { question: "Where is this relationship going?", subject: "love", intent: "future" },
  { question: "Is there a chance for reconciliation?", subject: "love", intent: "opportunities" },
];

describe("question router: golden classification", () => {
  it.each(GOLDEN.map((c) => [c.question, c.subject, c.intent] as const))(
    "%s",
    (question, subject, intent) => {
      const analysis = routeQuestion(question);
      expect(analysis.subject, question).toBe(subject);
      expect(analysis.intent, question).toBe(intent);
      expect(analysis.understood, question).toBe(true);
    },
  );

  it("recognises multiple subjects in order of appearance", () => {
    const analysis = routeQuestion("Should I take the new job or focus on my family?");
    expect(analysis.subjects[0]).toBe("career");
    expect(analysis.subjects).toContain("career");
    expect(analysis.subjects).toContain("family");
    expect(analysis.intent).toBe("decision");
  });

  it("flags negation without inverting the subject", () => {
    const analysis = routeQuestion("Does he not love me anymore?");
    expect(analysis.subject).toBe("love");
    expect(analysis.negation).toBe(true);
  });

  it("flags conditional questions", () => {
    const analysis = routeQuestion("Should I take the job if they offer it?");
    expect(analysis.conditional).toBe(true);
    expect(analysis.intent).toBe("decision");
  });

  it("marks a deception suspicion as an assumption, never as the reading's task", () => {
    const analysis = routeQuestion("Is my partner cheating on me?");
    expect(analysis.assumption).toBe("deception-suspected");
    expect(analysis.subject).toBe("love");
  });

  it("marks a feared loss and a hoped reconciliation as assumptions", () => {
    expect(routeQuestion("Is my relationship falling apart?").assumption).toBe("loss-feared");
    expect(routeQuestion("Will he come back to me?").assumption).toBe("reconciliation-hoped");
  });

  it("flags ambiguous references when no subject noun is present", () => {
    const analysis = routeQuestion("Will it work out?");
    expect(analysis.ambiguous).toBe(true);
    expect(analysis.understood).toBe(true);
  });

  it("refuses to classify a question with no subject or intent evidence", () => {
    const analysis = routeQuestion("How is the weather on Mars?");
    expect(analysis.understood).toBe(false);
    expect(analysis.subject).toBeNull();
    expect(analysis.intent).toBeNull();
  });

  it("routes the same question identically on repeat calls", () => {
    const question = "Should I text my ex back or wait for him to reach out?";
    const a = routeQuestion(question);
    const b = routeQuestion(question);
    expect(b).toEqual(a);
  });

  it("gives every subject at least one relevant card", () => {
    for (const [subject, cards] of Object.entries(SUBJECT_CARD_RELEVANCE)) {
      if (subject === "general") continue;
      expect(cards.length, subject).toBeGreaterThan(0);
      for (const card of cards) expect(card).toBeGreaterThanOrEqual(1);
    }
  });
  it("maps a validated contract directly without local semantic repair", () => {
    const analysis = resolveQuestionAnalysis(
      "Why does my partner not reply tomorrow after the meeting in Paris?",
      {
        understanding: {
          normalizedQuestion: "Why does my partner not reply tomorrow after the meeting?",
          semanticTarget: "event",
          propositionText: "my partner does not reply",
          propositionKind: "event",
          subject: "career",
          subjects: ["career"],
          intent: "explanation",
          intents: ["explanation"],
          requestedAnswerType: "explanation",
          temporalOrientation: "present",
          temporalContext: "the meeting",
          timeframe: null,
          negation: false,
          negationScope: "none",
          conditional: false,
          modality: "factual",
          isProposition: false,
          propositionDesirability: "neutral",
          propositionConcepts: [],
          actionPhrase: null,
          actionStance: "none",
          entities: [{ text: "Paris", type: "organization" }],
          semanticRoles: null,
          alternatives: [],
          unresolvedAmbiguities: [],
          missingInformation: [],
          uncertain: false,
        },
      },
    );
    expect(analysis.subject).toBe("career");
    expect(analysis.intent).toBe("explanation");
    expect(analysis.semanticTarget).toBe("event");
    expect(analysis.negation).toBe(false);
    expect(analysis.timeframe).toBeNull();
    expect(analysis.temporalContext).toBe("the meeting");
    expect(analysis.propositionDesirability).toBe("neutral");
    expect(analysis.entities).toEqual([{ text: "Paris", type: "organization" }]);
    expect(analysis.ambiguous).toBe(false);
    expect(analysis.understandingSource).toBe("understanding-service");
  });

  it("preserves the provider's explicit ambiguity and does not clear it locally", () => {
    const analysis = resolveQuestionAnalysis("What does she think of me?", {
      understanding: {
        normalizedQuestion: "What does she think of me?",
        semanticTarget: "person",
        subject: "love",
        subjects: ["love"],
        intent: "emotional",
        intents: ["emotional"],
        entities: [{ text: "Nova", type: "person" }],
        unresolvedAmbiguities: ["the referent of she is unclear"],
        missingInformation: [],
        uncertain: true,
      },
    });
    expect(analysis.ambiguous).toBe(true);
    expect(analysis.unresolvedAmbiguities).toEqual(["the referent of she is unclear"]);
    expect(analysis.uncertain).toBe(true);
  });

});
