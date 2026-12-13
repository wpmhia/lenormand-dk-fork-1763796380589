import { KNOWLEDGE_BANK } from "./knowledge/bank";
import { CARD_PROFILES } from "./knowledge/cards";
import { buildInterpretationPlan, buildRules, type PlannedUnit } from "./engine";
import { evaluateRules, report, type Selection, type Plan } from "@/lib/nlg";
import type { InterpretationPlan, QuestionIntent, QuestionSubject } from "./schema";
import type { SpreadId } from "@/lib/spread-definitions";
import type { SpreadFacts } from "./structured-facts";

export interface ReadingInput {
  spreadId: SpreadId;
  question: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
  originalQuestion?: string;
  focus?: { subject: QuestionSubject; intent: QuestionIntent } | null;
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

export const ENGINE_VERSION = "lenormand-native.v2";

const THEMES = [
  { id: "core", title: "The heart of the matter" },
  { id: "movement", title: "How the situation moves" },
  { id: "tension", title: "Frictions and counter-currents" },
  { id: "houses", title: "The houses involved" },
] as const;

const ROLE_DOMAIN: Record<PlannedUnit["role"], string> = { core: "core", movement: "movement", tension: "tension", houses: "houses" };
const ROLE_PRIORITY: Record<PlannedUnit["role"], 0 | 1 | 2> = { core: 0, movement: 1, tension: 2, houses: 2 };

/**
 * Question recognition never truncates the reading: every unit of the spread
 * interpretation is selected regardless of the question; the question only reorders
 * emphasis (via the engine's relevance weights) and fills the answer. Triple and house
 * units carry pre-composed authored text — authored frames with card names and house
 * themes interpolated as factual labels.
 */
function unitSelections(units: PlannedUnit[]): Selection[] {
  const ordered: PlannedUnit[] = [
    ...units.filter((u) => u.role === "core").sort((a, b) => a.positions[0] - b.positions[0]),
    ...units.filter((u) => u.role === "movement").sort((a, b) => a.positions[0] - b.positions[0]),
    ...units.filter((u) => u.role === "tension").sort((a, b) => a.positions[0] - b.positions[0]),
    ...units.filter((u) => u.role === "houses").sort((a, b) => a.positions[0] - b.positions[0]),
  ];

  const seen = new Set<string>();
  const selections: Selection[] = [];
  for (const unit of ordered) {
    const identity = `${unit.key}#${unit.positions.join("-")}`;
    if (seen.has(identity)) continue;
    seen.add(identity);
    const bankText = KNOWLEDGE_BANK[unit.key];
    let text = unit.text ?? bankText;
    if (!text) continue;
    if (!unit.text && unit.key.startsWith("pair.")) {
      const names = unit.cardIds.map((id) => CARD_PROFILES[id]?.name ?? "");
      text = `${names[0]} + ${names[1]}. ${text}`;
    } else if (!unit.text && unit.key.startsWith("card.") && units.length > 1) {
      text = text;
    }
    selections.push({
      key: unit.key,
      domain: ROLE_DOMAIN[unit.role],
      priority: ROLE_PRIORITY[unit.role],
      group: null,
      facts: [{ name: "positions", value: unit.positions.join(", ") }],
      text,
    });
  }
  return selections;
}

export async function buildNativeReading(input: ReadingInput): Promise<NativeReading> {
  const { plan, factsForRules, facts, units } = buildInterpretationPlan(input);
  const rules = buildRules();
  const ruleSelections = await evaluateRules(rules, factsForRules);

  const subject = factsForRules.subjectPhrase as string;
  const cardName = (id: number) => CARD_PROFILES[id]?.name ?? "the card";
  const interpolate = (text: string, opening?: string, closing?: string) => {
    let filled = text.replaceAll("{subject}", subject);
    if (opening) filled = filled.replaceAll("{opening}", opening);
    if (closing) filled = filled.replaceAll("{closing}", closing);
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

  // An unrecognised question still receives the general verdict plus a useful summary; the
  // refusal is a supplement, never a replacement for the reading.
  const answerParagraphs = unknown
    ? [...verdictParagraphs.filter((p) => p.length > 0), interpolate(KNOWLEDGE_BANK["question.unknown"])]
    : [...verdictParagraphs, ...contextParagraphs];

  const selections: Selection[] = [...unitSelections(units)];
  const body = report(selections, KNOWLEDGE_BANK, { themes: THEMES });

  // The reading is always complete: recognition failure never removes sections, and every
  // section the engine selected — including the card-house relations of the Grand Tableau —
  // is part of the reading.
  const reading = body.sections
    .map((section) => section.paragraphs.join("\n\n"))
    .filter(Boolean)
    .join("\n\n");

  return {
    answer: answerParagraphs.join(" "),
    reading,
    sections: body.sections,
    plan,
    missing: body.missing,
    wordCount: body.wordCount,
    engineVersion: ENGINE_VERSION,
    facts,
    technical: buildTechnicalDetails(facts, plan),
  };
}

function buildTechnicalDetails(facts: SpreadFacts, plan: InterpretationPlan): string[] {
  const lines: string[] = [];
  lines.push(`Spread: ${plan.spreadId} (${facts.cardCount} cards)`);
  lines.push("Positions: " + facts.cards.map((c) => `${c.position}=${c.name}`).join(", "));
  if (facts.significators.length) {
    lines.push("Significators: " + facts.significators.map((s) => `${s.role} at position ${s.position}`).join("; "));
  }
  for (const pair of facts.pairs) {
    lines.push(`Positions ${pair.positionA}-${pair.positionB}: ${CARD_PROFILES[pair.cardA]?.name} + ${CARD_PROFILES[pair.cardB]?.name}${pair.direction ? ` (${pair.direction})` : ""}`);
  }
  for (const house of facts.houses.slice(0, 12)) {
    const def = HOUSE_THEMES_LOCAL[house.house];
    lines.push(`House ${house.house} (${def}): ${CARD_PROFILES[house.cardId]?.name}`);
  }
  lines.push(`Symbolic direction: ${plan.direction}`);
  lines.push(`Units selected: ${plan.coverage.selected}`);
  if (plan.unresolved.length) lines.push(`Unresolved: ${plan.unresolved.join(" ")}`);
  return lines;
}

const HOUSE_THEMES_LOCAL: Record<number, string> = {
  1: "news and movement", 2: "small luck and chance", 3: "journeys and distance",
  4: "home and family", 5: "health and slow growth", 6: "doubt and confusion",
  7: "complication and desire", 8: "endings and rest", 9: "gifts and pleasantness",
  10: "sudden decisions and cuts", 11: "conflict and repetition", 12: "conversation and nerves",
  13: "beginnings and smallness", 14: "work and self-interest", 15: "strength and resources",
  16: "hope and direction", 17: "change and movement", 18: "friendship and loyalty",
  19: "institutions and boundaries", 20: "public and social life", 21: "obstacles and delay",
  22: "choices and alternatives", 23: "erosion and worry", 24: "love and feelings",
  25: "commitment and agreements", 26: "knowledge and secrets", 27: "documents and messages",
  28: "the man in the matter", 29: "the woman in the matter", 30: "peace and maturity",
  31: "success and vitality", 32: "recognition and mood", 33: "solutions and importance",
  34: "money and flow", 35: "stability and work", 36: "burdens and duty",
};

export async function buildFollowUpReading(input: ReadingInput & { originalQuestion: string }): Promise<NativeReading> {
  const reading = await buildNativeReading(input);
  const lead = KNOWLEDGE_BANK["lead.followup"];
  return {
    ...reading,
    answer: `${lead}\n\n${reading.answer}`,
    technical: [...reading.technical, "Follow-up on the original spread; no new cards were drawn."],
  };
}

export function recognitionLine(): string {
  return "";
}
