import { describe, expect, it } from "vitest";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import {
  parseQuestionUnderstandingContent,
  type QuestionUnderstandingHint,
} from "@/lib/interpretation/question-understanding";
import type { QuestionIntent } from "@/lib/interpretation/schema";
import { validProviderContract } from "../helpers/provider-contract";

const CARDS = [22, 5, 36, 7, 2];

function hint(
  normalizedQuestion: string,
  semanticTarget: "state" | "person" | "event" | "relationship" | "action" | "situation",
  overrides: Partial<QuestionUnderstandingHint> = {},
): QuestionUnderstandingHint {
  return {
    normalizedQuestion,
    semanticTarget,
    propositionText: null,
    propositionKind: null,
    subject: "love",
    subjects: ["love"],
    intent: "emotional",
    intents: ["emotional", "current"],
    requestedAnswerType: "interpretation",
    temporalOrientation: "present",
    entities: [{ text: "Mahican", type: "person" }],
    uncertain: false,
    ...overrides,
  };
}

describe("semantic target stays distinct from life-domain context", () => {
  it("keeps a general question about someone's emotional state out of a toward-the-querent frame", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "Hoe voelt Mahican zich nou?",
      cardIds: CARDS,
      understanding: hint("How does Mahican feel right now?", "state", {
        semanticRoles: {
          actor: "Mahican",
          recipient: null,
          action: "feel",
          purpose: null,
          temporalContext: null,
          outcome: null,
        },
      }),
    });
    expect(reading.plan.analysis.semanticTarget).toBe("state");
    expect(reading.answer).toMatch(/Mahican/i);
    expect(reading.answer).toMatch(/emotional state/i);
    expect(reading.answer).not.toMatch(/stance toward you|toward you|in the connection/i);
    expect(reading.reading).not.toMatch(/stance toward you|feelings toward you/i);
    expect(reading.reading).toMatch(/Mahican's emotional state/i);
  });

  it("keeps feelings toward a specified person clearly person-directed", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "How does Mahican feel about me?",
      cardIds: CARDS,
      understanding: hint("How does Mahican feel about me?", "person", {
        semanticRoles: {
          actor: "Mahican",
          recipient: "the querent",
          action: "feel",
          purpose: null,
          temporalContext: null,
          outcome: null,
        },
      }),
    });
    expect(reading.plan.analysis.semanticTarget).toBe("person");
    expect(reading.answer).toMatch(/toward you/i);
    expect(reading.answer).toMatch(/not a report of private thoughts/i);
  });

  it("distinguishes feelings about an event from feelings toward a person", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "How does Mahican feel about the car ride?",
      cardIds: CARDS,
      understanding: hint("How does Mahican feel about the car ride?", "event", {
        referencedEvents: ["the car ride"],
        temporalOrientation: "present",
      }),
    });
    expect(reading.plan.analysis.semanticTarget).toBe("event");
    expect(reading.answer).toMatch(/car ride/i);
    expect(reading.answer).not.toMatch(/toward you|stance toward you/i);
  });

  it("distinguishes relationship satisfaction from general emotional state", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "Is Mahican satisfied with the relationship?",
      cardIds: CARDS,
      understanding: hint("Is Mahican satisfied with the relationship?", "relationship"),
    });
    expect(reading.plan.analysis.semanticTarget).toBe("relationship");
    expect(reading.answer).toMatch(/satisfaction/i);
    expect(reading.answer).toMatch(/relationship/i);
    expect(reading.answer).not.toMatch(/toward you|stance toward you/i);
  });

  it("distinguishes intentions and desired actions", async () => {
    const intents: QuestionIntent[] = ["intentions"];
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "What does Mahican intend to do?",
      cardIds: CARDS,
      understanding: hint("What does Mahican intend to do?", "action", {
        intent: "intentions",
        intents,
        requestedAnswerType: "interpretation",
        temporalOrientation: "future",
      }),
    });
    expect(reading.plan.analysis.semanticTarget).toBe("action");
    expect(reading.answer).toMatch(/intention|willingness|open direction/i);
    expect(reading.answer).not.toMatch(/toward you|stance toward you/i);
  });

  it("uses neutral wording instead of falling back to the named person when roles are missing", async () => {
    const noRoles = await buildNativeReading({
      spreadId: "sentence-5",
      question: "How does Mahican feel about me today?",
      cardIds: CARDS,
      understanding: hint("How does Mahican feel about me today?", "person"),
    });
    expect(noRoles.answer).not.toMatch(/Mahican's feelings toward Mahican|stance toward Mahican|toward you/i);
    expect(noRoles.reading).not.toMatch(/Mahican's feelings toward Mahican|toward Mahican/i);
    expect(noRoles.reading).toMatch(/the relationship and the feelings in question/i);

    const recipientMissing = await buildNativeReading({
      spreadId: "sentence-5",
      question: "How does Mahican feel about me today?",
      cardIds: CARDS,
      understanding: hint("How does Mahican feel about me today?", "person", {
        semanticRoles: {
          actor: "Mahican",
          recipient: null,
          action: "feel about",
          purpose: null,
          temporalContext: "today",
          outcome: null,
        },
      }),
    });
    expect(recipientMissing.answer).not.toMatch(/toward you|toward Mahican/i);
    expect(recipientMissing.reading).toMatch(/Mahican's feelings(?! toward)/i);
    expect(recipientMissing.reading).not.toMatch(/toward Mahican/i);
  });

  it("uses a different named actor and recipient instead of the first named person", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "How does Mahican feel about Alex today?",
      cardIds: CARDS,
      understanding: hint("How does Mahican feel about Alex today?", "person", {
        entities: [
          { text: "Mahican", type: "person" },
          { text: "Alex", type: "person" },
        ],
        semanticRoles: {
          actor: "Mahican",
          recipient: "Alex",
          action: "feel about",
          purpose: null,
          temporalContext: "today",
          outcome: null,
        },
      }),
    });
    expect(reading.answer).toMatch(/Mahican.*Alex/i);
    expect(reading.reading).toMatch(/Mahican's feelings toward Alex/i);
    expect(reading.reading).not.toMatch(/feelings toward Mahican/i);
  });

  it("honours reversed semantic roles even when the entity list is unchanged", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "How does Alex feel about Mahican today?",
      cardIds: CARDS,
      understanding: hint("How does Alex feel about Mahican today?", "person", {
        entities: [
          { text: "Mahican", type: "person" },
          { text: "Alex", type: "person" },
        ],
        semanticRoles: {
          actor: "Alex",
          recipient: "Mahican",
          action: "feel about",
          purpose: null,
          temporalContext: "today",
          outcome: null,
        },
      }),
    });
    expect(reading.answer).toMatch(/Alex.*Mahican/i);
    expect(reading.reading).toMatch(/Alex's feelings toward Mahican/i);
    expect(reading.reading).not.toMatch(/Mahican's feelings toward Alex/i);

    const querentActor = await buildNativeReading({
      spreadId: "sentence-5",
      question: "How do I feel about Mahican today?",
      cardIds: CARDS,
      understanding: hint("How do I feel about Mahican today?", "person", {
        semanticRoles: {
          actor: "the querent",
          recipient: "Mahican",
          action: "feel about",
          purpose: null,
          temporalContext: "today",
          outcome: null,
        },
      }),
    });
    expect(querentActor.reading).toMatch(/your feelings toward Mahican/i);
    expect(querentActor.reading).not.toMatch(/Mahican's feelings toward you/i);
  });

  it("keeps a general emotional state free of a recipient even when one is supplied", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "How does Mahican feel right now?",
      cardIds: CARDS,
      understanding: hint("How does Mahican feel right now?", "state", {
        semanticRoles: {
          actor: "Mahican",
          recipient: "Alex",
          action: "feel",
          purpose: null,
          temporalContext: null,
          outcome: null,
        },
      }),
    });
    expect(reading.reading).toMatch(/Mahican's emotional state/i);
    expect(reading.reading).not.toMatch(/toward Alex|toward you/i);
    expect(reading.answer).toMatch(/Mahican/i);
    expect(reading.answer).toMatch(/emotional state/i);
  });

  it("gives equivalent multilingual questions the same subject and recipient rendering", async () => {
    const dutch = await buildNativeReading({
      spreadId: "sentence-5",
      question: "Hoe voelt Mahican zich vandaag over mij?",
      cardIds: CARDS,
      understanding: hint("How does Mahican feel about me today?", "person", {
        semanticRoles: {
          actor: "Mahican",
          recipient: "the querent",
          action: "feel about",
          purpose: null,
          temporalContext: "today",
          outcome: null,
        },
      }),
    });
    const english = await buildNativeReading({
      spreadId: "sentence-5",
      question: "How does Mahican feel about me today?",
      cardIds: CARDS,
      understanding: hint("How does Mahican feel about me today?", "person", {
        semanticRoles: {
          actor: "Mahican",
          recipient: "the querent",
          action: "feel about",
          purpose: null,
          temporalContext: "today",
          outcome: null,
        },
      }),
    });
    expect(dutch.reading).toMatch(/Mahican's feelings toward you/i);
    expect(dutch.reading).not.toMatch(/toward Mahican/i);
    expect(dutch.answer).not.toMatch(/toward Mahican/i);
    expect(dutch.answer).toBe(english.answer);
  });

  it("does not infer a missing semantic target and rejects an invalid explicit target", () => {
    const missing = parseQuestionUnderstandingContent(
      JSON.stringify({
        normalizedQuestion: "How does Mahican feel right now?",
        subject: "love",
        subjects: ["love"],
        intent: "emotional",
        intents: ["emotional", "current"],
        entities: [{ text: "Mahican", type: "person" }],
        uncertain: false,
      }),
    );
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.issues).toEqual(expect.arrayContaining(["missing-semanticTarget"]));

    const invalid = parseQuestionUnderstandingContent(
      JSON.stringify({
        ...validProviderContract({
          normalizedQuestion: "How does Mahican feel?",
          semanticTarget: "toward-querent",
        }),
      }),
    );
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.issues).toContain("invalid-semanticTarget");
  });
});

describe("partial mitigation is consistent between answer and reading", () => {
  it("recognises Snake → Clover adverse-mitigated as partial mitigation in both outputs", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "Hoe voelt Mahican zich nou?",
      cardIds: CARDS,
      understanding: hint("How does Mahican feel right now?", "state"),
    });
    const text = `${reading.answer}\n${reading.reading}`;
    expect(reading.answer).not.toMatch(/nothing in the sequence offers a resolution or a counterweight/i);
    expect(reading.answer).toMatch(/Snake[^.]*Clover[^.]*partial counterweight/i);
    expect(reading.answer).toMatch(/softened rather than fully resolved/i);
    expect(reading.reading).toMatch(/Clover[^.]*partial counterweight/i);
    expect(reading.reading).toMatch(/softened rather than fully resolved/i);
    expect(reading.reading).not.toMatch(/constructive counterweight/i);
    expect(text).not.toMatch(/complete resolution|resolved completely|fully resolved without/i);
  });
});
