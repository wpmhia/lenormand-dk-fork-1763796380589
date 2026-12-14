import { match } from "ts-pattern";
import { CARD_PROFILES } from "./knowledge/cards";
import { PAIR_OVERRIDES } from "./knowledge/pairs/overrides";
import { pairKey } from "./structured-facts";
import type { CardProfile, SymbolicDirection } from "./schema";

/**
 * Semantic relation primitives: what two or three cards do to one another.
 *
 * Composition is evidence-driven. A difficulty is only described when a card in the
 * sequence actually carries an adverse effect, and a resolution is only described when
 * another card in the sequence actually carries one. Nothing is asserted from the
 * favourable/adverse balance alone.
 */

const ADVERSE_EFFECTS = ["obstruction", "closure", "escalation", "diminishment", "delay", "uncertainty"];
const RESOLVING_EFFECTS = ["resolution", "reopening"];

export const hasEffect = (profile: CardProfile, effect: string): boolean => profile.effects.includes(effect as never);
export const isAdverseCard = (profile: CardProfile): boolean => profile.effects.some((e) => ADVERSE_EFFECTS.includes(e as never));
export const isResolvingCard = (profile: CardProfile): boolean => profile.effects.some((e) => RESOLVING_EFFECTS.includes(e as never));

export const RELATION_DIRECTION: Record<string, SymbolicDirection> = {
  "adverse-resolved": "favourable",
  "closure-then-renewal": "favourable",
  "clarity-after-doubt": "favourable",
  "reinforcement": "favourable",
  "opportunity-firming": "favourable",
  "persons-meet": "favourable",
  "resolution-blocked": "mixed",
  "contradiction": "mixed",
  "support-under-strain": "mixed",
  "adverse-mitigated": "mixed",
  "closure-threat": "unfavourable",
  "escalation": "unfavourable",
  "diminishment": "unfavourable",
  "adverse-standing": "unfavourable",
  "continuation": "unclear",
  "modification": "unclear",
};

/** How decisive a relation is when several relations are present: lower wins. */
export const RELATION_PRIORITY: string[] = [
  "adverse-resolved",
  "closure-then-renewal",
  "clarity-after-doubt",
  "reopening",
  "resolution-blocked",
  "closure-threat",
  "contradiction",
  "adverse-standing",
  "escalation",
  "diminishment",
  "support-under-strain",
  "adverse-mitigated",
  "reinforcement",
  "opportunity-firming",
  "persons-meet",
  "continuation",
  "modification",
];

export function classifyPairRelation(cardA: number, cardB: number): string {
  const directed = PAIR_OVERRIDES[`${cardA}.${cardB}`];
  if (directed?.relation) return directed.relation;
  const unordered = PAIR_OVERRIDES[pairKey(cardA, cardB)];
  if (unordered?.relation) return unordered.relation;
  const a = CARD_PROFILES[cardA];
  const b = CARD_PROFILES[cardB];
  if (!a || !b) return "modification";
  const resolving = (profile: CardProfile) => isResolvingCard(profile);

  return (
    match({ a, b })
      .returnType<string>()
      .when(
        ({ a, b }) => isAdverseCard(a) && resolving(b),
        () => "adverse-resolved",
      )
      .when(
        ({ a, b }) => isAdverseCard(b) && resolving(a),
        () => "resolution-blocked",
      )
      .when(
        ({ a, b }) => hasEffect(a, "closure") && (hasEffect(b, "reopening") || hasEffect(b, "opportunity")),
        () => "closure-then-renewal",
      )
      .when(
        ({ a, b }) => hasEffect(a, "closure") && isAdverseCard(b) && !hasEffect(b, "reopening"),
        () => "closure-threat",
      )
      .when(
        ({ a, b }) => hasEffect(a, "uncertainty") && (hasEffect(b, "resolution") || hasEffect(b, "reinforcement")),
        () => "clarity-after-doubt",
      )
      .when(
        ({ a, b }) => isAdverseCard(a) && (hasEffect(b, "obstruction") || (isAdverseCard(b) && b.polarity === "challenging")),
        () => "escalation",
      )
      .when(
        ({ a, b }) => isAdverseCard(a) && hasEffect(b, "diminishment"),
        () => "diminishment",
      )
      .when(
        ({ a, b }) => isAdverseCard(a) && (b.polarity === "neutral" || hasEffect(b, "uncertainty")),
        () => "adverse-standing",
      )
      .when(
        ({ a, b }) => isAdverseCard(a) && isAdverseCard(b),
        () => "escalation",
      )
      .when(
        ({ a, b }) => isAdverseCard(b) && a.polarity === "supportive",
        () => "support-under-strain",
      )
      .when(
        ({ a, b }) => isAdverseCard(a) && b.polarity === "supportive",
        () => "adverse-mitigated",
      )
      .otherwise(() => classifyByConcept(a, b))
  );
}

function classifyByConcept(a: CardProfile, b: CardProfile): string {
  return match({ a: a.polarity, b: b.polarity })
    .returnType<string>()
    .with({ a: "supportive", b: "supportive" }, () =>
      a.concepts.some((c) => b.concepts.includes(c)) ? "reinforcement" : "opportunity-firming",
    )
    .otherwise(() => {
      const shared = a.concepts.filter((c) => b.concepts.includes(c));
      return shared.length > 0 ? "continuation" : "modification";
    });
}

/** The concept a card expresses through a given kind of effect. */
const ADVERSE_CONCEPT: Record<string, string> = {
  obstruction: "obstacle",
  closure: "ending",
  escalation: "conflict",
  diminishment: "erosion",
  delay: "delay",
  uncertainty: "doubt",
};

const RESOLVING_CONCEPT: Record<string, string> = {
  resolution: "breakthrough",
  reopening: "opening",
};

function conceptForEffect(profile: CardProfile, kind: "adverse" | "resolving"): string {
  const map = kind === "adverse" ? ADVERSE_CONCEPT : RESOLVING_CONCEPT;
  for (const effect of profile.effects) {
    if (map[effect]) return map[effect]!;
  }
  return profile.concepts[0] ?? "weight";
}

export interface TripleSemantics {
  relation: string;
  direction: SymbolicDirection;
  /** Which card carries the difficulty, if any (index into cardIds). */
  difficultyAt: number | null;
  /** Which card carries the resolution, if any (index into cardIds). */
  resolutionAt: number | null;
  /** The difficulty's concept, e.g. "obstacle", "doubt". */
  difficultyConcept: string | null;
  /** The resolution's concept, e.g. "breakthrough", "hope". */
  resolutionConcept: string | null;
  /** Shared concept when the cards pull the same way. */
  sharedConcept: string | null;
  hasDifficulty: boolean;
  hasResolution: boolean;
  allSupportive: boolean;
}

/**
 * Three-card semantics: the composition of what the three cards do together. The result
 * names what is actually present — a difficulty, a resolution, a shared theme, or plain
 * development — instead of assuming a favourable/adverse template.
 */
export function classifyTriple(cardIds: number[]): TripleSemantics {
  const profiles = cardIds.map((id) => CARD_PROFILES[id]);
  const empty: TripleSemantics = {
    relation: "triple-develops",
    direction: "unclear",
    difficultyAt: null,
    resolutionAt: null,
    difficultyConcept: null,
    resolutionConcept: null,
    sharedConcept: null,
    hasDifficulty: false,
    hasResolution: false,
    allSupportive: false,
  };
  if (cardIds.length !== 3 || profiles.some((p) => !p)) return empty;
  const [a, b, c] = profiles as [CardProfile, CardProfile, CardProfile];

  const adverseIndexes = profiles.map((p, i) => (isAdverseCard(p) ? i : -1)).filter((i) => i !== -1);
  const resolvingIndexes = profiles.map((p, i) => (isResolvingCard(p) ? i : -1)).filter((i) => i !== -1);
  const sharedConcept =
    a.concepts.find((concept) => b.concepts.includes(concept) || c.concepts.includes(concept)) ??
    b.concepts.find((concept) => c.concepts.includes(concept)) ??
    null;
  // Cards can reinforce each other without sharing a single theme. The proposition then is
  // that they strengthen one another, not that they speak of one particular thing.
  const reinforcementConcept = sharedConcept ?? "the same direction";

  const difficultyAt = adverseIndexes.length > 0 ? adverseIndexes[0]! : null;
  const resolutionAt = resolvingIndexes.length > 0 ? resolvingIndexes[0]! : null;
  // The concept named in the text must be the one the card's adverse or resolving effect
  // actually expresses, not merely its first listed theme.
  const difficultyConcept = difficultyAt !== null ? conceptForEffect(profiles[difficultyAt]!, "adverse") : null;
  const resolutionConcept = resolutionAt !== null ? conceptForEffect(profiles[resolutionAt]!, "resolving") : null;

  const hasDifficulty = difficultyAt !== null;
  const hasResolution = resolutionAt !== null;
  const allSupportive = profiles.every((p) => p.polarity === "supportive");

  // A resolution resolves only when it follows the difficulty it answers.
  const resolutionFollows = hasDifficulty && hasResolution && resolutionAt! > difficultyAt!;
  const resolutionPrecedes = hasDifficulty && hasResolution && resolutionAt! < difficultyAt!;

  const base = { difficultyAt, resolutionAt, difficultyConcept, resolutionConcept, sharedConcept, hasDifficulty, hasResolution, allSupportive };

  return (
    match({ resolutionFollows, resolutionPrecedes, hasDifficulty, hasResolution, sharedConcept: { }, allSupportive: { } })
      .returnType<TripleSemantics>()
      .with({ resolutionFollows: true }, () => ({ ...base, relation: "triple-resolves", direction: "favourable" }))
      .with({ resolutionPrecedes: true }, () => ({ ...base, relation: "triple-blocked", direction: "mixed" }))
      .with({ hasDifficulty: true, hasResolution: true }, () => ({ ...base, relation: "triple-blocked", direction: "mixed" }))
      .with({ hasDifficulty: true }, () => ({ ...base, relation: "triple-compounds", direction: "unfavourable" }))
      .with({ hasResolution: true }, () => ({ ...base, relation: "triple-confirms", direction: "favourable" }))
      .with({ allSupportive: true }, () => ({ ...base, relation: "triple-reinforces", direction: "favourable" }))
      .with({ sharedConcept: { } }, () => ({ ...base, relation: "triple-reinforces", direction: "favourable" }))
      .otherwise(() => ({ ...base, relation: "triple-develops", direction: "unclear" }))
  );
}

/**
 * Authored triple readings. Every sentence names what is actually present in the sequence:
 * the difficulty and its concept, the resolution and its concept, or the shared theme.
 * Nothing is asserted that the cards do not carry.
 */
export function tripleText(semantics: TripleSemantics, cardIds: number[]): string {
  const names = cardIds.map((id) => CARD_PROFILES[id]?.name ?? "");
  const concepts = cardIds.map((id) => CARD_PROFILES[id]?.concepts[0] ?? "");
  const [a, b, c] = names;
  const [ca, cb, cc] = concepts;
  const difficultyCard = semantics.difficultyAt !== null ? names[semantics.difficultyAt]! : null;
  const resolutionCard = semantics.resolutionAt !== null ? names[semantics.resolutionAt]! : null;
  const difficultyConcept = semantics.difficultyConcept ?? "";
  const resolutionConcept = semantics.resolutionConcept ?? "";

  switch (semantics.relation) {
    case "triple-resolves":
      return difficultyCard && resolutionCard
        ? `${difficultyCard} brings the ${difficultyConcept} into these three positions, and ${resolutionCard} answers it with ${resolutionConcept}: the two meet here, and the answer comes last.`
        : `${a}, ${b} and ${c} move the situation toward ${resolutionConcept}, and the sequence confirms the direction.`;
    case "triple-blocked":
      return difficultyCard && resolutionCard
        ? `${resolutionCard} opens a way through with ${resolutionConcept}, but ${difficultyCard} stands in it with ${difficultyConcept}: in these three positions the way forward and the thing that blocks it are the same story.`
        : `${a}, ${b} and ${c} hold a difficulty of ${difficultyConcept} that nothing in the sequence answers.`;
    case "triple-compounds":
      return difficultyCard
        ? `${difficultyCard} brings ${difficultyConcept} into these three positions, and nothing beside it answers: ${b} and ${c} carry the weight forward rather than lifting it.`
        : `${a}, ${b} and ${c} carry ${difficultyConcept} through the sequence.`;
    case "triple-confirms":
      return resolutionCard
        ? `${resolutionCard} supplies ${resolutionConcept} here, and ${a} and ${b} make room for it: the sequence agrees on the direction.`
        : `${a}, ${b} and ${c} agree on one direction.`;
    case "triple-reinforces":
      return semantics.sharedConcept
        ? `${a}, ${b} and ${c} all speak of ${semantics.sharedConcept}: the three positions strengthen one another rather than argue.`
        : `${a}, ${b} and ${c} strengthen one another without arguing: the three positions pull in the same direction.`;
    default:
      return `${a} leads into ${b}, which leads into ${c}: the three positions run from ${ca} through ${cb} to ${cc}, and the situation develops across them rather than turning at any one.`;
  }
}
