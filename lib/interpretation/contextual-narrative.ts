import { CARD_PROFILES } from "./knowledge/cards";
import { contextualMeaning, meaningDomain, type MeaningDomain } from "./knowledge/context";
import { HOUSE_THEMES } from "./knowledge/houses";
import { capitalized, joinNatural } from "./contextual";
import type { InterpretationPlan, PlannedCombination, Section } from "./schema";
import type { SpreadFacts } from "./structured-facts";
import { isCardRelevantToSubjects, type RelationGraph } from "./relation-graph";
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

function questionTextFor(plan: InterpretationPlan, fallbackQuestion = ""): string {
  return (plan.analysis.normalizedQuestion ?? plan.question ?? fallbackQuestion ?? "")
    .trim()
    .replace(/[?.!]+$/, "");
}

function allCombinations(plan: InterpretationPlan): PlannedCombination[] {
  return [
    ...plan.combinations,
    ...plan.supporting,
    ...plan.contradicting,
    ...plan.secondary,
  ];
}

function tripleCombinations(plan: InterpretationPlan): PlannedCombination[] {
  const seen = new Set<string>();
  return allCombinations(plan)
    .filter(
      (item) =>
        item.group !== "houses" &&
        item.positions.length === 3 &&
        ["row", "column", "diagonal", "sequence"].includes(item.relationType),
    )
    .filter((item) => {
      const key = item.positions.join("-");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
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
    return `${opening.name} opens, ${centre.name} sits at the centre, and ${closing.name} closes the line`;
  }
  const centre = facts.centre ?? facts.cards[Math.floor(facts.cardCount / 2)]!;
  return `${centre.name} (${contextualMeaning(centre.cardId, domain).noun}) holds the centre`;
}

function buildAnswer(input: ContextualNarrativeInput, domain: MeaningDomain): string {
  const base = input.plan.synthesis?.summary ?? spreadBeat(input, domain);
  if (input.originalQuestion && input.originalQuestion.trim() !== input.question.trim()) {
    return `The same cards are read from this new angle; no new cards are drawn and the positions stay fixed. ${base}`;
  }
  return base;
}

function section(id: string, title: string, paragraphs: string[], keys: string[]): Section {
  return { id, title, paragraphs, keys };
}

function singleSections(input: ContextualNarrativeInput, domain: MeaningDomain): Section[] {
  const { facts, plan, spreadId } = input;
  const card = facts.cards[0]!;
  const meaning = contextualMeaning(card.cardId, domain);
  const isDaily = spreadId === "daily-card";
  const question = questionTextFor(plan);
  const combination = allCombinations(plan)[0];
  const overview = [
    isDaily ? `For today, ${card.name} is the card to read.` : `The single card for this question is ${card.name}.`,
    combination?.meaning ?? `${card.name} brings ${meaning.noun}: ${meaning.clause}.`,
    plan.synthesis?.summary ?? `Read against ${question ? `the question "${question}"` : "this reading"}, the card's emphasis is ${meaning.noun}.`,
  ].join(" ");
  const detail = isDaily
    ? `Keep the day's emphasis on ${meaning.noun} in view.`
    : `The card's emphasis on ${meaning.noun} is the point to carry into ${question || "the question"}.`;
  return [section("core", "The card", [overview, detail], ["single.overview", "single.detail"])];
}

function lineSections(input: ContextualNarrativeInput, domain: MeaningDomain): Section[] {
  const { facts, plan } = input;
  const question = questionTextFor(plan);
  const count = facts.cards.length;
  const opening = facts.cards[0]!;
  const centre = facts.cards[Math.floor(count / 2)]!;
  const closing = facts.cards[count - 1]!;
  const countName = count === 3 ? "three-card" : count === 5 ? "five-card" : `${count}-card`;
  const centreMeaning = contextualMeaning(centre.cardId, domain);

  const overview = [
    `This ${countName} line runs from ${opening.name} to ${closing.name}, with ${centre.name} at the centre.`,
    `${centre.name} holds the centre with its documented themes of ${centreMeaning.noun}.`,
    `Read as one connected line for ${question ? `the question "${question}"` : "this reading"}.`,
  ].join(" ");

  const transitions = allCombinations(plan)
    .filter(
      (item) =>
        item.relationType === "directed-pair" || item.relationType === "adjacent-pair",
    )
    .sort((a, b) => a.positions[0]! - b.positions[0]!)
    .map((item, index) => ({
      key: `line.transition.${index}`,
      text: capitalized(item.meaning.trim()),
    }));

  const movementParagraphs: string[] = [];
  if (transitions.length) {
    movementParagraphs.push(transitions.slice(0, 2).map((item) => item.text).join(" "));
    if (transitions.length > 2) movementParagraphs.push(transitions.slice(2).map((item) => item.text).join(" "));
  }

  const synthesis =
    plan.synthesis?.summary ??
    `The line closes on ${closing.name} (${contextualMeaning(closing.cardId, domain).noun}).`;
  return [
    section("overview", "The line as a whole", [overview], ["line.overview"]),
    ...(movementParagraphs.length
      ? [section("movement", "How the line moves", movementParagraphs, transitions.map((item) => item.key))]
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
  const { facts, plan } = input;
  const question = questionTextFor(plan);
  const isPetit = facts.cardCount === 9;
  const centre = facts.centre ?? facts.cards[Math.floor(facts.cardCount / 2)]!;
  const centreMeaning = contextualMeaning(centre.cardId, domain);

  const centreAxis = facts.centreAxis.length > 1 ? facts.centreAxis : [centre];
  const axisText = centreAxis
    .map((card) => `${card.name} at position ${card.position} (${contextualMeaning(card.cardId, domain).noun})`)
    .join(" and ");
  const overviewParts = [
    `This ${isPetit ? "nine-card tableau" : "Grand Tableau"} is read against ${question ? `the question "${question}"` : "this reading"}.`,
    `${axisText} ${centreAxis.length > 1 ? "form the centre axis" : "holds the centre"}.`,
  ];
  const significatorFrame = describeSignificatorFrame(input);
  if (significatorFrame) overviewParts.push(significatorFrame);

  const allLines = tripleCombinations(plan);
  const isGrand = facts.spreadId === "grand-tableau";
  const centrePositions = new Set([
    ...(facts.centre ? [facts.centre.position] : []),
    ...facts.centreAxis.map((card) => card.position),
  ]);
  const anchors = isGrand
    ? new Set([
        ...facts.significators.map((sig) => sig.position),
        ...facts.centreAxis.map((card) => card.position),
      ])
    : centrePositions;
  const selectedLines = allLines.filter(
    (item) => item.positions.length === 3 && item.positions.some((position) => anchors.has(position)),
  );
  const displayLines = selectedLines.length ? selectedLines : allLines.slice(0, 1);
  const remainingLines = allLines.filter((item) => !displayLines.includes(item));
  const seen = new Set<string>();
  const lineSentences = displayLines
    .map((item) => capitalized(item.meaning.trim().replace(/[.]+$/, "") + "."))
    .filter((sentence) => {
      const key = sentence.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  if (remainingLines.length) {
    lineSentences.push(
      `All ${allLines.length} valid three-card lines are preserved in the full interpretation plan and technical details.`,
    );
  }
  const lineParagraphs: string[] = [];
  for (let index = 0; index < lineSentences.length; index += 2) {
    lineParagraphs.push(lineSentences.slice(index, index + 2).join(" "));
  }

  const sections: Section[] = [
    section("overview", isPetit ? "The tableau as a whole" : "The Grand Tableau as a whole", [overviewParts.join(" ")], ["grid.overview"]),
  ];
  if (lineParagraphs.length) {
    sections.push(
      section(
        "movement",
        "The lines through the spread",
        lineParagraphs,
        Array.from({ length: lineSentences.length }, (_, index) => `grid.line.${index}`),
      ),
    );
  }
  const allHouses = allCombinations(plan).filter((item) => item.group === "houses");
  const subjects = plan.analysis.subject && plan.analysis.subject !== "general" ? [plan.analysis.subject] : [];
  const relevantPositions = new Set(
    facts.cards
      .filter((card) => isCardRelevantToSubjects(card.cardId, subjects))
      .map((card) => card.position),
  );
  const focalHousePositions = new Set([
    ...anchors,
    ...relevantPositions,
  ]);
  const houseCombinations = isGrand
    ? allHouses.filter((item) => item.positions.some((position) => focalHousePositions.has(position)))
    : allHouses;
  if (houseCombinations.length) {
    const houseParagraphs = houseCombinations.map((item) => item.meaning);
    if (isGrand && houseCombinations.length < allHouses.length) {
      houseParagraphs.push(
        `All ${allHouses.length} house placements are preserved in the full interpretation plan and technical details.`,
      );
    }
    sections.push(
      section(
        "houses",
        "Houses and placements",
        houseParagraphs,
        houseCombinations.map((_, index) => `grid.house.${index}`),
      ),
    );
  }
  sections.push(
    section(
      "synthesis",
      "Putting the spread together",
      [plan.synthesis?.summary ?? `Read against the question, the tableau remains open across its connected lines.`],
      ["grid.synthesis"],
    ),
  );
  return sections;
}

function buildTechnicalDetails(input: ContextualNarrativeInput, domain: MeaningDomain): string[] {
  const { facts, plan } = input;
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
  lines.push(
    "Traditional card meanings: " +
      facts.cards.map((card) => `${card.position}. ${card.name} — ${CARD_PROFILES[card.cardId]?.concepts.join(", ") ?? ""}`).join("; "),
  );
  lines.push(
    "Provenance: card, pair and house meanings marked traditional come from the documented knowledge base; ordered compositions are original contextual interpretations.",
  );
  for (const group of facts.groups) {
    lines.push(`Geometry ${group.label}: ${group.positions.join("-")} (${group.cardIds.map((id) => CARD_PROFILES[id]?.name).join(", ")})`);
  }
  for (const house of facts.houses) {
    lines.push(`House ${house.house} (${HOUSE_THEMES[house.house]}): ${CARD_PROFILES[house.cardId]?.name}`);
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
