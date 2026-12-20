/**
 * Semantic segmentation for compound questions.
 *
 * A single question can contain several distinct asks ("Should I contact her tonight or
 * tomorrow? Will she explain, and what should I do about the relationship?"). Splitting is
 * done at sentence boundaries and at conjunctions that introduce a new interrogative clause,
 * never at ordinary lists such as "communication and emotional closeness".
 */

export interface QuestionPart {
  text: string;
  /** A direct yes/no clause (Is/Are/Do/Does/Did/Will/Would/Can/Could/Has/Have...), not an action request. */
  yesNo: boolean;
  /** A proposed course of action or a decision between actions. */
  action: boolean;
  /** The action is considered against a choice of times ("tonight or tomorrow"). */
  timingChoice: boolean;
  /** The question asks about another person's willingness to explain, admit or answer. */
  explanationRequested: boolean;
  /** The question asks about another person's future behaviour. */
  otherPersonDevelopment: boolean;
  /** The question explicitly asks what stands in the way. */
  obstacleQuestion: boolean;
  /** The question asks for guidance about a relationship or bond. */
  relationshipAdvice: boolean;
}

const INTERROGATIVE = "(?:what|will|would|should|can|could|does|do|is|are|why|how|when|where|who|which|whether)";
const TIME_EXPRESSION =
  "tonight|today|now|tomorrow|later|this (?:evening|morning|afternoon|night|week|weekend)|next (?:day|week|weekend|month|year)";

export function splitQuestionClauses(question: string): string[] {
  const trimmed = question.trim();
  if (!trimmed) return [];
  const sentences = trimmed
    .split(/(?<=[?.!;])\s+|\n+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const clauses: string[] = [];
  const conjunctionBreak = new RegExp(
    `,\\s*and\\s+(?=${INTERROGATIVE}\\b)|\\s+and\\s+(?=${INTERROGATIVE}\\b)`,
    "i",
  );
  for (const sentence of sentences) {
    const pieces = sentence
      .split(conjunctionBreak)
      .map((part) => part.trim().replace(/^and\s+/i, "").replace(/[?]+$/g, "").trim())
      .filter((part) => part.length > 0);
    if (pieces.length) clauses.push(...pieces);
  }
  return clauses;
}

export function isTimingChoice(text: string): boolean {
  return (
    new RegExp(`\\b(?:${TIME_EXPRESSION})\\b`, "i").test(text) &&
    /\bor\b/i.test(text)
  );
}

export function analyzeQuestionParts(question: string): QuestionPart[] {
  return splitQuestionClauses(question).map((text) => {
    const lower = text.toLowerCase();
    const firstWord = lower.match(/^(?:should|will|would|can|could|do|does|did|is|are|was|were|what|when|where|why|how|who|which|whether)\b/)?.[0] ?? "";
    const asksForAction =
      /\b(?:should\s+(?:i|we)|what should (?:i|we)|how (?:do|can|should) (?:i|we)|is it (?:better|wise|worth))\b/i.test(text) ||
      /\b(?:should i|should we|what to do|what should|how should|how can i|how do i)\b/i.test(text) ||
      (/\b(?:contact|call|message|text|send|reach out|talk|speak|write|wait|meet|ask|tell|confront|stay|leave|react|respond|behave|act|handle)\b/i.test(text) &&
        /\b(?:i|we|my)\b/i.test(text));
    const timingChoice = isTimingChoice(text);
    const startsWithWh = /^(?:what|how|why|when|where|who|which|whose)\b/i.test(text);
    const asksOtherExplanation =
      /\b(?:explain|admit|confess|apolog(?:ise|ize)|be honest|answer for|account for|own up)\b/i.test(text) ||
      /\bwhat happened\b/i.test(text);
    const explanationRequested =
      (/\b(?:ask|tell|want|need)\b[^?]*\b(?:explain|admit|confess|apolog(?:ise|ize)|be honest|answer for|account for|own up)\b/i.test(text) && !/\bhow\s+(?:will|would|can|could|should)\s+(?:she|he|they)\s+(?:explain|present|communicate)\b/i.test(text)) ||
      (!startsWithWh &&
        /^(?:will|would|can|could|does|did|is|are|should|do)\s+(?:she|he|they|my partner|my husband|my wife|my boyfriend|my girlfriend|the other person)\b/i.test(text) &&
        asksOtherExplanation);
    const otherPersonDevelopment =
      !startsWithWh &&
      (/\b(?:will|would|can|could|is going to|are going to)\s+(?:she|he|they|my partner|my husband|my wife|my boyfriend|my girlfriend|the other person)\s+(?:explain|admit|confess|apolog(?:ise|ize)|tell|reply|respond|contact|come back|return|leave|stay|choose|decide|change|feel|want|be honest|let\b)/i.test(text) ||
        (explanationRequested && /\b(?:will|would)\b/i.test(text)));
    const obstacleQuestion =
      /\b(?:obstacle|obstacles|block|blocked|blocking|barrier|hindrance|sticking point|stand(?:s|ing)? in (?:the|my|our) way|get(?:s|ting)? in (?:the|my|our) way|difficult(?:y|ies)|problem|what is wrong|what's wrong|why can't|why won't|holding (?:me|us) back)\b/i.test(
        text,
      );
    const relationshipAdvice =
      asksForAction &&
      /\b(?:relationship|our bond|the bond|my partner|between us|our marriage|the connection|about us)\b/i.test(text);
    const yesNo =
      /^(?:is|are|am|was|were|do|does|did|will|would|can|could|has|have|had)\b/i.test(lower) &&
      !asksForAction &&
      !explanationRequested;
    return {
      text,
      yesNo,
      action: asksForAction && (firstWord !== "will" || timingChoice),
      timingChoice,
      explanationRequested,
      otherPersonDevelopment,
      obstacleQuestion,
      relationshipAdvice,
    };
  });
}


/** A hypothetical, conditional or merely supposed statement is not an established event. */
export function isHypotheticalReference(text: string, conditional = false): boolean {
  if (
    conditional &&
    /\b(?:say|says|said|tell|tells|told|ask|asks|asked|mention\w*|think\w*|thought|claim\w*|report\w*)\b/i.test(text)
  ) {
    return true;
  }
  return /\b(?:what if|if|whether|suppose|supposing|assuming|imagine|might|maybe|possibly|perhaps|allegedly|rumou?red|supposedly)\b/i.test(
    text,
  );
}

/** A causal question that starts as a yes/no question still asks for a direct yes/no answer. */
export function isCausalYesNoQuestion(question: string): boolean {
  const trimmed = question.trim();
  if (!/^(?:is|are|am|was|were|do|does|did|will|would|can|could|should|shall|has|have|had)\b/i.test(trimmed)) {
    return false;
  }
  if (/\b(?:or|versus)\b/i.test(trimmed)) return false;
  return /\b(?:because|since|due to|as a result of|now that|given that|after all)\b/i.test(trimmed);
}

export function isPresentTemporalClause(text: string): boolean {
  return /\b(?:now|currently|right now|at the moment|at present|these days|today|this morning|this afternoon)\b/i.test(text);
}

export function isFutureTemporalClause(text: string): boolean {
  return /\b(?:will|going to|tonight|tomorrow|later|this evening|next (?:day|week|weekend|month|year)|in the future|from now on)\b/i.test(text);
}

export function isCompoundQuestion(question: string): boolean {
  const clauses = splitQuestionClauses(question);
  if (clauses.length < 2) return false;
  const askLike = clauses.filter(
    (clause) =>
      /^(?:should|will|would|can|could|do|does|did|is|are|was|were|what|when|where|why|how|who|which|whether)\b/i.test(clause) ||
      /\b(?:should|what should|will|would|can|could|explain|admit|tell)\b/i.test(clause),
  );
  return askLike.length >= 2;
}
