import { CARD_PROFILES } from "./knowledge/cards";
import { contextualMeaning, meaningDomain, type MeaningDomain } from "./knowledge/context";
import { HOUSE_THEMES } from "./knowledge/houses";
import {
  capitalized,
  interpretPairContext,
  interpretTripleContext,
  joinNatural,
} from "./contextual";
import type { InterpretationPlan, Section, SymbolicDirection, PlanAnswerShape } from "./schema";
import {
  conciseGridFinding,
  constructiveFindingFromPlan,
  explanationTripleFromPlan,
  rankSignificatorNeighbours,
} from "./engine";
export { rankSignificatorNeighbours };
import type { PlacedCard, SpreadFacts } from "./structured-facts";
import type { RelationGraph } from "./relation-graph";
import { getDailyCardContent } from "../daily-card-content";

type Aggregation = ReturnType<typeof import("./engine").aggregateEvidence>;

export interface ContextualNarrativeInput {
  question: string;
  originalQuestion?: string;
  spreadId: string;
  cardIds: number[];
  facts: SpreadFacts;
  rel: RelationGraph;
  aggregation: Aggregation;
  plan: InterpretationPlan;
}

export interface ContextualNarrativeResult {
  answer: string;
  reading: string;
  sections: Section[];
  wordCount: number;
  missing: string[];
  technical: string[];
}

type QuestionFrame = InterpretationPlan["frame"];

/** Turn a reported event into a grammatical reference without altering a noun phrase. */
function naturalEventPhrase(context: string | null | undefined, fallback = "what happened"): string | null {
  if (!context) return null;
  const trimmed = context.trim().replace(/^(?:after|before|following|since)\s+/i, "");
  if (!trimmed) return fallback;
  if (
    /^(?:i|we|he|she|they|you)\s+(?:[a-z]+ed|misbehaved|did|was|were|is|are|had|have|made|said|told|went|came|felt|broke|hurt|forgot|left|got)\b/i.test(
      trimmed,
    )
  ) {
    return fallback;
  }
  return trimmed;
}

function sectionCardsPhrase(cards: PlacedCard[], domain: MeaningDomain): string {
  return joinNatural(cards.map((card) => `${card.name} (${contextualMeaning(card.cardId, domain).noun})`));
}

/** Short natural theme used in concise answers, avoiding parenthetical card glosses. */
function conciseTheme(cardIds: number[], domain: MeaningDomain): string {
  return cardIds.map((id) => contextualMeaning(id, domain).noun).join(", ");
}

function explicitSignificatorRole(plan: InterpretationPlan, role: "anima" | "animus"): string | null {
  const actor = plan.frame.actor ?? null;
  if (!actor) return null;
  const lower = actor.toLowerCase();
  if (role === "animus" && /(?:\bman\b|\bhe\b|\bhim\b|husband|boyfriend|father|son|brother)/i.test(lower)) return actor;
  if (role === "anima" && /(?:\bwoman\b|\bshe\b|\bher\b|wife|girlfriend|mother|daughter|sister)/i.test(lower)) return actor;
  return null;
}



function roleReference(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower === "me" || lower === "i" || lower === "the querent" || lower === "querent") return "you";
  if (lower === "us" || lower === "we") return "you both";
  return trimmed;
}

function semanticActorFor(plan: InterpretationPlan): string | null {
  if (plan.analysis.understandingSource === "rules") {
    const named = plan.analysis.entities?.find((entity) => entity.type === "person")?.text;
    return roleReference(named);
  }
  return null;
}

function possessiveFor(reference: string): string {
  if (reference === "you" || reference === "you both") return "your";
  return reference.endsWith("s") ? `${reference}'` : `${reference}'s`;
}

function questionTextFor(plan: InterpretationPlan, fallbackQuestion = ""): string {
  return (plan.analysis.normalizedQuestion ?? plan.question ?? fallbackQuestion ?? "")
    .trim()
    .replace(/[?.!]+$/, "");
}

function questionPhraseFor(plan: InterpretationPlan, fallbackQuestion = ""): string {
  const question = questionTextFor(plan, fallbackQuestion);
  return question ? `the question "${question}"` : "this reading";
}

function answerSummary(summary: string | null | undefined): string | null {
  if (!summary) return null;
  return summary.replace(/^For the question ".*?",\s*/iu, "").trim() || summary;
}

function hash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick<T>(options: T[], seed: string): T {
  return options[hash(seed) % options.length]!;
}

function describeAlternativeOption(option: string): string {
  const cleaned = option
    .replace(/^take\s+/i, "choosing ")
    .replace(/^choose\s+/i, "choosing ")
    .replace(/^stay\s+where\s+i\s+am$/i, "staying in your current place")
    .replace(/^stay\s+/i, "staying ")
    .replace(/^leave\s+/i, "leaving ")
    .replace(/^move\s+/i, "moving ")
    .replace(/^go\s+/i, "going ")
    .replace(/^with\s+/i, "going with ")
    .replace(/^collect\s+/i, "collecting ")
    .replace(/^confront\s+/i, "confronting ")
    .replace(/^tell\s+/i, "telling ")
    .replace(/^send\s+/i, "sending ");
  if (/^(?:stay|leave|move|wait|ask|quit|apply|invest|text|call|contact|talk|speak|meet|change|start|end|choose|decide)$/i.test(cleaned)) {
    return `${cleaned.replace(/e$/i, "").replace(/^(quit|sit|plan|stop|begin)$/i, (verb) => `${verb}${verb.slice(-1)}`) }ing`;
  }
  return cleaned;
}

function alternativeAnswer(
  direction: SymbolicDirection,
  options: string[],
  summary: string | null,
  beat: string,
): string[] {
  const [first, second] = options;
  if (!first || !second) return [];
  const conclusion = summary ?? beat;
  const lead =
    direction === "favourable"
      ? `In this decision, the cards lean toward ${first} rather than ${second}: ${conclusion}.`
      : direction === "unfavourable"
        ? `In this decision, the cards lean away from ${first} toward ${second}: ${conclusion}.`
        : direction === "mixed"
          ? `In this decision, the cards leave ${first} versus ${second} conditional: ${conclusion}.`
          : `In this decision, the cards do not settle ${first} versus ${second}: ${conclusion}.`;
  return [lead];
}

function withoutCardGlosses(text: string): string {
  return text.replace(/\s*\([^)]*\)/g, "");
}

function cardFromRole(facts: SpreadFacts, evidence: { positions: number[]; cards: number[] } | null | undefined) {
  if (!evidence) return null;
  const position = evidence.positions[0];
  return (
    facts.cards.find((card) => card.position === position) ??
    facts.cards.find((card) => evidence.cards.includes(card.cardId)) ??
    null
  );
}

function hasResolutionEvidence(plan: InterpretationPlan): boolean {
  return Boolean(plan.evidenceRoles.resolution);
}

function adverseCard(facts: SpreadFacts, plan: InterpretationPlan) {
  return cardFromRole(facts, plan.evidenceRoles.obstruction);
}

function resolvingCard(facts: SpreadFacts, plan: InterpretationPlan) {
  return cardFromRole(facts, plan.evidenceRoles.resolution);
}

/** A closing pair whose recorded relation softens an adjacent strain without resolving it. */
function closingMitigationForLine(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
): string | null {
  const { facts, plan } = input;
  if (facts.layout !== "line" || facts.cardCount < 2) return null;
  const mitigation = plan.evidenceRoles.mitigation;
  if (!mitigation) return null;
  const closingPosition = facts.cards[facts.cardCount - 1]!.position;
  if (!mitigation.positions.includes(closingPosition)) return null;
  const closing = facts.cards[closingPosition - 1]!;
  const previous = cardFromRole(facts, mitigation);
  if (!previous || previous.position === closing.position) return null;
  const previousMeaning = contextualMeaning(previous.cardId, domain);
  const closingMeaning = contextualMeaning(closing.cardId, domain);
  return `${previous.name} (${previousMeaning.noun}) is met by ${closing.name} (${closingMeaning.noun}) as a partial counterweight: the difficulty is softened rather than fully resolved.`;
}

function spreadBeat(input: ContextualNarrativeInput, domain: MeaningDomain): string {
  const { facts, spreadId } = input;
  if (facts.cardCount === 1) {
    const card = facts.cards[0]!;
    const meaning = contextualMeaning(card.cardId, domain);
    return spreadId === "daily-card"
      ? `For today, ${card.name} brings ${meaning.noun}`
      : `${card.name} brings ${meaning.noun}`;
  }
  if (facts.layout === "line") {
    const opening = facts.cards[0]!;
    const centre = facts.cards[Math.floor(facts.cardCount / 2)]!;
    const closing = facts.cards[facts.cardCount - 1]!;
    const o = contextualMeaning(opening.cardId, domain).noun;
    const c = contextualMeaning(centre.cardId, domain).noun;
    const e = contextualMeaning(closing.cardId, domain).noun;
    if (facts.cardCount === 3) {
      return `The line runs from ${opening.name} (${o}) through ${centre.name} (${c}) to ${closing.name} (${e})`;
    }
    return `${opening.name} opens with ${o}, ${centre.name} sits at the centre with ${c}, and ${closing.name} closes with ${e}`;
  }
  const selected = (input.plan.gridLines ?? [])
    .map((positions) =>
      input.rel.triples.find(
        (triple) => triple.positions.length === positions.length && triple.positions.every((p, index) => p === positions[index]),
      ),
    )
    .filter((triple): triple is RelationGraph["triples"][number] => Boolean(triple));
  if (!selected.length) {
    const centre = facts.centre ?? facts.cards[Math.floor(facts.cardCount / 2)]!;
    return input.plan.synthesis?.summary ?? `The reading gathers around ${centre.name} (${contextualMeaning(centre.cardId, domain).noun}) and its surrounding lines`;
  }
  return selected
    .slice(0, 2)
    .map((triple) => conciseGridFinding(triple, domain))
    .join("; ");
}

function renderPlannedQualification(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
  shape: PlanAnswerShape,
): string[] | null {
  const { facts, plan, spreadId } = input;
  const analysis = plan.analysis;
  const subjectPhrase = questionPhraseFor(plan);
  const direction = plan.direction;
  const centre = facts.centre ?? facts.cards[Math.floor((facts.cardCount - 1) / 2)] ?? facts.cards[0]!;
  const centreMeaning = contextualMeaning(centre.cardId, domain);
  const synthesis = plan.synthesis;
  const summary = answerSummary(synthesis?.summary)?.replace(/\.$/, "");
  const evidenceClause = synthesis?.obstruction
    ? `${synthesis.obstruction.name} (${synthesis.obstruction.noun}) marks where the strain gathers`
    : "the centre card carries the main emphasis";
  const tone =
    direction === "favourable"
      ? "warmer and more open than closed"
      : direction === "unfavourable"
        ? "guarded, strained or hard to read right now"
        : direction === "mixed"
          ? "mixed: some openness alongside real reserve"
          : "unsettled and not yet clear";

  if (shape.suspicion && analysis.temporalOrientation !== "future") {
    return [
      `The cards speak to the present quality of trust and openness behind this concern: ${summary ?? `at this point ${centre.name} brings ${centreMeaning.noun} to the centre, and the overall tone is ${tone}`}.`,
    ];
  }
  if (shape.suspicion && analysis.temporalOrientation === "future") {
    const conclusion = summary ?? `${centre.name} brings ${centreMeaning.noun} to the centre, with ${evidenceClause}`;
    if (analysis.intents.includes("decision")) {
      return [`The cards address the fear of recurrence behind this decision: ${conclusion}.`];
    }
    return [`The cards show the repeating pattern to watch here: ${conclusion}.`];
  }
  return null;
}


function renderGuidanceAnswer(input: ContextualNarrativeInput, domain: MeaningDomain): string[] {
  const guidance = input.plan.guidance;
  if (!guidance) {
    return [answerSummary(input.plan.synthesis?.summary) ?? "Work with what the cards show in this spread."];
  }
  const sentences: string[] = [guidance.approach];
  if (guidance.caution) sentences.push(guidance.caution);
  if (input.plan.analysis.conditional) {
    const rawCondition = input.plan.analysis.temporalContext;
    const condition = rawCondition?.trim();
    if (condition) {
      sentences.push(
        `This guidance applies ${/^(?:if|unless|whether|when)\b/i.test(condition) ? condition : `if ${condition}`}.`,
      );
    }
  }
  void domain;
  return sentences;
}

function primaryTripleFromPlan(input: ContextualNarrativeInput): RelationGraph["triples"][number] | null {
  const { plan, rel } = input;
  const candidates = [
    ...plan.combinations,
    ...plan.supporting,
    ...plan.contradicting,
    ...plan.secondary,
  ];
  for (const candidate of candidates) {
    if (candidate.positions.length !== 3) continue;
    const triple = rel.triples.find(
      (item) =>
        item.positions.length === 3 &&
        item.positions.every((position, index) => position === candidate.positions[index]),
    );
    if (triple) return triple;
  }
  return rel.triples[0] ?? null;
}

function renderCompoundAnswer(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
): string[] {
  const { facts, plan } = input;
  const shape = plan.answerShape;
  const direction = plan.direction;
  const sentences: string[] = [];
  const top = primaryTripleFromPlan(input);
  const timingChoice = Boolean(shape?.timingChoice);
  const contactDecision = Boolean(shape?.contactDecision);
  const otherAction = Boolean(shape?.otherAction);
  const explanationRequested = Boolean(shape?.explanationRequested);
  const otherPersonDevelopment = Boolean(shape?.otherPersonDevelopment);
  const solutionRequested = Boolean(shape?.relationshipAdvice || otherAction);
  const questionText = plan.analysis.normalizedQuestion ?? input.question;
  const timingMatch = questionText.match(
    /\b(?:tonight|today|tomorrow|later|this (?:evening|morning|afternoon|night|week|weekend)|next (?:day|week|weekend|month|year))\b(?:\s+or\s+(?:tonight|today|tomorrow|later|this (?:evening|morning|afternoon|night|week|weekend)|next (?:day|week|weekend|month|year)))?/i,
  );
  const timingLabel = timingMatch?.[0]?.toLowerCase();
  const base = answerSummary(plan.synthesis?.summary)?.replace(/\.$/, "") ?? null;

  if (timingChoice || contactDecision) {
    const timingPhrase = timingLabel ? ` for ${timingLabel}` : "";
    if (direction === "favourable") {
      sentences.push(`Contact is supported${timingPhrase}: ${base ?? "the cards allow a direct approach"}.`);
    } else if (direction === "unfavourable") {
      sentences.push(`Contact meets resistance${timingPhrase}, so it should not be forced: ${base ?? "wait for a calmer opening"}.`);
    } else if (direction === "mixed") {
      sentences.push(`Contact is possible${timingPhrase} but conditional: ${base ?? "the cards show both an opening and strain"}.`);
    } else {
      sentences.push(`Contact timing is unsettled${timingPhrase}: ${base ?? "the cards do not show a clear moment"}.`);
    }
  } else if (otherAction && !solutionRequested) {
    const stance =
      direction === "favourable"
        ? "the step is supported if you respond with care"
        : direction === "unfavourable"
          ? "the step meets resistance and should not be forced"
          : direction === "mixed"
            ? "the step is possible but conditional on how the other person responds"
            : "the spread shows no settled timing or outcome for the step";
    sentences.push(`For the step you are weighing, ${stance}: ${base ?? "the cards describe the conditions rather than a guarantee"}.`);
  }

  if (explanationRequested || otherPersonDevelopment) {
    const explanation = explanationTripleFromPlan(input.facts, input.rel);
    if (base && facts.layout === "grid") {
      sentences.push(`The cards show why: ${base}.`);
    } else if (explanation) {
      sentences.push(`The cards show why: ${conciseGridFinding(explanation, domain)}.`);
    } else if (base) {
      sentences.push(`${base}.`);
    }
  } else if (!timingChoice && !contactDecision && !solutionRequested) {
    if (base && facts.layout === "grid") {
      sentences.push(`${base}.`);
    } else if (top) {
      sentences.push(`${conciseGridFinding(top, domain)}.`);
    } else if (base) {
      sentences.push(`${base}.`);
    }
  }

  if (solutionRequested) {
    const constructive = constructiveFindingFromPlan(input.facts, input.rel, input.plan.synthesis, domain);
    if (constructive) {
      sentences.push(`What could help: ${constructive.replace(/\.$/, "")}.`);
    } else {
      sentences.push(
        "The cards do not show a clear constructive combination yet; the difficulty remains the main emphasis.",
      );
    }
  }

  const obstacleNouns = top
    ? top.adverseAt.map((index) => contextualMeaning(top.cardIds[index]!, domain).noun)
    : [];
  const fallbackAdverse = plan.synthesis?.obstruction ?? null;
  const obstructionCard = fallbackAdverse
    ? facts.cards.find((card) => card.position === fallbackAdverse.position) ?? null
    : adverseCard(facts, plan);
  const obstacleText = obstacleNouns.length
    ? joinNatural(obstacleNouns)
    : obstructionCard
      ? contextualMeaning(obstructionCard.cardId, domain).noun
      : null;

  if (obstacleText && !(base && facts.layout === "grid")) {
    sentences.push(`The main obstacle is ${obstacleText}.`);
  }

  return sentences;
}

function renderTemporalDescription(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
): string[] {
  const { facts, plan } = input;
  const analysis = plan.analysis;
  const centrePosition = facts.centre?.position ?? Math.ceil(facts.cards.length / 2);
  const presentCards = facts.cards.filter((card) => card.position <= centrePosition);
  const laterCards = facts.cards.filter((card) => card.position > centrePosition);
  const window = (plan.answerShape?.temporalWindow ?? analysis.timeframe ?? "the period ahead").toLowerCase();
  const sentences: string[] = [];
  const presentPhrase = conciseTheme(presentCards.map((card) => card.cardId), domain);
  const laterPhrase = conciseTheme(
    (laterCards.length ? laterCards : facts.cards.slice(-1)).map((card) => card.cardId),
    domain,
  );
  const presentNames = joinNatural(presentCards.map((card) => card.name));
  const laterNames = joinNatural(
    (laterCards.length ? laterCards : facts.cards.slice(-1)).map((card) => card.name),
  );
  const personName = semanticActorFor(plan);
  sentences.push(
    `Now ${presentNames} shape the present for ${personName ?? "the present situation"}: ${presentPhrase}; toward ${window}, ${laterNames} turn the line toward ${laterPhrase}.`,
  );

  const obstruction = plan.synthesis?.obstruction ?? null;
  const laterSupport = plan.synthesis?.laterSupport ?? [];
  if (obstruction && laterSupport.length) {
    const laterSupportThemes = conciseTheme(laterSupport.map((card) => card.cardId), domain);
    sentences.push(
      `${obstruction.name} brings ${conciseTheme([obstruction.cardId], domain)} into the mix, but ${joinNatural(laterSupport.map((card) => card.name))} later soften it through ${laterSupportThemes}, so the difficulty is tempered rather than dominant.`,
    );
  }
  return sentences;
}

function buildAnswer(input: ContextualNarrativeInput, domain: MeaningDomain, frame: QuestionFrame): string {
  const { plan, facts, rel, question } = input;
  const analysis = plan.analysis;
  const shape = plan.answerShape;
  const mode = shape?.mode ?? (analysis.understood ? "description" : "unrecognised");
  const questionPhrase = questionPhraseFor(plan, question);
  const direction = plan.direction;
  const temporalContext = analysis.temporalContext ?? null;
  const timeframe = analysis.timeframe ?? null;
  const intent = analysis.intent ?? "general";
  const keyCard = facts.centre ?? facts.cards[Math.floor((facts.cardCount - 1) / 2)] ?? facts.cards[0]!;
  const keyMeaning = contextualMeaning(keyCard.cardId, domain);
  const closing = facts.cards[facts.cardCount - 1]!;
  const action = frame.action ? ` in relation to ${frame.action}` : "";
  const beat = spreadBeat(input, domain);
  const synthesis = plan.synthesis;
  const summary = synthesis?.summary ? answerSummary(synthesis.summary)?.replace(/\.$/, "") ?? null : null;
  const base = summary ?? beat;
  const sentences: string[] = [];
  const cardRef = (card: { name: string; noun: string } | null | undefined): string | null =>
    card ? `${card.name} (${card.noun})` : null;
  const opening = synthesis?.resolution ?? synthesis?.opportunity ?? synthesis?.supportive?.[0] ?? null;
  const obstacle = synthesis?.obstruction ?? synthesis?.closure ?? null;

  if (mode === "unrecognised") {
    sentences.push(`${base}. Rephrasing the question more concretely will sharpen the reading.`);
  } else if (mode === "temporal-description") {
    sentences.push(...renderTemporalDescription(input, domain));
  } else if (mode === "compound") {
    sentences.push(...renderCompoundAnswer(input, domain));
  } else if (mode === "prediction") {
    const horizon = (timeframe ?? "").trim();
    const lead = horizon
      ? capitalized(horizon)
      : analysis.temporalOrientation === "future"
        ? "In the period ahead"
        : "Looking ahead";
    const personName = semanticActorFor(plan) ?? frame.personName ?? null;
    const actor = personName && personName !== "you" && personName !== "you both" ? personName : null;
    const explicitRole =
      facts.significator ? explicitSignificatorRole(plan, facts.significator.role) : null;
    const subjectLead = actor || explicitRole ? `for ${actor ?? explicitRole}, ` : "";
    const temporalNote =
      temporalContext &&
      !questionPhrase.toLowerCase().includes(temporalContext.toLowerCase())
        ? `, with ${temporalContext} as context`
        : "";
    const inlineBase = `${base.charAt(0).toLowerCase()}${base.slice(1)}`;
    sentences.push(`${lead}, ${subjectLead}${inlineBase}${temporalNote}.`);
  } else if (mode === "guidance") {
    sentences.push(...renderGuidanceAnswer(input, domain));
  } else if (mode === "yes-no") {
    const framing = shape ? renderPlannedQualification(input, domain, shape) : null;
    const possibility = Boolean(shape?.possibility);
    const support = plan.proposition.support;
    if (possibility) {
      sentences.push(
        support === "supported"
          ? `Yes — it is possible: ${base}.`
          : support === "contradicted"
            ? `It looks unlikely as things stand: ${base}.`
            : support === "mixed"
              ? `It is possible but conditional: ${base}.`
              : `The cards leave this open: ${base}.`,
      );
    } else if (framing) {
      sentences.push(...framing);
    } else if (analysis.negation) {
      sentences.push(
        support === "supported"
          ? `Yes — the cards carry the point beyond the negation: ${base}.`
          : support === "contradicted"
            ? `No — the difficulty you are negating still has weight: ${base}.`
            : support === "mixed"
              ? `The cards answer the negation conditionally: ${base}.`
              : `The cards do not settle the negated form: ${base}.`,
      );
    } else if (frame.negativeOutcome) {
      sentences.push(
        support === "contradicted"
          ? `No — the cards do not show the feared outcome taking hold: ${base}.`
          : support === "supported"
            ? `The cards do show the feared strain you asked about: ${base}.`
            : support === "mixed"
              ? `The cards show real strain alongside real room for movement: ${base}.`
              : `The cards do not confirm the feared outcome: ${base}.`,
      );
    } else if (support === "supported") {
      sentences.push(
        obstacle && opening && obstacle.cardId !== opening.cardId
          ? `Yes — the opening is real and the difficulty is workable: ${base}.`
          : `Yes: ${base}.`,
      );
    } else if (support === "contradicted") {
      sentences.push(`No, not as the spread stands: ${base}.`);
    } else if (support === "mixed") {
      sentences.push(
        opening && obstacle
          ? `The cards give a conditional answer: ${base}.`
          : `The cards give a mixed answer: ${base}.`,
      );
    } else {
      sentences.push(`The cards leave this open: ${base}.`);
    }
  } else if (mode === "obstacles") {
    const primaryObstacle = obstacle ?? adverseCard(facts, plan) ?? keyCard;
    const obstacleMeaning = contextualMeaning(primaryObstacle.cardId, domain);
    const wayOut = opening ?? resolvingCard(facts, plan) ?? closing;
    const wayMeaning = contextualMeaning(wayOut.cardId, domain);
    sentences.push(
      `The obstacle is ${cardRef({ name: primaryObstacle.name, noun: obstacleMeaning.noun })}, while ${wayOut.name} (${wayMeaning.noun}) is the opening beside it: ${base}.`,
    );
  } else if (mode === "opportunities") {
    const opportunity = opening ?? resolvingCard(facts, plan) ?? keyCard;
    const opportunityMeaning = contextualMeaning(opportunity.cardId, domain);
    sentences.push(
      `The opening gathers around ${opportunity.name} (${opportunityMeaning.noun}): ${base}.`,
    );
  } else if (mode === "conditions") {
    const block = obstacle ?? adverseCard(facts, plan) ?? keyCard;
    const blockMeaning = contextualMeaning(block.cardId, domain);
    const wayOut = opening ?? resolvingCard(facts, plan) ?? keyCard;
    const wayMeaning = contextualMeaning(wayOut.cardId, domain);
    sentences.push(
      `Change depends on meeting ${block.name} (${blockMeaning.noun}) and actively using ${wayOut.name} (${wayMeaning.noun}): ${base}.`,
    );
  } else if (mode === "explanation") {
    const normalizedLead = (analysis.normalizedQuestion ?? "").replace(/[?.!]+$/g, "").trim();
    const lead = /^(?:what|why|how|who|where|when)\b/i.test(normalizedLead)
      ? normalizedLead
      : `What shapes ${questionPhrase}`;
    sentences.push(`${capitalized(lead)}: ${base}.`);
  } else if (mode === "decision" || mode === "comparison") {
    const alternatives = analysis.alternatives ?? [];
    if (alternatives.length >= 2) {
      const options = alternatives.map(describeAlternativeOption);
      sentences.push(...alternativeAnswer(direction, options, summary, beat));
    } else if (mode === "comparison" || intent === "comparative") {
      const openingCard = synthesis?.resolution ?? resolvingCard(facts, plan) ?? keyCard;
      const openingMeaning = contextualMeaning(openingCard.cardId, domain);
      const tensionCard = synthesis?.obstruction ?? adverseCard(facts, plan) ?? keyCard;
      const tensionMeaning = contextualMeaning(tensionCard.cardId, domain);
      sentences.push(
        `Comparing the options for ${questionPhrase}, ${openingCard.name} (${openingMeaning.noun}) sets the opening against ${tensionCard.name} (${tensionMeaning.noun}): ${base}.`,
      );
    } else {
      sentences.push(`For this decision: ${base}.`);
    }
  } else if (mode === "timing") {
    const tempo = CARD_PROFILES[keyCard.cardId]?.tempo ?? "moderate";
    const pace = tempo === "fast" ? "fast" : tempo === "slow" ? "slow" : "steady";
    sentences.push(`The pace is ${pace}, with ${keyCard.name} (${keyMeaning.noun}) carrying the tempo: ${base}.`);
  } else if (mode === "description") {
    if ((analysis.alternatives?.length ?? 0) >= 2) {
      const options = analysis.alternatives!.map(describeAlternativeOption);
      sentences.push(...alternativeAnswer(direction, options, summary, beat));
      sentences.push(`Whichever option is chosen, ${keyCard.name} (${keyMeaning.noun}) marks the condition to watch.`);
    } else if (intent === "relationship-dynamics") {
      const friction = synthesis?.obstruction ?? keyCard;
      const frictionMeaning = contextualMeaning(friction.cardId, domain);
      sentences.push(
        `The dynamics are these: ${base}. The strain gathers around ${friction.name} (${frictionMeaning.noun}).`,
      );
    } else if (intent === "event-interpretation" || intent === "retrospective") {
      const context = analysis.temporalContext ?? analysis.referencedEvents?.[0] ?? null;
      const weight = synthesis?.obstruction ?? keyCard;
      const weightMeaning = contextualMeaning(weight.cardId, domain);
      sentences.push(
        `${context ? `${context} carries` : "That event carries"} ${weightMeaning.noun} through ${weight.name}, while ${base}.`,
      );
    } else if (intent === "current") {
      sentences.push(`At present, ${base}.`);
    } else if (intent === "emotional") {
      const focalName = semanticActorFor(plan);
      sentences.push(
        `${focalName ? `${possessiveFor(focalName)} emotional stance` : "The emotional current"}: ${base}.`,
      );
    } else if (intent === "intentions") {
      sentences.push(`The cards show these intentions: ${base}.`);
    } else if (intent === "advice") {
      const advice = plan.guidance?.approach?.replace(/\.$/, "") ?? base;
      const caution = plan.guidance?.caution?.replace(/\.$/, "");
      sentences.push(`The guidance is: ${advice}${caution ? `. ${caution}` : ""}.`);
    } else if (intent === "action") {
      sentences.push(`For the step you are considering${action}: ${base}.`);
    } else {
      sentences.push(`${base}.`);
    }
  } else {
    sentences.push(`${base}.`);
  }

  if (
    facts.layout === "line" &&
    facts.cardCount === 5 &&
    mode !== "guidance" &&
    mode !== "compound" &&
    mode !== "prediction" &&
    mode !== "temporal-description" &&
    mode !== "explanation" &&
    intent !== "explanation" &&
    intent !== "event-interpretation" &&
    intent !== "retrospective" &&
    (plan.analysis.alternatives?.length ?? 0) < 2
  ) {
    const centralTriple =
      rel.triples.find(
        (triple) =>
          triple.positions.length === 3 &&
          triple.positions[0] === 2 &&
          triple.positions[1] === 3 &&
          triple.positions[2] === 4,
      ) ?? rel.triples[0];
    if (centralTriple) {
      const centralText = interpretTripleContext(centralTriple.cardIds, centralTriple, domain).text;
      if (!sentences.some((sentence) => sentence.includes(centralText))) sentences.push(centralText);
      const mitigation = closingMitigationForLine(input, domain);
      if (
        mitigation &&
        !sentences.some(
          (sentence) =>
            sentence.includes("partial counterweight") &&
            sentence.includes(facts.cards[facts.cardCount - 1]!.name),
        )
      ) {
        sentences.push(mitigation);
      }
    }
  }

  if (facts.cardCount === 1) {
    sentences.push(
      `${keyCard.name} is the whole spread in a one-card draw, so its emphasis on ${keyMeaning.noun} is the point the reading returns to.`,
    );
  }
  if (input.originalQuestion) {
    sentences.unshift(
      "The same cards are read from this new angle; no new cards are drawn and the positions stay fixed.",
    );
  }

  return sentences.join(" ");
}

function recognitionSuffix(direction: SymbolicDirection): string {
  if (direction === "favourable") return ", and the spread leans toward taking it with care";
  if (direction === "unfavourable") return ", and the spread shows resistance rather than an open door";
  if (direction === "mixed") return ", and the result depends on how the obstacle is handled";
  return ", and the spread shows a situation still in motion";
}

function frameParagraph(plan: InterpretationPlan, frame: QuestionFrame): string | null {
  const parts: string[] = [];
  if (plan.analysis.temporalContext) {
    const contextPhrase = naturalEventPhrase(plan.analysis.temporalContext, "the earlier event");
    parts.push(`The reading takes ${contextPhrase} as its context.`);
  }
  if (plan.analysis.assumption && !frame.personName) {
    // Assumption handling is in the answer; no need to repeat it here.
  }
  return parts.length ? parts.join(" ") : null;
}

function section(id: string, title: string, paragraphs: string[], keys: string[]): Section {
  return { id, title, paragraphs, keys };
}

function singleSections(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
  frame: QuestionFrame,
): Section[] {
  const { facts, plan, spreadId } = input;
  const card = facts.cards[0]!;
  const meaning = contextualMeaning(card.cardId, domain);
  const isDaily = spreadId === "daily-card";
  const subjectPhrase = questionPhraseFor(plan);
  const seed = `${input.question}|${card.cardId}|${domain}`;
  const opening = isDaily
    ? pick(
        [
          `For today, ${card.name} is the card to read.`,
          `Today's card is ${card.name}.`,
          `The card drawn for today is ${card.name}.`,
        ],
        seed,
      )
    : pick(
        [
          `The single card for this question is ${card.name}.`,
          `For this one-card reading, the card is ${card.name}.`,
          `${card.name} is the card drawn for this question.`,
        ],
        seed,
      );
  const overview = [
    opening,
    `${card.name} brings ${meaning.noun}: ${meaning.clause}.`,
    plan.synthesis?.summary ?? `Read against ${subjectPhrase}, the card's emphasis is ${meaning.noun}.`,
  ].join(" ");

  const detail = isDaily
    ? `Keep the day's emphasis on ${meaning.noun} in view.`
    : `The card's emphasis on ${meaning.noun} is the point to carry into ${subjectPhrase}.`;

  const frameText = frameParagraph(plan, frame);
  const paragraphs = [overview, detail];
  if (frameText) paragraphs.splice(1, 0, frameText);
  return [
    section("core", "The card", paragraphs, ["single.overview", "single.detail"]),
  ];
}

function lineSections(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
  frame: QuestionFrame,
): Section[] {
  const { facts, rel, aggregation, plan, cardIds } = input;
  const subjectPhrase = questionPhraseFor(plan);
  const count = facts.cards.length;
  const opening = facts.cards[0]!;
  const centreIndex = Math.floor(count / 2);
  const centre = facts.cards[centreIndex]!;
  const closing = facts.cards[count - 1]!;
  const countName = count === 3 ? "three-card" : count === 5 ? "five-card" : `${count}-card`;
  const seed = `${input.question}|${cardIds.join(",")}|${domain}`;

  const overviewOpen = pick(
    [
      `The ${countName} line runs from ${opening.name} to ${closing.name}, with ${centre.name} at the centre.`,
      `${opening.name} opens this ${countName} line and ${closing.name} closes it, with ${centre.name} at the centre.`,
      `Read from left to right, this ${countName} line moves from ${opening.name} to ${closing.name}, and ${centre.name} holds the centre.`,
    ],
    seed,
  );
  const lineActor = semanticActorFor(plan);
  const overviewParts = [
    overviewOpen,
    `Read as one connected line for ${subjectPhrase}${lineActor ? ` (${lineActor})` : ""}, with ${centre.name} holding the centre.`,
  ];
  const frameText = frameParagraph(plan, frame);
  if (frameText) overviewParts.push(frameText);

  const lineConnectors = [
    "From the opening, ",
    "As the line reaches the centre, ",
    "From there, ",
    "Toward the close, ",
    "At the end, ",
  ];
  let previousCardId: number | null = null;
  const transitions = rel.edges
    .filter((edge) => edge.evidence.positions.length === 2)
    .sort((a, b) => a.evidence.positions[0]! - b.evidence.positions[0]!)
    .map((edge, index) => {
      const combination = interpretPairContext(
        edge.pair.cardA,
        edge.pair.cardB,
        edge.relation,
        domain,
        index + Math.floor(index / 2),
      );
      const aName = CARD_PROFILES[edge.pair.cardA]?.name ?? "";
      const aNoun = contextualMeaning(edge.pair.cardA, domain).noun;
      const connector =
        count === 3
          ? index === 0
            ? "From the opening, "
            : "Toward the close, "
          : lineConnectors[index] ?? "";
      let raw = combination.text;
      if (index > 0 && previousCardId === edge.pair.cardA) {
        for (const lead of [`${aName} brings ${aNoun}, and `, `${aName} brings ${aNoun}; `]) {
          if (raw.startsWith(lead)) {
            raw = raw.slice(lead.length);
            break;
          }
        }
      }
      const bName = CARD_PROFILES[edge.pair.cardB]?.name ?? "";
      let text = raw;
      if (connector) {
        if (raw.startsWith(aName) || raw.startsWith(bName)) {
          text = `${connector}${raw}`;
        } else {
          text = `${connector}${raw.charAt(0).toLowerCase()}${raw.slice(1)}`;
        }
      }
      previousCardId = edge.pair.cardB;
      return { ...combination, text };
    })
    .filter((combination, index, all) => all.findIndex((item) => item.proposition === combination.proposition) === index);

  const movementParagraphs: string[] = [];
  if (transitions.length) {
    movementParagraphs.push(transitions.slice(0, 2).map((item) => item.text).join(" "));
    if (transitions.length > 2) {
      movementParagraphs.push(transitions.slice(2).map((item) => item.text).join(" "));
    }
  }

  const planSynthesis = plan.synthesis;
  const synthesisParts: string[] = [];
  if (planSynthesis?.summary) {
    synthesisParts.push(planSynthesis.summary.replace(/\.$/, "") + ".");
  } else {
    synthesisParts.push(`The line closes on ${closing.name} (${contextualMeaning(closing.cardId, domain).noun}).`);
  }
  const synthesisObstruction = planSynthesis?.obstruction ?? null;
  const laterSupport = planSynthesis?.laterSupport ?? [];
  if (synthesisObstruction && laterSupport.length && plan.direction !== "favourable") {
    const supportNames = [
      ...new Set(
        laterSupport
          .map((card) => card.name)
          .filter((name) => name !== synthesisObstruction.name),
      ),
    ];
    if (supportNames.length) {
      synthesisParts.push(
        `${synthesisObstruction.name} is softened rather than fully resolved: ${joinNatural(supportNames)} ${supportNames.length === 1 ? "acts" : "act"} as a partial counterweight.`,
      );
    }
  } else if (plan.direction === "favourable" && planSynthesis?.kind === "support") {
    const supportiveNames = [
      ...new Set((planSynthesis.supportive ?? []).map((card) => card.name)),
    ];
    if (supportiveNames.length) {
      synthesisParts.push(
        `The constructive weight gathers around ${joinNatural(supportiveNames)}, so the line is carried by supportive combinations.`,
      );
    }
  }

  const keys = [
    "line.overview",
    ...transitions.map((_, index) => `line.transition.${index}`),
    "line.synthesis",
  ];
  return [
    section("overview", "The line as a whole", [overviewParts.join(" ")], ["line.overview"]),
    ...(movementParagraphs.length
      ? [section("movement", "How the line moves", movementParagraphs, transitions.map((_, index) => `line.transition.${index}`))]
      : []),
    section("synthesis", "Putting the line together", [synthesisParts.join(" ")], ["line.synthesis"]),
  ].map((item) => (item.id === "overview" ? { ...item, keys: [keys[0]!] } : item));
}


function describeSignificatorFrame(
  input: ContextualNarrativeInput,
  centre: PlacedCard,
): string | null {
  const { facts, plan } = input;
  if (!facts.significators.length) return null;
  const roleLabel = (role: "anima" | "animus") => (role === "anima" ? "Woman" : "Man");
  if (facts.significators.length >= 2) {
    const sigs = facts.significators.map((sig) => ({
      sig,
      card: facts.cards[sig.position - 1]!,
      label: roleLabel(sig.role),
    }));
    return `${joinNatural(sigs.map((item) => `${item.label === item.card.name ? item.label : `${item.label} (${item.card.name})`} at position ${item.sig.position}`))} frame the reading.`;
  }
  const sig = facts.significators[0]!;
  const label = roleLabel(sig.role);
  const explicit = explicitSignificatorRole(plan, sig.role);
  if (explicit) {
    return `${label} sits at position ${sig.position} as ${explicit}; the lines around it describe how that person comes across in the situation.`;
  }
  return `${label} sits at position ${sig.position} as the person card; the lines around it show how that person comes across.`;
}

function gridSections(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
  frame: QuestionFrame,
): Section[] {
  const { facts, rel, plan } = input;
  const questionPhrase = questionPhraseFor(plan);
  const isPetit = facts.cardCount === 9;
  const centre = facts.centre ?? facts.cards[Math.floor(facts.cardCount / 2)]!;
  const centreMeaning = contextualMeaning(centre.cardId, domain);

  const overviewParts = [
    `This ${isPetit ? "nine-card tableau" : "Grand Tableau"} is read against ${questionPhrase}.`,
    `${centre.name} (${centreMeaning.noun}) holds the centre, where ${centreMeaning.clause}.`,
  ];
  const significatorFrame = describeSignificatorFrame(input, centre);
  if (significatorFrame) overviewParts.push(significatorFrame);
  const frameText = frameParagraph(plan, frame);
  if (frameText) overviewParts.push(frameText);

  const selectedLines = (plan.gridLines ?? [])
    .map((positions) =>
      rel.triples.find(
        (triple) =>
          triple.positions.length === positions.length &&
          triple.positions.every((position, index) => position === positions[index]),
      ),
    )
    .filter((triple): triple is RelationGraph["triples"][number] => Boolean(triple));
  const lineSentences = selectedLines
    .map((triple) => interpretTripleContext(triple.cardIds, triple, domain, "grid").text.trim())
    .filter(Boolean)
    .map((text) => `${capitalized(text.replace(/[.]+$/, ""))}.`);
  const lineParagraphs: string[] = [];
  const seenGridSentences = new Set<string>();
  const uniqueLineSentences = lineSentences.filter((sentence) => {
    const key = sentence.toLowerCase();
    if (seenGridSentences.has(key)) return false;
    seenGridSentences.add(key);
    return true;
  });
  for (let index = 0; index < uniqueLineSentences.length; index += 2) {
    lineParagraphs.push(uniqueLineSentences.slice(index, index + 2).join(" "));
  }

  const gridSynthesis = plan.synthesis;
  const synthesisParts: string[] = [];
  if (gridSynthesis?.summary) {
    synthesisParts.push(`${capitalized(withoutCardGlosses(gridSynthesis.summary.replace(/\.$/, "")))}.`);
  } else {
    synthesisParts.push(`Read against ${questionPhrase}, the tableau remains open across its connected lines.`);
  }

  const sections: Section[] = [
    section(
      "overview",
      isPetit ? "The tableau as a whole" : "The Grand Tableau as a whole",
      [overviewParts.join(" ")],
      ["grid.overview"],
    ),
  ];
  if (lineParagraphs.length) {
    sections.push(
      section(
        "movement",
        "The lines through the spread",
        lineParagraphs,
        selectedLines.map((_, index) => `grid.line.${index}`),
      ),
    );
  }
  sections.push(
    section("synthesis", "Putting the spread together", [synthesisParts.join(" ")], ["grid.synthesis"]),
  );
  return sections;
}

function buildTechnicalDetails(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
): string[] {
  const { facts, plan, aggregation } = input;
  const lines: string[] = [];
  lines.push(`Spread: ${plan.spreadId} (${facts.cardCount} cards)`);
  if (plan.analysis.temporalContext) lines.push(`Temporal context: ${plan.analysis.temporalContext}`);
  if (plan.analysis.timeframe) lines.push(`Timeframe: ${plan.analysis.timeframe}`);
  lines.push("Positions: " + facts.cards.map((card) => `${card.position}=${card.name}`).join(", "));
  if (facts.significators.length) {
    lines.push(
      "Significators: " +
        facts.significators.map((sig) => `${sig.role} at position ${sig.position}`).join("; "),
    );
  }
  lines.push(
    "Traditional card meanings: " +
      facts.cards
        .map((card) => `${card.position}. ${card.name} — ${CARD_PROFILES[card.cardId]?.concepts.join(", ") ?? ""}`)
        .join("; "),
  );
  lines.push(
    "Contextual meanings: " +
      facts.cards
        .map((card) => `${card.position}. ${card.name} — ${contextualMeaning(card.cardId, domain).noun}`)
        .join("; "),
  );
  for (const pair of facts.pairs) {
    lines.push(
      `Positions ${pair.positionA}-${pair.positionB}: ${CARD_PROFILES[pair.cardA]?.name} + ${CARD_PROFILES[pair.cardB]?.name}${pair.direction ? ` (${pair.direction})` : ""}`,
    );
  }
  for (const group of facts.groups) {
    lines.push(`Geometry ${group.label}: ${group.positions.join("-")} (${group.cardIds.map((id) => CARD_PROFILES[id]?.name).join(", ")})`);
  }
  for (const house of facts.houses.slice(0, 12)) {
    const def = HOUSE_THEMES[house.house];
    lines.push(`House ${house.house} (${def}): ${CARD_PROFILES[house.cardId]?.name}`);
  }
  lines.push(`Symbolic direction: ${plan.direction}`);
  const dominant = aggregation.dominant;
  if (dominant) {
    lines.push(
      `Supporting evidence: ${dominant.evidence
        .slice(0, 4)
        .map((evidence) => `${evidence.scope} (${evidence.relation})`)
        .join("; ")}`,
    );
  }
  lines.push(`Units selected: ${plan.coverage.selected}`);
  if (plan.unresolved.length) lines.push(`Unresolved: ${plan.unresolved.join(" ")}`);
  return lines;
}



export function buildContextualNarrative(input: ContextualNarrativeInput): ContextualNarrativeResult {
  const subjectDomain =
    input.plan.analysis.subject && input.plan.analysis.subject !== "general"
      ? input.plan.analysis.subject
      : input.plan.analysis.intent === "emotional"
        ? "love"
        : null;
  const domain = meaningDomain(subjectDomain);
  if (input.spreadId === "daily-card") {
    const daily = getDailyCardContent(input.cardIds[0] ?? 0);
    if (daily) {
      const answer = `${daily.headline} ${daily.interpretation}`;
      const sections: Section[] = [
        {
          id: "daily",
          title: daily.title,
          paragraphs: [daily.headline, daily.interpretation],
          keys: ["daily.headline", "daily.interpretation"],
        },
        {
          id: "daily-focus",
          title: "Your focus today",
          paragraphs: [daily.focus],
          keys: ["daily.focus"],
        },
      ];
      const reading = [
        daily.title,
        daily.headline,
        daily.interpretation,
        "Your focus today",
        daily.focus,
      ].join("\n\n");
      return {
        answer,
        reading,
        sections,
        wordCount: reading.split(/\s+/).filter(Boolean).length,
        missing: [],
        technical: buildTechnicalDetails(input, domain),
      };
    }
  }
  const frame = input.plan.frame;
  const answer = buildAnswer(input, domain, frame);
  const sections =
    input.facts.layout === "single"
      ? singleSections(input, domain, frame)
      : input.facts.layout === "line"
        ? lineSections(input, domain, frame)
        : gridSections(input, domain, frame);
  const reading = sections
    .map((item) => item.paragraphs.join("\n\n"))
    .filter(Boolean)
    .join("\n\n");
  const wordCount = reading.split(/\s+/).filter(Boolean).length;
  return {
    answer,
    reading,
    sections,
    wordCount,
    missing: [],
    technical: buildTechnicalDetails(input, domain),
  };
}
