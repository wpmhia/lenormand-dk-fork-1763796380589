import type { SpreadId } from "@/lib/spread-definitions";
import type { InterpretationPlan } from "./interpretation/schema";
import { buildAiContext } from "./interpretation/ai-context";
import {
  parseResultsNarrativeContent,
  RESULTS_NARRATIVE_PROMPT_VERSION,
  RESULTS_NARRATIVE_SYSTEM_PROMPT,
  type NarrativeValidationContext,
  type ResultsNarrative,
} from "./interpretation/results-narrative";
import {
  estimateTokens,
  readQuestionUnderstandingConfig,
  type QuestionUnderstandingConfig,
} from "./question-understanding-service";

export { RESULTS_NARRATIVE_PROMPT_VERSION, RESULTS_NARRATIVE_SYSTEM_PROMPT };

export interface ResultsNarrativeInput {
  spreadId: SpreadId;
  question: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
  analysis?: InterpretationPlan["analysis"] | null;
  plan: InterpretationPlan;
}

export interface ResultsNarrativeMeta {
  model: string;
  providerCalled: boolean;
  providerStatus: number | null;
  failureCategory: string | null;
  finishReason: string | null;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

export interface ResultsNarrativeGeneration {
  source: "ai" | "native-fallback";
  answer: string | null;
  reading: string | null;
  fallback: boolean;
  reason?: string;
  issues?: string[];
  meta?: ResultsNarrativeMeta;
}

export interface ResultsNarrativeDependencies {
  config?: QuestionUnderstandingConfig;
  fetchImpl?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
  maxOutputTokens?: number;
}

export function buildResultsNarrativeBrief(input: ResultsNarrativeInput): Record<string, unknown> {
  const analysis = input.plan.analysis ?? input.analysis;
  const context = buildAiContext({
    spreadId: input.spreadId,
    question: input.question,
    cardIds: input.cardIds,
    significatorPreference: input.significatorPreference ?? "both",
    analysis: analysis as never,
    plan: input.plan,
  });
  const plan = input.plan;

  const pairKey = (positions: number[]) => [...positions].sort((a, b) => a - b).join("-");
  const comboByPair = new Map<string, (typeof context.combinationMeanings)[number]>();
  for (const combination of context.combinationMeanings) {
    const positions = combination.positions.split("-").map(Number);
    if (positions.length === 2 && positions.every(Number.isInteger)) {
      comboByPair.set(pairKey(positions), combination);
    }
  }
  const tripleByPositions = new Map<string, (typeof context.triples)[number]>();
  for (const triple of context.triples) {
    tripleByPositions.set(triple.positions, triple);
  }

  const selectedCombos = new Map<string, (typeof context.combinationMeanings)[number]>();
  const selectedTriples = new Map<string, (typeof context.triples)[number]>();
  const addPositions = (positions: number[] | undefined) => {
    if (!positions || positions.length < 2) return;
    if (positions.length === 2) {
      const pair = comboByPair.get(pairKey(positions));
      if (pair) selectedCombos.set(pair.positions, pair);
      return;
    }
    const key = positions.join("-");
    const triple = tripleByPositions.get(key);
    if (triple) selectedTriples.set(triple.positions, triple);
    for (let index = 0; index < positions.length - 1; index += 1) {
      const pair = comboByPair.get(pairKey([positions[index]!, positions[index + 1]!]));
      if (pair) selectedCombos.set(pair.positions, pair);
    }
  };

  const planAny = plan as unknown as {
    combinations?: { positions?: number[] }[];
    supporting?: { positions?: number[] }[];
    contradicting?: { positions?: number[] }[];
    secondary?: { positions?: number[] }[];
    synthesis?: {
      focus?: string;
      summary?: string;
      kind?: string;
      relation?: string | null;
      direction?: string;
      evidence?: { positions?: number[] }[];
      obstruction?: { position?: number } | null;
      resolution?: { position?: number } | null;
      mitigation?: { position?: number } | null;
      opportunity?: { position?: number } | null;
      closure?: { position?: number } | null;
    };
    evidenceRoles?: Record<string, { positions?: number[] } | null | undefined>;
    answerShape?: {
      mode?: string;
      modality?: string | null;
      possibility?: boolean;
      recommendation?: boolean;
      presentState?: boolean;
    } | null;
  };

  if (plan.dominant?.positions) addPositions(plan.dominant.positions);
  for (const list of [
    planAny.combinations,
    planAny.supporting,
    planAny.contradicting,
    planAny.secondary,
  ]) {
    for (const item of list ?? []) addPositions(item.positions);
  }
  for (const evidence of planAny.synthesis?.evidence ?? []) addPositions(evidence.positions);
  for (const card of [
    planAny.synthesis?.obstruction,
    planAny.synthesis?.resolution,
    planAny.synthesis?.mitigation,
    planAny.synthesis?.opportunity,
    planAny.synthesis?.closure,
  ]) {
    if (card?.position !== undefined) addPositions([card.position]);
  }
  for (const role of Object.values(plan.evidenceRoles ?? {})) {
    if (role?.positions) addPositions(role.positions);
  }

  const selectedCombinationMeanings = [...selectedCombos.values()].slice(0, 24).map((combination) => ({
    positions: combination.positions,
    cards: combination.cards,
    relation: combination.relation,
    directionBand: combination.directionBand,
    meaning: combination.meaning,
  }));
  const selectedTripleMeanings = [...selectedTriples.values()].slice(0, 12).map((triple) => ({
    positions: triple.positions,
    cards: triple.cards,
    relation: triple.relation,
    direction: triple.direction,
    provenance: triple.provenance,
  }));

  const question = context.questionAnalysis;
  return {
    question: {
      original: question.originalQuestion,
      normalized: question.normalizedQuestion,
      requestedAnswerType: question.requestedAnswerType,
      subject: question.subject,
      subjects: question.subjects,
      intent: question.intent,
      intents: question.intents,
      semanticTarget: question.semanticTarget,
      propositionText: question.propositionText,
      propositionKind: question.propositionKind,
      isProposition: question.isProposition,
      propositionDesirability: question.propositionDesirability,
      propositionConcepts: question.propositionConcepts,
      actionPhrase: question.actionPhrase,
      actionStance: question.actionStance,
      negation: question.negation,
      negationScope: question.negationScope,
      conditional: question.conditional,
      modality: question.modality,
      uncertain: question.uncertain,
      assumption: question.assumption,
      temporalOrientation: question.temporalOrientation,
      temporalContext: question.temporalContext,
      timeframe: question.timeframe,
      temporalAspect: question.temporalAspect,
      alternatives: question.alternatives,
      semanticRoles: question.semanticRoles ?? null,
      geographicConstraints: question.geographicConstraints,
      reportedFacts: question.reportedFacts,
      embeddedAssumptions: question.embeddedAssumptions,
      unresolvedAmbiguities: question.unresolvedAmbiguities,
      missingInformation: question.missingInformation,
    },
    spread: {
      id: input.spreadId,
      cardCount: context.spread.cardCount,
    },
    cards: context.cardMeanings.map((card) => ({
      position: card.position,
      name: card.name,
      contextualMeaning: card.contextualMeaning,
      traditionalMeaning: card.traditionalMeaning,
      effectivePolarity: card.effectivePolarity,
    })),
    selectedCombinations: selectedCombinationMeanings,
    selectedTriples: selectedTripleMeanings,
    interpretation: {
      direction: plan.direction,
      primaryTheme: plan.primaryTheme?.label ?? null,
      focalCard: plan.focalCard ?? null,
      proposition: plan.proposition ?? null,
      evidenceRoles: {
        obstruction: plan.evidenceRoles?.obstruction?.description ?? null,
        resolution: plan.evidenceRoles?.resolution?.description ?? null,
        mitigation: plan.evidenceRoles?.mitigation?.description ?? null,
        renewal: plan.evidenceRoles?.renewal?.description ?? null,
      },
      dominant: plan.dominant ? `${plan.dominant.key} (${plan.dominant.relation})` : null,
      supporting: plan.supporting.map((item) => `${item.key} (${item.relation})`),
      contradicting: plan.contradicting.map((item) => `${item.key} (${item.relation})`),
      unresolved: plan.unresolved,
      synthesis: planAny.synthesis
        ? {
            focus: planAny.synthesis.focus ?? null,
            summary: planAny.synthesis.summary ?? null,
            kind: planAny.synthesis.kind ?? null,
            relation: planAny.synthesis.relation ?? null,
            direction: planAny.synthesis.direction ?? plan.direction,
          }
        : null,
      conclusion: plan.conclusion?.summary ?? plan.conclusion?.key ?? null,
      answerMode: planAny.answerShape?.mode ?? null,
      modality: planAny.answerShape?.modality ?? plan.analysis.modality ?? null,
      possibility: planAny.answerShape?.possibility ?? plan.analysis.modality === "possibility",
      recommendation: planAny.answerShape?.recommendation ?? plan.analysis.modality === "recommendation",
      presentState: planAny.answerShape?.presentState ?? false,
      actionOutcome: plan.actionOutcome ?? null,
      guidance: plan.guidance
        ? {
            approach: plan.guidance.approach,
            basis: plan.guidance.basis,
            caution: plan.guidance.caution,
            actionSupport: plan.guidance.actionSupport ?? null,
            outcomeSupport: plan.guidance.outcomeSupport ?? null,
            negated: Boolean(plan.guidance.negated),
            directive: Boolean(plan.guidance.directive),
          }
        : null,
    },
  };
}

export async function generateResultsNarrative(
  input: ResultsNarrativeInput,
  deps: ResultsNarrativeDependencies = {},
): Promise<ResultsNarrativeGeneration> {
  const config = deps.config ?? readQuestionUnderstandingConfig();
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  const now = deps.now ?? Date.now;

  const fallback = (
    reason: string,
    issues?: string[],
    meta?: Partial<ResultsNarrativeMeta>,
  ): ResultsNarrativeGeneration => ({
    source: "native-fallback",
    answer: null,
    reading: null,
    fallback: true,
    reason,
    issues,
    meta: {
      model: config.model,
      providerCalled: false,
      providerStatus: null,
      failureCategory: null,
      finishReason: null,
      inputTokens: 0,
      outputTokens: 0,
      latencyMs: 0,
      ...meta,
    },
  });

  if (config.killSwitch || !config.enabled) {
    return fallback(config.killSwitch ? "kill-switch" : config.hasApiKey ? "disabled" : "missing-api-key", undefined, {
      failureCategory: "configuration",
    });
  }
  if (!fetchImpl) {
    return fallback("fetch-unavailable", undefined, { failureCategory: "configuration" });
  }

  let brief: Record<string, unknown>;
  try {
    brief = buildResultsNarrativeBrief(input);
  } catch {
    return fallback("invalid-input", ["brief-build-failed"], { failureCategory: "invalid-input" });
  }

  const system = RESULTS_NARRATIVE_SYSTEM_PROMPT;
  const user = [
    "INTERPRETATION BRIEF (authoritative; express this faithfully without changing its meaning):",
    JSON.stringify(brief),
    "",
    `Return only the JSON object {"answer":"...","reading":"..."} in natural English.`,
  ].join("\n");
  const estimatedInputTokens = estimateTokens(system) + estimateTokens(user);
  const timeoutMs = deps.timeoutMs ?? (deps.config ? config.timeoutMs : Math.min(18_000, Math.max(config.timeoutMs, 15_000)));
  const maxOutputTokens = deps.maxOutputTokens ?? Math.min(1200, Math.max(config.maxOutputTokens, 900));
  const started = now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let providerStatus: number | null = null;
  let rawBody = "";
  try {
    const response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        temperature: 0.4,
        max_tokens: maxOutputTokens,
        thinking: { type: config.thinking },
        stream: false,
      }),
      signal: controller.signal,
    });
    providerStatus = response.status;
    if (!response.ok) {
      const latencyMs = now() - started;
      const failureCategory =
        response.status === 429
          ? "provider-rate-limit"
          : response.status === 401 || response.status === 403
            ? "provider-auth"
            : response.status >= 500
              ? "provider-unavailable"
              : "provider-request";
      return fallback(
        response.status === 429 ? "provider-rate-limit" : "provider-failure",
        undefined,
        {
          providerCalled: true,
          providerStatus,
          failureCategory,
          inputTokens: estimatedInputTokens,
          latencyMs,
        },
      );
    }
    rawBody = await response.text();
  } catch (error) {
    const latencyMs = now() - started;
    const timedOut =
      controller.signal.aborted ||
      (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError"));
    return fallback(
      timedOut ? "timeout" : "provider-failure",
      undefined,
      {
        providerCalled: true,
        providerStatus,
        failureCategory: timedOut ? "timeout" : "network-error",
        inputTokens: estimatedInputTokens,
        latencyMs,
      },
    );
  } finally {
    clearTimeout(timeout);
  }

  let payload: {
    choices?: { message?: { content?: string | null }; finish_reason?: string | null }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    return fallback("provider-invalid-json", undefined, {
      providerCalled: true,
      providerStatus,
      failureCategory: "provider-invalid-json",
      inputTokens: estimatedInputTokens,
      latencyMs: now() - started,
    });
  }

  const choice = payload.choices?.[0];
  const content = choice?.message?.content;
  const finishReason = typeof choice?.finish_reason === "string" ? choice.finish_reason : null;
  const inputTokens = typeof payload.usage?.prompt_tokens === "number" && payload.usage.prompt_tokens > 0
    ? payload.usage.prompt_tokens
    : estimatedInputTokens;
  const outputTokens = typeof payload.usage?.completion_tokens === "number" && payload.usage.completion_tokens > 0
    ? payload.usage.completion_tokens
    : estimateTokens(typeof content === "string" ? content : "");
  const latencyMs = now() - started;
  if (finishReason === "length" || finishReason === "max_tokens") {
    return fallback("provider-truncated-response", ["provider-truncated-response"], {
      providerCalled: true,
      providerStatus,
      failureCategory: "output-truncated",
      finishReason,
      inputTokens,
      outputTokens,
      latencyMs,
    });
  }

  const context: NarrativeValidationContext = {
    drawnCardIds: input.cardIds,
    direction: input.plan.direction,
    support: input.plan.proposition?.support,
    assumption: input.plan.analysis?.assumption ?? null,
    uncertain: Boolean(input.plan.analysis?.uncertain || input.plan.analysis?.ambiguous),
    synthesisKind: (input.plan as unknown as { synthesis?: { kind?: string } }).synthesis?.kind ?? null,
    actionSupport: input.plan.actionOutcome?.actionSupport ?? null,
    actionNegated: Boolean(input.plan.actionOutcome?.negated),
    directive: Boolean(input.plan.actionOutcome?.directive),
    analysis: input.plan.analysis ?? null,
    proposition: input.plan.proposition ?? null,
  };
  const parsed = typeof content === "string"
    ? parseResultsNarrativeContent(content, context)
    : { ok: false as const, issues: ["empty-response"] };
  if (!parsed.ok) {
    return fallback(
      parsed.issues.includes("empty-response") ? "empty-response" : "validation-failed",
      parsed.issues,
      {
        providerCalled: true,
        providerStatus,
        failureCategory: parsed.issues.includes("empty-response") ? "empty-response" : "schema-validation",
        finishReason,
        inputTokens,
        outputTokens,
        latencyMs,
      },
    );
  }
  return {
    source: "ai",
    answer: parsed.value.answer,
    reading: parsed.value.reading,
    fallback: false,
    meta: {
      model: config.model,
      providerCalled: true,
      providerStatus,
      failureCategory: null,
      finishReason,
      inputTokens,
      outputTokens,
      latencyMs,
    },
  };
}
