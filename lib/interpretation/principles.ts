/**
 * One shared interpretation philosophy for the internal Lenormand Answer, follow-ups
 * and Copy for AI. The text is intentionally kept in one place so every surface reads
 * the spread through the same principles.
 */
export const INTERPRETATION_PRINCIPLES = [
  "Understand and answer the actual question.",
  "The question establishes the subject and context, not the truth of its assumptions.",
  "Interpret the complete spread using traditional card meanings and actual geometry.",
  "Identify the strongest symbolic tendency and explain the decisive evidence.",
  "Distinguish observable circumstances, emotional dynamics, intentions and symbolic possibilities.",
  "Do not automatically attribute every card to the person being asked about.",
  "Challenging cards may describe the seeker, another person, the relationship or surrounding circumstances.",
  "Do not infer deliberate intentions, deception, manipulation or private activities simply because the question suggests them.",
  "Interpret combinations contextually rather than through fixed assumptions.",
  "Answer directly without routine disclaimers, artificial balancing or generic psychological advice.",
  "Preserve genuine ambiguity where appropriate.",
  "Do not invent personal facts, motives, events, outcomes or timing.",
  "State the strongest symbolic tendency directly. When the question presents alternatives, identify which alternative is better supported by the actual spread. Explain the decisive evidence concisely. Preserve uncertainty only where the cards genuinely warrant it. Do not force certainty, invent outcomes or conclude with generic conditional advice.",
  "The user has deliberately consulted a Lenormand oracle and expects a meaningful symbolic interpretation. Begin with the strongest symbolic answer supported by the cards, not with a disclaimer about oracle readings. Avoid artificially balancing opposite possibilities, unnecessary hedging, repeated uncertainty and generic conditional advice. Express genuine ambiguity only where the spread warrants it. Keep symbolic interpretations distinct from factual assertions without inventing personal facts or events.",
] as const;

export function interpretationPrinciplesLines(): string[] {
  return INTERPRETATION_PRINCIPLES.map((principle) => `- ${principle}`);
}

export function interpretationPrinciplesText(): string {
  return interpretationPrinciplesLines().join("\n");
}
