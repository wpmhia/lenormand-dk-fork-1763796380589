import { match } from "ts-pattern";
import { CARD_PROFILES } from "./knowledge/cards";
import { cardProfileForSubjects } from "./knowledge/context";
import { PAIR_OVERRIDES } from "./knowledge/pairs/overrides";
import type { CardProfile, QuestionSubject, SymbolicDirection } from "./schema";

/**
 * Semantic relation primitives: what two or three cards do to one another.
 *
 * Composition is evidence-driven. A difficulty is only described when a card in the
 * sequence actually carries an adverse effect, and a resolution is only described when
 * another card in the sequence actually carries one. Nothing is asserted from the
 * favourable/adverse balance alone.
 */

const ADVERSE_EFFECTS = ["obstruction", "closure", "escalation", "diminishment", "delay"];
const BLOCKING_EFFECTS = ["obstruction", "closure", "diminishment", "delay"];
const RESOLVING_EFFECTS = ["resolution"];
const RENEWAL_EFFECTS = ["reopening", "opportunity"];

export const hasEffect = (profile: CardProfile, effect: string): boolean => profile.effects.includes(effect as never);
const isBlockingCard = (profile: CardProfile): boolean =>
  profile.polarity === "challenging" ||
  profile.effects.some((effect) => BLOCKING_EFFECTS.includes(effect as never));
/**
 * Adverse means a card carries a genuinely obstructive, escalating, closing or delaying
 * effect (or is challenging overall). A neutral card whose own theme belongs to the current
 * question subject (for example Birds in a communication reading) is nervous energy, not an
 * automatic blockage. Emotional uncertainty on Moon or Book is not automatically adverse.
 */
export const isAdverseCard = (profile: CardProfile, subjects: QuestionSubject[] = []): boolean => {
  // Apply subject-specific contextual overrides (for example Tower's autonomy in an
  // attraction reading) without mutating the traditional profile.
  const effective = cardProfileForSubjects(profile.id, subjects) ?? profile;
  const belongsToSubject =
    subjects.length > 0 && effective.subjects.some((subject) => subjects.includes(subject));
  if (
    belongsToSubject &&
    effective.polarity === "neutral" &&
    !effective.effects.some((effect) => BLOCKING_EFFECTS.includes(effect as never))
  ) {
    return false;
  }
  return (
    effective.polarity === "challenging" ||
    effective.effects.some((effect) => ADVERSE_EFFECTS.includes(effect as never))
  );
};
export const isResolvingCard = (profile: CardProfile): boolean => profile.effects.some((e) => RESOLVING_EFFECTS.includes(e as never));
/** A neutral or supportive beginning/opportunity is a renewal, not an automatic resolution. */
export const isRenewalCard = (profile: CardProfile): boolean =>
  profile.effects.some((e) => RENEWAL_EFFECTS.includes(e as never)) &&
  !isResolvingCard(profile) &&
  profile.polarity !== "challenging";

export const RELATION_DIRECTION: Record<string, SymbolicDirection> = {
  "triple-resolves": "favourable",
  "triple-confirms": "favourable",
  "triple-reinforces": "favourable",
  "triple-interrupted-renewal": "mixed",
  "triple-fragile-renewal": "mixed",
  "triple-adverse-mitigated": "mixed",
  "triple-closure": "unfavourable",
  "triple-compounds": "unfavourable",
  "triple-develops": "unclear",
  "adverse-resolved": "favourable",
  "closure-then-renewal": "favourable",
  "clarity-after-doubt": "favourable",
  "reinforcement": "favourable",
  "opportunity-firming": "favourable",
  "persons-meet": "favourable",
  "person-context": "unclear",
  "resolution-blocked": "mixed",
  "contradiction": "mixed",
  "support-under-strain": "mixed",
  "adverse-mitigated": "mixed",
  "closure-threat": "unfavourable",
  "escalation": "unfavourable",
  "diminishment": "unfavourable",
  "adverse-standing": "unfavourable",
  "obstruction-standing": "unfavourable",
  "reopening": "favourable",
  "transformation": "unclear",
  "continuation": "unclear",
  "modification": "unclear",
};

/** Provenance for every relation class emitted by the engine. */
export const RELATION_PROVENANCE: Record<string, string> = {
  "person-context": "person-focal",
  "triple-resolves": "contextual-triple",
  "triple-confirms": "contextual-triple",
  "triple-reinforces": "contextual-triple",
  "triple-interrupted-renewal": "contextual-triple",
  "triple-fragile-renewal": "contextual-triple",
  "triple-adverse-mitigated": "contextual-triple",
  "triple-closure": "contextual-triple",
  "triple-compounds": "contextual-triple",
  "triple-develops": "contextual-triple",
  "adverse-resolved": "directional-semantics",
  "resolution-blocked": "directional-semantics",
  "closure-then-renewal": "directional-semantics",
  "reopening": "directional-semantics",
  "closure-threat": "directional-semantics",
  "clarity-after-doubt": "directional-semantics",
  "opportunity-firming": "directional-semantics",
  "obstruction-standing": "directional-semantics",
  "reinforcement": "card-concepts",
  "support-under-strain": "directional-semantics",
  "diminishment": "directional-semantics",
  "continuation": "card-concepts",
  "persons-meet": "card-concepts",
  "contradiction": "directional-semantics",
  "transformation": "card-concepts",
  "adverse-mitigated": "directional-semantics",
  "adverse-standing": "directional-semantics",
  "escalation": "directional-semantics",
  "modification": "card-concepts",
};

/** How decisive a relation is when several relations are present: lower wins. */
export const RELATION_PRIORITY: string[] = [
  "adverse-resolved",
  "closure-then-renewal",
  "clarity-after-doubt",
  "reopening",
  "obstruction-standing",
  "transformation",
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
  "person-context",
  "continuation",
  "modification",
];

export function classifyPairRelation(
  cardA: number,
  cardB: number,
  subjects: QuestionSubject[] = [],
): string {
  const a = cardProfileForSubjects(cardA, subjects) ?? CARD_PROFILES[cardA];
  const b = cardProfileForSubjects(cardB, subjects) ?? CARD_PROFILES[cardB];
  if (!a || !b) return "modification";
  const directed = PAIR_OVERRIDES[`${cardA}.${cardB}`];
  const overrideApplies =
    subjects.length === 0 ||
    !directed?.subjects?.length ||
    directed.subjects.some((subject) => subjects.includes(subject));
  if (overrideApplies && directed?.relation && RELATION_DIRECTION[directed.relation]) {
    if (
      subjects.includes("communication") &&
      directed.relation === "resolution-blocked" &&
      !isBlockingCard(b)
    ) {
      // A neutral communication card does not block a resolution when communication is the ask.
    } else {
      return directed.relation;
    }
  }
  // A canonical/unordered overlay is storage only. It must never make card B -> A inherit
  // the direction of A -> B; un-overridden order is derived from the cards in draw order.
  // (Canonical pairKey lookup is reserved for meaning text, never for directed classification.)
  const resolving = (profile: CardProfile) => isResolvingCard(profile);
  const adverse = (profile: CardProfile) => isAdverseCard(profile, subjects);

  return (
    match({ a, b })
      .returnType<string>()
      .when(
        ({ a, b }) => adverse(a) && resolving(b),
        () => "adverse-resolved",
      )
      .when(
        ({ a, b }) => isBlockingCard(b) && resolving(a),
        () => "resolution-blocked",
      )
      .when(
        ({ a, b }) => hasEffect(a, "closure") && (hasEffect(b, "reopening") || hasEffect(b, "opportunity")),
        () => "closure-then-renewal",
      )
      .when(
        ({ a, b }) => hasEffect(a, "closure") && adverse(b) && !hasEffect(b, "reopening"),
        () => "closure-threat",
      )
      .when(
        ({ a, b }) => hasEffect(a, "uncertainty") && (hasEffect(b, "resolution") || hasEffect(b, "reinforcement")),
        () => "clarity-after-doubt",
      )
      .when(
        ({ a, b }) => adverse(a) && (hasEffect(b, "obstruction") || (adverse(b) && b.polarity === "challenging")),
        () => "escalation",
      )
      .when(
        ({ a, b }) => adverse(a) && hasEffect(b, "diminishment"),
        () => "diminishment",
      )
      .when(
        ({ a, b }) => {
          const aSig = a.id === 28 || a.id === 29;
          const bSig = b.id === 28 || b.id === 29;
          return (aSig || bSig) && !(aSig && bSig);
        },
        () => "person-context",
      )
      .when(
        ({ a, b }) => adverse(a) && (b.polarity === "neutral" || hasEffect(b, "uncertainty")),
        () => "adverse-standing",
      )
      .when(
        ({ a, b }) => adverse(a) && adverse(b),
        () => "escalation",
      )
      .when(
        ({ a, b }) => hasEffect(b, "closure") && !adverse(a),
        () => "closure-threat",
      )
      .when(
        ({ a, b }) => adverse(b) && a.polarity === "supportive",
        () => "support-under-strain",
      )
      .when(
        ({ a, b }) => adverse(a) && b.polarity === "supportive",
        () => "adverse-mitigated",
      )
      .otherwise(() => classifyByConcept(a, b, subjects))
  );
}

function classifyByConcept(a: CardProfile, b: CardProfile, subjects: QuestionSubject[]): string {
  const communication =
    subjects.includes("communication") ||
    a.subjects.includes("communication") ||
    b.subjects.includes("communication");
  if (
    communication &&
    a.polarity === "supportive" &&
    b.polarity !== "challenging" &&
    a.concepts.some((concept) => ["hope", "clarity", "guidance"].includes(concept)) &&
    b.concepts.some((concept) => ["conversation", "anxiety", "couple"].includes(concept))
  ) {
    return "opportunity-firming";
  }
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
  /** Which card carries the first difficulty, if any (index into cardIds). */
  difficultyAt: number | null;
  /** Every adverse card in the sequence, in draw order. */
  adverseAt: number[];
  /** Which card carries the final resolution, if any (index into cardIds). */
  resolutionAt: number | null;
  /** Every resolving card in the sequence, in draw order. */
  resolutionIndexes: number[];
  /** A neutral/supportive renewal or small beginning, if present. */
  renewalAt: number | null;
  /** True when a later supportive card softens an obstacle without resolving it. */
  hasMitigation: boolean;
  /** An adverse closure card, if present. */
  closureAt: number | null;
  /** Ordered adjacent pair relations for the two sides of the triple. */
  adjacentRelations: [string, string];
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
 * Three-card semantics: evaluate all three cards and both ordered adjacent pairs together.
 * A later adverse card cancels an earlier resolution's claim to be final; a neutral Child or
 * opportunity card is a fragile renewal, not an automatic resolution. No single position
 * "wins" by default.
 */
export function classifyTriple(cardIds: number[], subjects: QuestionSubject[] = []): TripleSemantics {
  const profiles = cardIds.map((id) => cardProfileForSubjects(id, subjects) ?? CARD_PROFILES[id]);
  const empty: TripleSemantics = {
    relation: "triple-develops",
    direction: "unclear",
    difficultyAt: null,
    adverseAt: [],
    resolutionAt: null,
    resolutionIndexes: [],
    renewalAt: null,
    hasMitigation: false,
    closureAt: null,
    adjacentRelations: ["modification", "modification"],
    difficultyConcept: null,
    resolutionConcept: null,
    sharedConcept: null,
    hasDifficulty: false,
    hasResolution: false,
    allSupportive: false,
  };
  if (cardIds.length !== 3 || profiles.some((profile) => !profile)) return empty;
  const [a, b, c] = profiles as [CardProfile, CardProfile, CardProfile];
  const sequence = [a, b, c];
  const adjacentRelations: [string, string] = [
    classifyPairRelation(cardIds[0]!, cardIds[1]!, subjects),
    classifyPairRelation(cardIds[1]!, cardIds[2]!, subjects),
  ];

  const adverse = (profile: CardProfile) => isAdverseCard(profile, subjects);
  const adverseAt = profiles
    .map((profile, index) => (adverse(profile) ? index : -1))
    .filter((index) => index !== -1);
  const blockingAdverseAt = adverseAt.filter((index) => isBlockingCard(profiles[index]!));
  const supportiveCount = profiles.filter((profile) => !adverse(profile) && profile.polarity === "supportive").length;
  const nonAdverseCount = profiles.length - adverseAt.length;
  const substantiveSupport = profiles.filter(
    (profile) =>
      !adverse(profile) &&
      ["stabilisation", "reinforcement", "resolution", "reopening"].some((effect) => hasEffect(profile, effect)),
  ).length;
  const resolutionIndexes = profiles
    .map((profile, index) => (isResolvingCard(profile) ? index : -1))
    .filter((index) => index !== -1);
  const renewalIndex = profiles.findIndex((profile) => isRenewalCard(profile));
  const closureIndex = profiles.findIndex((profile) => adverse(profile) && hasEffect(profile, "closure"));
  const renewalAt = renewalIndex === -1 ? null : renewalIndex;
  const closureAt = closureIndex === -1 ? null : closureIndex;
  const sharedConcept =
    a.concepts.find((concept) => b.concepts.includes(concept) || c.concepts.includes(concept)) ??
    b.concepts.find((concept) => c.concepts.includes(concept)) ??
    null;

  const difficultyAt = adverseAt.length > 0 ? adverseAt[0]! : null;
  const resolutionAt = resolutionIndexes.length > 0 ? resolutionIndexes[resolutionIndexes.length - 1]! : null;
  const difficultyConcept = difficultyAt !== null ? conceptForEffect(profiles[difficultyAt]!, "adverse") : null;
  const resolutionConcept = resolutionAt !== null ? conceptForEffect(profiles[resolutionAt]!, "resolving") : null;
  const hasDifficulty = adverseAt.length > 0;
  const hasResolution = resolutionIndexes.length > 0;
  const allSupportive = profiles.every((profile) => profile.polarity === "supportive");

  const pairBlocking = new Set(["escalation", "diminishment", "adverse-standing", "obstruction-standing", "closure-threat", "resolution-blocked"]);
  const composedMitigation =
    adjacentRelations[1] === "adverse-mitigated" ||
    (adverse(profiles[0]!) && profiles[2]!.polarity === "supportive" && !resolutionIndexes.length);
  let relation = "triple-develops";
  let direction: SymbolicDirection = "unclear";

  if (hasResolution) {
    const finalResolution = resolutionIndexes[resolutionIndexes.length - 1]!;
    const laterAdverse = blockingAdverseAt.filter((index) => index > finalResolution);
    if (laterAdverse.length > 0 || adjacentRelations[1] && pairBlocking.has(adjacentRelations[1])) {
      // A resolution occurred, but a later card reintroduces genuine blockage or closure.
      relation = "triple-interrupted-renewal";
      direction = hasEffect(sequence[2]!, "closure") ? "unfavourable" : "mixed";
    } else if (allSupportive) {
      relation = "triple-reinforces";
      direction = "favourable";
    } else if (blockingAdverseAt.length > 0) {
      // Every blocking difficulty is answered by a later resolving card.
      relation = "triple-resolves";
      direction = "favourable";
    } else {
      relation = "triple-confirms";
      direction = "favourable";
    }
  } else if (hasDifficulty) {
    const finalAdverse = adverse(c);
    const finalClosure = finalAdverse && hasEffect(c, "closure");
    const centralRenewal = b !== undefined && isRenewalCard(sequence[1]!);
    const renewsBeforeEnd = renewalAt !== null && renewalAt < adverseAt[adverseAt.length - 1]!;
    if (finalClosure) {
      relation = "triple-closure";
      direction = "unfavourable";
    } else if (centralRenewal && adverseAt.includes(0) && adverseAt.includes(2)) {
      // Renewal is held between two adverse influences; it remains fragile, not resolved.
      relation = "triple-fragile-renewal";
      direction = "mixed";
    } else if (
      composedMitigation ||
      (supportiveCount >= 2 && substantiveSupport >= 2 && nonAdverseCount >= adverseAt.length && !finalAdverse)
    ) {
      // Compose the adjacent pair relations: mitigation is explicit partial relief, not resolution.
      const substantiveMitigation =
        supportiveCount >= 2 &&
        substantiveSupport >= 2 &&
        nonAdverseCount >= adverseAt.length &&
        !finalAdverse;
      relation = "triple-adverse-mitigated";
      direction = substantiveMitigation ? "mixed" : "unfavourable";
    } else if (renewsBeforeEnd && finalAdverse) {
      relation = "triple-interrupted-renewal";
      direction = "mixed";
    } else {
      relation = "triple-compounds";
      direction = "unfavourable";
    }
  } else if (allSupportive) {
    relation = "triple-reinforces";
    direction = "favourable";
  } else if (profiles.some((profile) => profile.polarity === "supportive")) {
    // Some constructive evidence without a resolution or adverse card: a qualified lean,
    // not a claim of unanimous support.
    relation = "triple-confirms";
    direction = "favourable";
  } else {
    // Neutral combinations (even with a shared theme) stay developing/unclear.
    relation = "triple-develops";
    direction = "unclear";
  }

  return {
    relation,
    direction,
    difficultyAt,
    adverseAt,
    resolutionAt,
    resolutionIndexes,
    renewalAt,
    hasMitigation: relation === "triple-adverse-mitigated",
    closureAt,
    adjacentRelations,
    difficultyConcept,
    resolutionConcept,
    sharedConcept,
    hasDifficulty,
    hasResolution,
    allSupportive,
  };
}

function namesFor(cardIds: number[]): string[] {
  return cardIds.map((id) => CARD_PROFILES[id]?.name ?? "the card");
}

function listNames(names: string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const PLURAL_CARD_NAMES = /^(?:Birds|Crossroads|Mice)$/;
const PLURAL_VERBS: Record<string, string> = {
  brings: "bring", leaves: "leave", follows: "follow", adds: "add", offers: "offer",
  gives: "give", closes: "close", opens: "open", keeps: "keep", holds: "hold",
  makes: "make", takes: "take", turns: "turn", points: "point", supplies: "supply",
  meets: "meet", introduces: "introduce", answers: "answer", marks: "mark", shows: "show",
  has: "have", is: "are", was: "were", does: "do", sets: "set", comes: "come",
  enters: "enter", reinforces: "reinforce", presses: "press", reaches: "reach",
  sits: "sit", tells: "tell", cuts: "cut", carries: "carry", creates: "create",
};

function agreePluralCardNames(text: string): string {
  return text.replace(
    /\b(Birds|Crossroads|Mice)\s+([a-z]+)\b/g,
    (match, name: string, verb: string) => {
      const replacement = PLURAL_VERBS[verb];
      return replacement && PLURAL_CARD_NAMES.test(name) ? `${name} ${replacement}` : match;
    },
  );
}

/**
 * Authored triple readings. Every sentence names what is actually present in the sequence:
 * the adverse cards, the resolution, the renewal threatened by pressure, or the shared theme.
 * Nothing is asserted that the cards do not carry.
 */
export function tripleText(semantics: TripleSemantics, cardIds: number[]): string {
  const names = namesFor(cardIds);
  const concepts = cardIds.map((id) => CARD_PROFILES[id]?.concepts[0] ?? "");
  const [a, b, c] = names;
  const [ca, cb, cc] = concepts;
  const difficultyCard = semantics.difficultyAt !== null ? names[semantics.difficultyAt]! : null;
  const resolutionCard = semantics.resolutionAt !== null ? names[semantics.resolutionAt]! : null;
  const difficultyConcept = semantics.difficultyConcept ?? "";
  const resolutionConcept = semantics.resolutionConcept ?? "";
  const renewalCard = semantics.renewalAt !== null ? names[semantics.renewalAt]! : null;
  const adverseNames = semantics.adverseAt.map((index) => names[index]!);
  const otherNames = names.filter((_, index) => index !== semantics.resolutionAt && index !== semantics.difficultyAt);
  const finalName = names[2]!;
  const finalConcept = concepts[2]!;
  const laterAdverseIndex = semantics.adverseAt.filter((index) => semantics.resolutionAt === null || index > semantics.resolutionAt).pop() ?? null;
  const laterAdverseName = laterAdverseIndex !== null ? names[laterAdverseIndex]! : finalName;

  const rendered = (() => {
    switch (semantics.relation) {
      case "triple-resolves":
        return difficultyCard && resolutionCard
          ? `${listNames(adverseNames)} ${adverseNames.length > 1 ? "bring" : "brings"} ${difficultyConcept} into these three positions, and ${resolutionCard} answers it with ${resolutionConcept}${otherNames.length ? `, with ${listNames(otherNames)} framing the movement` : ""}: the difficulty is met, and no card after ${resolutionCard} turns the opening back into obstruction.`
          : `${a}, ${b} and ${c} move toward ${resolutionConcept}, and the sequence sustains the direction.`;
      case "triple-confirms":
        return resolutionCard
          ? `${resolutionCard} supplies ${resolutionConcept}, while ${listNames(otherNames)} ${otherNames.length > 1 ? "add" : "adds"} ${otherNames.map((name) => { const index = names.indexOf(name); return concepts[index] ?? "its theme"; }).join(" and ")} without introducing a conflicting weight: the sequence leans one way.`
          : `${a} brings ${ca}, ${b} brings ${cb}, and ${c} brings ${cc}; the sequence leans constructive without a card opposing it.`;
      case "triple-interrupted-renewal":
        return `${resolutionCard ?? renewalCard ?? b} brings a real opening (${resolutionConcept || cb || "a new step"}), but ${laterAdverseName} follows with ${laterAdverseIndex === 2 ? finalConcept : concepts[laterAdverseIndex ?? 2]}: the opening is interrupted rather than cancelled, and must be carried through that pressure rather than settled automatically.`;
      case "triple-fragile-renewal":
        return renewalCard
          ? `${renewalCard} introduces a small beginning between ${a} (${ca}) and ${c} (${cc}); the new chapter is real, but ${a} and ${c} keep it exposed to ${semantics.adverseAt.length > 1 ? "the pressures on both sides" : "the surrounding strain"}, so it is fragile rather than resolved.`
          : `${a}, ${b} and ${c} hold a fragile opening (${cb}) while ${listNames(adverseNames)} keep it exposed to strain.`;
      case "triple-adverse-mitigated":
        return `${difficultyCard ?? a} brings ${difficultyConcept}, while ${listNames(names.filter((_, index) => !semantics.adverseAt.includes(index))) || "the later cards"} offer${(names.length - adverseNames.length) === 1 ? "s" : ""} a partial counterweight. The difficulty is softened rather than fully resolved, and the sequence stays qualified.`;
      case "triple-closure":
        return `${a} (${ca}) gives way to ${b} (${cb}), and ${finalName} (${finalConcept}) closes the sequence.${renewalCard && renewalCard !== finalName ? ` ${renewalCard} is an opening that is not carried through.` : ""} Nothing after that closure reopens the line, so the movement ends in closure rather than renewal.`;
      case "triple-compounds":
        return difficultyCard
          ? `${a} brings ${ca}, ${b} adds ${cb}, and ${c} closes with ${cc}. ${difficultyConcept ? difficultyConcept.charAt(0).toUpperCase() + difficultyConcept.slice(1) : difficultyConcept} presses through these three positions, with no resolving card inside the sequence.`
          : `${a}, ${b} and ${c} carry ${difficultyConcept} through the sequence.`;
      case "triple-reinforces":
        return semantics.sharedConcept && !semantics.allSupportive
          ? `${a}, ${b} and ${c} reinforce one another around ${semantics.sharedConcept}, and no adverse card enters the sequence to oppose them.`
          : `${a} brings ${ca}, ${b} adds ${cb}, and ${c} completes the constructive movement with ${cc}; all three support one another without a counterweight.`;
      default:
        return `${a} brings ${ca}, ${b} brings ${cb}, and ${c} brings ${cc}; the sequence develops across all three without settling into a clear resolution or an adverse verdict.`;
    }
  })();
  return agreePluralCardNames(rendered);
}
