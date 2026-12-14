import { CARD_PROFILES } from "./knowledge/cards";
import { contextualMeaning, type MeaningDomain } from "./knowledge/context";
import { RELATION_DIRECTION, type TripleSemantics } from "./engine-relations";
import type { SymbolicDirection } from "./schema";

export interface ContextualCombination {
  relation: string;
  direction: SymbolicDirection;
  proposition: string;
  text: string;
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

function nameOf(cardId: number): string {
  return CARD_PROFILES[cardId]?.name ?? "the card";
}

interface PairTokens {
  A: string;
  B: string;
  a: string;
  b: string;
}

type PairFrame = (t: PairTokens) => string;

const PAIR_FRAMES: Record<string, PairFrame[]> = {
  "adverse-resolved": [
    ({ A, B, a, b }) => `${A} puts ${a} in the way, and ${B} answers with ${b}. The obstacle and the way through belong to the same line, and because ${B} comes later, the difficulty is not the final word.`,
    ({ A, B, a, b }) => `The movement from ${A} to ${B} turns a difficulty into an opening: ${a} meets ${b}, and the later card supplies the way forward.`,
  ],
  "closure-then-renewal": [
    ({ A, B, a, b }) => `${A} closes one chapter with ${a}, and ${B} opens another with ${b}. The ending clears the ground rather than ending the story.`,
    ({ A, B, a, b }) => `Where ${A} brings ${a}, ${B} follows with ${b}: something has to finish before the next phase can take shape.`,
  ],
  "clarity-after-doubt": [
    ({ A, B, a, b }) => `${A} leaves ${a} in the picture, and ${B} follows with ${b}. The uncertainty is answered by what comes after, so the later position is clearer than the first.`,
    ({ A, B, a, b }) => `First ${A} brings ${a}, and then ${B} brings ${b}. What was obscured starts to resolve as the line moves on.`,
  ],
  reopening: [
    ({ A, B, a, b }) => `${A} had brought ${a}; ${B} adds ${b}, and something that looked closed begins to open again.`,
    ({ A, B, a, b }) => `After the pause or ending carried by ${A}, ${B} introduces ${b}. The door is not as firmly shut as it seemed.`,
  ],
  "resolution-blocked": [
    ({ A, B, a, b }) => `${A} brings ${a}, but ${B} follows with ${b}. An opening is real in the spread, yet the difficulty after it keeps the way through out of reach for now.`,
    ({ A, B, a, b }) => `The sequence opens with ${a} from ${A}, then meets ${b} in ${B}. What could have unlocked the situation is held back by what comes next.`,
  ],
  "closure-threat": [
    ({ A, B, a, b }) => `${A} brings ${a}, and ${B} brings ${b} after it. What began with warmth or promise is interrupted before it can settle.`,
    ({ A, B, a, b }) => `The promise in ${A} (${a}) is cut across by ${B} (${b}); the direction changes sharply and the earlier promise is not carried through.`,
  ],
  contradiction: [
    ({ A, B, a, b }) => `${A} and ${B} pull in different directions: ${a} against ${b}. Both are present in the draw, and neither cancels the other.`,
    ({ A, B, a, b }) => `The pair sets ${a} beside ${b}. ${A} and ${B} disagree, so the situation holds a contradiction rather than a single message.`,
  ],
  "adverse-standing": [
    ({ A, B, a, b }) => `${A} brings ${a} into the situation, and ${B} adds ${b} without lifting it. The difficulty holds its place in the line.`,
    ({ A, B, a, b }) => `${A} brings ${a}, and ${B} adds ${b} without easing it. Nothing in the pair lifts the strain, so the pressure stays where it is.`,
  ],
  escalation: [
    ({ A, B, a, b }) => `${A} brings ${a}, and ${B} adds ${b}. The two pressures compound rather than ease, so the situation tightens.`,
    ({ A, B, a, b }) => `${A} brings ${a}, and ${B} adds ${b}: the two cards feed each other, and the difficulty grows heavier as the line moves on.`,
  ],
  diminishment: [
    ({ A, B, a, b }) => `${A} brings ${a}, while ${B} brings ${b}. Something is being worn down or drained, and the loss accumulates quietly.`,
    ({ A, B, a, b }) => `The energy of ${A} (${a}) is eaten into by ${B} (${b}). What looks like a small drain is repeated until it matters.`,
  ],
  "support-under-strain": [
    ({ A, B, a, b }) => `${A} offers ${a}, which meets ${b} from ${B}. Support is present, but it is under strain and has to prove itself.`,
    ({ A, B, a, b }) => `${A} offers ${a}, and ${B} adds ${b}. What helps is real, yet it is being tested by the pressure around it.`,
  ],
  "adverse-mitigated": [
    ({ A, B, a, b }) => `${A} brings ${a}, and ${B} offers ${b}. The difficulty is softened by what follows, though it is not simply erased.`,
    ({ A, B, a, b }) => `The strain of ${A} (${a}) is met by ${b} from ${B}. Relief is real but partial; the situation improves without becoming easy.`,
  ],
  reinforcement: [
    ({ A, B, a, b }) => `${A} and ${B} point the same way: ${a} is strengthened by ${b}. The combination is consistent rather than divided.`,
    ({ A, B, a, b }) => `${A} brings ${a}, and ${B} echoes it with ${b}. The two cards confirm one another, so the message gains weight.`,
  ],
  "opportunity-firming": [
    ({ A, B, a, b }) => `${A} brings ${a}, and ${B} gives it ${b}. A small or tentative chance becomes more concrete as it is held.`,
    ({ A, B, a, b }) => `${A} brings ${a}; ${B} adds ${b} and makes the opening firmer than it first looked.`,
  ],
  "persons-meet": [
    ({ A, B, a, b }) => `${A} and ${B} stand in the same frame: ${a} and ${b}. What passes between them belongs to the reading, but the cards show the connection rather than a private verdict about either person.`,
    ({ A, B, a, b }) => `${A} meets ${B} directly. Their presence brings ${a} and ${b} into the same situation, and the relationship between them is the point of the pair.`,
  ],
  continuation: [
    ({ A, B, a, b }) => `${A} brings ${a}, and ${B} continues in the same register with ${b}. The situation moves forward along its existing line rather than turning.`,
    ({ A, B, a, b }) => `Across the pair, ${A} brings ${a} and ${B} adds ${b}; the same register continues rather than turning.`,
  ],
  modification: [
    ({ A, B, a, b }) => `${A} brings ${a}, and ${B} bends it with ${b}. Neither keeps its own shape; together they take on a more specific colour.`,
    ({ A, B, a, b }) => `${A} brings ${a}, and ${B} bends it with ${b}. The second card modifies the first, so the combination is more than either card alone.`,
  ],
};

/**
 * Contextual interpretation of any of the 630 pairs. The traditional relation class and
 * the card's domain-specific semantic unit decide what the combination says; the same
 * cards therefore produce a different reading in a relationship, career or housing question.
 */
export function interpretPairContext(
  cardA: number,
  cardB: number,
  relation: string,
  domain: MeaningDomain,
): ContextualCombination {
  const a = contextualMeaning(cardA, domain);
  const b = contextualMeaning(cardB, domain);
  const direction = RELATION_DIRECTION[relation] ?? "unclear";
  const frames = PAIR_FRAMES[relation] ?? PAIR_FRAMES.modification!;
  const seed = `${cardA}-${cardB}-${relation}-${domain}`;
  const text = pick(frames, seed)({
    A: nameOf(cardA),
    B: nameOf(cardB),
    a: a.noun,
    b: b.noun,
  });
  const profileA = CARD_PROFILES[cardA];
  const profileB = CARD_PROFILES[cardB];
  const conceptKey = [profileA?.concepts[0] ?? cardA, profileB?.concepts[0] ?? cardB]
    .map(String)
    .sort()
    .join("+");
  return {
    relation,
    direction,
    proposition: `${relation}:${direction}:${domain}:${conceptKey}`,
    text,
  };
}

function clause(tokens: { name: string; noun: string }): string {
  return `${tokens.name} brings ${tokens.noun}`;
}

/**
 * Contextual interpretation of a three-card sequence, using the same semantic
 * difficulty/resolution roles as the evidence graph.
 */
export function interpretTripleContext(
  cardIds: number[],
  semantics: TripleSemantics,
  domain: MeaningDomain,
): ContextualCombination {
  const names = cardIds.map(nameOf);
  const meanings = cardIds.map((id) => contextualMeaning(id, domain));
  const [A, B, C] = names as [string, string, string];
  const [a, b, c] = meanings as [
    (typeof meanings)[number],
    (typeof meanings)[number],
    (typeof meanings)[number],
  ];
  const list = `${A}, ${B} and ${C}`;
  const difficultyCard = semantics.difficultyAt !== null ? names[semantics.difficultyAt]! : null;
  const difficultyNoun =
    semantics.difficultyAt !== null ? meanings[semantics.difficultyAt]!.noun : null;
  const resolutionCard = semantics.resolutionAt !== null ? names[semantics.resolutionAt]! : null;
  const resolutionNoun =
    semantics.resolutionAt !== null ? meanings[semantics.resolutionAt]!.noun : null;

  let text: string;
  switch (semantics.relation) {
    case "triple-resolves":
      text = difficultyCard && resolutionCard
        ? `The sequence ${list} moves from difficulty to opening: ${difficultyCard} brings ${difficultyNoun}, and ${resolutionCard} answers with ${resolutionNoun}, so the way through arrives after the obstacle.`
        : `The sequence ${list} moves toward an opening: ${clause({ name: A, noun: a.noun })}, ${clause({ name: B, noun: b.noun })} and ${C} brings ${c.noun}.`;
      break;
    case "triple-blocked":
      text = difficultyCard && resolutionCard
        ? `The sequence ${list} holds an opening and an obstacle together: ${resolutionCard} brings ${resolutionNoun}, but ${difficultyCard} brings ${difficultyNoun}, so the way through is present yet not cleanly won.`
        : `The sequence ${list} carries both movement and resistance: ${a.noun}, ${b.noun} and ${c.noun} pull against one another.`;
      break;
    case "triple-compounds": {
      const others = meanings.filter((_, index) => index !== semantics.difficultyAt).map((meaning) => meaning.noun);
      text = difficultyCard
        ? `The sequence ${list} accumulates pressure: ${difficultyCard} brings ${difficultyNoun}, and the surrounding cards add ${joinNatural(others)} without relief.`
        : `The sequence ${list} carries difficulty through all three cards: ${joinNatural([a.noun, b.noun, c.noun])} reinforce the weight.`;
      break;
    }
    case "triple-confirms":
      text = resolutionCard
        ? `The sequence ${list} points in one direction: ${resolutionCard} supplies ${resolutionNoun}, and the other positions make room for it.`
        : `The sequence ${list} agrees on one direction through ${a.noun}, ${b.noun} and ${c.noun}.`;
      break;
    case "triple-reinforces":
      text = semantics.sharedConcept
        ? `The sequence ${list} strengthens one message: ${A} brings ${a.noun}, ${B} adds ${b.noun}, and ${C} completes the pattern with ${c.noun}.`
        : `The sequence ${list} pulls the same way: ${A} brings ${a.noun}, ${B} adds ${b.noun}, and ${C} closes with ${c.noun}.`;
      break;
    default:
      text = `The sequence ${list} develops in order: ${A} brings ${a.noun}, ${B} adds ${b.noun}, and ${C} brings ${c.noun}. The movement runs across the three cards rather than turning at one point.`;
  }
  const conceptKey = cardIds
    .map((id) => CARD_PROFILES[id]?.concepts[0] ?? String(id))
    .sort()
    .join("+");
  return {
    relation: semantics.relation,
    direction: semantics.direction,
    proposition: `${semantics.relation}:${semantics.direction}:${domain}:${conceptKey}`,
    text,
  };
}

export function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function joinNatural(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0]!;
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
