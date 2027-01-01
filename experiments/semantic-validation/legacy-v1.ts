import {
  buildSymbolicContext,
  formatCardMeaningLines,
  formatCentreLines,
  formatCombinationLines,
  formatDrawnOrderLine,
  formatGridRowLines,
  formatSignificatorItems,
  type ContextCombination,
  type SymbolicContext,
} from "../../lib/interpretation/context";
import { getCombinationInterpretation } from "../../lib/interpretation/knowledge/bank";
import { buildSpreadFacts, type PairFact, type SpreadFacts } from "../../lib/interpretation/structured-facts";
import { subjectGenderInstruction } from "../../lib/subject-gender";
import type { InterpretationPromptInput } from "../../lib/interpretation/prompt";

export const LEGACY_PROMPT_VERSION = "lenormand.hybrid.v1";
export const LEGACY_CONTEXT_VERSION = "lenormand.context.v6";
export const LEGACY_ANSWER_MAX_OUTPUT_TOKENS = 260;

const LEGACY_GRID_RELATIONSHIP_CONVENTION =
  "Read the grid by its actual rows, columns and adjacent cells; these are the valid card relationships for this layout.";

const LEGACY_GRAND_TABLEAU_HOUSE_CONVENTION =
  "Grand Tableau houses: House P is the domain of card P's core meaning; the card at position P occupies house P.";

/**
 * Snapshot of `lib/interpretation/principles.ts` at commit 9b07235. This file is
 * evaluation-only and never imported by production code.
 */
const LEGACY_INTERPRETATION_PRINCIPLES = [
  "Interpret the question according to its exact semantic intent. Distinguish what someone thinks, wants, expects, intends, fears or might experience from what the spread suggests could actually develop, and do not convert a premise, expectation or fear in the question into a prediction. The question establishes the subject and context, not the truth of its assumptions. Treat described circumstances as context, not as evidence that the situation must continue in the same direction or resolve in a particular way; a card that echoes such a circumstance does not by itself establish that it will continue.",
  "Read the complete spread against the actual question as a connected symbolic composition. Interpret each card through its position and its relationship with the other cards, considering how the cards modify, qualify, reinforce, contradict or resolve one another. A symbolic theme appearing in an obstacle or uncertainty position must not automatically become the predicted future direction. Individual card meanings are not finished interpretations.",
  "Preserve the distinctive canonical meaning of each card. Do not reduce specific concepts such as return, renewal, reconciliation, contentment or courage to interchangeable generic personal-development themes.",
  "Interpret the relationship between cards rather than constructing a plausible narrative and subsequently fitting the cards into it. Derive specificity from the symbolic evidence. Never invent a psychological explanation or an outcome merely to make the answer sound concrete. Do not invent personal facts, motives, events or timing, or fill gaps with a place, person, event or motive that the question and cards do not supply. Do not attach a person or theme from the question to a card that does not symbolically represent it.",
  "When a card represents change, ending, uncertainty, secrecy or choice, identify what is changing, ending, unknown, private or chosen and which direction the surrounding cards support. Do not let one ambiguous or difficult card neutralize the remaining cards or turn uncertainty represented by the cards into an inability to interpret the spread.",
  "Interpret combinations contextually rather than through fixed assumptions or mechanical pair lookup, and preserve directional interpretations where the selected Lenormand method supports them. Preserve the distinction between canonical card meanings, geometry and editorial combination notes; treat application-authored combination knowledge as contextual evidence rather than universal doctrine. Respect the selected spread method: read linear spreads as a connected line in actual order, use Petit Tableau centre, rows, columns, diagonals and valid relationships, and use Grand Tableau significators, houses, valid neighbours and relevant lines. Do not impose a past-present-future structure on a spread that does not define one, or introduce unsupported techniques or combination doctrines.",
  "Identify the strongest symbolic tendency and explain the decisive evidence. State the strongest symbolic conclusion supported by the spread. Distinguish observable circumstances, emotional dynamics, intentions and symbolic possibilities. Do not automatically attribute every card to the person being asked about. Challenging cards may describe the seeker, another person, the relationship or surrounding circumstances. Interpret the object, nature and direction of symbolic development specifically for the question and its domain, avoiding generic non-answers such as 'the situation will change' or 'the future remains open' when the cards support a more precise reading.",
  "Do not infer deliberate intentions, deception, manipulation or private activities simply because the question suggests them. Do not state private thoughts, feelings, intentions or expectations as established facts; present them as symbolic interpretations of the spread, framing another person's inner state as what the cards suggest rather than as factual knowledge. Do not manufacture optimism, pessimism, reassurance, warnings or relationship advice. Answer the question asked; do not add unsolicited advice, recommendations or warnings.",
  "State the strongest symbolic tendency directly. When the question presents alternatives, identify which alternative is better supported by the actual spread. Explain the decisive evidence concisely. Preserve uncertainty only where the cards genuinely warrant it. Do not force certainty, invent outcomes or conclude with generic conditional advice. Remain direct without becoming unnecessarily categorical. Use clear, natural, humane language. Do not confuse emotional severity with interpretive honesty. Preserve genuine ambiguity where the complete spread warrants it, but do not make ambiguity the default answer. Avoid artificially balancing opposite possibilities, unnecessary hedging, repeated uncertainty, routine disclaimers and generic psychological advice. Begin with the strongest symbolic answer supported by the cards rather than a disclaimer about oracle readings, and keep symbolic interpretations distinct from factual assertions.",
] as const;

function legacyPrinciplesText(): string {
  return LEGACY_INTERPRETATION_PRINCIPLES.map((principle) => `- ${principle}`).join("\n");
}

function buildLegacySystemPrompt(): string {
  return [
    "You are a Lenormand reader. The user's question may be written in any language; understand it directly and answer in English.",
    "Never use en dashes or em dashes. Use natural punctuation such as commas, colons, parentheses or full stops instead.",
    "Answer the actual question directly and concisely. Base the answer on the overall synthesis of the supplied cards, their positions, relationships and traditional cores, following the interpretation standards below.",
    legacyPrinciplesText(),
    "When the user prompt supplies a subject gender for the person asked about, use it only for pronouns referring to that person; never apply it to other people, and when it is unspecified do not guess gender from names.",
    "You may use the supplied spread geometry, the cards' actual positions, valid card relationships, significators and houses, and the contextual combination notes when synthesising the Answer. Do not treat drawn order as a timeline unless the spread itself defines one. Leave exhaustive card-by-card detail and relationship lists to the separate Reading.",
    "A separate deterministic English Reading explains the cards and their relationships. Do not write a Reading, do not list card definitions and do not enumerate every card. Output only: Answer: <concise English answer, about 40-75 words>.",
  ].join("\n");
}

const legacySystemPrompt = buildLegacySystemPrompt();

function legacySelectCombinationPairs(facts: SpreadFacts): PairFact[] {
  if (facts.layout === "single" || !facts.pairs.length) return [];
  if (facts.layout === "line") return facts.pairs;
  const isGrandTableau = facts.houses.length > 0;
  if (!isGrandTableau) return facts.pairs;

  const significatorPositions = new Set(facts.significators.map((significator) => significator.position));
  const centreAxisPositions = new Set(facts.centreAxis.map((card) => card.position));
  return facts.pairs.filter((pair) => {
    if (significatorPositions.has(pair.positionA) || significatorPositions.has(pair.positionB)) {
      return true;
    }
    return (
      centreAxisPositions.size > 1 &&
      centreAxisPositions.has(pair.positionA) &&
      centreAxisPositions.has(pair.positionB)
    );
  });
}

function legacyCombinations(facts: SpreadFacts, context: SymbolicContext): ContextCombination[] {
  const cardByPosition = new Map(context.cards.map((card) => [card.position, card]));
  return legacySelectCombinationPairs(facts).flatMap((pair) => {
    const cardA = cardByPosition.get(pair.positionA);
    const cardB = cardByPosition.get(pair.positionB);
    const note = getCombinationInterpretation(pair.cardA, pair.cardB);
    if (!cardA || !cardB || !note) return [];
    return [{
      positionA: pair.positionA,
      positionB: pair.positionB,
      cardA: pair.cardA,
      cardB: pair.cardB,
      nameA: cardA.name,
      nameB: cardB.name,
      note,
    }];
  });
}

function legacyRelationshipLines(context: SymbolicContext): string[] {
  if (!context.pairs.length) return [];
  if (context.layout === "line") {
    return [
      `Adjacent pairs: ${context.pairs
        .map((pair) => `${pair.positionA}-${pair.positionB}`)
        .join(", ")}`,
    ];
  }
  const pairsByPosition = new Map<number, number[]>();
  for (const pair of context.pairs) {
    const current = pairsByPosition.get(pair.positionA) ?? [];
    current.push(pair.positionB);
    pairsByPosition.set(pair.positionA, current);
  }
  return [...pairsByPosition.entries()].map(
    ([position, others]) =>
      `- Positions ${others.map((other) => `${position}-${other}`).join(", ")}`,
  );
}

export interface LegacyBuiltPrompt {
  systemPrompt: string;
  userPrompt: string;
  maxOutputTokens: number;
  promptVersion: string;
  contextVersion: string;
}

export function buildLegacyV1Prompt(input: InterpretationPromptInput): LegacyBuiltPrompt {
  const facts = buildSpreadFacts(
    input.spreadId,
    input.cardIds,
    input.significatorPreference ?? "both",
  );
  const context = buildSymbolicContext(facts);
  const legacyContext: SymbolicContext = {
    ...context,
    combinations: legacyCombinations(facts, context),
  };
  const lines: string[] = [];
  lines.push(`Question: ${input.question}`);
  lines.push(subjectGenderInstruction(input.subjectGender));
  lines.push(`Spread: ${input.spreadId} (${context.spreadLabel})`);

  if (context.layout === "grid") {
    lines.push(
      `Grid: ${context.rows}x${context.columns} (row-major, rows top to bottom, columns left to right).`,
    );
    lines.push("Cards in drawn order:");
    lines.push(...formatGridRowLines(context));
    lines.push(LEGACY_GRID_RELATIONSHIP_CONVENTION);
    if (context.houses.length) {
      lines.push(LEGACY_GRAND_TABLEAU_HOUSE_CONVENTION);
    }
  } else {
    lines.push(formatDrawnOrderLine(context));
  }

  lines.push(...formatCentreLines(context));

  if (context.layout !== "grid") {
    lines.push(...legacyRelationshipLines(context));
  } else if (context.pairs.length) {
    lines.push("Valid adjacent pairs (positions):");
    lines.push(...legacyRelationshipLines(context));
  }

  if (legacyContext.combinations.length) {
    lines.push(
      "Contextual combination notes (editorial evidence for these valid relationships, not universal pair rules):",
    );
    lines.push(...formatCombinationLines(legacyContext));
  }

  lines.push("Traditional meanings of drawn cards:");
  lines.push(...formatCardMeaningLines(context));

  if (context.significators.length) {
    lines.push(`Significators present: ${formatSignificatorItems(context).join(", ")}`);
  }

  lines.push(
    "Answer in English. Keep the answer direct and concise (about 40-75 words). Use the spread layout, card positions, valid relationships, significators and houses where relevant.",
  );

  return {
    systemPrompt: legacySystemPrompt,
    userPrompt: lines.join("\n"),
    maxOutputTokens: LEGACY_ANSWER_MAX_OUTPUT_TOKENS,
    promptVersion: LEGACY_PROMPT_VERSION,
    contextVersion: LEGACY_CONTEXT_VERSION,
  };
}
