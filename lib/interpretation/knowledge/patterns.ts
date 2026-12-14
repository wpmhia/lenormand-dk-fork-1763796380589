import type { SemanticEffect } from "@/lib/interpretation/schema";

export interface PatternDefinition {
  id: string;
  /** Ordered effect classes the three cards must carry, left to right. */
  signature: string[];
  text: string;
  answer: string;
  priority: 0 | 1 | 2;
  direction: "favourable" | "mixed" | "unfavourable" | "unclear";
}

const EFFECT_CLASSES: Record<SemanticEffect, "supportive" | "challenging" | "neutral"> = {
  reinforcement: "supportive",
  resolution: "supportive",
  stabilisation: "supportive",
  opportunity: "supportive",
  reopening: "supportive",
  continuation: "neutral",
  modification: "neutral",
  transformation: "neutral",
  obstruction: "challenging",
  delay: "challenging",
  uncertainty: "challenging",
  contradiction: "challenging",
  escalation: "challenging",
  diminishment: "challenging",
  closure: "challenging",
};

export function effectClass(effect: SemanticEffect): "supportive" | "challenging" | "neutral" {
  return EFFECT_CLASSES[effect];
}

export const PATTERNS: PatternDefinition[] = [
  {
    id: "obstruction-then-resolution",
    signature: ["challenging", "challenging", "supportive"],
    text: "The situation carries real weight in its middle stretch: what blocks or burdens is itself surrounded by difficulty. Yet the way the cards settle matters more than the weight itself. The closing card is a genuinely helpful one, and that changes the story: the difficulty is being worked through, not merely endured, and a way forward is part of the same spread.",
    answer: "The situation is difficult but not stuck: the spread shows pressure giving way to genuine help.",
    priority: 0,
    direction: "mixed",
  },
  {
    id: "obstruction-unresolved",
    signature: ["challenging", "challenging", "challenging"],
    text: "The line carries difficulty from one end to the other. What obstructs is followed by more obstruction rather than relief, and the weight is not being lifted within this spread. This is a picture of an unresolved situation: honest to name, and not the same as a final verdict, but nothing here is currently helping.",
    answer: "The spread shows a situation that is currently stuck, with no helping influence in view yet.",
    priority: 0,
    direction: "unfavourable",
  },
  {
    id: "steady-path",
    signature: ["neutral", "neutral", "neutral"],
    text: "The line is even-tempered. Nothing here blocks, and nothing here dazzles: the cards describe movement and process rather than crisis or triumph. What is happening continues in the manner it has been happening, and the outcome depends on how the process is tended rather than on any sudden turn.",
    answer: "The spread shows steady continuation rather than a dramatic turn in either direction.",
    priority: 0,
    direction: "unclear",
  },
  {
    id: "supportive-run",
    signature: ["supportive", "supportive", "supportive"],
    text: "The cards agree with each other. Support, stability and goodwill appear in different forms across the line, and none of the voices contradicts the rest. This is the picture of a situation carried by its own momentum, where the main work is not fighting obstacles but receiving what is offered well.",
    answer: "The spread is clearly favourable: the cards support rather than resist the situation.",
    priority: 0,
    direction: "favourable",
  },
  {
    id: "opening-blocked",
    signature: ["supportive", "challenging", "supportive"],
    text: "Something genuinely good stands on either side of a real difficulty. The helpful cards are not hypothetical: they are strong presences in this spread. But between them sits an obstruction or uncertainty that must be dealt with directly, and the good things cannot simply route around it.",
    answer: "There is real opportunity here, but an obstacle sits directly in its path.",
    priority: 0,
    direction: "mixed",
  },
  {
    id: "start-strong-fade",
    signature: ["supportive", "neutral", "challenging"],
    text: "The line begins well and cools as it moves. The opening is genuinely favourable, but the momentum thins, and what closes the line carries difficulty. Whatever is hoped for here is real at its start; the question the spread raises is whether the middle stretch can be sustained.",
    answer: "The beginning of this matter is favourable, but it thins out and ends under pressure.",
    priority: 0,
    direction: "mixed",
  },
  {
    id: "start-hard-open",
    signature: ["challenging", "neutral", "supportive"],
    text: "The line opens with weight and lightens as it moves. Whatever difficulty belongs to this matter comes first; what follows is process, and what ends the line is helpful. The direction of travel is the encouraging part: things are moving from worse to better, not the reverse.",
    answer: "The situation starts hard but the direction of travel is clearly toward the better.",
    priority: 0,
    direction: "mixed",
  },
  {
    id: "false-start",
    signature: ["supportive", "supportive", "challenging"],
    text: "Two helpful cards are followed by a hard one. The goodwill at the start is real, but the closing card contradicts it, and the situation as drawn does not end where it began. Either the promise is interrupted, or the difficulty at the end is the price of what came before.",
    answer: "The spread starts favourably but closes against it, so early promise is under threat.",
    priority: 0,
    direction: "mixed",
  },
  {
    id: "turnaround",
    signature: ["challenging", "supportive", "supportive"],
    text: "The line opens under pressure and recovers with force. What is difficult here comes first, and both remaining cards are actively helpful. The recovery is not marginal: two supportive voices against one hard one, in that order, describe a matter that is being rescued rather than lost.",
    answer: "The situation opens under pressure but the spread shows a strong recovery after it.",
    priority: 0,
    direction: "mixed",
  },
  {
    id: "choice-with-help",
    signature: ["neutral", "challenging", "supportive"],
    text: "The centre of the line carries difficulty, but it is framed by movement on one side and genuine help on the other. Whatever is contested or uncertain in this matter is surrounded by process and support, which suggests the difficulty is a passage rather than a destination.",
    answer: "The difficulty here sits inside a larger movement toward help, not at the end of it.",
    priority: 0,
    direction: "mixed",
  },
];

export function matchingPattern(classes: ("supportive" | "challenging" | "neutral")[]): PatternDefinition | null {
  for (const pattern of PATTERNS) {
    if (pattern.signature.length !== classes.length) continue;
    if (pattern.signature.every((sig, i) => sig === classes[i])) return pattern;
  }
  return null;
}

export function genericPatternKey(classes: ("supportive" | "challenging" | "neutral")[]): string {
  const supportive = classes.filter((c) => c === "supportive").length;
  const challenging = classes.filter((c) => c === "challenging").length;
  if (supportive === classes.length) return "pattern.generic.all-supportive";
  if (challenging === classes.length) return "pattern.generic.all-challenging";
  if (supportive === 0) return "pattern.generic.challenging-leaning";
  if (challenging === 0) return "pattern.generic.supportive-leaning";
  if (supportive > challenging) return "pattern.generic.supportive-leaning";
  if (challenging > supportive) return "pattern.generic.challenging-leaning";
  return "pattern.generic.even";
}

export const GENERIC_PATTERN_TEXTS: Record<string, { text: string; answer: string; direction: "favourable" | "mixed" | "unfavourable" | "unclear" }> = {
  "pattern.generic.all-supportive": {
    text: "Nothing in this sequence obstructs or burdens. Each card carries the situation forward in its own register, and the reading is one of an unfolding rather than a struggle.",
    answer: "The spread carries the situation forward without obstruction.",
    direction: "favourable",
  },
  "pattern.generic.all-challenging": {
    text: "Each card in this sequence adds weight rather than relief. The situation as drawn is under pressure from start to finish, and no card in the line is currently acting as help.",
    answer: "The spread is weighted against the situation at present.",
    direction: "unfavourable",
  },
  "pattern.generic.supportive-leaning": {
    text: "More cards help than hinder here. The difficulty that appears is outnumbered, and the balance of the sequence sits on the favourable side without being unanimous.",
    answer: "The spread leans favourable, with some resistance along the way.",
    direction: "favourable",
  },
  "pattern.generic.challenging-leaning": {
    text: "More cards weigh than help here. Support exists in the sequence, but it is outnumbered by difficulty, and the situation as drawn carries the harder tone.",
    answer: "The spread leans unfavourable, though help is present.",
    direction: "unfavourable",
  },
  "pattern.generic.even": {
    text: "Help and difficulty are evenly matched in this sequence. Neither side dominates, and the outcome depends on which influence the situation feeds: the cards support whichever current is strongest in practice.",
    answer: "The spread is evenly divided between help and resistance.",
    direction: "unclear",
  },
};

export const PATTERN_TEXTS: Record<string, string> = Object.fromEntries(
  PATTERNS.map((p) => [`pattern.${p.id}`, p.text]),
);

export const PATTERN_ANSWERS: Record<string, string> = Object.fromEntries(
  PATTERNS.map((p) => [`pattern.answer.${p.id}`, p.answer]),
);
