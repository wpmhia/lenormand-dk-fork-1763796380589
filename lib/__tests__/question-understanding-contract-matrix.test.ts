import { beforeEach, describe, expect, it } from "vitest";
import {
  ANSWER_TYPES,
  canonicalizeQuestionUnderstandingRecord,
  parseQuestionUnderstandingContent,
  parseQuestionUnderstandingResponse,
  QUESTION_UNDERSTANDING_SYSTEM_PROMPT,
  type RequestedAnswerType,
} from "@/lib/interpretation/question-understanding";
import {
  normalizeQuestionWithDeepSeek,
  questionFailureKind,
  readQuestionUnderstandingConfig,
  resetQuestionUnderstandingCache,
} from "@/lib/question-understanding-service";
import { QUESTION_INTENTS, QUESTION_SUBJECTS, type QuestionIntent, type QuestionSubject } from "@/lib/interpretation/schema";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { validProviderContract } from "./helpers/provider-contract";

const CARDS = [27, 24, 33];
const CONFIG = readQuestionUnderstandingConfig({
  NODE_ENV: "test",
  DEEPSEEK_API_KEY: "test-key",
  DEEPSEEK_MODEL: "deepseek-flash",
});

interface TypeCase {
  requestedAnswerType: RequestedAnswerType;
  question: string;
  subject: QuestionSubject | null;
  intent: QuestionIntent | null;
  intents: QuestionIntent[];
  isProposition?: boolean;
  propositionDesirability?: "desirable" | "undesirable" | "neutral" | null;
  propositionKind?: "state" | "action" | "event" | "relationship" | "property" | "other" | null;
  propositionText?: string | null;
  propositionConcepts?: string[];
  actionPhrase?: string | null;
  actionStance?: "directive" | "descriptive" | "none" | null;
  alternatives?: string[];
}

const TYPE_CASES: TypeCase[] = [
  { requestedAnswerType: "guidance", question: "What should I do about my ex?", subject: "love", intent: "advice", intents: ["advice"], actionPhrase: "take a measured step", actionStance: "directive" },
  { requestedAnswerType: "communication-guidance", question: "Should I send a message to Alex?", subject: "communication", intent: "communication-guidance", intents: ["communication-guidance"], actionPhrase: "send a message", actionStance: "directive" },
  { requestedAnswerType: "decision", question: "Should I stay or should I go?", subject: "decisions", intent: "decision", intents: ["decision"], actionPhrase: "choose whether to stay or go", actionStance: "directive", alternatives: ["stay", "go"] },
  { requestedAnswerType: "interpretation", question: "What does Alex think of me?", subject: "love", intent: "emotional", intents: ["emotional", "current"] },
  { requestedAnswerType: "prediction", question: "What happens next?", subject: null, intent: "prediction", intents: ["prediction"] },
  { requestedAnswerType: "yes-no", question: "Will my relationship improve?", subject: "love", intent: "yes-no", intents: ["yes-no"], isProposition: true, propositionDesirability: "desirable", propositionKind: "state", propositionText: "the relationship will improve", propositionConcepts: ["relationship", "improvement"] },
  { requestedAnswerType: "comparison", question: "Which option is better, staying or leaving?", subject: "decisions", intent: "comparative", intents: ["comparative"], alternatives: ["staying", "leaving"] },
  { requestedAnswerType: "explanation", question: "Why did we break up?", subject: "love", intent: "explanation", intents: ["explanation"], propositionDesirability: "undesirable", propositionKind: "event", propositionText: "the couple broke up", propositionConcepts: ["breakup"] },
  { requestedAnswerType: "timing", question: "When will I find a new job?", subject: "career", intent: "timing", intents: ["timing"], propositionDesirability: "desirable" },
  { requestedAnswerType: "reassurance", question: "Should I be afraid my partner will cheat again?", subject: "love", intent: "yes-no", intents: ["yes-no", "future"], isProposition: true, propositionDesirability: "undesirable", propositionKind: "event", propositionText: "my partner will cheat again", propositionConcepts: ["infidelity", "trust"] },
  { requestedAnswerType: "general", question: "Give me a reading.", subject: null, intent: null, intents: [] },
];

function providerContent(item: TypeCase): string {
  const isProposition = item.isProposition ?? false;
  return JSON.stringify(validProviderContract({
    language: "English",
    isEnglish: true,
    normalizedQuestion: item.question,
    semanticTarget: isProposition ? "situation" : item.intent === "emotional" ? "person" : "situation",
    propositionText: item.propositionText ?? (isProposition ? "a literal proposition" : null),
    propositionKind: item.propositionKind ?? (isProposition ? "state" : "other"),
    subject: item.subject,
    subjects: item.subject ? [item.subject] : [],
    intent: item.intent,
    intents: item.intents,
    requestedAnswerType: item.requestedAnswerType,
    temporalOrientation: item.intent === "timing" || item.intent === "yes-no" ? "future" : "unspecified",
    temporalContext: null,
    timeframe: null,
    temporalAspect: "unspecified",
    referencedEvents: [],
    reportedFacts: [],
    implicitSubjects: [],
    embeddedAssumptions: [],
    unresolvedAmbiguities: [],
    missingInformation: [],
    semanticConfidence: 0.9,
    uncertain: false,
    negation: false,
    negationScope: "none",
    conditional: false,
    modality: "factual",
    stakes: null,
    alternatives: item.alternatives ?? [],
    entities: [],
    geographicConstraints: [],
    assumption: null,
    isProposition,
    propositionDesirability: item.propositionDesirability ?? "neutral",
    propositionConcepts: item.propositionConcepts ?? [],
    actionPhrase: item.actionPhrase ?? null,
    actionStance: item.actionStance ?? "none",
    semanticRoles: null,
  }));
}

beforeEach(() => {
  resetQuestionUnderstandingCache();
});

describe("structural question-understanding contract matrix", () => {
  it("round-trips every supported requestedAnswerType through server, serialization, browser validation and native reading", async () => {
    expect(TYPE_CASES.map((item) => item.requestedAnswerType).sort()).toEqual([...ANSWER_TYPES].sort());
    for (const item of TYPE_CASES) {
      resetQuestionUnderstandingCache();
      const content = providerContent(item);
      const understanding = await normalizeQuestionWithDeepSeek(
        { question: item.question },
        {
          config: CONFIG,
          fetchImpl: async () => new Response(JSON.stringify({
            choices: [{ message: { content }, finish_reason: "stop" }],
            usage: { prompt_tokens: 300, completion_tokens: 90 },
          }), { status: 200, headers: { "Content-Type": "application/json" } }),
        },
      );
      expect(understanding.source, item.requestedAnswerType).toBe("ai");
      expect(understanding.fallback, item.requestedAnswerType).toBe(false);
      expect(understanding.requestedAnswerType, item.requestedAnswerType).toBe(item.requestedAnswerType);
      const browser = parseQuestionUnderstandingResponse(item.question, understanding);
      expect(browser, `${item.requestedAnswerType} browser contract`).not.toBeNull();
      const reading = await buildNativeReading({
        spreadId: "sentence-3",
        question: item.question,
        cardIds: CARDS,
        understanding: browser!,
      });
      expect(reading.answer.length, item.requestedAnswerType).toBeGreaterThan(20);
      expect(reading.plan.analysis.understood, item.requestedAnswerType).toBe(true);
    }
  });

  it("accepts every supported subject and intent key through the canonical contract", () => {
    for (const subject of QUESTION_SUBJECTS.filter((item) => item !== "general")) {
      const parsed = parseQuestionUnderstandingContent(JSON.stringify(validProviderContract({
        subject,
        subjects: [subject],
        intent: "prediction",
        intents: ["prediction"],
        requestedAnswerType: "prediction",
        isProposition: false,
        propositionDesirability: null,
      })));
      expect(parsed.ok, subject).toBe(true);
    }
    for (const intent of QUESTION_INTENTS.filter((item) => item !== "general")) {
      const parsed = parseQuestionUnderstandingContent(JSON.stringify(validProviderContract({
        subject: null,
        subjects: [],
        intent,
        intents: [intent],
        requestedAnswerType: "interpretation",
        isProposition: false,
        propositionDesirability: null,
      })));
      expect(parsed.ok, intent).toBe(true);
    }
  });

  it("canonicalises provider representation drift without question-specific exceptions", () => {
    const canonical = canonicalizeQuestionUnderstandingRecord(validProviderContract({
      subject: ["career", "communication"],
      subjects: ["career", "communication"],
      intent: ["communication-guidance"],
      intents: ["communication-guidance", "conditional", "factual", "interpretation"],
      requestedAnswerType: "advice",
      actionPhrase: ["talk to my boss"],
      actionStance: "none",
      isProposition: false,
      propositionDesirability: "desirable",
      unresolvedAmbiguities: ["who is the boss"],
      missingInformation: [],
      uncertain: false,
    }));
    expect(canonical.subject).toBe("career");
    expect(canonical.intent).toBe("communication-guidance");
    expect(canonical.intents).toEqual(["communication-guidance", "explanation"]);
    expect(canonical.requestedAnswerType).toBe("communication-guidance");
    expect(canonical.actionPhrase).toBe("talk to my boss");
    expect(canonical.actionStance).toBe("descriptive");
    expect(canonical.uncertain).toBe(true);
    const parsed = parseQuestionUnderstandingContent(JSON.stringify(canonical));
    expect(parsed.ok).toBe(true);

    const general = canonicalizeQuestionUnderstandingRecord(validProviderContract({
      subject: "general",
      subjects: ["general"],
      intent: "general",
      intents: ["general"],
      isProposition: false,
      propositionDesirability: null,
    }));
    expect(general.subject).toBeNull();
    expect(general.intent).toBeNull();
    expect(parseQuestionUnderstandingContent(JSON.stringify(general)).ok).toBe(true);

    const choice = parseQuestionUnderstandingContent(JSON.stringify(validProviderContract({
      subject: null,
      subjects: [],
      intent: "decision",
      intents: ["decision"],
      requestedAnswerType: "choice",
      isProposition: false,
      propositionDesirability: "neutral",
    })));
    expect(choice.ok).toBe(true);
    if (choice.ok) expect(choice.value.requestedAnswerType).toBe("decision");
  });

  it("rejects genuinely unknown enums and contradictory semantic flags", () => {
    const invalidSubject = parseQuestionUnderstandingContent(JSON.stringify(validProviderContract({
      subject: "astrology",
      subjects: ["astrology"],
      intent: "prediction",
      intents: ["prediction"],
      requestedAnswerType: "prediction",
    })));
    expect(invalidSubject.ok).toBe(false);
    if (!invalidSubject.ok) expect(invalidSubject.issues).toContain("invalid-subject");

    const invalidType = parseQuestionUnderstandingContent(JSON.stringify(validProviderContract({
      requestedAnswerType: "advice-extended",
    })));
    expect(invalidType.ok).toBe(false);
    if (!invalidType.ok) expect(invalidType.issues).toContain("invalid-requestedAnswerType");

    const contradiction = parseQuestionUnderstandingContent(JSON.stringify(validProviderContract({
      negation: false,
      negationScope: "main",
      conditional: false,
      modality: "conditional",
    })));
    expect(contradiction.ok).toBe(false);
    if (!contradiction.ok) {
      expect(contradiction.issues).toEqual(expect.arrayContaining([
        "negation-scope-contradiction",
        "modality-conditional-contradiction",
      ]));
    }
  });

  it("keeps prompt enums and structured diagnostics aligned with the shared contract", () => {
    for (const type of ANSWER_TYPES) expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toContain(type);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/single strings, never arrays/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/semanticTarget is required/i);
    expect(questionFailureKind("schema-validation")).toBe("contract");
    expect(questionFailureKind("output-truncated")).toBe("contract");
    expect(questionFailureKind("timeout")).toBe("transport");
    expect(questionFailureKind("network-error")).toBe("transport");
    expect(questionFailureKind("provider-auth")).toBe("provider");
    expect(questionFailureKind("provider-unavailable")).toBe("provider");
    expect(questionFailureKind("configuration")).toBe("configuration");
    expect(questionFailureKind(null)).toBeNull();
  });
});
