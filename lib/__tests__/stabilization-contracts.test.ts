import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildNativeReading, type NativeReading } from "@/lib/interpretation/narrative";
import {
  interpretationPlanSchema,
  type InterpretationPlan,
} from "@/lib/interpretation/schema";
import { buildClassicAnalysis } from "@/lib/classic-analysis";
import {
  buildSpreadFacts,
  type SpreadFacts,
} from "@/lib/interpretation/structured-facts";
import {
  resultsNarrativeBriefSchema,
  buildResultsNarrativeBrief,
  generateResultsNarrative,
} from "@/lib/results-narrative-service";
import { requestQuestionUnderstanding, resetQuestionUnderstandingClientCache } from "@/lib/question-understanding-client";
import { requestResultsNarrativeAttempt } from "@/lib/results-narrative-client";
import {
  finalizeReadingWithNarrative,
  executeReadingStage,
  isAbortError,
} from "@/lib/reading-orchestration";
import {
  GRAND_TABLEAU_CENTRE_AXIS_CARDS,
  GRAND_TABLEAU_CENTRE_CONVENTION_CARDS,
  GRAND_TABLEAU_CENTER_CARDS,
} from "@/lib/spreads";
import { validProviderContract } from "./helpers/provider-contract";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

const UNDERSTANDING = {
  source: "ai" as const,
  normalizedQuestion: "How should I communicate with Alex?",
  subject: "communication" as const,
  subjects: ["communication" as const],
  intent: "communication-guidance" as const,
  intents: ["communication-guidance" as const],
  requestedAnswerType: "communication-guidance" as const,
  temporalOrientation: "present" as const,
  uncertain: false,
  negation: false,
  conditional: false,
  assumption: null,
  semanticRoles: {
    actor: "the querent",
    recipient: "Alex",
    action: "communicate",
    purpose: "clarify",
    temporalContext: null,
    outcome: "clarity",
  },
};

const SPREAD_CASES = [
  ["single-card", 1],
  ["sentence-3", 3],
  ["sentence-5", 5],
  ["comprehensive", 9],
  ["grand-tableau", 36],
] as const;

function cardsFor(count: number): number[] {
  return Array.from({ length: count }, (_, index) => ((index * 7 + 3) % 36) + 1);
}

describe("phase 2: complete interpretation plan contract", () => {
  it("round-trips authoritative plans for all five spreads without stripping fields", async () => {
    for (const [spreadId, count] of SPREAD_CASES) {
      const reading = await buildNativeReading({
        spreadId,
        question: "How should I communicate with Alex?",
        cardIds: cardsFor(count),
        understanding: UNDERSTANDING,
      });
      const parsed = interpretationPlanSchema.parse(JSON.parse(JSON.stringify(reading.plan)));
      expect(parsed).toEqual(reading.plan);
      expect(parsed.analysis.isProposition).toBe(reading.plan.analysis.isProposition);
      expect(parsed.analysis.propositionDesirability).toBe(reading.plan.analysis.propositionDesirability);
      expect(parsed.analysis.propositionConcepts).toEqual(reading.plan.analysis.propositionConcepts);
      expect(parsed.analysis.semanticRoles?.actor).toBe("the querent");
      expect(parsed.synthesis?.summary).toBe(reading.plan.synthesis?.summary);
      expect(parsed.focalCard).toEqual(reading.plan.focalCard);
    }
  });

  it("preserves proposition fields in the validated narrative brief", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Should I send a message to Alex?",
      cardIds: [27, 6, 21],
      understanding: {
        ...UNDERSTANDING,
        normalizedQuestion: "Should I send a message to Alex?",
        isProposition: true,
        propositionDesirability: "desirable",
        propositionConcepts: ["send", "message"],
        actionPhrase: "send a message",
        actionStance: "directive",
      },
    });
    const brief = resultsNarrativeBriefSchema.parse(buildResultsNarrativeBrief({
      spreadId: "sentence-3",
      question: "Should I send a message to Alex?",
      cardIds: [27, 6, 21],
      plan: reading.plan,
    }));
    expect(brief.question.isProposition).toBe(true);
    expect(brief.question.propositionDesirability).toBe("desirable");
    expect(brief.question.propositionConcepts).toContain("message");
  });
});

describe("phase 4: authoritative Grand Tableau geometry and focus", () => {
  const shuffled = [
    5, 19, 27, 3, 14, 31, 8, 22, 11,
    36, 1, 17, 25, 9, 33, 12, 29, 4,
    20, 6, 30, 2, 16, 28, 10, 23, 35,
    7, 13, 26, 21, 32, 15, 18, 34, 24,
  ];

  it("keeps the mathematical axis distinct from the reference convention and faces", () => {
    expect(GRAND_TABLEAU_CENTRE_AXIS_CARDS).toEqual([13, 22]);
    expect(GRAND_TABLEAU_CENTRE_CONVENTION_CARDS).toEqual([13, 14, 22, 23]);
    expect(GRAND_TABLEAU_CENTER_CARDS).toEqual(GRAND_TABLEAU_CENTRE_CONVENTION_CARDS);
    const facts = buildSpreadFacts("grand-tableau", shuffled);
    expect(facts.centreAxis.map((card) => card.position)).toEqual([14, 23]);
    expect(facts.centreConvention.map((card) => card.position)).toEqual([14, 15, 23, 24]);
    expect(facts.centre?.position).toBe(14);
  });

  it("locates the actual Man and Woman positions in shuffled decks", () => {
    const womanPosition = shuffled.indexOf(29) + 1;
    const manPosition = shuffled.indexOf(28) + 1;
    const facts = buildSpreadFacts("grand-tableau", shuffled);
    expect(facts.significators.find((sig) => sig.role === "anima")?.position).toBe(womanPosition);
    expect(facts.significators.find((sig) => sig.role === "animus")?.position).toBe(manPosition);
    const analysis = buildClassicAnalysis("grand-tableau", "Q", shuffled.map((id, index) => ({ id, position: index })));
    expect(analysis.geometry).toContain(`Woman (significator) is at position ${womanPosition}.`);
    expect(analysis.geometry).toContain(`Man (significator) is at position ${manPosition}.`);
  });

  it("uses an explicit significator preference as the focal card and primary theme", async () => {
    const womanPosition = shuffled.indexOf(29) + 1;
    const manPosition = shuffled.indexOf(28) + 1;
    const woman = await buildNativeReading({
      spreadId: "grand-tableau",
      question: "What matters now?",
      cardIds: shuffled,
      significatorPreference: "woman",
    });
    expect(woman.plan.focalCard).toMatchObject({
      basis: "significator",
      cardId: 29,
      position: womanPosition,
    });
    expect(woman.plan.primaryTheme.label).toBe("Woman");

    const man = await buildNativeReading({
      spreadId: "grand-tableau",
      question: "What matters now?",
      cardIds: shuffled,
      significatorPreference: "man",
    });
    expect(man.plan.focalCard).toMatchObject({
      basis: "significator",
      cardId: 28,
      position: manPosition,
    });
    expect(man.plan.primaryTheme.label).toBe("Man");

    const both = await buildNativeReading({
      spreadId: "grand-tableau",
      question: "What matters now?",
      cardIds: shuffled,
      significatorPreference: "both",
    });
    expect(both.plan.focalCard.basis).toBe("centre");
    expect(both.plan.focalCard.position).toBe(both.facts.centre?.position);
  });

  it("removes the legacy classic combination pipeline in favour of authoritative facts", () => {
    expect(existsSync(resolve(root, "lib/combination-engine.ts"))).toBe(false);
    const source = read("lib/classic-analysis.ts");
    expect(source).toContain("buildSpreadFacts(");
    expect(source).not.toContain("combination-engine");
    expect(source).not.toContain("unknownCombinations");
  });
});

describe("phase 5: deduplicated and cancellable orchestration", () => {
  beforeEach(() => {
    resetQuestionUnderstandingClientCache();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("deduplicates simultaneous identical question-understanding requests", async () => {
    let resolveFetch: (value: Response) => void = () => {};
    let calls = 0;
    vi.stubGlobal("fetch", vi.fn(() => {
      calls += 1;
      return new Promise<Response>((resolve) => { resolveFetch = resolve; });
    }));
    const first = requestQuestionUnderstanding("How should I talk to Alex?");
    const second = requestQuestionUnderstanding("How should I talk to Alex?");
    expect(calls).toBe(1);
    const payload = {
      ...validProviderContract({
        normalizedQuestion: "How should I talk to Alex?",
        subject: "communication",
        subjects: ["communication"],
        intent: "communication-guidance",
        intents: ["communication-guidance"],
      }),
      source: "ai",
      cached: false,
      fallback: false,
    };
    resolveFetch(new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } }));
    const [a, b] = await Promise.all([first, second]);
    expect(calls).toBe(1);
    expect(a.normalizedQuestion).toBe(b.normalizedQuestion);
    const third = await requestQuestionUnderstanding("How should I talk to Alex?");
    expect(calls).toBe(1);
    expect(third.cached).toBe(true);
  });

  it("keeps an in-flight understanding for a live subscriber and aborts when the last leaves", async () => {
    let calls = 0;
    let capturedSignal: AbortSignal | undefined;
    vi.stubGlobal("fetch", vi.fn((_url: string, init?: RequestInit) => {
      calls += 1;
      capturedSignal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => {
        capturedSignal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        }, { once: true });
      });
    }));
    const firstController = new AbortController();
    const secondController = new AbortController();
    const first = requestQuestionUnderstanding("Cancel one caller?", firstController.signal);
    const second = requestQuestionUnderstanding("Cancel one caller?", secondController.signal);
    firstController.abort();
    await expect(first).rejects.toMatchObject({ name: "AbortError" });
    expect(capturedSignal?.aborted).toBe(false);
    expect(calls).toBe(1);
    secondController.abort();
    await expect(second).rejects.toMatchObject({ name: "AbortError" });
    expect(capturedSignal?.aborted).toBe(true);
  });

  it("deduplicates simultaneous narrative requests and validates at the shared layer", async () => {
    const native = await buildNativeReading({
      spreadId: "sentence-3",
      question: "How should I communicate with Alex?",
      cardIds: [27, 6, 21],
      understanding: UNDERSTANDING,
    });
    let calls = 0;
    vi.stubGlobal("fetch", vi.fn(async () => {
      calls += 1;
      return new Response(JSON.stringify({
        source: "ai",
        answer: "Keep the next message short and clear.",
        reading: "Letter at the centre points to a written message, while Clouds and Mountain describe uncertainty and delay.",
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    const request = {
      spreadId: "sentence-3" as const,
      question: "How should I communicate with Alex?",
      cardIds: [27, 6, 21],
      plan: native.plan,
    };
    const [a, b] = await Promise.all([
      requestResultsNarrativeAttempt(request),
      requestResultsNarrativeAttempt(request),
    ]);
    expect(calls).toBe(1);
    expect(a.narrative).toEqual(b.narrative);

    const fallback = await finalizeReadingWithNarrative(
      native,
      { ...request },
      async () => ({ narrative: null, fallbackReason: "validation-failed" }),
    );
    expect(fallback.fallbackReason).toBe("validation-failed");
    expect(fallback.reading.narrativeSource).toBe("native");
    expect(fallback.reading.narrativeFallbackReason).toBe("validation-failed");
  });

  it("throws an abort error instead of applying a cancelled narrative result", async () => {
    const native = await buildNativeReading({
      spreadId: "sentence-3",
      question: "How should I communicate with Alex?",
      cardIds: [27, 6, 21],
      understanding: UNDERSTANDING,
    });
    const controller = new AbortController();
    const pending = finalizeReadingWithNarrative(
      native,
      {
        spreadId: "sentence-3",
        question: "How should I communicate with Alex?",
        cardIds: [27, 6, 21],
        plan: native.plan,
      },
      async () => {
        controller.abort();
        return {
          narrative: { answer: "Stale answer that must never display.", reading: "Stale reading text that must never display." },
          fallbackReason: null,
        };
      },
      { signal: controller.signal },
    );
    await expect(pending).rejects.toSatisfy(isAbortError);
    await expect(executeReadingStage(
      {
        spreadId: "sentence-3",
        question: "Q?",
        cardIds: [27, 6, 21],
        understanding: UNDERSTANDING,
      },
      { signal: controller.signal },
    )).rejects.toSatisfy(isAbortError);
  });
});

describe("phase 6: narrative API hardening", () => {
  beforeEach(() => {
    vi.stubEnv("DEEPSEEK_API_KEY", "test-key");
    vi.stubEnv("QUESTION_UNDERSTANDING_KILL_SWITCH", "false");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("rejects forged, incomplete or inconsistent requests before provider invocation", async () => {
    const { POST } = await import("@/app/api/readings/narrative/route");
    const native = await buildNativeReading({
      spreadId: "sentence-3",
      question: "How should I communicate with Alex?",
      cardIds: [27, 6, 21],
      understanding: UNDERSTANDING,
    });
    let providerCalls = 0;
    vi.stubGlobal("fetch", vi.fn(async () => {
      providerCalls += 1;
      return new Response(JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ answer: "Clear answer here.", reading: "Clear reading text here with enough words." }) }, finish_reason: "stop" }],
        usage: { prompt_tokens: 100, completion_tokens: 40 },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    const post = (body: unknown) => POST(new Request("https://lenormand.dk/api/readings/narrative", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": `203.0.113.${Math.floor(Math.random() * 200) + 1}` },
      body: JSON.stringify(body),
    }));
    const base = {
      spreadId: "sentence-3",
      question: "How should I communicate with Alex?",
      cardIds: [27, 6, 21],
      plan: native.plan,
    };
    expect((await post({ ...base, spreadId: "unknown-spread" })).status).toBe(400);
    expect((await post({ ...base, cardIds: [27, 6] })).status).toBe(400);
    expect((await post({ ...base, cardIds: [27, 6, 27] })).status).toBe(400);
    expect((await post({ ...base, cardIds: [27, 6, 22] })).status).toBe(400);
    expect((await post({ ...base, spreadId: "sentence-5" })).status).toBe(400);
    expect((await post({ ...base, plan: { ...native.plan, question: "Different?" } })).status).toBe(400);
    expect(providerCalls).toBe(0);
  });

  it("accepts a validated plan and returns a provider narrative", async () => {
    const { POST } = await import("@/app/api/readings/narrative/route");
    const native = await buildNativeReading({
      spreadId: "sentence-3",
      question: "How should I communicate with Alex?",
      cardIds: [27, 6, 21],
      understanding: UNDERSTANDING,
    });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      choices: [{
        message: {
          content: JSON.stringify({
            answer: "Keep the next message short, direct and patient.",
            reading: "Letter at the centre points to a written message, while Clouds and Mountain describe uncertainty and delay around the exchange. Keep the conversation clear and let the picture settle before you commit to a firm plan.",
          }),
        },
        finish_reason: "stop",
      }],
      usage: { prompt_tokens: 300, completion_tokens: 70 },
    }), { status: 200, headers: { "Content-Type": "application/json" } })));
    const response = await POST(new Request("https://lenormand.dk/api/readings/narrative", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.210" },
      body: JSON.stringify({
        spreadId: "sentence-3",
        question: "How should I communicate with Alex?",
        cardIds: [27, 6, 21],
        plan: native.plan,
      }),
    }));
    expect(response.status).toBe(200);
    const data = await response.json() as { source: string; answer: string; reading: string };
    expect(data.source).toBe("ai");
    expect(data.answer).toContain("short");
  });
});
