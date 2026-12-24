import { CARD_PROFILES } from "./knowledge/cards";
import { KNOWLEDGE_BANK, KNOWLEDGE_PROVENANCE } from "./knowledge/bank";
import { HOUSE_THEMES } from "./knowledge/houses";
import { TOPIC_CARDS } from "./card-subjects";
import type { InterpretationPlan, PlannedCombination, Section } from "./schema";
import type { SpreadFacts } from "./structured-facts";
import type { RelationGraph } from "./relation-graph";
import { getDailyCardContent } from "../daily-card-content";

export interface ContextualNarrativeInput {
  question: string;
  originalQuestion?: string;
  spreadId: string;
  cardIds: number[];
  facts: SpreadFacts;
  rel: RelationGraph;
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

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function joinNatural(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0]!;
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function cardName(cardId: number): string {
  return CARD_PROFILES[cardId]?.name ?? `Card ${cardId}`;
}

function cardKnowledge(cardId: number): string {
  return KNOWLEDGE_BANK[`card.${cardId}`] ?? "";
}

function cardProvenance(cardId: number): string {
  return KNOWLEDGE_PROVENANCE.card(CARD_PROFILES[cardId]?.sourceIds ?? []);
}

function pairKeyForPositions(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function section(id: string, title: string, paragraphs: string[], keys: string[]): Section {
  return { id, title, paragraphs, keys };
}

function buildAnswer(input: ContextualNarrativeInput): string {
  const base = input.plan.synthesis?.summary ?? "";
  if (input.originalQuestion && input.originalQuestion.trim() !== input.question.trim()) {
    return `The same cards are read from this new angle; no new cards are drawn and the positions stay fixed. ${base}`;
  }
  return base;
}

function topicPositions(facts: SpreadFacts, plan: InterpretationPlan): Set<number> {
  const subject = plan.analysis.subject;
  if (!subject || subject === "general") return new Set();
  const topic = new Set(TOPIC_CARDS[subject] ?? []);
  return new Set(facts.cards.filter((card) => topic.has(card.cardId)).map((card) => card.position));
}

function singleSections(input: ContextualNarrativeInput): Section[] {
  const { facts, plan } = input;
  const card = facts.cards[0]!;
  const overview = [
    `The single card for this question is ${card.name}.`,
    cardKnowledge(card.cardId),
    plan.synthesis?.summary ?? "",
  ].filter(Boolean);
  return [section("core", "The card", overview, ["single.overview", "single.synthesis"])];
}

function lineSections(input: ContextualNarrativeInput): Section[] {
  const { facts, plan, rel } = input;
  const count = facts.cards.length;
  const opening = facts.cards[0]!;
  const centre = facts.cards[Math.floor(count / 2)]!;
  const closing = facts.cards[count - 1]!;
  const name = count === 3 ? "three-card" : count === 5 ? "five-card" : `${count}-card`;
  const overview = [
    `This ${name} line runs from ${opening.name} to ${closing.name}, with ${centre.name} at the centre.`,
    `Centre card: ${centre.name} — ${cardKnowledge(centre.cardId)}`,
  ].join(" ");
  const transitions = [...rel.edges]
    .sort((a, b) => a.pair.positionA - b.pair.positionA || a.pair.positionB - b.pair.positionB)
    .map((edge, index) => ({
      key: `line.transition.${index}`,
      text: capitalized(
        `${labelForEdge(edge)}: ${edge.meaning.trim().replace(/[.]+$/, "")}.`,
      ),
    }));
  const paragraphs: string[] = [];
  for (let i = 0; i < transitions.length; i += 2) {
    paragraphs.push(transitions.slice(i, i + 2).map((item) => item.text).join(" "));
  }
  return [
    section("overview", "The line as a whole", [overview], ["line.overview"]),
    ...(paragraphs.length
      ? [section("movement", "Pairs in draw order", paragraphs, transitions.map((item) => item.key))]
      : []),
    section(
      "synthesis",
      "Putting the line together",
      [plan.synthesis?.summary ?? ""],
      ["line.synthesis"],
    ),
  ];
}

function labelForEdge(edge: RelationGraph["edges"][number]): string {
  return `${cardName(edge.pair.cardA)} → ${cardName(edge.pair.cardB)}`;
}

function lineTextForTriple(
  triple: SpreadFacts["triples"][number],
  edges: Map<string, RelationGraph["edges"][number]>,
): string {
  const first = edges.get(pairKeyForPositions(triple.positions[0]!, triple.positions[1]!));
  const second = edges.get(pairKeyForPositions(triple.positions[1]!, triple.positions[2]!));
  const names = triple.cardIds.map(cardName).join(" → ");
  const parts = [first, second]
    .filter((edge): edge is RelationGraph["edges"][number] => Boolean(edge))
    .map((edge) => `${labelForEdge(edge)}: ${edge.meaning.trim().replace(/[.]+$/, "")}.`);
  return `${names}: ${parts.join(" ")}`.trim();
}

function describeSignificatorFrame(facts: SpreadFacts): string | null {
  if (!facts.significators.length) return null;
  const roleLabel = (role: "anima" | "animus") => (role === "anima" ? "Woman" : "Man");
  const list = facts.significators.map((sig) => {
    const card = facts.cards[sig.position - 1]!;
    const label = roleLabel(sig.role);
    return `${label === card.name ? label : `${label} (${card.name})`} at position ${sig.position}`;
  });
  return `${joinNatural(list)} ${facts.significators.length > 1 ? "frame" : "frames"} the reading.`;
}

function gridSections(input: ContextualNarrativeInput): Section[] {
  const { facts, plan, rel } = input;
  const isPetit = facts.cardCount === 9;
  const isGrand = facts.spreadId === "grand-tableau";
  const centre = facts.centre ?? facts.cards[Math.floor(facts.cardCount / 2)]!;
  const centreAxis = facts.centreAxis.length > 1 ? facts.centreAxis : [centre];
  const overviewParts = [
    `This ${isPetit ? "nine-card tableau" : "Grand Tableau"} is read against the question.`,
    `${centreAxis
      .map((card) => `${card.name} at position ${card.position} (${card.position === 14 || card.position === 23 ? "centre axis" : "centre"})`)
      .join(" and ")} ${centreAxis.length > 1 ? "form the centre axis" : "holds the centre"}.`,
  ];
  const significatorFrame = describeSignificatorFrame(facts);
  if (significatorFrame) overviewParts.push(significatorFrame);

  const evidenceTopics = topicPositions(facts, plan);
  const anchors = new Set<number>([
    ...(facts.centre ? [facts.centre.position] : []),
    ...facts.centreAxis.map((card) => card.position),
    ...facts.significators.map((sig) => sig.position),
    ...evidenceTopics,
  ]);
  const edgeMap = new Map(
    rel.edges.map((edge) => [pairKeyForPositions(edge.pair.positionA, edge.pair.positionB), edge]),
  );

  const sections: Section[] = [
    section(
      "overview",
      isPetit ? "The tableau as a whole" : "The Grand Tableau as a whole",
      [overviewParts.join(" "), `Centre card: ${centre.name} — ${cardKnowledge(centre.cardId)}`],
      ["grid.overview"],
    ),
  ];

  if (isPetit) {
    const selected = facts.triples.filter((triple) =>
      triple.positions.some((position) => anchors.has(position)),
    );
    const lines = selected.length ? selected : facts.triples;
    const paragraphs = lines.map((triple) => capitalized(lineTextForTriple(triple, edgeMap)));
    if (lines.length) {
      sections.push(
        section(
          "movement",
          "Lines through the centre and topic cards",
          paragraphs,
          lines.map((_, index) => `grid.line.${index}`),
        ),
      );
    }
    if (lines.length < facts.triples.length) {
      sections.push(
        section(
          "remaining",
          "Remaining geometry",
          [`All ${facts.triples.length} valid three-card lines are preserved in the interpretation plan and technical details.`],
          ["grid.remaining"],
        ),
      );
    }
  } else {
    const significatorPositions = new Set(facts.significators.map((sig) => sig.position));
    const neighbourPairs = rel.edges.filter(
      (edge) =>
        significatorPositions.has(edge.pair.positionA) ||
        significatorPositions.has(edge.pair.positionB),
    );
    if (neighbourPairs.length) {
      sections.push(
        section(
          "neighbours",
          "Immediate neighbours of the significators",
          neighbourPairs.map((edge) =>
            capitalized(`${labelForEdge(edge)}: ${edge.meaning.trim().replace(/[.]+$/, "")}.`),
          ),
          neighbourPairs.map((_, index) => `grid.neighbour.${index}`),
        ),
      );
    }
  }

  if (isGrand) {
    const focalHouses = rel.houses.filter((house) => anchors.has(house.position));
    if (focalHouses.length) {
      const paragraphs = focalHouses.map((house) => house.meaning);
      if (focalHouses.length < rel.houses.length) {
        paragraphs.push(
          `All ${rel.houses.length} house placements are preserved in the interpretation plan and technical details.`,
        );
      }
      sections.push(
        section(
          "houses",
          "Houses of the significators, centre and topic cards",
          paragraphs,
          focalHouses.map((_, index) => `grid.house.${index}`),
        ),
      );
    }
  }

  sections.push(
    section(
      "synthesis",
      "Putting the spread together",
      [plan.synthesis?.summary ?? ""],
      ["grid.synthesis"],
    ),
  );
  return sections;
}

function buildTechnicalDetails(input: ContextualNarrativeInput): string[] {
  const { facts, plan, rel } = input;
  const lines: string[] = [];
  lines.push(`Spread: ${plan.spreadId} (${facts.cardCount} cards)`);
  lines.push(`Question: ${plan.analysis.originalQuestion ?? plan.question}`);
  if (plan.analysis.normalizedQuestion && plan.analysis.normalizedQuestion !== (plan.analysis.originalQuestion ?? plan.question)) {
    lines.push(`Normalized question: ${plan.analysis.normalizedQuestion}`);
  }
  lines.push("Positions: " + facts.cards.map((card) => `${card.position}=${card.name}`).join(", "));
  if (facts.significators.length) {
    lines.push("Significators: " + facts.significators.map((sig) => `${sig.role} at position ${sig.position}`).join("; "));
  }
  lines.push("Card meanings: " + facts.cards.map((card) => `${card.position}. ${card.name} — ${cardKnowledge(card.cardId)} [${cardProvenance(card.cardId)}]`).join(" "));
  lines.push(`Pair notes: ${KNOWLEDGE_PROVENANCE.pair}.`);
  lines.push(`House themes: ${KNOWLEDGE_PROVENANCE.house}.`);
  for (const group of facts.groups) {
    lines.push(`Geometry ${group.label}: ${group.positions.join("-")} (${group.cardIds.map(cardName).join(", ")})`);
  }
  lines.push(`Valid pairs: ${rel.edges.length}; valid three-card lines: ${facts.triples.length}; house placements: ${rel.houses.length}.`);
  if (rel.houses.length) {
    lines.push("Houses: " + rel.houses.map((house) => `House ${house.house} (${HOUSE_THEMES[house.house]}): ${house.cardName}`).join("; "));
  }
  lines.push(`Selected interpretations: ${plan.combinations.length}.`);
  if (plan.synthesis?.summary) lines.push(`Synthesis: ${plan.synthesis.summary}`);
  return lines;
}

export function buildContextualNarrative(input: ContextualNarrativeInput): ContextualNarrativeResult {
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
        technical: buildTechnicalDetails(input),
      };
    }
  }
  const answer = buildAnswer(input);
  const sections =
    input.facts.layout === "single"
      ? singleSections(input)
      : input.facts.layout === "line"
        ? lineSections(input)
        : gridSections(input);
  const reading = sections.map((item) => item.paragraphs.join("\n\n")).filter(Boolean).join("\n\n");
  return {
    answer,
    reading,
    sections,
    wordCount: reading.split(/\s+/).filter(Boolean).length,
    missing: [],
    technical: buildTechnicalDetails(input),
  };
}
