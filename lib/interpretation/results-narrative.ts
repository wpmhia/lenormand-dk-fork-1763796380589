import { CARD_PROFILES } from "./knowledge/cards";
import type { InterpretationPlan } from "./schema";

export const RESULTS_NARRATIVE_PROMPT_VERSION = "lenormand.results-answer.v7";

/** DeepSeek returns only the short Answer; the native engine owns the extended explanation. */
export interface ResultsNarrative {
  answer: string;
}

export interface NarrativeValidationContext {
  drawnCardIds?: number[];
  direction?: string;
  support?: string;
  assumption?: string | null;
  uncertain?: boolean;
  synthesisKind?: string | null;
  actionSupport?: string | null;
  actionNegated?: boolean;
  directive?: boolean;
  analysis?: InterpretationPlan["analysis"] | null;
  proposition?: InterpretationPlan["proposition"] | null;
}

const UNSUPPORTED_CERTAINTY =
  /\b(?:guaranteed|guarantees?|will definitely|certainly will|will certainly|is certain to|are certain to|bound to|cannot fail|100%\s*(?:certain|sure)|proves?)\b/i;
const NEGATED_CERTAINTY =
  /\b(?:not|no|never|nothing|cannot|can't|doesn't|don't|won't|without|uncertain|unclear|may|might|could|possible|possibly|whether|if)\b/i;
const UNCERTAIN_FACT_MARKERS =
  /\b(?:whether|if|not|cannot|can't|doesn't|don't|does not|do not|no proof|not proof|not evidence|cannot establish|cannot say|cannot confirm|cannot determine|unknown|uncertain|unclear|possible|might|may|could)\b/i;
const UNSUPPORTED_FACTUAL_CLAIM =
  /\b(?:he|she|they|your partner|your husband|your wife|your boyfriend|your girlfriend|your ex)\s+(?:is|are|was|were|has|have|had)\s+(?:definitely\s+|clearly\s+)?(?:being\s+)?(?:lying|lied|cheated|cheating|stealing|stolen|hiding something|pregnant|married|having an affair|unfaithful|betraying you|in love with you|in contact with you)\b/i;

function sentencesOf(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\n+/).map((sentence) => sentence.trim()).filter(Boolean);
}
function hasUnsupportedCertainty(text: string): boolean {
  return sentencesOf(text).some(
    (sentence) => UNSUPPORTED_CERTAINTY.test(sentence) && !NEGATED_CERTAINTY.test(sentence),
  );
}
function hasUnsupportedFactualClaim(text: string): boolean {
  return sentencesOf(text).some(
    (sentence) => UNSUPPORTED_FACTUAL_CLAIM.test(sentence) && !UNCERTAIN_FACT_MARKERS.test(sentence),
  );
}

export const RESULTS_NARRATIVE_SYSTEM_PROMPT = [
  "You articulate only the short Answer at the top of a traditional Lenormand reading.",
  "The native Lenormand deterministic engine has already understood the question and completely interpreted the cards, positions, combinations, direction, conclusion, action guidance, uncertainty and extended explanation. Never reinterpret the cards, re-evaluate evidence, invent relationships or change the conclusion.",
  "Write two or three sentences in warm, elegant, personal and natural English with a warm, elegant, discreet and emotionally engaging voice with the calm warmth of Élise Laurent. Answer the user's question directly and faithfully preserve the supplied conclusion, nuance and uncertainty. Avoid repetitive paragraphs, mechanical card definitions and formulaic checklists.",
  "Preserve modality precisely: a possibility question asks whether something can happen (never turn an unsettled or unclear possibility into a flat negative verdict); a prediction asks for likely direction; a present-state proposition asks about current conditions; a recommendation offers advice without pretending certainty.",
  "Use personal names exactly as supplied, including unfamiliar or culturally specific names, and never discuss entity classification. Never invent evidence, cards, events, facts or certainty; never state another person's undisclosed intentions, infidelity, deception, location or medical condition as fact.",
  'Return strict JSON only with exactly one string key: {"answer":"..."}. Do not write an extended reading or explanation, and return nothing before or after the JSON object.',
].join(" ");

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Validate essential response structure and material contradictions only. Stylistic
 * preferences and arbitrary keyword lists are deliberately not enforced.
 */
export function validateResultsNarrative(
  value: unknown,
  context: NarrativeValidationContext = {},
): { ok: true; value: ResultsNarrative } | { ok: false; issues: string[] } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, issues: ["response-not-object"] };
  }
  const record = value as Record<string, unknown>;
  const answer = typeof record.answer === "string" ? record.answer.trim() : "";
  const issues: string[] = [];

  if (!answer) issues.push("answer-missing");
  if (answer.length > 0 && answer.length < 8) issues.push("answer-too-short");
  if (answer.length > 1200) issues.push("answer-too-long");

  if (hasUnsupportedCertainty(answer)) issues.push("unsupported-certainty");
  if (hasUnsupportedFactualClaim(answer)) issues.push("unsupported-factual-claim");

  if (context.drawnCardIds && context.drawnCardIds.length > 0) {
    const drawn = new Set(context.drawnCardIds);
    const drawnNames = new Set(
      [...drawn].map((id) => CARD_PROFILES[id]?.name).filter((name): name is string => Boolean(name)),
    );
    for (const [id, profile] of Object.entries(CARD_PROFILES)) {
      if (drawn.has(Number(id))) continue;
      const name = profile?.name;
      if (!name || drawnNames.has(name)) continue;
      if (new RegExp(`\\b${escapeRegExp(name)}\\b`).test(answer)) {
        issues.push("invented-card-reference");
        break;
      }
    }
  }

  const negatedActionConsistent =
    Boolean(context.directive && context.actionNegated && context.actionSupport && context.actionSupport !== "supported") &&
    /^no\b[^.?!]*(?:\bnot\b|n't|\bavoid\b|\brefrain\b|\bstop\b|\bwithout\b)/i.test(answer);
  if (
    context.support === "supported" &&
    /^(?:no(?:\s*[,.!:;—–-]|\s+(?:you|it|this|that|the\s+cards|there|definitely)\b)|not\b|cannot\b|won't\b)/i.test(answer) &&
    !negatedActionConsistent
  ) {
    issues.push("contradicts-plan-support");
  }
  if (
    context.support === "contradicted" &&
    /^(?:yes(?:\s*[,.!:;—–-]|\s+(?:you|it|this|that|the\s+cards|there|definitely|absolutely)\b)|definitely\b|absolutely\b)/i.test(answer)
  ) {
    issues.push("contradicts-plan-support");
  }
  if (
    (context.direction === "unfavourable" || context.synthesisKind === "closure" || context.synthesisKind === "obstruction") &&
    /(?<!not\s)\b(?:clearly|completely|entirely)\s+(?:favourable|positive|easy|open)\b/i.test(answer)
  ) {
    issues.push("contradicts-plan-direction");
  }
  if (
    (context.direction === "favourable" || context.synthesisKind === "support" || context.synthesisKind === "resolution") &&
    /(?<!not\s)\b(?:clearly|completely|entirely)\s+(?:unfavourable|negative|blocked|hopeless)\b/i.test(answer)
  ) {
    issues.push("contradicts-plan-direction");
  }
  if (context.directive && context.actionSupport) {
    if (!context.actionNegated && context.actionSupport !== "supported" && /^yes\b/i.test(answer)) {
      issues.push("contradicts-action-assessment");
    }
    if (context.actionNegated && context.actionSupport === "supported" && /^yes\b/i.test(answer)) {
      issues.push("contradicts-action-assessment");
    }
  }

  if (issues.length) return { ok: false, issues: [...new Set(issues)] };
  return { ok: true, value: { answer } };
}

export function parseResultsNarrativeContent(
  content: string,
  context: NarrativeValidationContext = {},
): { ok: true; value: ResultsNarrative } | { ok: false; issues: string[] } {
  let raw = content.trim();
  if (!raw) return { ok: false, issues: ["empty-response"] };
  raw = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, issues: ["response-not-json"] };
  }
  return validateResultsNarrative(parsed, context);
}
