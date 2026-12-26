import { PAIR_TEXTS_A } from "./pairs/pairs-a";
import { PAIR_TEXTS_B } from "./pairs/pairs-b";
import { PAIR_TEXTS_C } from "./pairs/pairs-c";
import { PAIR_TEXTS_D } from "./pairs/pairs-d";
import { PAIR_TEXTS_E } from "./pairs/pairs-e";
import { HOUSE_TEXTS } from "./houses";
import { DAILY_TEXTS } from "./daily";
export type KnowledgeBank = Record<string, string>;

const CARD_TEXTS: Record<string, string> = {
  "card.1": "The Rider brings news, movement and arrival. Something is on its way into the situation: a message, a person or a development that sets things in motion. What the news contains depends on the cards beside it, but the fact of movement itself is certain.",
  "card.2": "The Clover offers small luck and brief opportunity. A chance appears, light and time-sensitive, and it rewards quick attention rather than long deliberation. It is a modest card: welcome, but not a guarantee of anything large.",
  "card.3": "The Ship speaks of distance, journeys and trade. Something in the situation is far away, travelling, or coming from abroad. It carries desire as well as distance: the pull toward something not currently within reach.",
  "card.4": "The House is home, family and security. It grounds the situation in the everyday: the place, the household and the people who belong together. Whatever stands beside it is measured against what is stable and familiar.",
  "card.5": "The Tree grows slowly. Health, roots and long duration belong to it: whatever it touches develops over time and cannot be rushed. It speaks of the deep, patient layer of the situation.",
  "card.6": "The Clouds obscure. Doubt, confusion and lack of clarity come with this card, and the honest reading is that something in the situation is not yet understood. The fog is real, but it is a condition, not a verdict.",
  "card.7": "The Snake winds. Complication, desire and indirect paths belong to it, and in some contexts caution about another person's motives. Whatever it touches bends: the straight road is not available while it stands in the way.",
  "card.8": "The Coffin closes and rests. Endings, illness, stillness and withdrawal gather around it. It is a heavy card, but its stillness is also a pause: what it closes belongs to a chapter, not necessarily to the whole story.",
  "card.9": "The Bouquet gives graciously. Gifts, invitations, appreciation and pleasant moments belong to it. Where it stands, something kind is offered or received, and the situation is sweetened.",
  "card.10": "The Scythe cuts. Sudden decisions, sharp breaks and risk belong to it, and in harvest contexts, a clean clearing. What it touches is ended or decided quickly, and the cut, while abrupt, makes the situation definite.",
  "card.11": "The Whip strikes repeatedly. Conflict, arguments, friction and disciplined effort belong to it. Where it stands, something is contested or rehearsed, and the tension is part of the situation's texture.",
  "card.12": "The Birds converse and fret. Talk, discussion, nervousness and anxious chatter belong to it, and in couples' questions it speaks for the pair. What it touches is being talked about, and the talk has an edge.",
  "card.13": "The Child begins. New starts, small things, youth and inexperience belong to it. Whatever it touches is young: fresh, unformed, and needing care rather than judgement.",
  "card.14": "The Fox works and watches. Employment, strategy, self-interest and caution belong to it. Where it stands, someone's practical interest is engaged, and in some contexts wariness about honesty is warranted, though it is never proof of deceit on its own.",
  "card.15": "The Bear carries weight. Strength, resources, authority and protection belong to it. Where it stands, power or provision is present, whether as support or as a force to be reckoned with.",
  "card.16": "The Stars point upward. Hope, goals, guidance and clarity belong to it. Where it stands, direction is visible and the situation connects to something larger than the present moment.",
  "card.17": "The Stork changes. Movement, relocation, improvement and new cycles belong to it. Whatever it touches is in transition, and the change is genuine rather than cosmetic.",
  "card.18": "The Dog stays. Friendship, loyalty and support belong to it. Where it stands, a companion is present, and the bond is dependable, sometimes to the point of blindness.",
  "card.19": "The Tower stands apart. Institutions, authority, boundaries and isolation belong to it. Where it stands, structure defines the situation, and the structure may protect or may wall off.",
  "card.20": "The Garden gathers. Public life, community, social spaces and events belong to it. Where it stands, the situation is shared or witnessed, and others play a part.",
  "card.21": "The Mountain blocks. Obstacles, delay, difficulty and distance belong to it. Whatever it touches is impeded: the way forward exists but is harder, longer or steeper than hoped.",
  "card.22": "The Paths fork. Choices, alternatives and decisions belong to it. Where it stands, more than one direction is open, and the situation requires choosing.",
  "card.23": "The Mice gnaw. Erosion, worry, small losses and depletion belong to it. Whatever it touches is being worn at, gradually and often unnoticed, until the loss is counted.",
  "card.24": "The Heart loves. Affection, emotional connection and preference belong to it. Where it stands, feeling is the centre of the situation, and the question is finally about what is loved and what is felt.",
  "card.25": "The Ring binds. Commitment, agreements, contracts and cycles belong to it. Where it stands, something is promised or repeated, and the bond, once made, shapes what follows.",
  "card.26": "The Book holds what is not yet open. Knowledge, study, secrets and records belong to it. Where it stands, something is known to some and not to others, and learning or disclosure is part of the situation.",
  "card.27": "The Letter communicates in writing. Messages, documents and information belong to it. Where it stands, the situation exists on paper or is waiting for the words that will put it there.",
  "card.28": "The Man is a male person in the situation. His identity depends entirely on the question and the focus chosen: he may be the querent, the partner, a colleague or a stranger. His presence makes the situation personal.",
  "card.29": "The Woman is a female person in the situation. Her identity depends entirely on the question and the focus chosen: she may be the querent, the partner, a relative or a stranger. Her presence makes the situation personal.",
  "card.30": "The Lily matures. Peace, experience, integrity and harmony belong to it, with an elder or wise figure in some contexts. Where it stands, calm is available, earned rather than granted.",
  "card.31": "The Sun succeeds. Vitality, success, warmth and clarity belong to it. Where it stands, the situation is bright or moving toward brightness, and the energy for it is present.",
  "card.32": "The Moon recognises. Honour, reputation, mood and deep feeling belong to it. Where it stands, the situation is acknowledged or strongly felt, and the emotional undertone is significant.",
  "card.33": "The Key opens. Solutions, certainty and access belong to it. Where it stands, the answer exists, the door unlocks, and what seemed settled-in becomes movable.",
  "card.34": "The Fish flows. Money, business, commerce and abundance belong to it. Where it stands, resources move, and the material side of the situation is alive.",
  "card.35": "The Anchor holds. Stability, security, work and persistence belong to it. Where it stands, something is fixed in place, whether as the security hoped for or as a weight that keeps things where they are.",
  "card.36": "The Cross weighs. Burden, hardship and duty belong to it, with faith or destiny as a secondary reading in some traditions. Where it stands, something must be carried, and the carrying is unavoidable.",
};

/** Honest provenance labels based on the existing source registries. */
export const KNOWLEDGE_PROVENANCE = {
  card: (sourceIds: string[]): string =>
    `source-compared card meaning (${sourceIds.join(", ") || "source IDs pending"}); expert review pending; not a claim of independent expert approval`,
  pair: "application-authored pair note (original-contextual; no historical source claim)",
  house: "application-authored house theme (original-contextual; standard house-of-card-N construct; no historical source claim)",
} as const;

export const KNOWLEDGE_BANK: KnowledgeBank = {
  ...CARD_TEXTS,
  ...Object.fromEntries(Object.entries(PAIR_TEXTS_A).map(([k, v]) => [`pair.${k}`, v])),
  ...Object.fromEntries(Object.entries(PAIR_TEXTS_B).map(([k, v]) => [`pair.${k}`, v])),
  ...Object.fromEntries(Object.entries(PAIR_TEXTS_C).map(([k, v]) => [`pair.${k}`, v])),
  ...Object.fromEntries(Object.entries(PAIR_TEXTS_D).map(([k, v]) => [`pair.${k}`, v])),
  ...Object.fromEntries(Object.entries(PAIR_TEXTS_E).map(([k, v]) => [`pair.${k}`, v])),
  ...HOUSE_TEXTS,
  ...DAILY_TEXTS,
};

function pairKey(cardA: number, cardB: number): string {
  return cardA < cardB ? `${cardA}.${cardB}` : `${cardB}.${cardA}`;
}

export function getCombinationMeaning(cardA: number, cardB: number): string {
  const note = KNOWLEDGE_BANK[`pair.${pairKey(cardA, cardB)}`] ?? "";
  const title = note.match(/^[^.]+/)?.[0]?.trim() ?? "";
  return title || "No universal note is recorded for this pairing";
}

export function getCombinationInterpretation(cardA: number, cardB: number): string {
  return (KNOWLEDGE_BANK[`pair.${pairKey(cardA, cardB)}`] ?? "").trim();
}

export function getCardInterpretation(cardId: number): string {
  return (KNOWLEDGE_BANK[`card.${cardId}`] ?? "").trim();
}

export function getHouseInterpretation(house: number): string {
  return (KNOWLEDGE_BANK[`house.${house}`] ?? "").trim();
}
