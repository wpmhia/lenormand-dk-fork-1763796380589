import { match } from "ts-pattern";
import { CARD_PROFILES } from "./knowledge/cards";
import { PAIR_OVERRIDES } from "./knowledge/pairs/overrides";
import { pairKey } from "./structured-facts";
import type { CardProfile, SymbolicDirection } from "./schema";

/**
 * Relation-first classification: a pair's meaning comes from what the two cards do to each
 * other (obstruction, resolution, reinforcement, contradiction…), never from counting
 * positive versus negative cards.
 */

const ADVERSE: (CardProfile["effects"][number])[] = ["obstruction", "closure", "escalation", "diminishment", "delay", "uncertainty"];

const has = (profile: CardProfile, effect: string) => profile.effects.includes(effect as never);
const isAdverse = (profile: CardProfile) => profile.effects.some((e) => ADVERSE.includes(e as never));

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

/** How decisive a relation is: lower wins when several relations are present. */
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
  const resolving = (profile: CardProfile) => has(profile, "resolution") || has(profile, "reopening");

  return (
    match({ a, b })
      .returnType<string>()
      .when(
        ({ a, b }) => isAdverse(a) && resolving(b),
        () => "adverse-resolved",
      )
      .when(
        ({ a, b }) => isAdverse(b) && resolving(a),
        () => "resolution-blocked",
      )
      .when(
        ({ a, b }) => has(a, "closure") && (has(b, "reopening") || has(b, "opportunity")),
        () => "closure-then-renewal",
      )
      .when(
        ({ a, b }) => has(a, "closure") && isAdverse(b) && !has(b, "reopening"),
        () => "closure-threat",
      )
      .when(
        ({ a, b }) => has(a, "uncertainty") && (has(b, "resolution") || has(b, "reinforcement")),
        () => "clarity-after-doubt",
      )
      .when(
        ({ a, b }) => isAdverse(a) && (has(b, "obstruction") || isAdverse(b)),
        () => "escalation",
      )
      .when(
        ({ a, b }) => isAdverse(a) && has(b, "diminishment"),
        () => "diminishment",
      )
      .when(
        ({ a, b }) => isAdverse(a) && (b.polarity === "neutral" || has(b, "uncertainty")),
        () => "adverse-standing",
      )
      .when(
        ({ a, b }) => isAdverse(b) && a.polarity === "supportive",
        () => "support-under-strain",
      )
      .when(
        ({ a, b }) => isAdverse(a) && b.polarity === "supportive",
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

/** Three-card compositional semantics: how the third card modifies the pair before it. */
export function classifyTriple(cardIds: number[]): { relation: string; roles: string[]; direction: SymbolicDirection } {
  if (cardIds.length !== 3) return { relation: "triple-develops", roles: [], direction: "unclear" };
  const profiles = cardIds.map((id) => CARD_PROFILES[id]);
  if (profiles.some((p) => !p)) return { relation: "triple-develops", roles: [], direction: "unclear" };
  const [a, b, c] = profiles as [CardProfile, CardProfile, CardProfile];

  const resolves = (profile: CardProfile) => has(profile, "resolution") || has(profile, "reopening");
  const aAdverse = isAdverse(a);
  const bAdverse = isAdverse(b);
  const cAdverse = isAdverse(c);
  const cResolves = resolves(c);
  const pairAdverse = aAdverse || bAdverse;
  const pairResolves = resolves(a) || resolves(b);
  const pairSupportive = a.polarity === "supportive" && b.polarity === "supportive";
  const cSupportive = c.polarity === "supportive";

  return (
    match({ aAdverse, bAdverse, cAdverse, cResolves, pairAdverse, pairResolves, pairSupportive, cSupportive })
      .returnType<{ relation: string; roles: string[]; direction: SymbolicDirection }>()
      .with({ bAdverse: true, aAdverse: false, cSupportive: true, cResolves: false }, () => ({
        relation: "triple-buried",
        roles: ["the outer cards carry goodwill that the middle card weighs down"],
        direction: "mixed",
      }))
      .with({ pairAdverse: true, cResolves: true }, () => ({
        relation: "triple-resolves",
        roles: ["the first two cards set the difficulty", "the last card works through it"],
        direction: "favourable",
      }))
      .with({ pairResolves: true, cAdverse: true }, () => ({
        relation: "triple-blocked",
        roles: ["the first two cards find their way", "the last card closes the route behind them"],
        direction: "mixed",
      }))
      .with({ pairResolves: true, bAdverse: true, cAdverse: false }, () => ({
        relation: "triple-blocked-way",
        roles: ["the way opens in the first pair", "the middle card blocks it", "the last card waits beyond"],
        direction: "mixed",
      }))
      .with({ pairResolves: true, cAdverse: false }, () => ({
        relation: "triple-resolves",
        roles: ["the pair works through the difficulty", "the last card lets the resolution stand"],
        direction: "favourable",
      }))
      .with({ cAdverse: true, cResolves: false, pairSupportive: false, aAdverse: false, bAdverse: false }, () => ({
        relation: "triple-compounds",
        roles: ["the first two cards set the tone", "the last card hardens it"],
        direction: "unfavourable",
      }))
      .with({ aAdverse: true, cResolves: false, cAdverse: false }, () => ({
        relation: "triple-compounds",
        roles: ["the pressure builds across the three positions instead of releasing"],
        direction: "unfavourable",
      }))
      .with({ cResolves: true }, () => ({
        relation: "triple-confirms",
        roles: ["the first two cards move the matter along", "the last card confirms the direction"],
        direction: "favourable",
      }))
      .otherwise(() => {
        const shared = a.concepts.filter((concept) => b.concepts.includes(concept) || c.concepts.includes(concept));
        return shared.length > 0
          ? { relation: "triple-reinforces", roles: ["the three cards pull the same way"], direction: "favourable" }
          : { relation: "triple-develops", roles: ["each card modifies the next"], direction: "unclear" };
      })
  );
}

/** Authored triple readings, with card names interpolated as factual labels. Several
 *  formulations per relation; the position sum selects one deterministically. */
const TRIPLE_FRAMES: Record<string, string[]> = {
  "triple-resolves": [
    "{a} and {b} set up a difficulty that {c} actively works through: within these three positions the problem and its answer appear together, and the answer comes last.",
    "Here the difficulty and its answer share three positions: {a} and {b} create the pressure, and {c} is what releases it.",
  ],
  "triple-blocked": [
    "{a} and {b} find their way forward, but {c} closes the route behind them: what these three positions achieve, the last position takes back.",
    "A way forward appears in {a} and {b}, and {c} takes it back: the sequence gives and then withdraws.",
  ],
  "triple-blocked-way": [
    "{a} opens the way, {b} blocks it, and {c} waits beyond the blockage: the solution and the obstacle share these three positions.",
    "Between {a} and {c} stands {b}: the way through is found, held up, and still waiting.",
  ],
  "triple-compounds": [
    "{a} and {b} set a tone that {c} hardens: the pressure builds across the three positions instead of releasing.",
    "The weight grows with each step here: {a} begins it, {b} feeds it, and {c} adds to it.",
  ],
  "triple-confirms": [
    "{a} and {b} move the matter along, and {c} confirms the direction: the three positions agree.",
    "These three positions agree with each other: {a} starts, {b} continues, {c} confirms.",
  ],
  "triple-reinforces": [
    "{a}, {b} and {c} pull the same way: the three positions support one another's theme.",
    "One theme runs through all three: {a}, {b} and {c} strengthen each other.",
  ],
  "triple-develops": [
    "{a} leads into {b}, which leads into {c}: across these three positions the matter develops rather than turns.",
    "The three positions form a chain: {a} sets the situation, {b} works within it, and {c} carries it onward.",
    "What begins with {a} passes through {b} and arrives at {c}: a sequence of development, not a turning point.",
  ],
  "triple-buried": [
    "{a} and {c} carry goodwill that {b} weighs down in the middle: the difficulty sits between two helpful positions rather than after them.",
    "The helpful cards stand on either side here: {a} and {c} surround {b}, and the middle is where the weight lives.",
  ],
};

export function tripleText(classification: { relation: string }, cardIds: number[], variantHint?: number): string {
  const names = cardIds.map((id) => CARD_PROFILES[id]?.name ?? "");
  const [a, b, c] = names;
  const variants = TRIPLE_FRAMES[classification.relation] ?? ["{a}, {b} and {c} sit in sequence."];
  const variantIndex = (variantHint ?? cardIds.reduce((sum, id) => sum + id, 0)) % variants.length;
  return variants[Math.abs(variantIndex)]
    .replace("{a}", a)
    .replace("{b}", b)
    .replace("{c}", c);
}
