import { KNOWLEDGE_BANK } from "./knowledge/bank";
import { CARD_PROFILES } from "./knowledge/cards";
import { HOUSE_DEFINITIONS } from "./knowledge/houses";
import { buildInterpretationPlan, buildRules, pairSelectionKey } from "./engine";
import { evaluateRules, report, type Selection, type Plan } from "@/lib/nlg";
import { SUBJECT_LABELS, INTENT_LABELS, type PlannedCombination, type InterpretationPlan, type QuestionIntent, type SymbolicDirection } from "./schema";
import type { SpreadId } from "@/lib/spread-definitions";
import type { SpreadFacts } from "./structured-facts";

export interface ReadingInput {
  spreadId: SpreadId;
  question: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
}

export interface NativeReading {
  answer: string;
  reading: string;
  sections: Plan["sections"];
  plan: InterpretationPlan;
  missing: string[];
  wordCount: number;
  engineVersion: string;
  facts: SpreadFacts;
  technical: string[];
}

export const ENGINE_VERSION = "lenormand-native.v1";

function sequenceSelections(plan: InterpretationPlan): Selection[] {
  const selections: Selection[] = [];
  const push = (combination: PlannedCombination, domain: string, priority: 0 | 1 | 2) => {
    if (combination.relationType === "single-card") {
      selections.push({
        key: `card.${combination.cardIds[0]}`,
        domain,
        priority,
        group: null,
        facts: combination.evidence.cards.map((card, index) => ({ name: `card${index}`, value: card })),
      });
      return;
    }
    if (combination.cardIds.length === 3) {
      const [a, b, c] = combination.cardIds;
      selections.push({
        key: pairSelectionKey(a, b),
        domain,
        priority,
        group: null,
        facts: [{ name: "positions", value: combination.positions.join(", ") }],
      });
      const keyB = pairSelectionKey(b, c);
      if (keyB !== pairSelectionKey(a, b)) {
        selections.push({ key: keyB, domain, priority, group: null, facts: [{ name: "positions", value: combination.positions.join(", ") }] });
      }
      return;
    }
    selections.push({
      key: pairSelectionKey(combination.cardIds[0], combination.cardIds[1]),
      domain,
      priority,
      group: null,
      facts: [{ name: "positions", value: combination.positions.join(", ") }],
    });
  };

  if (plan.dominant) push(plan.dominant, "core", 0);
  for (const combination of [...plan.combinations].sort((a, b) => a.positions[0] - b.positions[0])) {
    if (plan.dominant && combination.key === plan.dominant.key && combination.positions.join() === plan.dominant.positions.join()) continue;
    push(combination, "core", 0);
  }
  for (const combination of [...plan.supporting].sort((a, b) => a.positions[0] - b.positions[0])) push(combination, "movement", 1);
  for (const combination of [...plan.contradicting].sort((a, b) => a.positions[0] - b.positions[0])) push(combination, "tension", 2);
  return selections;
}

function houseSelections(reading_facts: NativeReadingFacts, plan: InterpretationPlan): Selection[] {
  if (!reading_facts.hasHouses) return [];
  const positions = new Set<number>();
  if (reading_facts.significator) positions.add(reading_facts.significator.position);
  for (const combination of [...plan.combinations, ...plan.supporting].slice(0, 4)) {
    positions.add(combination.positions[0]);
  }
  return [...positions].slice(0, 5).map((position): Selection => ({
    key: `house.${position}`,
    domain: "movement",
    priority: 2,
    group: null,
    facts: [{ name: "house", value: position }],
  }));
}

type NativeReadingFacts = import("./structured-facts").SpreadFacts;

const THEMES = [
  { id: "core", title: "The heart of the matter" },
  { id: "movement", title: "How the situation moves" },
  { id: "tension", title: "Frictions and counter-currents" },
  { id: "answer", title: "The answer" },
] as const;

export async function buildNativeReading(input: ReadingInput): Promise<NativeReading> {
  const { plan, factsForRules, facts } = buildInterpretationPlan(input);
  const rules = buildRules();
  const ruleSelections = await evaluateRules(rules, factsForRules);

  const subject = factsForRules.subjectPhrase as string;
  const interpolate = (text: string) => {
    const filled = text.replaceAll("{subject}", subject);
    return filled.charAt(0).toUpperCase() + filled.slice(1);
  };
  const ANSWER_ORDER: { prefix: string; rank: number }[] = [
    { prefix: "answer.verdict.", rank: 0 },
    { prefix: "answer.story.", rank: 1 },
    { prefix: "question.assumption.", rank: 2 },
    { prefix: "question.negated", rank: 3 },
    { prefix: "question.conditional", rank: 3 },
    { prefix: "question.ambiguous", rank: 3 },
    { prefix: "stakes.", rank: 4 },
    { prefix: "daily.", rank: 1 },
  ];
  const answerRank = (key: string) => ANSWER_ORDER.find((entry) => key.startsWith(entry.prefix))?.rank ?? 5;

  const selections: Selection[] = [...ruleSelections, ...sequenceSelections(plan), ...houseSelections(facts, plan)];
  const body = report(selections, KNOWLEDGE_BANK, { themes: THEMES });

  const unknown = !plan.analysis.understood;
  const verdictParagraphs = ruleSelections
    .filter((s) => s.key.startsWith("answer.verdict.") || s.key === "question.unknown" || s.key.startsWith("answer.story.") || s.key.startsWith("stakes.") || s.key.startsWith("daily."))
    .sort((a, b) => answerRank(a.key) - answerRank(b.key))
    .map((s) => interpolate(KNOWLEDGE_BANK[s.key] ?? ""))
    .filter(Boolean);
  const contextParagraphs = ruleSelections
    .filter((s) => s.key.startsWith("question.assumption.") || s.key === "question.negated" || s.key === "question.conditional" || s.key === "question.ambiguous")
    .sort((a, b) => answerRank(a.key) - answerRank(b.key))
    .map((s) => interpolate(KNOWLEDGE_BANK[s.key] ?? ""))
    .filter(Boolean);

  const answerParagraphs = unknown
    ? [interpolate(KNOWLEDGE_BANK["question.unknown"])]
    : [...verdictParagraphs, ...contextParagraphs];

  const core = body.sections.find((s) => s.id === "core");
  const movement = body.sections.find((s) => s.id === "movement");
  const tension = body.sections.find((s) => s.id === "tension");

  const reading = unknown
    ? [core?.paragraphs.join("\n\n") ?? ""].filter(Boolean).join("\n\n")
    : [
        core?.paragraphs.join("\n\n") ?? "",
        movement?.paragraphs.join("\n\n") ?? "",
        tension?.paragraphs.join("\n\n") ?? "",
      ]
        .filter(Boolean)
        .join("\n\n");

  const fullAnswer = answerParagraphs.join(" ");

  const technical = buildTechnicalDetails(facts, plan);

  return {
    answer: fullAnswer,
    reading,
    sections: body.sections,
    plan,
    missing: body.missing,
    wordCount: body.wordCount,
    engineVersion: ENGINE_VERSION,
    facts,
    technical,
  };
}

function buildTechnicalDetails(facts: SpreadFacts, plan: InterpretationPlan): string[] {
  const lines: string[] = [];
  lines.push(`Spread: ${plan.spreadId} (${facts.cardCount} cards)`);
  lines.push("Positions: " + facts.cards.map((c) => `${c.position}=${c.name}`).join(", "));
  for (const pair of facts.pairs) {
    lines.push(`Positions ${pair.positionA}-${pair.positionB}: ${CARD_PROFILES[pair.cardA]?.name} + ${CARD_PROFILES[pair.cardB]?.name}${pair.direction ? ` (${pair.direction})` : ""}`);
  }
  for (const house of facts.houses.slice(0, 12)) {
    const def = HOUSE_DEFINITIONS[house.house - 1];
    lines.push(`House ${house.house} (${def?.theme}): ${CARD_PROFILES[house.cardId]?.name}`);
  }
  lines.push(`Symbolic direction: ${plan.direction}`);
  lines.push(`Combinations selected: ${plan.coverage.selected}`);
  return lines;
}

export async function buildFollowUpReading(input: ReadingInput & { originalQuestion: string }): Promise<NativeReading> {
  const reading = await buildNativeReading(input);
  const lead = KNOWLEDGE_BANK["lead.followup"];
  return {
    ...reading,
    answer: `${lead}\n\n${reading.answer}`,
    technical: [...reading.technical, "Follow-up on the original spread; no new cards were drawn."],
  };
}

export function recognitionLine(subjects: import("./schema").QuestionSubject[], intent: QuestionIntent | null): string {
  const subjectText = subjects.length ? subjects.map((s) => SUBJECT_LABELS[s]).join(" and ") : SUBJECT_LABELS.general;
  const intentText = intent ? `, with the focus on ${INTENT_LABELS[intent]}` : "";
  return `The reading reads this as ${subjectText}${intentText}.`;
}

export function directionLabel(direction: SymbolicDirection): string {
  return direction;
}
