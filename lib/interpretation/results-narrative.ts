import { CARD_PROFILES } from "./knowledge/cards";
import type { InterpretationPlan } from "./schema";

export const RESULTS_NARRATIVE_PROMPT_VERSION = "lenormand.results-narrative.v5";

export interface ResultsNarrative {
  answer: string;
  reading: string;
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
  /** Full authoritative semantic contract preserved from question understanding through the plan. */
  analysis?: InterpretationPlan["analysis"] | null;
  proposition?: InterpretationPlan["proposition"] | null;
}

export interface NarrativeIssue {
  code: string;
}

const INTERNAL_TERMS =
  /\b(?:interpretation plan|dominant evidence|supporting evidence|contradicting evidence|evidenceRoles|semanticRoles|requested answer type|semanticTarget|answerShape|synthesis kind|relation graph|triple-[a-z-]+|adjacent-pair|proposition support|native reading|fallback|DeepSeek|AI model)\b/i;
const ENTITY_UNCERTAINTY_META =
  /\b(?:cannot (?:confirm|determine|verify|know) (?:exactly )?(?:who|what|which)|(?:unfamiliar|unrecognized|unknown) (?:name|person|entity)|entity (?:classification|type)|whether .+ is (?:a )?(?:person|place|name)|who or what .+ (?:refers|means))\b/i;

const CERTAINTY_MARKERS =
  /\b(?:guaranteed|guarantees?|will definitely|certainly will|will certainly|is certain to|are certain to|bound to|cannot fail|100%\s*(?:certain|sure)|proves?)\b/i;
const NEGATED_CERTAINTY =
  /\b(?:not|no|never|nothing|cannot|can't|doesn't|don't|won't|without|uncertain|unclear|may|might|could|possible|possibly|whether|if)\b/i;

const UNSUPPORTED_INFIDELITY =
  /\b(?:he|she|they|your partner|your husband|your wife|your boyfriend|your girlfriend|your ex)\s+(?:is|are)\s+(?:definitely\s+|clearly\s+)?(?:being\s+)?(?:cheating|unfaithful|having an affair|betraying you)\b/i;
const UNCERTAIN_FACT_MARKERS =
  /\b(?:whether|if|not|cannot|can't|doesn't|don't|does not|do not|no proof|not proof|not evidence|cannot establish|cannot say|cannot confirm|unknown|uncertain|unclear|possible|might|may|could)\b/i;

function sentencesOf(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\n+/).map((sentence) => sentence.trim()).filter(Boolean);
}
function hasUnsupportedCertainty(text: string): boolean {
  return sentencesOf(text).some(
    (sentence) => CERTAINTY_MARKERS.test(sentence) && !NEGATED_CERTAINTY.test(sentence),
  );
}
function hasUnsupportedInfidelityClaim(text: string): boolean {
  return sentencesOf(text).some(
    (sentence) => UNSUPPORTED_INFIDELITY.test(sentence) && !UNCERTAIN_FACT_MARKERS.test(sentence),
  );
}
const MISSTATED_QUESTION_NEGATION =
  /\b(?:question (?:is|seems|looks) (?:framed |phrased )?(?:negatively|as a negative)|framed around something not happening|because the question asks what will not happen|the wording turns on something not happening)\b/i;

export const RESULTS_NARRATIVE_SYSTEM_PROMPT = [
  "You are a professional Lenormand reader writing the final Answer and Reading sections for an existing, authoritative card reading.",
  "Act exclusively as a narrative writer. The supplied Interpretation Brief is the single source of truth: the native engine has already understood the question, selected the evidence, determined the cards, combinations, direction, conclusion and uncertainty. Do not reinterpret the cards, reclassify the question, change semantic roles, recalculate relationships, select or rank evidence, or change the conclusion, direction or uncertainty.",
  "Preserve the supplied authoritative semantic contract exactly: the literal proposition and proposition kind, actor, recipient, proposed action, purpose and questioned outcome remain separate, negation and its scope are not moved, conditional/hypothetical possibility is not stated as fact, temporal orientation/aspect/timeframe and geographic constraints are kept, reported background facts are not turned into established conclusions, and an unfavourable outcome never implies that a proposed action is endorsed or that an outcome is guaranteed.",
  "Write fluent, natural, professional English for a real person in a warm, elegant, discreet and emotionally engaging voice, with subtle intimacy where appropriate. Avoid repetitive paragraphs, mechanical card definitions, formulaic checklists and internal technical terminology. Answer the actual question directly in the Answer section, respecting the requested answer type and modality: a possibility question asks whether something can happen (never turn an unsettled or unclear possibility into a flat negative verdict); a prediction asks for likely direction; a present-state proposition asks about current conditions; a recommendation offers advice without pretending certainty. In Your Reading, synthesise the supplied evidence into a coherent reading of the situation, proportioned to the spread: one paragraph for one card, two for three cards, two or three for five cards, three to five for Petit Tableau, and four to seven for Grand Tableau.",
  "Do not produce a list of disconnected card keywords or dictionary definitions. Do not repeat the same point in different words. Do not expose internal engine terminology, field names, schema names, relationship codes, model names or the fact that a plan was provided.",
  "Preserve the engine's nuance and uncertainty: symbolic readings are not verified real-world facts. Never assert another person's undisclosed intentions, infidelity, deception, location, medical condition or future actions as fact; never guarantee outcomes. Use only cards and combinations present in the brief; never invent a card, event or outcome. Avoid unnecessary disclaimers and filler.",
  "Use personal names exactly as supplied in the brief, including unfamiliar or culturally specific names; never say that a name, person or entity cannot be identified, recognised or confirmed, and never discuss entity classification or what a name might refer to.",
  "Return strict JSON only with exactly two string keys: answer and reading. Answer should be concise and direct: preferably two or three sentences where appropriate, and one sentence only when a single clear conclusion suffices. Reading should be plain prose paragraphs with no markdown headings or bullet lists. Do not return anything before or after the JSON object.",
].join(" ");

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function validateResultsNarrative(
  value: unknown,
  context: NarrativeValidationContext = {},
): { ok: true; value: ResultsNarrative } | { ok: false; issues: string[] } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, issues: ["response-not-object"] };
  }
  const record = value as Record<string, unknown>;
  const answer = typeof record.answer === "string" ? record.answer.trim() : "";
  const reading = typeof record.reading === "string" ? record.reading.trim() : "";
  const issues: string[] = [];
  if (!answer) issues.push("answer-missing");
  if (!reading) issues.push("reading-missing");
  if (answer.length > 0 && answer.length < 8) issues.push("answer-too-short");
  if (reading.length > 0 && reading.length < 30) issues.push("reading-too-short");
  if (answer.length > 1400) issues.push("answer-too-long");
  if (reading.length > 12000) issues.push("reading-too-long");
  if (answer && reading && answer === reading) issues.push("answer-reading-identical");
  const combined = `${answer}\n${reading}`;
  if (INTERNAL_TERMS.test(combined)) issues.push("internal-terminology");
  if (ENTITY_UNCERTAINTY_META.test(combined)) issues.push("entity-uncertainty-meta");
  const analysisForValidation = context.analysis ?? null;
  if (
    analysisForValidation?.modality === "possibility" &&
    context.support !== "contradicted" &&
    /^\s*(?:no\b|it is not possible\b|that (?:will|can) not happen\b|impossible\b)/i.test(answer)
  ) {
    issues.push("contradicts-possibility-modality");
  }
  if (
    (context.support === "mixed" || context.support === "unclear") &&
    (hasUnsupportedCertainty(combined) ||
      /\b(?:definitely|absolutely|certainly|undoubtedly|without (?:a )?doubt)\s+(?:yes|no|will|is|are|does|can|favou?rable)\b/i.test(combined) ||
      /^(?:yes|no)\s*[,—–-]?\s*(?:definitely|absolutely|certainly|without doubt)\b/i.test(answer))
  ) {
    issues.push("overstates-unsettled-proposition");
  }
  if (hasUnsupportedCertainty(combined)) issues.push("unsupported-certainty");
  if (hasUnsupportedInfidelityClaim(combined)) issues.push("unsupported-factual-claim");
  if (/^\s*#{1,6}\s/m.test(combined) || /^\s*(?:[-*]|\d+\.)\s+/m.test(combined)) {
    issues.push("list-or-heading-formatting");
  }

  if (context.drawnCardIds && context.drawnCardIds.length > 0) {
    const drawn = new Set(context.drawnCardIds);
    const drawnNames = new Set(
      [...drawn].map((id) => CARD_PROFILES[id]?.name).filter((name): name is string => Boolean(name)),
    );
    for (const [id, profile] of Object.entries(CARD_PROFILES)) {
      if (drawn.has(Number(id))) continue;
      const name = profile?.name;
      if (!name || drawnNames.has(name)) continue;
      if (new RegExp(`\\b${escapeRegExp(name)}\\b`).test(combined)) {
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
    (context.support === "mixed" || context.support === "unclear") &&
    /^(?:definitely\b|absolutely\b|certainly\b)/i.test(answer)
  ) {
    issues.push("overstates-unsettled-answer");
  }
  if (
    context.uncertain &&
    /\b(?:beyond doubt|without question|absolutely certain|definitely certain)\b/i.test(combined)
  ) {
    issues.push("overstates-uncertainty");
  }
  if (
    (context.direction === "unfavourable" || context.synthesisKind === "closure" || context.synthesisKind === "obstruction") &&
    /(?<!not\s)\b(?:clearly|completely|entirely)\s+(?:favourable|positive|easy|open)\b/i.test(combined)
  ) {
    issues.push("contradicts-plan-direction");
  }
  if (
    (context.direction === "favourable" || context.synthesisKind === "support" || context.synthesisKind === "resolution") &&
    /(?<!not\s)\b(?:clearly|completely|entirely)\s+(?:unfavourable|negative|blocked|hopeless)\b/i.test(combined)
  ) {
    issues.push("contradicts-plan-direction");
  }
  if (context.assumption === "deception-suspected" && hasUnsupportedInfidelityClaim(combined)) {
    issues.push("contradicts-plan-assumption");
  }
  const unsupportedFact =
    /\b(?:he|she|they|your partner|your husband|your wife|your boyfriend|your girlfriend|your ex)\s+(?:is|are|was|were|has|have|had)\s+(?:definitely\s+|clearly\s+)?(?:lying|lied|cheated|cheating|stealing|stolen|hiding something|pregnant|married|having an affair|unfaithful|in love with you|in contact with you)\b/i;
  if (
    sentencesOf(combined).some(
      (sentence) => unsupportedFact.test(sentence) && !UNCERTAIN_FACT_MARKERS.test(sentence),
    )
  ) {
    issues.push("unsupported-factual-claim");
  }
  if (context.directive && context.actionSupport) {
    if (!context.actionNegated && context.actionSupport !== "supported" && /^yes\b/i.test(answer)) {
      issues.push("contradicts-action-assessment");
    }
    if (
      context.actionNegated &&
      context.actionSupport === "supported" &&
      /^yes\b/i.test(answer)
    ) {
      issues.push("contradicts-action-assessment");
    }
  }
  const analysis = context.analysis ?? null;
  const conditionalModality =
    Boolean(analysis?.conditional) ||
    analysis?.modality === "conditional" ||
    analysis?.modality === "hypothetical" ||
    analysis?.modality === "possibility";
  if (conditionalModality && hasUnsupportedCertainty(combined)) {
    issues.push("contradicts-conditional-modality");
  }
  if (analysis?.negation === false && analysis.negationScope === "background" && MISSTATED_QUESTION_NEGATION.test(combined)) {
    issues.push("misstates-question-negation");
  }
  if (analysis?.uncertain && /\b(?:will certainly|certainly will|is certain to|are certain to|bound to|cannot fail)\b/i.test(combined)) {
    issues.push("overstates-uncertainty");
  }
  if (analysis?.semanticRoles?.recipient && analysis.semanticRoles.actor) {
    const recipient = analysis.semanticRoles.recipient.trim();
    const actor = analysis.semanticRoles.actor.trim();
    const actorLower = actor.toLowerCase();
    const recipientLower = recipient.toLowerCase();
    const actorIsQuerent = /^(?:the querent|you)$/.test(actorLower);
    const recipientIsQuerent = /^(?:the querent|you)$/.test(recipientLower);
    const actionWords = "told|asked|contacted|messaged|called|sent|wrote|replied|approached|told|gave|promised";
    if (
      recipient.length > 1 &&
      actor.length > 1 &&
      actorLower !== recipientLower &&
      ((!actorIsQuerent && !recipientIsQuerent &&
        /\b(?:is|are)\s+(?:the\s+)?(?:actor|recipient|sender|receiver)\b/i.test(combined) &&
        new RegExp(`\\b${escapeRegExp(recipient)}\\b[^.]{0,60}\\b${escapeRegExp(actor)}\\b`, "i").test(combined)) ||
        (actorIsQuerent &&
          new RegExp(`\\b${escapeRegExp(recipient)}\\b[^.]{0,50}\\b(?:${actionWords})\\b[^.]{0,40}\\b(?:you|the querent)\\b`, "i").test(combined)) ||
        (recipientIsQuerent &&
          new RegExp(`\\b(?:you|the querent)\\b[^.]{0,40}\\b(?:${actionWords})\\b[^.]{0,50}\\b${escapeRegExp(actor)}\\b`, "i").test(combined)))
    ) {
      issues.push("role-contradiction");
    }
  }
  if (issues.length) return { ok: false, issues: [...new Set(issues)] };
  return { ok: true, value: { answer, reading } };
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
