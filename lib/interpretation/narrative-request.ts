import { z } from "zod";
import { getDefinition, type SpreadId } from "@/lib/spread-definitions";
import {
  interpretationPlanSchema,
  type EvidenceRef,
  type InterpretationPlan,
} from "./schema";

export const narrativeSpreadIds = [
  "single-card",
  "daily-card",
  "sentence-3",
  "sentence-5",
  "comprehensive",
  "grand-tableau",
] as const satisfies readonly SpreadId[];

export const narrativeRequestEnvelopeSchema = z.object({
  spreadId: z.enum(narrativeSpreadIds),
  question: z.string().min(1).max(4000),
  cardIds: z.array(z.number().int().min(1).max(36)).min(1).max(36),
  significatorPreference: z.enum(["woman", "man", "both"]).optional(),
  plan: z.unknown(),
});

export type NarrativeRequestEnvelope = z.infer<typeof narrativeRequestEnvelopeSchema>;

export function validateNarrativeRequestShape(
  request: NarrativeRequestEnvelope,
): string[] {
  const issues: string[] = [];
  const definition = getDefinition(request.spreadId);
  if (!definition) {
    issues.push(`unsupported-spread:${request.spreadId}`);
    return issues;
  }
  if (request.cardIds.length !== definition.cardCount) {
    issues.push(`invalid-card-count:${request.cardIds.length}:expected-${definition.cardCount}`);
  }
  if (new Set(request.cardIds).size !== request.cardIds.length) {
    issues.push("duplicate-card-id");
  }
  return issues;
}

function validateEvidenceRef(
  ref: EvidenceRef,
  cardIds: number[],
  path: string,
  issues: string[],
): void {
  if (ref.cards.length === 0 || ref.cards.length !== ref.positions.length) {
    issues.push(`${path}:card-position-length`);
    return;
  }
  const seen = new Set<number>();
  for (let index = 0; index < ref.positions.length; index += 1) {
    const position = ref.positions[index]!;
    const cardId = ref.cards[index]!;
    if (!Number.isInteger(position) || position < 1 || position > cardIds.length) {
      issues.push(`${path}:position-out-of-bounds:${position}`);
      continue;
    }
    if (seen.has(position)) issues.push(`${path}:duplicate-position:${position}`);
    seen.add(position);
    if (cardIds[position - 1] !== cardId) {
      issues.push(`${path}:card-position-mismatch:${position}`);
    }
  }
}

function validateCombinationEvidence(
  combination: InterpretationPlan["combinations"][number],
  cardIds: number[],
  path: string,
  issues: string[],
): void {
  validateEvidenceRef(combination.evidence, cardIds, `${path}.evidence`, issues);
  if (combination.cardIds.length !== combination.positions.length) {
    issues.push(`${path}:card-position-length`);
  }
  const positions = new Set<number>();
  for (let index = 0; index < combination.positions.length; index += 1) {
    const position = combination.positions[index]!;
    const cardId = combination.cardIds[index]!;
    if (position < 1 || position > cardIds.length) {
      issues.push(`${path}:position-out-of-bounds:${position}`);
      continue;
    }
    if (positions.has(position)) issues.push(`${path}:duplicate-position:${position}`);
    positions.add(position);
    if (cardIds[position - 1] !== cardId) {
      issues.push(`${path}:card-position-mismatch:${position}`);
    }
  }
}

function validateSynthesisCard(
  card: NonNullable<InterpretationPlan["synthesis"]>["obstruction"],
  cardIds: number[],
  path: string,
  issues: string[],
): void {
  if (!card) return;
  if (card.position < 1 || card.position > cardIds.length) {
    issues.push(`${path}:position-out-of-bounds:${card.position}`);
  } else if (cardIds[card.position - 1] !== card.cardId) {
    issues.push(`${path}:card-position-mismatch:${card.position}`);
  }
}

/**
 * Validate that every card, position and evidence reference in a client-submitted
 * interpretation plan matches the separately submitted spread and drawn card order.
 * This rejects forged or internally inconsistent plans without re-interpreting cards.
 */
export function validateNarrativePlanConsistency(
  plan: InterpretationPlan,
  request: {
    spreadId: string;
    question: string;
    cardIds: number[];
  },
): string[] {
  const issues = validateNarrativeRequestShape({
    spreadId: request.spreadId as NarrativeRequestEnvelope["spreadId"],
    question: request.question,
    cardIds: request.cardIds,
    plan: plan,
  });
  if (plan.spreadId !== request.spreadId) issues.push("plan-spread-mismatch");
  if (plan.question !== request.question) issues.push("plan-question-mismatch");
  if (plan.focalCard.position < 1 || plan.focalCard.position > request.cardIds.length) {
    issues.push("focal-card-position-out-of-bounds");
  } else if (request.cardIds[plan.focalCard.position - 1] !== plan.focalCard.cardId) {
    issues.push("focal-card-id-mismatch");
  }
  for (const [role, ref] of Object.entries(plan.evidenceRoles)) {
    if (ref) validateEvidenceRef(ref, request.cardIds, `evidenceRoles.${role}`, issues);
  }
  if (plan.dominant) {
    validateCombinationEvidence(plan.dominant, request.cardIds, "dominant", issues);
  }
  for (const key of ["combinations", "supporting", "contradicting", "secondary"] as const) {
    plan[key].forEach((combination, index) => {
      validateCombinationEvidence(
        combination,
        request.cardIds,
        `${key}.${index}`,
        issues,
      );
    });
  }
  for (const [index, ref] of plan.conclusion.evidence.entries()) {
    validateEvidenceRef(ref, request.cardIds, `conclusion.evidence.${index}`, issues);
  }
  if (plan.synthesis) {
    for (const [index, ref] of plan.synthesis.evidence.entries()) {
      validateEvidenceRef(ref, request.cardIds, `synthesis.evidence.${index}`, issues);
    }
    validateSynthesisCard(plan.synthesis.obstruction, request.cardIds, "synthesis.obstruction", issues);
    validateSynthesisCard(plan.synthesis.resolution, request.cardIds, "synthesis.resolution", issues);
    validateSynthesisCard(plan.synthesis.mitigation, request.cardIds, "synthesis.mitigation", issues);
    validateSynthesisCard(plan.synthesis.opportunity, request.cardIds, "synthesis.opportunity", issues);
    validateSynthesisCard(plan.synthesis.closure, request.cardIds, "synthesis.closure", issues);
    plan.synthesis.laterSupport.forEach((card, index) => {
      validateSynthesisCard(card, request.cardIds, `synthesis.laterSupport.${index}`, issues);
    });
    plan.synthesis.supportive.forEach((card, index) => {
      validateSynthesisCard(card, request.cardIds, `synthesis.supportive.${index}`, issues);
    });
  }
  for (const [clauseIndex, clause] of (plan.compoundClauses ?? []).entries()) {
    for (const [hitGroup, hits] of [
      ["hits", clause.hits],
      ["conditionHits", clause.conditionHits],
      ["outcomeHits", clause.outcomeHits],
    ] as const) {
      hits.forEach((hit, index) => {
        const path = `compoundClauses.${clauseIndex}.${hitGroup}.${index}`;
        if (hit.card.position < 1 || hit.card.position > request.cardIds.length) {
          issues.push(`${path}:position-out-of-bounds:${hit.card.position}`);
        } else if (request.cardIds[hit.card.position - 1] !== hit.card.cardId) {
          issues.push(`${path}:card-position-mismatch:${hit.card.position}`);
        }
      });
    }
  }
  return [...new Set(issues)];
}

export { interpretationPlanSchema };
