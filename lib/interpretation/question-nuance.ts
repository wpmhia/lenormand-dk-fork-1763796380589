import type { QuestionAnalysis } from "./question-router";

export interface QuestionNuance {
  fidelityConcern: boolean;
  fidelityPresent: boolean;
  fidelityFuture: boolean;
  recurrence: boolean;
  fearFramed: boolean;
  trustConcern: boolean;
  trustRestoration: boolean;
  survival: boolean;
  presentLove: boolean;
  reportedPast: boolean;
  suspicionOnly: boolean;
  thirdPartyIntentions: boolean;
}

function has(pattern: RegExp, question: string): boolean {
  return pattern.test(question);
}

/**
 * Preserve question-specific distinctions that sit inside the broad life areas: present vs
 * future, fear vs prediction, recurrence vs first occurrence, trust vs fidelity, reported
 * past vs unverified suspicion, and the user's concern vs another person's intentions.
 * Works on the normalized English question; contains no language-specific dictionaries.
 */
export function analyzeQuestionNuance(
  question: string,
  analysis?: Pick<QuestionAnalysis, "intent" | "intents"> & {
    temporalOrientation?: string | null;
    referencedEvents?: string[];
    requestedAnswerType?: string | null;
  } | null,
): QuestionNuance {
  const q = question.toLowerCase();
  const intent = analysis?.intent ?? null;
  const intents = analysis?.intents ?? [];
  const fidelityConcern = has(/\b(cheat|cheating|cheated|affair|unfaithful|betray\w*|infidelity|fidelity|loyal\w*)\b/, q);
  const present =
    analysis?.temporalOrientation === "present" ||
    intent === "current" ||
    intents.includes("current") ||
    has(/\b(now|currently|right now|at the moment|these days|lately|still|as we speak)\b/, q);
  const future =
    intent === "future" ||
    intent === "prediction" ||
    intents.includes("future") ||
    intents.includes("prediction") ||
    has(/\b(will|would|going to|gonna|in the future|future|again|ever|one day)\b/, q);
  const recurrence = has(/\b(again|repeat\w*|recurring|recurrence|another time|over and over|once more)\b/, q);
  const fearFramed = has(/\b(afraid|fear\w*|scared|worried|worry\w*|anxious|dread\w*|should i be afraid)\b/, q);
  const trustConcern = has(/\btrust\b/, q);
  const trustRestoration =
    trustConcern &&
    has(/\b(restore\w*|rebuild\w*|rebuilt|regain\w*|recover\w*|repair\w*|back|again)\b/, q);
  const survival = has(/\b(survive|survival|endure|hold together|make it through|pull through|last through)\b/, q);
  const presentLove = has(/\b(still love|love me|loves me|feelings? for me|care about me|still care|still have feelings)\b/, q);
  // A past reference only qualifies the answer as past-event interpretation when the ask itself
  // is about something that happened; a future/present yes/no question may still carry a past
  // event as context ("after the car ride") without becoming a retrospective question.
  const explicitPastAsk =
    has(/\b(found out|discovered|caught|told me|reported|confessed|admitted|what happened|why did|why has|how did|did (?:he|she|they)|after (?:he|she|they)|since (?:he|she|they))\b/, q) ||
    (analysis?.temporalOrientation === "past" &&
      has(/\b(?:what|why|how|did|was|were|happened|changed)\b/, q));
  const futureOrPresentYesNo = has(/^(?:will|would|can|could|is|are|do|does|should|shall)\b.*\b(?:over|now|next|future|today|tomorrow)\b/i, q);
  const reportedPast = explicitPastAsk && !futureOrPresentYesNo;
  const suspicionOnly = has(/\b(suspect\w*|suspicious|think|wonder\w*|maybe|might|possibly|not sure|unsure|seems?|feels? like|afraid|fear\w*|worried|worry\w*|do you think|is it possible)\b/, q) && !reportedPast;
  const thirdPartyIntentions =
    has(/\b(does|did|is|will|would|can|could)\s+(he|she|they|my partner|my husband|my wife|my boyfriend|my girlfriend|my ex)\b/, q) &&
    has(/\b(feel\w*|love\w*|want\w*|intend\w*|plan\w*|think\w*|care\w*|mean\w*|miss\w*|see\w*|contact\w*|come back|return)\b/, q) &&
    !has(/\b(should i|am i|do i|is it)\b/, q);

  return {
    fidelityConcern,
    fidelityPresent: fidelityConcern && !future && (present || !recurrence),
    fidelityFuture: fidelityConcern && future,
    recurrence,
    fearFramed,
    trustConcern,
    trustRestoration,
    survival,
    presentLove,
    reportedPast,
    suspicionOnly,
    thirdPartyIntentions,
  };
}

export function nuanceLabels(nuance: QuestionNuance): string[] {
  const labels: string[] = [];
  if (nuance.fidelityPresent) labels.push("present-fidelity-concern");
  if (nuance.fidelityFuture) labels.push("future-fidelity-concern");
  if (nuance.recurrence) labels.push("recurrence");
  if (nuance.fearFramed) labels.push("fear-framed");
  if (nuance.trustConcern) labels.push("trust");
  if (nuance.trustRestoration) labels.push("trust-restoration");
  if (nuance.survival) labels.push("survival");
  if (nuance.presentLove) labels.push("present-love");
  if (nuance.reportedPast) labels.push("reported-past");
  if (nuance.suspicionOnly) labels.push("unverified-suspicion");
  if (nuance.thirdPartyIntentions) labels.push("other-person-intentions");
  return labels;
}
