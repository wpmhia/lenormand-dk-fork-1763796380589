import { z } from "zod";
import type { SpreadId } from "@/lib/spread-definitions";
import type { InterpretationPlan } from "./interpretation/schema";
import { CARD_PROFILES } from "./interpretation/knowledge/cards";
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

/** Short Answer only: 2–3 sentences plus the JSON wrapper fit comfortably in this budget. */
export const DEFAULT_RESULTS_ANSWER_MAX_OUTPUT_TOKENS = 280;
export const MAX_RESULTS_ANSWER_OUTPUT_TOKENS = 400;
export const MIN_RESULTS_ANSWER_OUTPUT_TOKENS = 180;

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

const rolesBriefSchema = z.object({
  actor: z.string().nullable(),
  recipient: z.string().nullable(),
  action: z.string().nullable(),
  purpose: z.string().nullable(),
  temporalContext: z.string().nullable(),
  outcome: z.string().nullable().optional(),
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

export const resultsNarrativeBriefSchema = z.object({
  question: z.object({
    original: z.string().min(1).max(4000),
    normalized: z.string().nullable(),
    requestedAnswerType: z.string().nullable(),
    subject: z.string().nullable(),
    intent: z.string().nullable(),
    semanticTarget: z.string().nullable(),
    propositionText: z.string().nullable(),
    propositionKind: z.string().nullable(),
    propositionDesirability: z.string().nullable(),
    propositionConcepts: z.array(z.string()),
    isProposition: z.boolean(),
    modality: z.string().nullable(),
    temporalOrientation: z.string().nullable(),
    temporalContext: z.string().nullable(),
    timeframe: z.string().nullable(),
    negation: z.boolean(),
    conditional: z.boolean(),
    alternatives: z.array(z.string()),
    uncertain: z.boolean(),
    assumption: z.string().nullable(),
    semanticRoles: rolesBriefSchema.nullable(),
  }),
  spread: z.object({
    id: z.string().min(1),
    cardCount: z.number().int().min(1).max(36),
  }),
  cards: z
    .array(
      z.object({
        position: z.number().int().min(1).max(36),
        name: z.string().min(1),
      }),
    )
    .min(1)
    .max(36),
  interpretation: z.object({
    direction: z.enum(["favourable", "mixed", "unfavourable", "unclear"]),
    primaryTheme: z.string().nullable(),
    focalCard: z
      .object({
        position: z.number().int().min(1),
        name: z.string(),
        basis: z.enum(["significator", "centre", "opening"]),
      })
      .nullable(),
    proposition: propositionBriefSchema.nullable(),
    synthesis: z
      .object({
        kind: z.string(),
        relation: z.string().nullable(),
        focus: z.string(),
        summary: z.string(),
        direction: z.string(),
      })
      .nullable(),
    conclusion: z.string().nullable(),
    answerShape: z
      .object({
        mode: z.string(),
        modality: z.string().nullable(),
        possibility: z.boolean(),
        recommendation: z.boolean(),
        presentState: z.boolean(),
        compound: z.boolean(),
        compoundYesNo: z.boolean(),
        temporalDescription: z.boolean(),
        timingChoice: z.boolean(),
        contactDecision: z.boolean(),
        relationshipAdvice: z.boolean(),
      })
      .nullable(),
    actionOutcome: z
      .object({
        proposedAction: z.string().nullable(),
        desiredOutcome: z.string().nullable(),
        actionSupport: z.enum(["supported", "contradicted", "mixed", "unclear"]),
        outcomeSupport: z.enum(["supported", "contradicted", "mixed", "unclear"]),
        negated: z.boolean(),
        directive: z.boolean(),
      })
      .nullable(),
    guidance: z
      .object({
        approach: z.string(),
        basis: z.string().nullable(),
        caution: z.string().nullable(),
      })
      .nullable(),
    unresolved: z.array(z.string()),
  }),
}).superRefine((brief, ctx) => {
  if (brief.cards.length !== brief.spread.cardCount) {
    ctx.addIssue({ code: "custom", path: ["cards"], message: "card count must match spread cardCount" });
  }
  const positions = new Set<number>();
  for (const card of brief.cards) {
    if (positions.has(card.position)) {
      ctx.addIssue({ code: "custom", path: ["cards"], message: "duplicate card position" });
    }
    positions.add(card.position);
    if (card.position > brief.spread.cardCount) {
      ctx.addIssue({ code: "custom", path: ["cards"], message: "card position out of bounds" });
    }
  }
});

export type ResultsNarrativeBrief = z.infer<typeof resultsNarrativeBriefSchema>;

/**
 * Compact authoritative brief. The native plan already contains the interpretation; the
 * provider receives only what it needs to phrase the short Answer, keeping token costs low.
 */
export function buildResultsNarrativeBrief(input: ResultsNarrativeInput): ResultsNarrativeBrief {
  const plan = input.plan;
  const analysis = plan.analysis;
  return {
    question: {
      original: analysis.originalQuestion ?? input.question,
      normalized: analysis.normalizedQuestion ?? null,
      requestedAnswerType: analysis.requestedAnswerType ?? null,
      subject: analysis.subject,
      intent: analysis.intent,
      semanticTarget: analysis.semanticTarget ?? null,
      propositionText: analysis.propositionText ?? null,
      propositionKind: analysis.propositionKind ?? null,
      propositionDesirability: analysis.propositionDesirability ?? null,
      propositionConcepts: analysis.propositionConcepts ?? [],
      isProposition: Boolean(analysis.isProposition),
      modality: analysis.modality ?? null,
      temporalOrientation: analysis.temporalOrientation ?? null,
      temporalContext: analysis.temporalContext ?? null,
      timeframe: analysis.timeframe ?? null,
      negation: Boolean(analysis.negation),
      conditional: Boolean(analysis.conditional),
      alternatives: analysis.alternatives ?? [],
      uncertain: Boolean(analysis.uncertain || analysis.ambiguous),
      assumption: analysis.assumption,
      semanticRoles: analysis.semanticRoles ?? null,
    },
    spread: {
      id: input.spreadId,
      cardCount: input.cardIds.length,
    },
    cards: input.cardIds.map((cardId, index) => ({
      position: index + 1,
      name: CARD_PROFILES[cardId]?.name ?? `Card ${cardId}`,
    })),
    interpretation: {
      direction: plan.direction,
      primaryTheme: plan.primaryTheme.label || null,
      focalCard: plan.focalCard
        ? {
            position: plan.focalCard.position,
            name: plan.focalCard.name,
            basis: plan.focalCard.basis,
          }
        : null,
      proposition: plan.proposition
        ? {
            desirability: plan.proposition.desirability,
            polarity: plan.proposition.polarity,
            support: plan.proposition.support,
            action: plan.proposition.action ?? null,
            desiredOutcome: plan.proposition.desiredOutcome ?? null,
            actionSupport: plan.proposition.actionSupport,
            outcomeSupport: plan.proposition.outcomeSupport,
            negated: plan.proposition.negated,
            directive: plan.proposition.directive,
          }
        : null,
      synthesis: plan.synthesis
        ? {
            kind: plan.synthesis.kind,
            relation: plan.synthesis.relation,
            focus: plan.synthesis.focus,
            summary: plan.synthesis.summary,
            direction: plan.synthesis.direction,
          }
        : null,
      conclusion: plan.conclusion.summary ?? plan.conclusion.key ?? null,
      answerShape: plan.answerShape
        ? {
            mode: plan.answerShape.mode,
            modality: plan.answerShape.modality,
            possibility: plan.answerShape.possibility,
            recommendation: plan.answerShape.recommendation,
            presentState: plan.answerShape.presentState,
            compound: plan.answerShape.compound,
            compoundYesNo: plan.answerShape.compoundYesNo,
            temporalDescription: plan.answerShape.temporalDescription,
            timingChoice: plan.answerShape.timingChoice,
            contactDecision: plan.answerShape.contactDecision,
            relationshipAdvice: plan.answerShape.relationshipAdvice,
          }
        : null,
      actionOutcome: plan.actionOutcome ?? null,
      guidance: plan.guidance
        ? {
            approach: plan.guidance.approach,
            basis: plan.guidance.basis,
            caution: plan.guidance.caution,
          }
        : null,
      unresolved: plan.unresolved,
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
    "AUTHORITATIVE BRIEF (native Lenormand conclusion; phrase only the short Answer):",
    JSON.stringify(brief),
    "",
    'Return only the JSON object {"answer":"..."} in two or three sentences of natural English.',
  ].join("\n");
  const timeoutMs = deps.timeoutMs ?? (deps.config ? config.timeoutMs : Math.min(18_000, Math.max(config.timeoutMs, 15_000)));
  const maxOutputTokens = Math.min(
    MAX_RESULTS_ANSWER_OUTPUT_TOKENS,
    Math.max(
      MIN_RESULTS_ANSWER_OUTPUT_TOKENS,
      deps.maxOutputTokens ?? DEFAULT_RESULTS_ANSWER_MAX_OUTPUT_TOKENS,
    ),
  );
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
    temperature: 0.35,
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
