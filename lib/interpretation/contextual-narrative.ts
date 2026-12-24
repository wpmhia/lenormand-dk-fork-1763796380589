import { CARD_PROFILES } from "./knowledge/cards";
import { contextualMeaning, meaningDomain, type MeaningDomain } from "./knowledge/context";
import { HOUSE_THEMES } from "./knowledge/houses";
import {
  capitalized,
  interpretPairContext,
  interpretTripleContext,
  joinNatural,
} from "./contextual";
import type { InterpretationPlan, Section } from "./schema";
import {
  conciseGridFinding,
  constructiveFindingFromPlan,
  explanationTripleFromPlan,
  rankSignificatorNeighbours,
} from "./engine";
export { rankSignificatorNeighbours };
import type { SpreadFacts } from "./structured-facts";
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

function questionTextFor(plan: InterpretationPlan, fallbackQuestion = ""): string {
  return (plan.analysis.normalizedQuestion ?? plan.question ?? fallbackQuestion ?? "")
    .trim()
    .replace(/[?.!]+$/, "");
}

function questionPhraseFor(plan: InterpretationPlan, fallbackQuestion = ""): string {
  const question = questionTextFor(plan, fallbackQuestion);
  return question ? `the question "${question}"` : "this reading";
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

function conciseTheme(cardIds: number[], domain: MeaningDomain): string {
  return cardIds.map((id) => contextualMeaning(id, domain).noun).join(", ");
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
    return `${opening.name} (${contextualMeaning(opening.cardId, domain).noun}) opens, ${centre.name} (${contextualMeaning(centre.cardId, domain).noun}) sits at the centre, and ${closing.name} (${contextualMeaning(closing.cardId, domain).noun}) closes`;
  }
  const selected = (input.plan.gridLines ?? [])
    .map((positions) =>
      input.rel.triples.find(
        (triple) => triple.positions.length === positions.length && triple.positions.every((p, index) => p === positions[index]),
      ),
    )
    .filter((triple): triple is RelationGraph["triples"][number] => Boolean(triple));
  if (selected.length) return selected.slice(0, 2).map((triple) => conciseGridFinding(triple, domain)).join("; ");
  const centre = facts.centre ?? facts.cards[Math.floor(facts.cardCount / 2)]!;
  return `${centre.name} (${contextualMeaning(centre.cardId, domain).noun}) holds the centre`;
}

function renderGuidanceAnswer(input: ContextualNarrativeInput, domain: MeaningDomain): string[] {
  const guidance = input.plan.guidance;
  if (!guidance) return [spreadBeat(input, domain)];
  return [guidance.approach, guidance.caution].filter((item): item is string => Boolean(item));
}

function buildAnswer(input: ContextualNarrativeInput, domain: MeaningDomain): string {
  const { plan } = input;
  const intent = plan.analysis.intent ?? "general";
  const base = plan.synthesis?.summary ?? spreadBeat(input, domain);
  const sentences: string[] = [];
  const add = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const sentence = /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
    if (!sentences.some((existing) => existing.toLowerCase() === sentence.toLowerCase())) sentences.push(sentence);
  };

  if (!plan.analysis.understood) {
    add(base);
    add("Rephrasing the question more concretely will sharpen the reading");
  } else if (
    intent === "behavioral-guidance" ||
    intent === "communication-guidance" ||
    intent === "advice" ||
    intent === "action"
  ) {
    renderGuidanceAnswer(input, domain).forEach(add);
  } else if (intent === "timing") {
    const keyCard = input.facts.centre ?? input.facts.cards[Math.floor((input.facts.cardCount - 1) / 2)] ?? input.facts.cards[0]!;
    const tempo = CARD_PROFILES[keyCard.cardId]?.tempo ?? "moderate";
    const pace = tempo === "fast" ? "fast" : tempo === "slow" ? "slow" : "steady";
    add(`The pace is ${pace}, with ${keyCard.name} (${contextualMeaning(keyCard.cardId, domain).noun}) carrying the tempo: ${base}`);
  } else {
    add(base);
  }

  if (input.facts.cardCount === 1) {
    const card = input.facts.cards[0]!;
    add(`${card.name} is the whole spread in a one-card draw, so its emphasis on ${contextualMeaning(card.cardId, domain).noun} is the point the reading returns to`);
  }
  if (input.originalQuestion && input.originalQuestion.trim() !== input.question.trim()) {
    sentences.unshift("The same cards are read from this new angle; no new cards are drawn and the positions stay fixed.");
  }
  return sentences.join(" ");
}

function section(id: string, title: string, paragraphs: string[], keys: string[]): Section {
  return { id, title, paragraphs, keys };
}

function singleSections(input: ContextualNarrativeInput, domain: MeaningDomain): Section[] {
  const { facts, plan, spreadId } = input;
  const card = facts.cards[0]!;
  const meaning = contextualMeaning(card.cardId, domain);
  const isDaily = spreadId === "daily-card";
  const question = questionPhraseFor(plan);
  const seed = `${input.question}|${card.cardId}|${domain}`;
  const opening = isDaily
    ? pick([`For today, ${card.name} is the card to read.`, `Today's card is ${card.name}.`], seed)
    : pick([`The single card for this question is ${card.name}.`, `${card.name} is the card drawn for this question.`], seed);
  const overview = [
    opening,
    `${card.name} brings ${meaning.noun}: ${meaning.clause}.`,
    plan.synthesis?.summary ?? `Read against ${question}, the card's emphasis is ${meaning.noun}.`,
  ].join(" ");
  const detail = isDaily
    ? `Keep the day's emphasis on ${meaning.noun} in view.`
    : `The card's emphasis on ${meaning.noun} is the point to carry into ${question}.`;
  return [section("core", "The card", [overview, detail], ["single.overview", "single.detail"])];
}

function lineSections(input: ContextualNarrativeInput, domain: MeaningDomain): Section[] {
  const { facts, rel, plan, cardIds } = input;
  const question = questionPhraseFor(plan);
  const count = facts.cards.length;
  const opening = facts.cards[0]!;
  const centre = facts.cards[Math.floor(count / 2)]!;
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
  const overviewParts = [
    overviewOpen,
    `Read as one connected line for ${question}, with ${centre.name} holding the centre.`,
  ];

  const lineConnectors = ["From the opening, ", "As the line reaches the centre, ", "From there, ", "Toward the close, ", "At the end, "];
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
        count === 3 ? (index === 0 ? "From the opening, " : "Toward the close, ") : lineConnectors[index] ?? "";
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
        text = raw.startsWith(aName) || raw.startsWith(bName)
          ? `${connector}${raw}`
          : `${connector}${raw.charAt(0).toLowerCase()}${raw.slice(1)}`;
      }
      previousCardId = edge.pair.cardB;
      return { ...combination, text };
    })
    .filter((combination, index, all) => all.findIndex((item) => item.proposition === combination.proposition) === index);

  const movementParagraphs: string[] = [];
  if (transitions.length) {
    movementParagraphs.push(transitions.slice(0, 2).map((item) => item.text).join(" "));
    if (transitions.length > 2) movementParagraphs.push(transitions.slice(2).map((item) => item.text).join(" "));
  }

  const synthesis = plan.synthesis?.summary ?? `The line closes on ${closing.name} (${contextualMeaning(closing.cardId, domain).noun}).`;
  const keys = ["line.overview", ...transitions.map((_, index) => `line.transition.${index}`), "line.synthesis"];
  return [
    section("overview", "The line as a whole", [overviewParts.join(" ")], [keys[0]!]),
    ...(movementParagraphs.length
      ? [section("movement", "How the line moves", movementParagraphs, transitions.map((_, index) => `line.transition.${index}`))]
      : []),
    section("synthesis", "Putting the line together", [synthesis], ["line.synthesis"]),
  ];
}

function describeSignificatorFrame(input: ContextualNarrativeInput): string | null {
  const { facts } = input;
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
  return `${roleLabel(sig.role)} sits at position ${sig.position} as the person card.`;
}

function gridSections(input: ContextualNarrativeInput, domain: MeaningDomain): Section[] {
  const { facts, rel, plan } = input;
  const question = questionPhraseFor(plan);
  const isPetit = facts.cardCount === 9;
  const centre = facts.centre ?? facts.cards[Math.floor(facts.cardCount / 2)]!;
  const centreMeaning = contextualMeaning(centre.cardId, domain);

  const overviewParts = [
    `This ${isPetit ? "nine-card tableau" : "Grand Tableau"} is read against ${question}.`,
    `${centre.name} (${centreMeaning.noun}) holds the centre, where ${centreMeaning.clause}.`,
  ];
  const significatorFrame = describeSignificatorFrame(input);
  if (significatorFrame) overviewParts.push(significatorFrame);

  const selectedLines = (plan.gridLines ?? [])
    .map((positions) =>
      rel.triples.find(
        (triple) =>
          triple.positions.length === positions.length &&
          triple.positions.every((position, index) => position === positions[index]),
      ),
    )
    .filter((triple): triple is RelationGraph["triples"][number] => Boolean(triple));
  const seen = new Set<string>();
  const lineSentences = selectedLines
    .map((triple) => interpretTripleContext(triple.cardIds, triple, domain, "grid").text.trim())
    .filter(Boolean)
    .map((text) => `${capitalized(text.replace(/[.]+$/, ""))}.`)
    .filter((sentence) => {
      const key = sentence.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const lineParagraphs: string[] = [];
  for (let index = 0; index < lineSentences.length; index += 2) {
    lineParagraphs.push(lineSentences.slice(index, index + 2).join(" "));
  }

  const sections: Section[] = [
    section("overview", isPetit ? "The tableau as a whole" : "The Grand Tableau as a whole", [overviewParts.join(" ")], ["grid.overview"]),
  ];
  if (lineParagraphs.length) {
    sections.push(
      section("movement", "The lines through the spread", lineParagraphs, selectedLines.map((_, index) => `grid.line.${index}`)),
    );
  }
  sections.push(
    section(
      "synthesis",
      "Putting the spread together",
      [plan.synthesis?.summary ?? `Read against ${question}, the tableau remains open across its connected lines.`],
      ["grid.synthesis"],
    ),
  );
  return sections;
}

function buildTechnicalDetails(input: ContextualNarrativeInput, domain: MeaningDomain): string[] {
  const { facts, plan } = input;
  const lines: string[] = [];
  lines.push(`Spread: ${plan.spreadId} (${facts.cardCount} cards)`);
  lines.push("Positions: " + facts.cards.map((card) => `${card.position}=${card.name}`).join(", "));
  if (facts.significators.length) {
    lines.push("Significators: " + facts.significators.map((sig) => `${sig.role} at position ${sig.position}`).join("; "));
  }
  lines.push(
    "Traditional card meanings: " +
      facts.cards.map((card) => `${card.position}. ${card.name} — ${CARD_PROFILES[card.cardId]?.concepts.join(", ") ?? ""}`).join("; "),
  );
  lines.push(
    "Contextual meanings: " +
      facts.cards.map((card) => `${card.position}. ${card.name} — ${contextualMeaning(card.cardId, domain).noun}`).join("; "),
  );
  for (const pair of facts.pairs) {
    lines.push(`Positions ${pair.positionA}-${pair.positionB}: ${CARD_PROFILES[pair.cardA]?.name} + ${CARD_PROFILES[pair.cardB]?.name}${pair.direction ? ` (${pair.direction})` : ""}`);
  }
  for (const group of facts.groups) {
    lines.push(`Geometry ${group.label}: ${group.positions.join("-")} (${group.cardIds.map((id) => CARD_PROFILES[id]?.name).join(", ")})`);
  }
  for (const house of facts.houses.slice(0, 12)) {
    const def = HOUSE_THEMES[house.house];
    lines.push(`House ${house.house} (${def}): ${CARD_PROFILES[house.cardId]?.name}`);
  }
  lines.push(`Symbolic direction: ${plan.direction}`);
  if (plan.synthesis?.summary) lines.push(`Synthesis: ${plan.synthesis.summary}`);
  lines.push(`Units selected: ${plan.coverage.selected}`);
  if (plan.unresolved.length) lines.push(`Unresolved: ${plan.unresolved.join(" ")}`);
  return lines;
}

export function buildContextualNarrative(input: ContextualNarrativeInput): ContextualNarrativeResult {
  const subject = input.plan.analysis.subject && input.plan.analysis.subject !== "general" ? input.plan.analysis.subject : null;
  const domain = meaningDomain(subject);
  if (input.spreadId === "daily-card") {
    const daily = getDailyCardContent(input.cardIds[0] ?? 0);
    if (daily) {
      const answer = `${daily.headline} ${daily.interpretation}`;
      const sections: Section[] = [
        { id: "daily", title: daily.title, paragraphs: [daily.headline, daily.interpretation], keys: ["daily.headline", "daily.interpretation"] },
        { id: "daily-focus", title: "Your focus today", paragraphs: [daily.focus], keys: ["daily.focus"] },
      ];
      const reading = [daily.title, daily.headline, daily.interpretation, "Your focus today", daily.focus].join("\n\n");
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
  const answer = buildAnswer(input, domain);
  const sections =
    input.facts.layout === "single"
      ? singleSections(input, domain)
      : input.facts.layout === "line"
        ? lineSections(input, domain)
        : gridSections(input, domain);
  const reading = sections.map((item) => item.paragraphs.join("\n\n")).filter(Boolean).join("\n\n");
  return {
    answer,
    reading,
    sections,
    wordCount: reading.split(/\s+/).filter(Boolean).length,
    missing: [],
    technical: buildTechnicalDetails(input, domain),
  };
}
