/**
 * One shared interpretation philosophy for the internal Lenormand Answer, follow-ups
 * and Copy for AI. The text is intentionally kept in one place so every surface reads
 * the spread through the same principles.
 */
export const INTERPRETATION_PRINCIPLES = [
  "Understand and answer the actual question. The question establishes the subject and context, not the truth of its assumptions.",
  "A card describes or modifies something within the situation. The complete spread determines the contextual answer. Individual card meanings are not finished interpretations.",
  "Read the complete spread against the actual question as a connected symbolic composition, considering how the cards modify, qualify, reinforce, contradict or resolve one another. Interpret each relevant card in relation to the question, its position and its surrounding cards.",
  "When a card represents change, identify what is changing and the direction of that change where supported by the combination. When a card represents an ending, interpret what is ending.",
  "When a card represents uncertainty or secrecy, interpret what is unknown, unclear, private or undisclosed by considering the surrounding cards. When a card represents a choice, interpret what the choice concerns and which outcome is better supported when the spread provides a meaningful distinction.",
  "Do not let one ambiguous or difficult card automatically neutralize the remaining cards. Do not confuse uncertainty represented by the cards with an inability to interpret the spread.",
  "Interpret combinations contextually rather than through fixed assumptions or mechanical pair lookup. Preserve directional interpretations where the selected Lenormand method supports them.",
  "Illustrative relational readings, not fixed rules: Heart and Book can indicate private or undisclosed feeling; Ring and Book undisclosed terms of a commitment; Book and Sun clarification; Book and Key access to an answer; Book and Letter written knowledge; Book and Scythe sudden disclosure; Book and Stork a change in understanding. Apply the same relational reading to all 36 cards; a spread containing Book, Letter and Key can support discovery or communication of previously unavailable information rather than an unknowable matter.",
  "Preserve the distinction between canonical card meanings, geometry and editorial combination notes. Where application-authored combination knowledge is supplied, treat it as contextual interpretive evidence rather than universal historical doctrine, and do not replace traditional contextual interpretation with mechanical pair lookup.",
  "Respect the selected spread method. Read linear spreads as a connected line in actual order using meaningful combinations; use Petit Tableau centre, rows, columns, diagonals and valid relationships; use Grand Tableau significators, houses, valid neighbours and relevant lines. Do not impose a past-present-future structure on a spread that does not define one, and do not introduce new divination techniques or unsupported combination doctrines.",
  "Interpret the object, nature and direction of the symbolic development specifically for the question and its domain. Avoid generic conclusions such as 'The situation will change', 'There is potential for improvement', 'The future remains open', 'An important decision lies ahead', 'The cards suggest a transformation' or 'Something remains hidden' when the cards support a more precise reading. Apply equivalent contextual distinctions to all question domains rather than creating relationship-specific logic.",
  "Identify the strongest symbolic tendency and explain the decisive evidence. State the strongest symbolic conclusion supported by the spread. Distinguish observable circumstances, emotional dynamics, intentions and symbolic possibilities. Do not automatically attribute every card to the person being asked about. Challenging cards may describe the seeker, another person, the relationship or surrounding circumstances.",
  "Do not infer deliberate intentions, deception, manipulation or private activities simply because the question suggests them. Do not invent personal facts, motives, events, outcomes or timing. Do not manufacture certainty, personal facts, motives, secret activities or timelines.",
  "State the strongest symbolic tendency directly. When the question presents alternatives, identify which alternative is better supported by the actual spread. Explain the decisive evidence concisely. Preserve uncertainty only where the cards genuinely warrant it. Do not force certainty, invent outcomes or conclude with generic conditional advice.",
  "Preserve genuine ambiguity where the complete spread warrants it, but do not make ambiguity the default answer. The user has deliberately consulted a Lenormand oracle and expects a meaningful symbolic interpretation. Begin with the strongest symbolic answer supported by the cards, not with a disclaimer about oracle readings. Avoid artificially balancing opposite possibilities, unnecessary hedging, repeated uncertainty, routine disclaimers and generic psychological advice. Keep symbolic interpretations distinct from factual assertions without inventing personal facts or events.",
] as const;

export function interpretationPrinciplesLines(): string[] {
  return INTERPRETATION_PRINCIPLES.map((principle) => `- ${principle}`);
}

export function interpretationPrinciplesText(): string {
  return interpretationPrinciplesLines().join("\n");
}
