import type { QuestionDesirability } from "./schema";

export interface QuestionContractFields {
  isProposition: boolean;
  propositionDesirability: QuestionDesirability;
  propositionConcepts: string[];
  actionPhrase: string | null;
}

const ACTION_RULES: [RegExp, string][] = [
  [/\b(sell|selling|sold)\b/i, "the sale"],
  [/\b(rent|renting|buy|buying|purchase)\b/i, "renting or buying"],
  [/\b(renovat)\b/i, "the renovation"],
  [/\b(move|moving|relocat)\b/i, "the move"],
  [/\b(contact|call|reach out|reply|replying|respond|responding|apolog(?:ise|ize)|tell)\b/i, "contact or a written message"],
  [/\b(send|message|text|write)\b/i, "contact or a written message"],
  [/\b(meet|meeting)\b/i, "a meeting"],
  [/\b(continue|carry on|go on)\b/i, "continuing on this path"],
  [/\b(quit|resign|leave|stop)\b/i, "leaving or stopping"],
  [/\b(stay|remain)\b/i, "staying"],
  [/\b(get back|come back|return|reconcil)\b/i, "a return or reconciliation"],
  [/\b(marry|marriage|wedding)\b/i, "marriage"],
  [/\b(wait|waiting)\b/i, "waiting"],
  [/\b(invest|investment)\b/i, "the investment"],
  [/\b(study|studying)\b/i, "study"],
  [/\b(travel|trip|journey)\b/i, "the journey"],
  [/\b(improve|improving|better)\b/i, "improvement"],
  [/\b(?:what should (?:i|we) do|should (?:i|we) do)\b/i, "taking action"],
];
const NEGATIVE_PROPOSITION =
  /\b(fail|failing|failed|ruin\w*|bankrupt\w*|lose|losing|lost|drain\w*|fall(?:ing)? apart|break(?:ing)? up|breakup|divorc\w*|leave me|reject\w*|fired|dismissed|danger\w*|worse|worsen|disaster|hurt|harm|cheat\w*|affair|betray\w*|unfaithful|infidel\w*)\b/i;

const CONTRACT_PROPOSITIONAL_START =
  /^(?:is|are|am|was|were|do|does|did|will|would|can|could|should|has|have)\b/i;
const PROPOSITION_STOP_WORDS = new Set([
  "will", "would", "should", "could", "can", "does", "did", "do", "is", "are", "am", "was", "were",
  "has", "have", "had", "my", "our", "your", "his", "her", "their", "its", "the", "a", "an",
  "i", "me", "we", "us", "you", "he", "she", "they", "them", "it", "this", "that", "these", "those",
  "there", "here", "be", "been", "being", "get", "got", "become", "happen", "happens", "happening",
  "work", "works", "working", "out", "okay", "ok", "good", "fine", "better", "best", "improve",
  "improves", "improving", "improvement", "possible", "possibly", "chance", "likely", "really",
  "now", "today", "tomorrow", "soon", "still", "again", "ever", "just", "about", "for", "of", "to",
  "in", "on", "at", "with", "from", "by", "as", "or", "and", "but", "if", "whether", "what", "how",
  "when", "where", "why", "who", "which",
]);
const PROPOSITION_SYNONYMS: Record<string, string[]> = {
  move: ["relocation", "change", "movement", "journey", "home"],
  moving: ["relocation", "change", "movement", "journey", "home"],
  relocation: ["relocation", "change", "movement", "journey"],
  house: ["home", "house", "housing", "security"],
  home: ["home", "house", "housing", "security"],
  flat: ["home", "house", "housing", "security"],
  job: ["work", "career", "employment", "institution", "resources"],
  career: ["work", "career", "employment", "institution"],
  promotion: ["work", "career", "recognition", "resources"],
  money: ["money-flow", "business", "abundance", "loss-small", "resources", "money"],
  debt: ["money-flow", "loss-small", "resources", "money"],
  savings: ["money-flow", "abundance", "resources", "loss-small"],
  relationship: ["love", "connection-emotional", "affection", "commitment", "agreement", "couple"],
  marriage: ["commitment", "agreement", "love", "connection-emotional"],
  love: ["love", "connection-emotional", "affection", "commitment"],
  trip: ["journey", "travel", "distance", "movement", "arrival"],
  travel: ["journey", "travel", "distance", "movement", "arrival"],
  holiday: ["journey", "travel", "distance", "pleasure", "rest"],
  study: ["knowledge", "learning", "education", "clarity"],
  exam: ["knowledge", "learning", "clarity", "certainty"],
  education: ["knowledge", "learning", "education"],
  health: ["health-vitality", "rest", "strength", "wellbeing"],
  recovery: ["health-vitality", "rest", "strength", "renewal"],
  baby: ["beginning", "family", "person-child", "home"],
  child: ["beginning", "family", "person-child", "home"],
  family: ["family", "home", "household", "person-child"],
  friend: ["friendship", "loyalty", "support", "community"],
  friendship: ["friendship", "loyalty", "support", "community"],
  business: ["business", "trade", "work", "money-flow", "resources"],
  contract: ["agreement", "commitment", "document", "stability"],
  message: ["message-written", "conversation", "information", "news"],
  contact: ["conversation", "message-written", "news", "arrival"],
  fall: ["ending", "loss-small", "erosion", "obstruction", "burden", "closure"],
  falling: ["ending", "loss-small", "erosion", "obstruction", "burden", "closure"],
  apart: ["ending", "loss-small", "erosion", "obstruction", "burden", "closure", "distance"],
  breakup: ["ending", "closure", "withdrawal", "complication"],
  cheat: ["indirection", "secret", "complication", "doubt"],
  cheating: ["indirection", "secret", "complication", "doubt"],
  affair: ["indirection", "secret", "complication", "doubt"],
  fail: ["obstruction", "delay", "loss-small", "burden"],
  success: ["success", "opportunity", "breakthrough", "recognition"],
  happy: ["pleasure", "mood", "relief", "success", "affection-shown"],
  happiness: ["pleasure", "mood", "relief", "success", "affection-shown"],
  trust: ["loyalty", "support", "commitment", "agreement", "connection-emotional", "affection"],
  restored: ["reopening", "resolution", "renewal", "reconciliation", "repair"],
  restore: ["reopening", "resolution", "renewal", "reconciliation", "repair"],
};


export interface QuestionContractFields {
  isProposition: boolean;
  propositionDesirability: QuestionDesirability;
  propositionConcepts: string[];
  actionPhrase: string | null;
}

export function deriveQuestionContractFields(
  question: string,
  context: {
    assumption?: string | null;
    negation?: boolean;
    intent?: string | null;
    intents?: readonly string[] | null;
    requestedAnswerType?: string | null;
  } = {},
): QuestionContractFields {
  const trimmed = question.trim();
  const propositional =
    context.intent === "yes-no" ||
    Boolean(context.intents?.includes("yes-no")) ||
    context.requestedAnswerType === "yes-no" ||
    CONTRACT_PROPOSITIONAL_START.test(trimmed);
  const baseUndesirable =
    context.assumption === "loss-feared" ||
    context.assumption === "deception-suspected" ||
    NEGATIVE_PROPOSITION.test(trimmed);
  let desirability: QuestionDesirability = propositional
    ? baseUndesirable ? "undesirable" : "desirable"
    : "neutral";
  if (propositional && context.negation) {
    desirability = desirability === "undesirable" ? "desirable" : "undesirable";
  }
  const tokens = trimmed.toLowerCase().split(/[^a-z]+/).filter((word) => word.length > 1 && !PROPOSITION_STOP_WORDS.has(word));
  const concepts = [...new Set(tokens.flatMap((token) => [token, ...(PROPOSITION_SYNONYMS[token] ?? [])]))]
    .filter((concept) => concept.length >= 3);
  return {
    isProposition: propositional,
    propositionDesirability: desirability,
    propositionConcepts: concepts,
    actionPhrase: ACTION_RULES.find(([pattern]) =>
      pattern.test(trimmed.replace(/\b(?:after|before|during|following|since|around|until|by the time of|leading up to)\s+[^,.;?!]+/gi, " ")),
    )?.[1] ?? null,
  };
}

