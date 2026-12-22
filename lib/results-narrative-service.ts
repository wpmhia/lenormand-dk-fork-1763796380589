import { z } from "zod";
import type { SpreadId } from "@/lib/spread-definitions";
import type { InterpretationPlan } from "./interpretation/schema";
import { buildAiContext, type AiContextInput } from "./interpretation/ai-context";
import {
  parseResultsNarrativeContent,
  RESULTS_NARRATIVE_PROMPT_VERSION,
  RESULTS_NARRATIVE_SYSTEM_PROMPT,
  type NarrativeValidationContext,
  type ResultsNarrative,
} from "./interpretation/results-narrative";
import { estimateProviderTokens, callDeepSeekChat } from "./deepseek-provider";
import { readQuestionUnderstandingConfig, type QuestionUnderstandingConfig } from "./question-understanding-service";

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
  signal?: AbortSignal;
}

const semanticRolesBriefSchema = z.object({
  actor: z.string().nullable(),
  recipient: z.string().nullable(),
  action: z.string().nullable(),
  purpose: z.string().nullable(),
  temporalContext: z.string().nullable(),
  outcome: z.string().nullable().optional(),
});

const focalCardBriefSchema = z.object({
  position: z.number().int().min(1),
  cardId: z.number().int().min(1).max(36),
  name: z.string(),
  basis: z.enum(["significator", "centre", "opening"]),
});

const propositionBriefSchema = z.object({
  desirability: z.enum(["desirable", "undesirable", "neutral"]),
  polarity: z.enum(["affirmative", "negative"]),
  support: z.enum(["supported", "contradicted", "mixed", "unclear"]),
  action: z.string().nullable().optional(),
  desiredOutcome: z.string().nullable().optional(),
  actionSupport: z.enum(["supported", "contradicted", "mixed", "unclear"]).optional(),
  outcomeSupport: z.enum(["supported", "contradicted", "mixed", "unclear"]).optional(),
  negated: z.boolean().optional(),
  directive: z.boolean().optional(),
});

const actionOutcomeBriefSchema = z.object({
  proposedAction: z.string().nullable(),
  desiredOutcome: z.string().nullable(),
  actionSupport: z.enum(["supported", "contradicted", "mixed", "unclear"]),
  outcomeSupport: z.enum(["supported", "contradicted", "mixed", "unclear"]),
  negated: z.boolean(),
  directive: z.boolean(),
});

export const resultsNarrativeBriefSchema = z.object({
  question: z.object({
    original: z.string().min(1).max(4000),
    normalized: z.string().nullable(),
    requestedAnswerType: z.string().nullable(),
    subject: z.string().nullable(),
    subjects: z.array(z.string()),
    intent: z.string().nullable(),
    intents: z.array(z.string()),
    semanticTarget: z.string().nullable(),
    propositionText: z.string().nullable(),
    propositionKind: z.string().nullable(),
    isProposition: z.boolean(),
    propositionDesirability: z.string().nullable(),
    propositionConcepts: z.array(z.string()),
    actionPhrase: z.string().nullable(),
    actionStance: z.string().nullable(),
    negation: z.boolean(),
    negationScope: z.string().nullable(),
    conditional: z.boolean(),
    modality: z.string().nullable(),
    uncertain: z.boolean(),
    assumption: z.string().nullable(),
    temporalOrientation: z.string().nullable(),
    temporalContext: z.string().nullable(),
    timeframe: z.string().nullable(),
    temporalAspect: z.string().nullable(),
    alternatives: z.array(z.string()),
    semanticRoles: semanticRolesBriefSchema.nullable(),
    geographicConstraints: z.array(z.string()),
    reportedFacts: z.array(z.string()),
    embeddedAssumptions: z.array(z.string()),
    unresolvedAmbiguities: z.array(z.string()),
    missingInformation: z.array(z.string()),
  }),
  spread: z.object({
    id: z.string().min(1),
    cardCount: z.number().int().min(1).max(36),
  }),
  cards: z.array(
    z.object({
      position: z.number().int().min(1).max(36),
      name: z.string().min(1),
      contextualMeaning: z.string().min(1),
      traditionalMeaning: z.string().min(1),
      effectivePolarity: z.string().min(1),
    }),
  ).min(1).max(36),
  selectedCombinations: z.array(
    z.object({
      positions: z.string().regex(/^\d+(?:-\d+)+$/),
      cards: z.string().min(1),
      relation: z.string().min(1),
      directionBand: z.string().min(1),
      meaning: z.string().min(1),
    }),
  ).max(24),
  selectedTriples: z.array(
    z.object({
      positions: z.string().regex(/^\d+(?:-\d+){2,}$/),
      cards: z.string().min(1),
      relation: z.string().min(1),
      direction: z.string().min(1),
      provenance: z.string().min(1),
    }),
  ).max(12),
  interpretation: z.object({
    direction: z.enum(["favourable", "mixed", "unfavourable", "unclear"]),
    primaryTheme: z.string().nullable(),
    focalCard: focalCardBriefSchema.nullable(),
    proposition: propositionBriefSchema.nullable(),
    evidenceRoles: z.object({
      obstruction: z.string().nullable(),
      resolution: z.string().nullable(),
      mitigation: z.string().nullable(),
      renewal: z.string().nullable(),
    }),
    dominant: z.string().nullable(),
    supporting: z.array(z.string()),
    contradicting: z.array(z.string()),
    unresolved: z.array(z.string()),
    synthesis: z.object({
      focus: z.string().nullable(),
      summary: z.string().nullable(),
      kind: z.string().nullable(),
      relation: z.string().nullable(),
      direction: z.string(),
    }).nullable(),
    conclusion: z.string().nullable(),
    answerMode: z.string().nullable(),
    modality: z.string().nullable(),
    possibility: z.boolean(),
    recommendation: z.boolean(),
    presentState: z.boolean(),
    actionOutcome: actionOutcomeBriefSchema.nullable(),
    guidance: z.object({
      approach: z.string(),
      basis: z.string().nullable(),
      caution: z.string().nullable(),
      actionSupport: z.enum(["supported", "contradicted", "mixed", "unclear"]).nullable(),
      outcomeSupport: z.enum(["supported", "contradicted", "mixed", "unclear"]).nullable(),
      negated: z.boolean(),
      directive: z.boolean(),
    }).nullable(),
  }),
}).superRefine((brief, ctx) => {
  if (brief.cards.length !== brief.spread.cardCount) {
    ctx.addIssue({
      code: "custom",
      path: ["cards"],
      message: "card count must match spread cardCount",
    });
  }
  const seenPositions = new Set<number>();
  for (const card of brief.cards) {
    if (seenPositions.has(card.position)) {
      ctx.addIssue({ code: "custom", path: ["cards"], message: "duplicate card position" });
    }
    seenPositions.add(card.position);
    if (card.position > brief.spread.cardCount) {
      ctx.addIssue({ code: "custom", path: ["cards"], message: "card position out of bounds" });
    }
  }
});

export type ResultsNarrativeBrief = z.infer<typeof resultsNarrativeBriefSchema>;

export function buildResultsNarrativeBrief(input: ResultsNarrativeInput): ResultsNarrativeBrief {
  const plan = input.plan;
  const contextInput: AiContextInput = {
    spreadId: input.spreadId,
    question: input.question,
    cardIds: input.cardIds,
    significatorPreference: input.significatorPreference ?? "both",
    analysis: input.plan.analysis ?? input.analysis ?? null,
    plan,
  };
  const context = buildAiContext(contextInput);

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
  const addPositions = (positions: readonly number[] | undefined) => {
    if (!positions || positions.length < 2) return;
    if (positions.length === 2) {
      const pair = comboByPair.get(pairKey([...positions]));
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

  if (plan.dominant?.positions) addPositions(plan.dominant.positions);
  for (const list of [plan.combinations, plan.supporting, plan.contradicting, plan.secondary]) {
    for (const item of list) addPositions(item.positions);
  }
  for (const evidence of plan.synthesis?.evidence ?? []) addPositions(evidence.positions);
  for (const card of [
    plan.synthesis?.obstruction,
    plan.synthesis?.resolution,
    plan.synthesis?.mitigation,
    plan.synthesis?.opportunity,
    plan.synthesis?.closure,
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
      synthesis: plan.synthesis
        ? {
            focus: plan.synthesis.focus,
            summary: plan.synthesis.summary,
            kind: plan.synthesis.kind,
            relation: plan.synthesis.relation,
            direction: plan.synthesis.direction,
          }
        : null,
      conclusion: plan.conclusion?.summary ?? plan.conclusion?.key ?? null,
      answerMode: plan.answerShape?.mode ?? null,
      modality: plan.answerShape?.modality ?? plan.analysis.modality ?? null,
      possibility: plan.answerShape?.possibility ?? plan.analysis.modality === "possibility",
      recommendation: plan.answerShape?.recommendation ?? plan.analysis.modality === "recommendation",
      presentState: plan.answerShape?.presentState ?? false,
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

  let brief: ResultsNarrativeBrief;
  try {
    const parsedBrief = resultsNarrativeBriefSchema.safeParse(buildResultsNarrativeBrief(input));
    if (!parsedBrief.success) throw new Error("invalid-brief");
    brief = parsedBrief.data;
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
  const estimatedInputTokens =
    estimateProviderTokens(system) + estimateProviderTokens(user);
  const timeoutMs = deps.timeoutMs ?? (deps.config ? config.timeoutMs : Math.min(18_000, Math.max(config.timeoutMs, 15_000)));
  const maxOutputTokens = deps.maxOutputTokens ?? Math.min(1200, Math.max(config.maxOutputTokens, 900));
  const providerResult = await callDeepSeekChat({
    config: {
      apiKey: config.apiKey,
      baseUrl: config.baseUrl,
      model: config.model,
      thinking: config.thinking,
    },
    systemPrompt: system,
    userPrompt: user,
    maxOutputTokens,
    timeoutMs,
    temperature: 0.4,
    fetchImpl: deps.fetchImpl,
    now,
    signal: deps.signal,
  });
  const metrics = providerResult.metrics;
  if (!providerResult.ok) {
    return fallback(providerResult.reason, providerResult.issues, {
      providerCalled: metrics.providerCalled,
      providerStatus: metrics.providerStatus,
      failureCategory: providerResult.failureCategory,
      finishReason: metrics.finishReason,
      inputTokens: metrics.inputTokens,
      outputTokens: metrics.outputTokens,
      latencyMs: metrics.latencyMs,
    });
  }

  const finishReason = metrics.finishReason;
  if (finishReason === "length" || finishReason === "max_tokens") {
    return fallback("provider-truncated-response", ["provider-truncated-response"], {
      providerCalled: true,
      providerStatus: metrics.providerStatus,
      failureCategory: "output-truncated",
      finishReason,
      inputTokens: metrics.inputTokens,
      outputTokens: metrics.outputTokens,
      latencyMs: metrics.latencyMs,
    });
  }
  if (!providerResult.content) {
    return fallback("empty-response", ["empty-response"], {
      providerCalled: true,
      providerStatus: metrics.providerStatus,
      failureCategory: "empty-response",
      finishReason,
      inputTokens: metrics.inputTokens,
      outputTokens: metrics.outputTokens,
      latencyMs: metrics.latencyMs,
    });
  }

  const context: NarrativeValidationContext = {
    drawnCardIds: input.cardIds,
    direction: input.plan.direction,
    support: input.plan.proposition?.support,
    assumption: input.plan.analysis?.assumption ?? null,
    uncertain: Boolean(input.plan.analysis?.uncertain || input.plan.analysis?.ambiguous),
    synthesisKind: input.plan.synthesis?.kind ?? null,
    actionSupport: input.plan.actionOutcome?.actionSupport ?? null,
    actionNegated: Boolean(input.plan.actionOutcome?.negated),
    directive: Boolean(input.plan.actionOutcome?.directive),
    analysis: input.plan.analysis,
    proposition: input.plan.proposition,
  };
  const parsed: { ok: true; value: ResultsNarrative } | { ok: false; issues: string[] } =
    parseResultsNarrativeContent(providerResult.content, context);
  if (!parsed.ok) {
    return fallback(
      parsed.issues.includes("empty-response") ? "empty-response" : "validation-failed",
      parsed.issues,
      {
        providerCalled: true,
        providerStatus: metrics.providerStatus,
        failureCategory: parsed.issues.includes("empty-response") ? "empty-response" : "schema-validation",
        finishReason,
        inputTokens: metrics.inputTokens,
        outputTokens: metrics.outputTokens,
        latencyMs: metrics.latencyMs,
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
      providerStatus: metrics.providerStatus,
      failureCategory: null,
      finishReason,
      inputTokens: metrics.inputTokens,
      outputTokens: metrics.outputTokens,
      latencyMs: metrics.latencyMs,
    },
  };
}
