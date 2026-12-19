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

const PLURAL_CARD_NAMES = /^(?:Birds|Crossroads|Mice)$/;
const PLURAL_VERBS: Record<string, string> = {
  brings: "bring", leaves: "leave", follows: "follow", adds: "add", offers: "offer",
  gives: "give", closes: "close", opens: "open", keeps: "keep", holds: "hold",
  makes: "make", takes: "take", turns: "turn", points: "point", supplies: "supply",
  meets: "meet", introduces: "introduce", answers: "answer", marks: "mark", shows: "show",
  has: "have", is: "are", was: "were", does: "do", sets: "set", comes: "come",
  enters: "enter", reinforces: "reinforce", presses: "press", reaches: "reach",
  sits: "sit", tells: "tell", cuts: "cut", carries: "carry", creates: "create",
  remains: "remain", appears: "appear", passes: "pass", stands: "stand", begins: "begin",
  needs: "need", feels: "feel", looks: "look", strengthens: "strengthen", echoes: "echo",
  confirms: "confirm", completes: "complete", supports: "support", lives: "live",
};

/** Keep card-name agreement natural ("Birds bring", not "Birds brings"). */
function agreePluralCardNames(text: string): string {
  return text.replace(
    /\b(Birds|Crossroads|Mice)\s+([a-z]+)\b/g,
    (match, name: string, verb: string) => {
      const replacement = PLURAL_VERBS[verb];
      return replacement && PLURAL_CARD_NAMES.test(name) ? `${name} ${replacement}` : match;
    },
  );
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
    ({ A, B, a, b }) => `${A} meets ${B} at a turning point: ${a} is real, but ${b} follows and opens a path the first card could not provide on its own.`,
    ({ A, B, a, b }) => `${A} brings ${a} into the foreground, and ${B} supplies ${b} as the counterweight. What begins as obstruction is answered later in the line.`,
  ],
  "closure-then-renewal": [
    ({ A, B, a, b }) => `${A} closes one chapter with ${a}, and ${B} opens another with ${b}. The ending clears the ground rather than ending the story.`,
    ({ A, B, a, b }) => `Where ${A} brings ${a}, ${B} follows with ${b}: something has to finish before the next phase can take shape.`,
    ({ A, B, a, b }) => `${A} marks a full stop through ${a}, and ${B} begins the next sentence with ${b}. The direction is from completion toward a fresh opening.`,
  ],
  "clarity-after-doubt": [
    ({ A, B, a, b }) => `${A} leaves ${a} in the picture, and ${B} follows with ${b}. The later card steadies the picture without erasing what came before.`,
    ({ A, B, a, b }) => `First ${A} brings ${a}, and then ${B} brings ${b}. What was obscured starts to clear as the line moves on.`,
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
    ({ A, B, a, b }) => `${A} brings ${a} into the situation, and ${B} adds ${b}; the second card keeps the first pressure active rather than resolving it.`,
    ({ A, B, a, b }) => `${A} brings ${a}, and ${B} reinforces it with ${b}. Neither card offers a release from that strain, so the tension carries forward.`,
  ],
  "obstruction-standing": [
    ({ A, B, a, b }) => `${A} brings ${a}, and ${B} keeps ${b} active beside it. The obstruction is not removed by what follows; it remains part of the situation.`,
    ({ A, B, a, b }) => `With ${A} holding ${a} and ${B} adding ${b}, the block stays in place rather than lifting.`,
  ],
  transformation: [
    ({ A, B, a, b }) => `${A} brings ${a}, and ${B} turns it into ${b}. The situation changes form rather than simply continuing or ending.`,
    ({ A, B, a, b }) => `${A} sets ${a} in motion, and ${B} steers that movement toward ${b}. This is a genuine shift in condition.`,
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
    ({ A, B, a, b }) => `${a} from ${A} finds support in ${b} from ${B}. The pair repeats one signal in two related forms.`,
  ],
  "opportunity-firming": [
    ({ A, B, a, b }) => `${A} brings ${a}, and ${B} adds ${b}, so the constructive note is steadied rather than left as a passing chance.`,
    ({ A, B, a, b }) => `${A} brings ${a}; ${B} adds ${b} and makes the opening firmer than it first looked.`,
    ({ A, B, a, b }) => `${A} offers ${a}, and ${B} supplies ${b} to steady it. What starts lightly gains enough weight to be acted on.`,
  ],
  "person-context": [
    ({ A, B, a, b }) => `${A} (${a}) and ${B} (${b}) meet in the same situation: the person card marks a focal participant, and it does not add adversity or virtue on its own.`,
    ({ A, B, a, b }) => `The pair sets ${A} (${a}) beside ${B} (${b}). The person card marks who the reading is attending to, and it does not add adversity or virtue on its own.`,
  ],
  "persons-meet": [
    ({ A, B, a, b }) => `${A} and ${B} stand in the same frame: ${a} and ${b}. What passes between them belongs to the reading, but the cards show the connection rather than a private verdict about either person.`,
    ({ A, B, a, b }) => `${A} meets ${B} directly. Their presence brings ${a} and ${b} into the same situation, and the relationship between them is the point of the pair.`,
  ],
  continuation: [
    ({ A, B, a, b }) => `${A} brings ${a}, and ${B} keeps the same register with ${b}; the theme continues without a sharp turn.`,
    ({ A, B, a, b }) => `Across the pair, ${A} brings ${a} and ${B} adds ${b}; the same register continues rather than turning.`,
    ({ A, B, a, b }) => `${A} and ${B} keep to one channel: ${a} carries on as ${b}, without a break in direction.`,
  ],
  modification: [
    ({ A, B, a, b }) => `${A} brings ${a}, while ${B} adds ${b}; the two themes meet as one qualified movement rather than as separate messages.`,
    ({ A, B, a, b }) => `${A} brings ${a}, and ${B} turns that toward ${b}, so the combination has to be read through both cards together.`,
    ({ A, B, a, b }) => `${A} sets out ${a}, and ${B} adds ${b}; the second theme gives the first a different practical slant.`,
  ],
};

const UNKNOWN_RELATION_FRAMES: PairFrame[] = [
  ({ A, B, a, b }) =>
    `${A} brings ${a}, and ${B} brings ${b}. The directional relation between them is not a registered relation class, so the reading keeps the two cards distinct rather than forcing a generic modification.`,
];

function semanticPairResolution(
  cardA: number,
  cardB: number,
  relation: string,
  domain: MeaningDomain,
  a: string,
  b: string,
): string | null {
  if (!["modification", "contradiction", "support-under-strain", "adverse-mitigated"].includes(relation)) return null;
  const profileA = CARD_PROFILES[cardA];
  const profileB = CARD_PROFILES[cardB];
  if (!profileA || !profileB) return null;
  const ca = new Set(profileA.concepts);
  const cb = new Set(profileB.concepts);
  const A = profileA.name;
  const B = profileB.name;
  const has = (set: Set<string>, values: string[]) => values.some((value) => set.has(value));
  const cautious = ["caution", "self-interest", "strategy"];
  const loyal = ["loyalty", "friendship", "support"];
  const message = ["message-written", "information", "document", "conversation"];
  const young = ["beginning", "smallness", "person-child", "opportunity"];
  const unsure = ["uncertainty", "doubt", "secret"];

  if (has(ca, cautious) && has(cb, loyal)) {
    return `${A} and ${B} combine caution with loyalty: ${a} can coexist with ${b}, so trust stays clear-eyed rather than naive.`;
  }
  if (has(ca, loyal) && has(cb, cautious)) {
    return `${A}'s loyalty is met by ${B}'s caution: ${b} qualifies ${a}, so warmth stays open without becoming naive.`;
  }
  if (has(ca, message) && has(cb, young)) {
    return `${A} and ${B} favour simple, brief and uncomplicated communication: keep ${a} plain, short and unforced.`;
  }
  if (has(ca, young) && has(cb, message)) {
    return `${A} and ${B} keep communication simple and uncomplicated: a small, fresh start gives ${b} a lighter tone instead of a heavy statement.`;
  }
  if (has(ca, loyal) && has(cb, message)) {
    return `${A} and ${B} point to friendly, dependable and respectful communication: ${b} lands best when it stays steady and good-faith.`;
  }
  if (has(ca, message) && has(cb, loyal)) {
    return `${A} and ${B} point to respectful, dependable communication: ${b} is received in the spirit of ${a}, so clarity works best without pressure.`;
  }
  if (has(ca, young) && has(cb, unsure)) {
    return `${A} and ${B} set a new or simple approach beside unresolved uncertainty: ${a} meets ${b}, so avoid premature conclusions until the picture clears.`;
  }
  if (has(ca, unsure) && has(cb, young)) {
    return `${A} and ${B} place uncertainty around a new or simple approach: ${a} surrounds ${b}, so treat early impressions as provisional.`;
  }
  return null;
}

function personPairText(cardA: number, cardB: number, domain: MeaningDomain, a: string, b: string): string | null {
  const aIsPerson = cardA === 28 || cardA === 29;
  const bIsPerson = cardB === 28 || cardB === 29;
  if (aIsPerson === bIsPerson) return null;
  const person = aIsPerson ? { name: nameOf(cardA), noun: a } : { name: nameOf(cardB), noun: b };
  const other = aIsPerson ? { name: nameOf(cardB), noun: b } : { name: nameOf(cardA), noun: a };
  const variants = [
    `${person.name} is the focal participant beside ${other.name}: ${other.noun} colours how ${person.name} comes across in this situation, and the person card does not add adversity or fix a private motive on its own.`,
    `${other.name} brings ${other.noun} into the frame around ${person.name}; the person card marks the focal participant, so that setting shows how ${person.name} comes across without adding adversity of its own or inventing a private verdict.`,
    `Beside ${other.name} (${other.noun}), ${person.name} is read through that theme: the person card is a focal participant rather than an automatic sign of adversity or virtue.`,
  ];
  return pick(variants, `${cardA}-${cardB}-${domain}-person-pair`);
}

function personTripleText(
  cardIds: number[],
  semantics: TripleSemantics,
  mode: "sequence" | "grid",
  names: string[],
  meanings: { noun: string; clause: string }[],
): string | null {
  if (cardIds.filter((id) => id === 28 || id === 29).length !== 1) return null;
  const personIndex = cardIds.findIndex((id) => id === 28 || id === 29);
  const person = { name: names[personIndex]!, noun: meanings[personIndex]!.noun };
  const others = cardIds
    .map((id, index) => ({ id, name: names[index]!, noun: meanings[index]!.noun }))
    .filter((_, index) => index !== personIndex);
  const otherPhrases = others.map((item) => `${item.name} (${item.noun})`);
  const otherNouns = joinNatural(others.map((item) => item.noun));
  const adverseNames = semantics.adverseAt.map((index) => names[index]!).filter((name) => name !== person.name);
  const openingIndex = semantics.resolutionAt ?? semantics.renewalAt;
  const openingName = openingIndex !== null ? names[openingIndex]! : null;

  const seed = `${cardIds.join("-")}-${mode}-${semantics.relation}`;
  let relationNote: string;
  switch (semantics.relation) {
    case "triple-confirms":
    case "triple-reinforces":
      relationNote = pick(
        [
          "the cards support that impression without an opposing weight",
          "nothing in the combination pulls against that impression",
          "the line backs that impression cleanly rather than setting another weight against it",
        ],
        `${seed}-support`,
      );
      break;
    case "triple-resolves":
      relationNote = `${openingName ?? "a later opening"} answers the difficulty, so the impression opens rather than staying blocked`;
      break;
    case "triple-interrupted-renewal":
      relationNote = `${openingName ?? "the opening"} is real but interrupted by ${joinNatural(adverseNames.length ? adverseNames : ["the surrounding pressure"])} rather than cancelled`;
      break;
    case "triple-fragile-renewal":
      relationNote = "the opening remains real but fragile between the surrounding pressures";
      break;
    case "triple-adverse-mitigated":
      relationNote = "the difficulty is softened by the surrounding support rather than removed";
      break;
    case "triple-closure":
      relationNote = "the line closes on an ending, so the impression ends guarded or withdrawn rather than open";
      break;
    case "triple-compounds":
      relationNote = "the pressure carries through the line without a clear counterweight";
      break;
    default:
      relationNote = "the line stays open and still forming rather than settling into one verdict";
  }

  const lead = pick(
    [
      `${person.name} sits with ${joinNatural(otherPhrases)}: ${otherNouns} shape how ${person.name} comes across, and ${relationNote}.`,
      `Read with ${joinNatural(otherPhrases)}, ${person.name} comes across through ${otherNouns}; ${relationNote}.`,
      `${joinNatural(otherPhrases)} place ${person.name} in the frame, so ${person.name} is perceived through ${otherNouns}, where ${relationNote}.`,
    ],
    seed,
  );
  const boundary = pick(
    [
      `That describes how ${person.name} is perceived without assigning identities or inventing a third party or fixing a private motive.`,
      `This is an impression of ${person.name}, not a private verdict; it is read without assigning identities or inventing a third party.`,
      `The line shows how ${person.name} comes across without assigning identities or inventing a third party.`,
    ],
    `${seed}-boundary`,
  );
  return `${lead} ${boundary}`;
}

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
  variantOffset = 0,
): ContextualCombination {
  const a = contextualMeaning(cardA, domain);
  const b = contextualMeaning(cardB, domain);
  const direction = RELATION_DIRECTION[relation] ?? "unclear";
  const frames = PAIR_FRAMES[relation] ?? UNKNOWN_RELATION_FRAMES;
  const seed = `${cardA}-${cardB}-${relation}-${domain}`;
  const frameIndex = (hash(seed) + variantOffset) % frames.length;
  const personText = relation === "person-context" ? personPairText(cardA, cardB, domain, a.noun, b.noun) : null;
  const text = agreePluralCardNames(
    personText ??
      frames[frameIndex]!({
        A: nameOf(cardA),
        B: nameOf(cardB),
        a: a.noun,
        b: b.noun,
      }),
  );
  const resolvedText = semanticPairResolution(cardA, cardB, relation, domain, a.noun, b.noun);
  const combinationKey = `${cardA}.${cardB}`;
  if (resolvedText) {
    return {
      relation,
      direction,
      proposition: `${relation}:${direction}:${domain}:${combinationKey}`,
      text: agreePluralCardNames(resolvedText),
    };
  }
  return {
    relation,
    direction,
    proposition: `${relation}:${direction}:${domain}:${combinationKey}`,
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
  mode: "sequence" | "grid" = "sequence",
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
  const adverseNames = semantics.adverseAt.map((index) => names[index]!);
  const adverseNouns = semantics.adverseAt.map((index) => meanings[index]!.noun);
  const difficultyCard = semantics.difficultyAt !== null ? names[semantics.difficultyAt]! : null;
  const difficultyConcept = semantics.difficultyConcept ?? a.noun;
  const resolutionCard = semantics.resolutionAt !== null ? names[semantics.resolutionAt]! : null;
  const resolutionNoun = semantics.resolutionAt !== null ? meanings[semantics.resolutionAt]!.noun : null;
  const renewalCard = semantics.renewalAt !== null ? names[semantics.renewalAt]! : null;
  const renewalNoun = semantics.renewalAt !== null ? meanings[semantics.renewalAt]!.noun : null;
  const laterAdverseIndex = semantics.adverseAt
    .filter((index) => semantics.resolutionAt === null || index > semantics.resolutionAt)
    .pop() ?? null;
  const laterAdverseCard = laterAdverseIndex !== null ? names[laterAdverseIndex]! : C;
  const laterAdverseNoun = laterAdverseIndex !== null ? meanings[laterAdverseIndex]!.noun : c.noun;
  const otherIndexes = names
    .map((_, index) => index)
    .filter((index) => index !== semantics.resolutionAt && index !== semantics.difficultyAt);
  const otherCards = otherIndexes.map((index) => `${names[index]} (${meanings[index]!.noun})`);
  const nonAdverseIndexes = names.map((_, index) => index).filter((index) => !semantics.adverseAt.includes(index));
  const nonAdverseNames = nonAdverseIndexes.map((index) => names[index]!);
  const nonAdverseNouns = nonAdverseIndexes.map((index) => meanings[index]!.noun);
  const difficultyNoun =
    semantics.difficultyAt !== null ? meanings[semantics.difficultyAt]!.noun : adverseNouns[0] ?? a.noun;
  const closureName =
    semantics.closureAt !== null ? names[semantics.closureAt]! : laterAdverseCard;
  const closureNoun =
    semantics.closureAt !== null ? meanings[semantics.closureAt]!.noun : laterAdverseNoun;

  const personMeaning = personTripleText(cardIds, semantics, mode, names, meanings);
  if (personMeaning) {
    return {
      relation: semantics.relation,
      direction: semantics.direction,
      proposition: `${semantics.relation}:${semantics.direction}:${domain}:${cardIds.join(".")}`,
      text: agreePluralCardNames(personMeaning),
    };
  }

  let text: string;
  if (mode === "grid") {
    // A Grand Tableau line is a spatial combination (row/column window), not a sentence in a
    // chronological story: never call a cell "closing" or "final".
    switch (semantics.relation) {
      case "triple-resolves":
        text = resolutionCard
          ? `${resolutionCard} answers with ${resolutionNoun ?? "an opening"} alongside ${names.filter((name) => name !== resolutionCard).join(" and ")}${adverseNames.length ? `, meeting ${joinNatural(adverseNouns)}` : ""}; no other card here turns that opening back into obstruction.`
          : `${list} combine ${a.noun}, ${b.noun} and ${c.noun} toward an opening, and no card in this line opposes that direction.`;
        break;
      case "triple-confirms":
        text = resolutionCard
          ? `${resolutionCard} brings ${resolutionNoun}, and ${nonAdverseNames.filter((name) => name !== resolutionCard).join(" and ") || list} ${nonAdverseNames.filter((name) => name !== resolutionCard).length > 1 ? "add" : "adds"} ${joinNatural(nonAdverseNouns.filter((_, index) => names[nonAdverseIndexes[index]!] !== resolutionCard)) || "support"} without an opposing weight in this line.`
          : `${list} combine ${a.noun}, ${b.noun} and ${c.noun} in a constructive line without an opposing card.`;
        break;
      case "triple-interrupted-renewal": {
        const other = names.filter((name) => name !== resolutionCard && name !== laterAdverseCard);
        const seed = `${cardIds.join("-")}-grid-${semantics.relation}`;
        text = pick(
          [
            `${resolutionCard ?? renewalCard ?? B} brings ${resolutionNoun ?? renewalNoun ?? b.noun} into this line, while ${laterAdverseCard} adds ${laterAdverseNoun}${other.length ? ` alongside ${joinNatural(other)}` : ""}: the opening is interrupted rather than cancelled and has to be carried through that pressure.`,
            `${resolutionCard ?? renewalCard ?? B} opens the line with ${resolutionNoun ?? renewalNoun ?? b.noun}, but ${laterAdverseCard} (${laterAdverseNoun}) cuts across it${other.length ? ` beside ${joinNatural(other)}` : ""}; the promise is real, yet checked by friction.`,
            `A real opening through ${resolutionCard ?? renewalCard ?? B} (${resolutionNoun ?? renewalNoun ?? b.noun}) meets ${laterAdverseCard} (${laterAdverseNoun})${other.length ? ` beside ${joinNatural(other)}` : ""}: the direction is mixed, with the opening qualified rather than removed.`,
          ],
          seed,
        );
        break;
      }
      case "triple-fragile-renewal":
        text = renewalCard
          ? `${renewalCard} brings ${renewalNoun ?? b.noun} alongside ${names.filter((name) => name !== renewalCard).join(" and ")}; the other cards keep the new beginning exposed, so it remains fragile rather than resolved.`
          : `${list} hold a fragile opening (${b.noun}) while ${joinNatural(adverseNouns.length ? adverseNouns : [a.noun, c.noun])} keep it exposed.`;
        break;
      case "triple-adverse-mitigated":
        text = `${difficultyCard ?? A} brings ${difficultyConcept}, while ${names.filter((name) => name !== difficultyCard).join(" and ") || list} offer a partial counterweight in this line; the difficulty is softened rather than removed.`;
        break;
      case "triple-closure":
        text = `${closureName} brings ${closureNoun} alongside ${names.filter((name) => name !== closureName).join(" and ")}: closure presses through this line${renewalCard && renewalCard !== closureName ? `, while ${renewalCard} is an opening that is not carried through` : ""}, and nothing here reopens it.`;
        break;
      case "triple-compounds":
        text = nonAdverseNames.length
          ? `${joinNatural(nonAdverseNames)} ${nonAdverseNames.length > 1 ? "bring" : "brings"} ${joinNatural(nonAdverseNouns)}, while ${joinNatural(adverseNames)} ${adverseNames.length > 1 ? "add" : "adds"} ${joinNatural(adverseNouns)}; no card in this line offers a counterweight.`
          : `${list} combine ${joinNatural(adverseNouns)}, and no card in this line offers a counterweight.`;
        break;
      case "triple-reinforces":
        text = `${list} combine ${a.noun}, ${b.noun} and ${c.noun} in support of one another, without an opposing weight in this line.`;
        break;
      default:
        if (cardIds.includes(28) && cardIds.includes(29)) {
          const others = cardIds.filter((id) => id !== 28 && id !== 29).map(nameOf);
          text = `Woman and Man are linked${others.length ? ` through ${joinNatural(others)}` : ""} in this line: the placement frames the connection between the named people without assigning identities or inventing a third party, and it does not force a verdict on that bond.`;
        } else {
          text = `${list} combine ${a.noun}, ${b.noun} and ${c.noun} without a clear resolution or an adverse verdict, so the line stays open.`;
        }
    }
  } else switch (semantics.relation) {
    case "triple-resolves":
      text = resolutionCard
        ? `${adverseNames.length ? `${joinNatural(adverseNames)} ${adverseNames.length > 1 ? "bring" : "brings"} ${joinNatural(adverseNouns)}` : `${A} brings ${a.noun}`}, while ${resolutionCard} closes the movement with ${resolutionNoun}${otherCards.length ? `, with ${joinNatural(otherCards)} framing it` : ""}. No later card turns that opening back into obstruction, so the resolution is sustained rather than temporary.`
        : `${list} move toward an opening: ${A} brings ${a.noun}, ${B} adds ${b.noun}, and ${C} brings ${c.noun}.`;
      break;
    case "triple-confirms":
      text = resolutionCard
        ? `${resolutionCard} brings ${resolutionNoun}, while ${otherCards.length ? joinNatural(otherCards) : `${A} and ${B}`} ${otherCards.length > 1 ? "add" : "adds"} support without introducing an opposing weight.`
        : `${list} lean constructive: ${A} brings ${a.noun}, ${B} adds ${b.noun}, and ${C} brings ${c.noun} without a card opposing the direction.`;
      break;
    case "triple-interrupted-renewal": {
      const other = names.filter((name) => name !== resolutionCard && name !== laterAdverseCard);
      text = `${resolutionCard ?? renewalCard ?? B} opens with ${resolutionNoun ?? renewalNoun ?? b.noun}, but ${laterAdverseCard} follows with ${laterAdverseNoun}${other.length ? `, with ${joinNatural(other.map((name) => { const idx = names.indexOf(name); return `${name} (${meanings[idx]!.noun})`; }))} in the frame` : ""}: the opening is interrupted rather than cancelled, and has to be carried through that pressure rather than settled automatically.`;
      break;
    }
    case "triple-fragile-renewal":
      text = renewalCard
        ? `${renewalCard} sits between ${A} (${a.noun}) and ${C} (${c.noun}): the new beginning is real, but the surrounding friction keeps it exposed, so it remains fragile rather than resolved.`
        : `${list} hold a fragile beginning: ${b.noun} is surrounded by ${joinNatural(adverseNouns.length ? adverseNouns : [a.noun, c.noun])}.`;
      break;
    case "triple-adverse-mitigated":
      text = `${difficultyCard ?? A} brings ${difficultyConcept}, and ${otherCards.length ? joinNatural(otherCards) : `${B} and ${C}`} offer${otherCards.length === 1 ? "s" : ""} a partial counterweight. The difficulty is softened rather than removed, so the sequence stays qualified instead of resolving cleanly.`;
      break;
    case "triple-closure": {
      text = `${A} (${a.noun}) gives way to ${B} (${b.noun}), and ${C} (${c.noun}) closes the sequence.${renewalCard && renewalCard !== C ? ` ${renewalCard} is an opening that is not carried through.` : ""} Nothing after that closure reopens the line, so the movement ends in closure rather than resolution.`;
      break;
    }
    case "triple-compounds":
      text = `${A} brings ${a.noun}, ${B} adds ${b.noun}, and ${C} closes with ${c.noun}.${adverseNouns.length ? ` ${joinNatural(adverseNouns)} press through the line` : " The difficulty presses through the line"}, and nothing in the sequence offers a resolution or a counterweight.`;
      break;
    case "triple-reinforces":
      text = semantics.allSupportive
        ? `${A} brings ${a.noun}, ${B} adds ${b.noun}, and ${C} completes the constructive movement with ${c.noun}; all three support one another without an opposing card.`
        : `${list} strengthen one another around ${semantics.sharedConcept ?? b.noun}: ${A} brings ${a.noun}, ${B} adds ${b.noun}, and ${C} completes the pattern with ${c.noun}.`;
      break;
    default:
      if (cardIds.includes(28) && cardIds.includes(29)) {
        const others = cardIds.filter((id) => id !== 28 && id !== 29).map(nameOf);
        text = `Woman and Man are linked${others.length ? ` through ${joinNatural(others)}` : ""}: the line frames the connection between the named people without assigning identities or inventing a third party, and it does not force a verdict on that bond.`;
      } else {
        text = `${A} brings ${a.noun}, ${B} brings ${b.noun}, and ${C} brings ${c.noun}. The sequence moves through all three without a clear resolution or an adverse verdict, so its direction remains open.`;
      }
  }
  return {
    relation: semantics.relation,
    direction: semantics.direction,
    proposition: `${semantics.relation}:${semantics.direction}:${domain}:${cardIds.join(".")}`,
    text: agreePluralCardNames(text),
  };
}

function resolveTheme(adverseNouns: string[], fallback: string): string {
  return adverseNouns.length ? joinNatural(adverseNouns) : fallback;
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
