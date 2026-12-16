import { CARD_PROFILES } from "./knowledge/cards";
import { contextualMeaning, meaningDomain, type MeaningDomain } from "./knowledge/context";
import { SUBJECT_PHRASES } from "./knowledge/answers";
import { HOUSE_DEFINITIONS } from "./knowledge/houses";
import {
  capitalized,
  interpretPairContext,
  interpretTripleContext,
  joinNatural,
} from "./contextual";
import { classifyTriple, isAdverseCard, isResolvingCard } from "./engine-relations";
import type { InterpretationPlan, SymbolicDirection } from "./schema";
import type { SpreadFacts } from "./structured-facts";
import type { RelationGraph } from "./relation-graph";
import type { Section } from "@/lib/nlg/schema";

type Aggregation = ReturnType<typeof import("./engine").aggregateEvidence>;

export interface ContextualNarrativeInput {
  question: string;
  originalQuestion?: string;
  spreadId: string;
  cardIds: number[];
  facts: SpreadFacts;
  rel: RelationGraph;
  aggregation: Aggregation;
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

interface QuestionFrame {
  action: string | null;
  personName: string | null;
  negativeOutcome: boolean;
}

const ACTION_RULES: [RegExp, string][] = [
  [/\b(sell|selling|sold)\b/i, "the sale"],
  [/\b(rent|renting|buy|buying|purchase)\b/i, "renting or buying"],
  [/\b(renovat)\b/i, "the renovation"],
  [/\b(move|moving|relocat)\b/i, "the move"],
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
  [/\b(happen|next|future)\b/i, "what comes next"],
  [/\b(do|doing)\b/i, "taking action"],
];

const NAME_STOP_WORDS = new Set([
  "I", "We", "He", "She", "They", "You", "Me", "Us", "Him", "Her", "Them",
  "Will", "Would", "Should", "Could", "Can", "Does", "Did", "Do", "Is", "Are", "Am", "Was",
  "Were", "Have", "Has", "Had", "What", "When", "Where", "Why", "How", "Who", "Which", "Whose",
  "The", "This", "That", "These", "Those", "My", "Our", "Your", "Their", "His", "Her", "Its",
  "If", "And", "But", "Or", "For", "From", "With", "About", "After", "Before", "What's",
  "As", "At", "By", "In", "On", "Of", "To", "So", "Yet", "Nor", "Not", "No", "Yes", "Please",
  "Tell", "Can", "May", "Might", "Must", "Shall", "Than", "Then", "There", "Here", "While",
  "Because", "Since", "During", "Between", "Over", "Under", "Into", "Through", "Against",
  "Without", "Within", "Along", "Across", "Near", "Now", "Today", "Tomorrow", "Tonight",
  "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
  "January", "February", "March", "April", "May", "June", "July", "August", "September",
  "October", "November", "December",
  "Nederland", "Netherlands", "Denmark", "Danmark",
]);

const NEGATIVE_OUTCOME =
  /\b(fail|failing|failed|ruin|ruined|bankrupt|bankruptcy|lose|losing|lost|drain|drained|fall apart|falling apart|break up|leave me|reject|rejected|fired|dismissed|danger|dangerous|worse|worsen|disaster|wrong|hurt|harm|cheat|cheating|affair|betray|betrayed|unfaithful)\b/i;

function extractQuestionFrame(question: string): QuestionFrame {
  const action = ACTION_RULES.find(([pattern]) => pattern.test(question))?.[1] ?? null;
  const personalQuestion =
    /\b(he|she|him|her|his|hers|they|them|their|feel|feels|felt|think|thinks|intends|wants|want|message|text|write|call|contact|relationship|friendship|partner|about me|toward me|to me|with me|of me)\b/i.test(
      question,
    );
  const tokens = question.match(/[\p{L}][\p{L}'’-]*/gu) ?? [];
  const personName = personalQuestion
    ? tokens.find(
        (value, index) =>
          index > 0 &&
          value.length > 1 &&
          /^[\p{Lu}]/u.test(value) &&
          !NAME_STOP_WORDS.has(value) &&
          !Object.values(CARD_PROFILES).some((profile) => profile.name.toLowerCase() === value.toLowerCase()) &&
          !["On", "In", "At", "From", "Into", "Across", "Near"].includes(value),
      ) ?? null
    : null;
  return { action, personName, negativeOutcome: NEGATIVE_OUTCOME.test(question) };
}

function subjectPhraseFor(
  plan: InterpretationPlan,
  spreadId: string,
  question = "",
): string {
  if (spreadId === "daily-card") return SUBJECT_PHRASES.daily;
  const subject = plan.analysis.subject;
  if (!subject || subject === "general") return SUBJECT_PHRASES.general;
  if (
    subject === "love" &&
    plan.analysis.subjects?.includes("communication") &&
    /\b(?:emotional\s+closeness|closeness|emotional\s+connection)\b/i.test(question)
  ) {
    return "communication and emotional closeness";
  }
  return SUBJECT_PHRASES[subject] ?? SUBJECT_PHRASES.general;
}

function timeframePhrase(timeframe: string): string {
  return /^(?:over|in|during|across|throughout|within|for)\b/i.test(timeframe)
    ? ` ${timeframe}`
    : ` in ${timeframe}`;
}

function hash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick<T>(options: T[], seed: string): T {
  return options[hash(seed) % options.length]!;
}

function directionPhrase(direction: SymbolicDirection): string {
  switch (direction) {
    case "favourable":
      return "points toward an opening";
    case "unfavourable":
      return "points toward real difficulty";
    case "mixed":
      return "holds an opening and a real obstacle together";
    default:
      return "shows movement without a settled direction";
  }
}

function hasResolutionEvidence(rel: RelationGraph, aggregation: Aggregation): boolean {
  return (
    aggregation.clusters.some((cluster) => cluster.kind === "resolved-adversity") ||
    rel.edges.some((edge) =>
      ["adverse-resolved", "closure-then-renewal", "clarity-after-doubt", "reopening"].includes(edge.relation),
    ) ||
    rel.triples.some((triple) => triple.relation === "triple-resolves")
  );
}

function adverseCard(facts: SpreadFacts) {
  return (
    facts.cards.find((card) => {
      const profile = CARD_PROFILES[card.cardId];
      return profile ? isAdverseCard(profile) : false;
    }) ?? null
  );
}

function resolvingCard(facts: SpreadFacts) {
  return (
    facts.cards.find((card) => {
      const profile = CARD_PROFILES[card.cardId];
      return profile ? isResolvingCard(profile) : false;
    }) ?? null
  );
}

function qualificationSentences(
  plan: InterpretationPlan,
  question: string,
): string[] {
  const analysis = plan.analysis;
  const sentences: string[] = [];

  if (!analysis.understood) {
    sentences.push(
      "This question does not name a life area the cards can address directly, so it is read as a general picture rather than forced into a category; a rephrasing around a concrete situation would sharpen the answer, but the cards themselves remain fully valid.",
    );
  } else if (analysis.ambiguous) {
    sentences.push(
      "The question refers to something it does not name, so the reading stays with the situation the cards describe and does not guess at the missing reference.",
    );
  }

  if (analysis.negation) {
    sentences.push(
      "The question is framed around something not happening; the cards are read for the underlying situation rather than turned into a literal repetition of the negative wording.",
    );
  }
  if (analysis.conditional) {
    sentences.push(
      "Because the question depends on something else happening first, the cards describe the conditions that path would meet rather than promising that the condition itself will occur.",
    );
  }
  if (analysis.assumption === "deception-suspected") {
    sentences.push(
      "The cards describe trust, openness and guardedness in the relationship; they cannot establish what anyone has privately done, and the question's suspicion is not treated as fact.",
    );
  } else if (analysis.assumption === "loss-feared") {
    sentences.push(
      "The question anticipates a loss; the cards are read for what they actually show rather than confirming the feared ending in advance.",
    );
  } else if (analysis.assumption === "reconciliation-hoped") {
    sentences.push(
      "The question looks toward a reunion; the cards show whether an opening is present without promising that a return will happen.",
    );
  } else if (analysis.assumption === "success-assumed") {
    sentences.push(
      "The question assumes a certain result; the reading stays with what the spread itself carries rather than confirming that assumption first.",
    );
  }

  const stakes = analysis.stakes ?? null;
  if (stakes === "medical" || analysis.subject === "health") {
    sentences.push(
      "This is a symbolic reading, not a medical assessment; it cannot establish a medical condition or promise recovery, and health concerns belong with a doctor.",
    );
  } else if (stakes === "legal") {
    sentences.push(
      "This is a symbolic reading of the situation, not legal advice; questions with legal consequences belong with a qualified lawyer.",
    );
  } else if (stakes === "financial") {
    sentences.push(
      "This is a symbolic reading, not a financial assessment; decisions with real financial consequences belong with a qualified adviser.",
    );
  }

  void question;
  return sentences;
}

function thirdPartyQuestion(question: string): boolean {
  return /\b(he|she|him|her|his|hers|they|them|their|partner|ex|boyfriend|girlfriend|man|woman)\b/i.test(
    question,
  );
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
    const o = contextualMeaning(opening.cardId, domain).noun;
    const c = contextualMeaning(centre.cardId, domain).noun;
    const e = contextualMeaning(closing.cardId, domain).noun;
    if (facts.cardCount === 3) {
      return `The line runs from ${opening.name} (${o}) through ${centre.name} (${c}) to ${closing.name} (${e})`;
    }
    return `${opening.name} opens with ${o}, ${centre.name} holds the centre with ${c}, and ${closing.name} closes with ${e}`;
  }
  const centre = facts.centre ?? facts.cards[Math.floor(facts.cardCount / 2)]!;
  const c = contextualMeaning(centre.cardId, domain).noun;
  const closing = facts.cards[facts.cardCount - 1]!;
  const e = contextualMeaning(closing.cardId, domain).noun;
  return `${centre.name} holds the centre with ${c}, while ${closing.name} completes the grid with ${e}`;
}

function buildAnswer(input: ContextualNarrativeInput, domain: MeaningDomain, frame: QuestionFrame): string {
  const { plan, facts, rel, aggregation, question, spreadId } = input;
  const analysis = plan.analysis;
  const subjectPhrase = subjectPhraseFor(plan, spreadId, question);
  const direction = plan.direction;
  const temporalContext = analysis.temporalContext ?? null;
  const timeframe = analysis.timeframe ?? null;
  const intent = analysis.intent ?? "general";
  const keyCard = facts.centre ?? facts.cards[Math.floor((facts.cardCount - 1) / 2)] ?? facts.cards[0]!;
  const keyMeaning = contextualMeaning(keyCard.cardId, domain);
  const opening = facts.cards[0]!;
  const closing = facts.cards[facts.cardCount - 1]!;
  const closingMeaning = contextualMeaning(closing.cardId, domain);
  const resolution = hasResolutionEvidence(rel, aggregation);
  const adverse = adverseCard(facts);
  const resolving = resolvingCard(facts);
  const action = frame.action ? ` in relation to ${frame.action}` : "";
  const beat = spreadBeat(input, domain);
  const sentences: string[] = [];
  const seed = `${question}|${input.cardIds.join(",")}|${domain}|${intent}|${direction}`;
  const keyReference = `${keyCard.name} brings ${keyMeaning.noun} into the reading`;
  const closingReference = `${closing.name} brings ${closingMeaning.noun}`;

  if (!analysis.understood) {
    const generalDirection =
      direction === "favourable"
        ? "The cards still form a constructive picture"
        : direction === "unfavourable"
          ? "The cards still carry a heavy, difficult picture"
          : direction === "mixed"
            ? "The cards still hold an opening and a difficulty together"
            : "The cards still show a process in motion";
    sentences.push(`${generalDirection} for ${subjectPhrase}: ${beat}.`);
  } else if (intent === "yes-no") {
    if (analysis.negation) {
      const leaning =
        direction === "favourable"
          ? "a constructive emphasis"
          : direction === "unfavourable"
            ? "a blocked or difficult emphasis"
            : direction === "mixed"
              ? "both an opening and a difficulty"
              : "a process without a settled answer";
      sentences.push(
        `${pick(["The wording turns on something not happening, so the cards are read for the underlying situation", "Because the question is framed negatively, the reading looks at what the cards actually show"], seed)} around ${subjectPhrase}: ${leaning.toLowerCase()}, with ${beat}.`,
      );
    } else if (frame.negativeOutcome) {
      if (direction === "favourable") {
        sentences.push(
          `The cards do not show the feared outcome taking hold around ${subjectPhrase}: ${beat}. The emphasis is on a way through rather than the difficulty you named.`,
        );
      } else if (direction === "unfavourable") {
        sentences.push(
          `The cards carry a heavy tone around ${subjectPhrase}, which reflects the strain you are asking about: ${beat}. This describes pressure and difficulty rather than confirming a fixed event.`,
        );
      } else if (direction === "mixed") {
        sentences.push(
          `The cards give a divided answer to the fear around ${subjectPhrase}: ${beat}. There is real strain here, but it is not shown as an unavoidable outcome.`,
        );
      } else {
        sentences.push(
          `The cards do not confirm the feared outcome around ${subjectPhrase}: ${beat}. The spread shows a situation still in motion rather than a fixed result.`,
        );
      }
    } else if (["emotional", "intentions"].some((value) => analysis.intents.includes(value as never))) {
      const tone =
        direction === "favourable"
          ? "warmer and more open"
          : direction === "unfavourable"
            ? "more guarded or blocked"
            : direction === "mixed"
              ? "mixed, with warmth and reserve together"
              : "unsettled and not yet clear";
      sentences.push(
        `The cards suggest a ${tone} current around ${subjectPhrase}: ${beat}.`,
      );
    } else if (direction === "favourable") {
      if (resolution && adverse && resolving && adverse.cardId !== resolving.cardId) {
        sentences.push(
          `Yes — through the difficulty rather than around it. ${beat}. ${adverse.name} sets the obstacle, while ${resolving.name} supplies the way through for ${subjectPhrase}${action}, so the answer is affirmative with conditions rather than a flat promise.`,
        );
      } else {
        const variants = [
          `Yes — the spread gives ${subjectPhrase} a constructive direction${action}. ${beat}, and the cards lean clearly to the favourable side.`,
          `Yes, with the qualification the cards show. ${beat}; together they give ${subjectPhrase} a constructive direction${action}.`,
        ];
        sentences.push(pick(variants, seed));
      }
    } else if (direction === "unfavourable") {
      const variants = [
        `No, not as the spread stands: ${subjectPhrase} meets real difficulty${action}. ${beat}, and the balance falls on the obstruction rather than an opening.`,
        `The answer leans no for now. ${beat}, so ${subjectPhrase} is carrying heavier symbolism than the situation can easily support${action}.`,
      ];
      sentences.push(pick(variants, seed));
    } else if (direction === "mixed") {
      const tension = adverse ?? keyCard;
      const tensionMeaning = contextualMeaning(tension.cardId, domain);
      sentences.push(
        `The answer is mixed rather than a simple yes or no: ${beat}. ${tension.name} brings ${tensionMeaning.noun} into the middle of it, so both an opening and an obstacle are present in ${subjectPhrase}${action} and the result depends on how that obstacle is met.`,
      );
    } else {
      sentences.push(
        `The cards do not settle ${subjectPhrase} as a straight yes or no: ${beat}. The direction is still forming rather than fixed.`,
      );
    }
  } else if (intent === "prediction" || intent === "future") {
    const movement =
      direction === "favourable"
        ? "movement toward a clearer opening"
        : direction === "unfavourable"
          ? "movement through real resistance"
          : direction === "mixed"
            ? "progress interrupted by obstacle"
            : "a process still finding its direction";
    const horizon = timeframe ? timeframePhrase(timeframe) : "";
    const temporalFrame = temporalContext ? `, with ${temporalContext} as the frame` : "";
    sentences.push(`Looking ahead, the cards trace ${movement} for ${subjectPhrase}${horizon}${temporalFrame}${action}: ${beat}.`);
    if (temporalContext) {
      sentences.push(
        `The cards treat ${temporalContext} as context rather than a fixed milestone: they describe how ${subjectPhrase} may develop around it without promising an outcome.`,
      );
    }
    if (plan.analysis.subjects.length > 1 && !/\b(?:emotional\s+closeness|closeness)\b/i.test(question)) {
      const labels = plan.analysis.subjects
        .slice(0, 2)
        .map((subject) => SUBJECT_PHRASES[subject])
        .join(" and ");
      sentences.push(`The reading keeps ${labels} in view together, since the question links them.`);
    }
  } else if (intent === "current") {
    sentences.push(
      `At present, ${subjectPhrase} ${directionPhrase(direction)}${action}: ${beat}.`,
    );
  } else if (intent === "emotional") {
    const tone =
      direction === "favourable"
        ? "warmth, openness and a helpful current"
        : direction === "unfavourable"
          ? "reserve, distance or a blocked current"
          : direction === "mixed"
            ? "warmth and reservation together"
            : "feeling that has not yet found a clear outlet";
    sentences.push(`The emotional picture around ${subjectPhrase} carries ${tone}: ${beat}.`);
    if (thirdPartyQuestion(question) || frame.personName) {
      sentences.push(
        "The cards describe the quality of the connection rather than confirming another person's private thoughts.",
      );
    }
  } else if (intent === "intentions") {
    const tone =
      direction === "favourable"
        ? "willingness and an open direction"
        : direction === "unfavourable"
          ? "reserve or a withheld step"
          : direction === "mixed"
            ? "mixed signals and competing pulls"
            : "intention that is not yet legible";
    sentences.push(
      `The spread shows ${tone} around ${subjectPhrase}: ${beat}. It cannot establish someone's private intentions as fact.`,
    );
  } else if (intent === "obstacles") {
    const obstacle = adverse ?? keyCard;
    const obstacleMeaning = contextualMeaning(obstacle.cardId, domain);
    const wayOut = resolving ?? closing;
    const wayMeaning = contextualMeaning(wayOut.cardId, domain);
    sentences.push(
      `What stands in front of ${subjectPhrase} is ${obstacleMeaning.noun}, carried by ${obstacle.name}. ${wayOut.name} offers ${wayMeaning.noun}, so the block is real but not the only influence in the spread.`,
    );
  } else if (intent === "opportunities") {
    const opportunity = resolving ?? keyCard;
    const opportunityMeaning = contextualMeaning(opportunity.cardId, domain);
    sentences.push(
      `The opening around ${subjectPhrase} gathers around ${opportunity.name}: it brings ${opportunityMeaning.noun}, and the spread ${directionPhrase(direction)}.`,
    );
  } else if (intent === "explanation") {
    const tension = adverse ?? keyCard;
    const tensionMeaning = contextualMeaning(tension.cardId, domain);
    const other = tension.cardId === keyCard.cardId ? closing : keyCard;
    const otherMeaning = contextualMeaning(other.cardId, domain);
    sentences.push(
      `The spread explains ${subjectPhrase} through ${tensionMeaning.noun} in ${tension.name}, with ${other.name} adding ${otherMeaning.noun}.`,
    );
  } else if (intent === "timing") {
    const tempo = CARD_PROFILES[keyCard.cardId]?.tempo ?? "moderate";
    const pace =
      tempo === "fast"
        ? "quickly, though the cards do not give a date"
        : tempo === "slow"
          ? "slowly, through a patient process rather than an abrupt date"
          : "at a steady pace, without a fixed date";
    sentences.push(
      `The cards describe pace rather than a calendar date: ${subjectPhrase} is moving ${pace}, and ${beat}.`,
    );
  } else if (intent === "advice") {
    const guidance =
      direction === "favourable"
        ? "move with the opening already present and protect its practical conditions"
        : direction === "unfavourable"
          ? "work with the obstruction rather than forcing the situation, and wait for a clearer opening"
          : direction === "mixed"
            ? "address the difficulty directly instead of going around it"
            : "let the situation develop a little further before committing";
    sentences.push(
      `The guidance around ${subjectPhrase} is to ${guidance}: ${beat}.`,
    );
  } else if (intent === "action") {
    sentences.push(
      `The step you are considering for ${subjectPhrase} ${directionPhrase(direction)}${action}: ${beat}${recognitionSuffix(direction)}.`,
    );
  } else if (intent === "decision") {
    const choice =
      direction === "favourable"
        ? "one route carries the stronger opening, though the cards ask for a deliberate choice"
        : direction === "unfavourable"
          ? "neither route is free of difficulty, and the clearer option is the one that avoids adding pressure"
          : direction === "mixed"
            ? "the alternatives carry different kinds of cost, and the choice turns on which condition you can act on"
            : "the options are not yet distinct enough to choose by symbolism alone";
    sentences.push(`For the decision about ${subjectPhrase}, ${choice}: ${beat}.`);
  } else {
    sentences.push(
      `Taken as a whole, ${subjectPhrase} ${directionPhrase(direction)}: ${beat}.`,
    );
  }

  if (facts.cardCount === 1) {
    sentences.push(
      `${keyCard.name} is the whole spread in a one-card draw, so its emphasis on ${keyMeaning.noun} is the point the reading returns to.`,
    );
  }
  if (intent === "explanation") {
    sentences.push(
      `That pattern is the thread the spread puts first around ${subjectPhrase}.`,
    );
  }

  void opening;
  sentences.push(...qualificationSentences(plan, question));

  if (input.originalQuestion) {
    sentences.unshift(
      "The same cards are read from this new angle; no new cards are drawn and the positions stay fixed.",
    );
  }

  return sentences.join(" ");
}

function recognitionSuffix(direction: SymbolicDirection): string {
  if (direction === "favourable") return ", and the spread leans toward taking it with care";
  if (direction === "unfavourable") return ", and the spread shows resistance rather than an open door";
  if (direction === "mixed") return ", and the result depends on how the obstacle is handled";
  return ", and the spread shows a situation still in motion";
}

function cardWithNoun(cardId: number, domain: MeaningDomain): string {
  const name = CARD_PROFILES[cardId]?.name ?? "the card";
  const meaning = contextualMeaning(cardId, domain);
  return `${name} (${meaning.noun})`;
}

function frameParagraph(plan: InterpretationPlan, frame: QuestionFrame, domain: MeaningDomain, question = ""): string | null {
  const parts: string[] = [];
  if (!plan.analysis.understood) {
    parts.push("The question is read as a general picture rather than forced into a specific life area.");
  } else if (plan.analysis.ambiguous) {
    parts.push("Because the question leaves its referent open, the reading stays with the card picture rather than guessing at it.");
  }
  if (frame.action) {
    parts.push(`The question asks about ${frame.action}, and the line is read with that in mind.`);
  }
  if (frame.personName) {
    parts.push(
      `The name ${frame.personName} gives the question a personal reference; the cards describe the situation around that person without assigning them a private motive or relationship role.`,
    );
  }
  if (plan.analysis.subjects.length > 1) {
    const labels = plan.analysis.subjects
      .slice(0, 2)
      .map((subject) => SUBJECT_PHRASES[subject])
      .join(" and ");
    parts.push(`The question joins ${labels}, and the reading keeps both in view.`);
  }
  if (plan.analysis.temporalContext) {
    parts.push(
      `The question places the reading around ${plan.analysis.temporalContext}, which is treated as relevant context rather than a fixed milestone.`,
    );
  }
  if (
    plan.analysis.subject === "love" &&
    plan.analysis.subjects?.includes("communication") &&
    /\b(?:emotional\s+closeness|closeness)\b/i.test(question)
  ) {
    parts.push("Communication and emotional closeness are read together, so the cards speak to how each shapes the other.");
  }
  if (plan.analysis.assumption && !frame.personName) {
    // Assumption handling is in the answer; no need to repeat it here.
  }
  void domain;
  return parts.length ? parts.join(" ") : null;
}

function section(id: string, title: string, paragraphs: string[], keys: string[]): Section {
  return { id, title, paragraphs, keys };
}

function singleSections(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
  frame: QuestionFrame,
): Section[] {
  const { facts, plan, spreadId } = input;
  const card = facts.cards[0]!;
  const meaning = contextualMeaning(card.cardId, domain);
  const isDaily = spreadId === "daily-card";
  const subjectPhrase = subjectPhraseFor(plan, spreadId, input.question);
  const seed = `${input.question}|${card.cardId}|${domain}`;
  const opening = isDaily
    ? pick(
        [
          `For today, ${card.name} is the card to read.`,
          `Today's card is ${card.name}.`,
          `The card drawn for today is ${card.name}.`,
        ],
        seed,
      )
    : pick(
        [
          `The single card for this question is ${card.name}.`,
          `For this one-card reading, the card is ${card.name}.`,
          `${card.name} is the card drawn for this question.`,
        ],
        seed,
      );
  const overview = [
    opening,
    `${card.name} brings ${meaning.noun}: ${meaning.clause}.`,
    `Read against the question about ${subjectPhrase}, the card ${directionPhrase(plan.direction)}.`,
  ].join(" ");

  const detail = [
    `Because this is a one-card draw, the whole reading rests on ${card.name} rather than on a sequence or a surrounding geometry.`,
    `Its symbolism gives ${subjectPhrase} a ${plan.direction === "favourable" ? "constructive" : plan.direction === "unfavourable" ? "heavy" : plan.direction === "mixed" ? "qualified" : "open"} tone, and the card describes a tendency rather than a fixed event.`,
    isDaily
      ? `Keep the day's emphasis on ${meaning.noun} in view, because that is what this card adds to the day.`
      : `The card's emphasis on ${meaning.noun} is the point to carry into the situation.`,
  ].join(" ");

  const frameText = frameParagraph(plan, frame, domain, input.question);
  const paragraphs = [overview, detail];
  if (frameText) paragraphs.splice(1, 0, frameText);
  return [
    section("core", "The card", paragraphs, ["single.overview", "single.detail"]),
  ];
}

function lineSections(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
  frame: QuestionFrame,
): Section[] {
  const { facts, rel, aggregation, plan, cardIds } = input;
  const subjectPhrase = subjectPhraseFor(plan, input.spreadId, input.question);
  const count = facts.cards.length;
  const opening = facts.cards[0]!;
  const centreIndex = Math.floor(count / 2);
  const centre = facts.cards[centreIndex]!;
  const closing = facts.cards[count - 1]!;
  const openingMeaning = contextualMeaning(opening.cardId, domain);
  const centreMeaning = contextualMeaning(centre.cardId, domain);
  const closingMeaning = contextualMeaning(closing.cardId, domain);

  const countName = count === 3 ? "three-card" : count === 5 ? "five-card" : `${count}-card`;
  const seed = `${input.question}|${cardIds.join(",")}|${domain}`;
  const overviewOpen = pick(
    [
      `The ${countName} line runs from ${opening.name} to ${closing.name}, with ${centre.name} at the centre.`,
      `${opening.name} opens this ${countName} line and ${closing.name} closes it, with ${centre.name} at the centre.`,
      `Read from left to right, this ${countName} line moves from ${opening.name} to ${closing.name}, and ${centre.name} holds the centre.`,
    ],
    seed,
  );
  const overviewParts = [
    overviewOpen,
    `It opens with ${opening.name} bringing ${openingMeaning.noun}; at the centre, ${centre.name} brings ${centreMeaning.noun}: ${centreMeaning.clause}; and ${closing.name} closes the line with ${closingMeaning.noun}.`,
  ];
  if (count === 5) {
    const second = facts.cards[1]!;
    const fourth = facts.cards[3]!;
    const secondMeaning = contextualMeaning(second.cardId, domain);
    const fourthMeaning = contextualMeaning(fourth.cardId, domain);
    overviewParts.push(
      `${second.name} carries ${secondMeaning.noun} forward from the opening, and ${fourth.name} adds ${fourthMeaning.noun} before the close.`,
    );
  }
  overviewParts.push(
    `Read from left to right in relation to ${subjectPhrase}, the line ${directionPhrase(plan.direction)}.`,
  );
  const frameText = frameParagraph(plan, frame, domain, input.question);
  if (frameText) overviewParts.push(frameText);

  const lineConnectors = [
    "From the opening, ",
    "As the line reaches the centre, ",
    "From there, ",
    "Toward the close, ",
    "At the end, ",
  ];
  let previousCardId: number | null = null;
  const transitions = rel.edges
    .filter((edge) => edge.evidence.positions.length === 2)
    .sort((a, b) => a.evidence.positions[0]! - b.evidence.positions[0]!)
    .map((edge, index) => {
      const combination = interpretPairContext(
        edge.pair.cardA,
        edge.pair.cardB,
        edge.relation,
        domain,
        index,
      );
      const aName = CARD_PROFILES[edge.pair.cardA]?.name ?? "";
      const aNoun = contextualMeaning(edge.pair.cardA, domain).noun;
      const connector =
        count === 3
          ? index === 0
            ? "From the opening, "
            : "Toward the close, "
          : lineConnectors[index] ?? "";
      let raw = combination.text;
      if (index > 0 && previousCardId === edge.pair.cardA) {
        for (const lead of [`${aName} brings ${aNoun}, and `, `${aName} brings ${aNoun}; `]) {
          if (raw.startsWith(lead)) {
            raw = raw.slice(lead.length);
            break;
          }
        }
      }
      const bName = CARD_PROFILES[edge.pair.cardB]?.name ?? "";
      let text = raw;
      if (connector) {
        if (raw.startsWith(aName) || raw.startsWith(bName)) {
          text = `${connector}${raw}`;
        } else {
          text = `${connector}${raw.charAt(0).toLowerCase()}${raw.slice(1)}`;
        }
      }
      previousCardId = edge.pair.cardB;
      return { ...combination, text };
    })
    .filter((combination, index, all) => all.findIndex((item) => item.proposition === combination.proposition) === index);

  const movementParagraphs: string[] = [];
  if (transitions.length) {
    movementParagraphs.push(transitions.slice(0, 2).map((item) => item.text).join(" "));
    if (transitions.length > 2) {
      movementParagraphs.push(transitions.slice(2).map((item) => item.text).join(" "));
    }
  }

  const adverse = adverseCard(facts);
  const resolving = resolvingCard(facts);
  const synthesisParts: string[] = [];
  synthesisParts.push(
    `Taken as a whole, the line ${directionPhrase(plan.direction)}.`,
  );
  if (adverse && resolving && adverse.cardId !== resolving.cardId) {
    const resolvingLine =
      plan.direction === "favourable"
        ? "offers a way through"
        : plan.direction === "mixed"
          ? "offers a counterweight without cancelling the difficulty"
          : "offers only a partial counterweight";
    synthesisParts.push(
      `The pressure gathers around ${cardWithNoun(adverse.cardId, domain)}, while ${cardWithNoun(resolving.cardId, domain)} ${resolvingLine}.`,
    );
  } else if (adverse) {
    synthesisParts.push(
      `The pressure gathers around ${cardWithNoun(adverse.cardId, domain)}, and nothing in the line fully lifts it.`,
    );
  } else if (resolving) {
    synthesisParts.push(
      `The line's strongest opening comes through ${cardWithNoun(resolving.cardId, domain)}.`,
    );
  } else {
    synthesisParts.push(
      `No single card carries a heavy obstructive charge; the movement comes from ${centre.name} and its neighbours.`,
    );
  }
  synthesisParts.push(
    `${closing.name} completes the line rather than standing alone: it brings ${closingMeaning.noun} as the final note around ${subjectPhrase}.`,
  );
  if (aggregation.direction === "mixed") {
    synthesisParts.push(
      "The spread keeps both currents in view; the later cards show which condition needs attention first.",
    );
  }

  const keys = [
    "line.overview",
    ...transitions.map((_, index) => `line.transition.${index}`),
    "line.synthesis",
  ];
  return [
    section("overview", "The line as a whole", [overviewParts.join(" ")], ["line.overview"]),
    ...(movementParagraphs.length
      ? [section("movement", "How the line moves", movementParagraphs, transitions.map((_, index) => `line.transition.${index}`))]
      : []),
    section("synthesis", "Putting the line together", [synthesisParts.join(" ")], ["line.synthesis"]),
  ].map((item) => (item.id === "overview" ? { ...item, keys: [keys[0]!] } : item));
}

function gridLines(facts: SpreadFacts, rel: RelationGraph): { label: string; triple: RelationGraph["triples"][number] }[] {
  const labels: Record<string, string> = {
    "row-2": "Across the middle row",
    "column-2": "Down the middle column",
    "diagonal-main": "Along the diagonal from top left to bottom right",
    "diagonal-anti": "Along the diagonal from top right to bottom left",
  };
  const selected: { label: string; triple: RelationGraph["triples"][number] }[] = [];
  const seen = new Set<string>();

  if (facts.cardCount === 9) {
    const groups = ["row-2", "column-2", "diagonal-main", "diagonal-anti"]
      .map((id) => facts.groups.find((group) => group.id === id))
      .filter((group): group is NonNullable<typeof group> => Boolean(group));
    for (const group of groups) {
      const triple = rel.triples.find(
        (item) =>
          item.positions.length === group.positions.length &&
          item.positions.every((position, index) => position === group.positions[index]),
      );
      if (!triple) continue;
      selected.push({ label: labels[group.id] ?? group.label, triple });
    }
    return selected;
  }

  const columns = facts.columns ?? 9;
  const central = new Set([14, 15, 23, 24]);
  const significators = new Set(facts.significators.map((sig) => sig.position));
  const ranked = rel.triples
    .filter((triple) => triple.positions.length === 3)
    .map((triple) => {
      const [p0, p1, p2] = triple.positions;
      const diff = p1! - p0!;
      const row = diff === 1 && p2! - p1! === 1 && Math.floor((p0! - 1) / columns) === Math.floor((p1! - 1) / columns);
      const column = diff === columns && p2! - p1! === columns;
      const line = row
        ? `row:${Math.floor((p0! - 1) / columns)}`
        : column
          ? `column:${(p0! - 1) % columns}`
          : null;
      const centralHit = triple.positions.filter((position) => central.has(position)).length;
      const sigHit = triple.positions.filter((position) => significators.has(position)).length;
      return {
        triple,
        line,
        row,
        column,
        score: triple.evidence.focal + triple.evidence.relevance + centralHit * 2 + sigHit * 3,
      };
    })
    .filter((item): item is typeof item & { line: string } => item.line !== null)
    .sort((a, b) => b.score - a.score || a.triple.positions[0]! - b.triple.positions[0]!);

  const usedLines = new Set<string>();
  for (const item of ranked) {
    if (selected.length >= 4) break;
    if (usedLines.has(item.line)) continue;
    const key = item.triple.positions.join("-");
    if (seen.has(key)) continue;
    seen.add(key);
    usedLines.add(item.line);
    const [p0, , p2] = item.triple.positions;
    const label = item.row
      ? `Along row ${Math.floor((p0! - 1) / columns) + 1} (positions ${p0}-${p2})`
      : `Down column ${((p0! - 1) % columns) + 1} (positions ${p0}-${p2})`;
    selected.push({ label, triple: item.triple });
  }
  return selected;
}

function houseSentence(house: RelationGraph["houses"][number], domain: MeaningDomain): string {
  const meaning = contextualMeaning(house.cardId, domain);
  const relation =
    house.affinity === "favourable"
      ? "the card's theme and this area of life support one another"
      : house.affinity === "adverse"
        ? "the card's theme works against what this area of life represents"
        : house.affinity === "person"
          ? "the person belongs to the affairs of this house without that fixing their role"
          : "the card passes through this house without being reshaped by it";
  const variants = [
    `${house.cardName} sits at position ${house.position} in the house of ${house.houseTheme}, where ${meaning.noun} meets that area of life: ${relation}.`,
    `In the house of ${house.houseTheme} at position ${house.position}, ${house.cardName} brings ${meaning.noun}; there ${relation}.`,
    `${house.cardName}, at position ${house.position}, occupies the house of ${house.houseTheme}: ${meaning.noun} enters that life area, where ${relation}.`,
  ];
  return pick(variants, `${house.position}-${house.house}-${house.cardName}`);
}

function gridSections(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
  frame: QuestionFrame,
): Section[] {
  const { facts, rel, aggregation, plan } = input;
  const subjectPhrase = subjectPhraseFor(plan, input.spreadId, input.question);
  const isPetit = facts.cardCount === 9;
  const centre = facts.centre ?? facts.cards[Math.floor(facts.cardCount / 2)]!;
  const centreMeaning = contextualMeaning(centre.cardId, domain);

  const gridSeed = `${input.question}|${input.cardIds.join(",")}|${domain}`;
  const overviewParts = [
    isPetit
      ? pick(
          [
            `In this nine-card tableau, ${centre.name} sits at the centre and gives the reading its focal theme: ${centreMeaning.clause}.`,
            `The focal card of this nine-card tableau is ${centre.name} at the centre: ${centreMeaning.clause}.`,
            `This nine-card tableau turns on ${centre.name} at the centre: ${centreMeaning.clause}.`,
          ],
          gridSeed,
        )
      : pick(
          [
            `In this Grand Tableau, ${centre.name} lies at the central reference point with ${centreMeaning.noun}; the grid is read through its rows, columns, houses and focal cards rather than as a timeline.`,
            `The Grand Tableau centres its reading on ${centre.name} (${centreMeaning.noun}); rows, columns, houses and focal cards carry the interpretation rather than a timeline.`,
          ],
          gridSeed,
        ),
  ];
  if (!isPetit) {
    const centralPositions = [14, 15, 23, 24];
    const centralCards = centralPositions
      .map((position) => facts.cards[position - 1])
      .filter((card): card is NonNullable<typeof card> => Boolean(card));
    if (centralCards.length === 4) {
      overviewParts.push(
        `The four central cells hold ${joinNatural(centralCards.map((card) => `${card.name} (${contextualMeaning(card.cardId, domain).noun})`))}.`,
      );
    }
  }
  if (isPetit) {
    overviewParts.push(
      "A tableau is read by its rows, columns and diagonals rather than as a left-to-right story; the centre is the reference point for the lines around it.",
    );
  }
  overviewParts.push(`Read in relation to ${subjectPhrase}, the spread ${directionPhrase(plan.direction)}.`);
  const frameText = frameParagraph(plan, frame, domain, input.question);
  if (frameText) overviewParts.push(frameText);

  const lines = gridLines(facts, rel);
  const lineParagraphs: string[] = [];
  for (let i = 0; i < lines.length; i += 2) {
    const group = lines.slice(i, i + 2).map(({ label, triple }) => {
      const semantics = classifyTriple(triple.cardIds);
      const result = interpretTripleContext(triple.cardIds, semantics, domain);
      return `${label}: ${result.text}`;
    });
    if (group.length) lineParagraphs.push(group.join(" "));
  }

  const houseParagraphs: string[] = [];
  if (!isPetit) {
    if (facts.significators.length) {
      const sigText = facts.significators.map((sig) => {
        const card = facts.cards[sig.position - 1]!;
        const meaning = contextualMeaning(card.cardId, domain);
        const neighbours = rel.edges
          .filter((edge) => edge.evidence.positions.includes(sig.position))
          .slice(0, 2)
          .map((edge, edgeIndex) =>
            interpretPairContext(
              edge.pair.cardA,
              edge.pair.cardB,
              edge.relation,
              domain,
              edgeIndex + sig.position,
            ).text,
          );
        const label = sig.role === "anima" ? "The woman card" : "The man card";
        return `${label} (${card.name}) sits at position ${sig.position} in the house of ${HOUSE_THEMES[sig.position] ?? "the surrounding field"} with ${meaning.noun}.${
          neighbours.length ? ` ${neighbours.join(" ")}` : ""
        }`;
      });
      houseParagraphs.push(sigText.join(" "));
    }
    const houses = rel.houses
      .filter((house) => house.focal > 0 || house.relevance > 0)
      .sort((a, b) => b.focal + b.relevance - (a.focal + a.relevance) || a.house - b.house)
      .slice(0, 4);
    if (houses.length) {
      houseParagraphs.push(houses.map((house) => houseSentence(house, domain)).join(" "));
    }
  }

  const adverse = adverseCard(facts);
  const resolving = resolvingCard(facts);
  const synthesisParts = [
    `Taken as a whole, the tableau ${directionPhrase(plan.direction)}.`,
  ];
  if (adverse && resolving && adverse.cardId !== resolving.cardId) {
    const resolvingLine =
      plan.direction === "favourable"
        ? "supplies the opening"
        : plan.direction === "mixed"
          ? "supplies a counterweight without cancelling the difficulty"
          : "supplies only a partial counterweight";
    synthesisParts.push(
      `The heavier current gathers around ${cardWithNoun(adverse.cardId, domain)}, while ${cardWithNoun(resolving.cardId, domain)} ${resolvingLine}.`,
    );
  } else if (adverse) {
    synthesisParts.push(
      `The heavier current gathers around ${cardWithNoun(adverse.cardId, domain)}, and the surrounding lines show whether it eases.`,
    );
  } else if (resolving) {
    synthesisParts.push(
      `The clearest opening comes through ${cardWithNoun(resolving.cardId, domain)}.`,
    );
  }
  synthesisParts.push(
    `The centre card ${centre.name} remains the point to return to when weighing the ${isPetit ? "tableau's" : "Grand Tableau's"} different lines around ${subjectPhrase}.`,
  );
  if (aggregation.direction === "mixed") {
    synthesisParts.push(
      "The lines do not all pull one way; the conflict is part of the reading rather than something to smooth over.",
    );
  }

  const sections: Section[] = [
    section("overview", isPetit ? "The tableau as a whole" : "The Grand Tableau as a whole", [overviewParts.join(" ")], ["grid.overview"]),
  ];
  if (lineParagraphs.length) {
    sections.push(
      section("movement", "The lines through the spread", lineParagraphs, lines.map((_, index) => `grid.line.${index}`)),
    );
  }
  if (houseParagraphs.length) {
    sections.push(
      section("houses", "Houses and focal cards", houseParagraphs, ["grid.houses"]),
    );
  }
  sections.push(
    section("synthesis", "Putting the spread together", [synthesisParts.join(" ")], ["grid.synthesis"]),
  );
  return sections;
}

function buildTechnicalDetails(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
): string[] {
  const { facts, plan, rel, aggregation } = input;
  const lines: string[] = [];
  lines.push(`Spread: ${plan.spreadId} (${facts.cardCount} cards)`);
  if (plan.analysis.temporalContext) lines.push(`Temporal context: ${plan.analysis.temporalContext}`);
  if (plan.analysis.timeframe) lines.push(`Timeframe: ${plan.analysis.timeframe}`);
  lines.push("Positions: " + facts.cards.map((card) => `${card.position}=${card.name}`).join(", "));
  if (facts.significators.length) {
    lines.push(
      "Significators: " +
        facts.significators.map((sig) => `${sig.role} at position ${sig.position}`).join("; "),
    );
  }
  lines.push(
    "Traditional card meanings: " +
      facts.cards
        .map((card) => `${card.position}. ${card.name} — ${CARD_PROFILES[card.cardId]?.concepts.join(", ") ?? ""}`)
        .join("; "),
  );
  lines.push(
    "Contextual meanings: " +
      facts.cards
        .map((card) => `${card.position}. ${card.name} — ${contextualMeaning(card.cardId, domain).noun}`)
        .join("; "),
  );
  for (const pair of facts.pairs) {
    lines.push(
      `Positions ${pair.positionA}-${pair.positionB}: ${CARD_PROFILES[pair.cardA]?.name} + ${CARD_PROFILES[pair.cardB]?.name}${pair.direction ? ` (${pair.direction})` : ""}`,
    );
  }
  for (const group of facts.groups) {
    lines.push(`Geometry ${group.label}: ${group.positions.join("-")} (${group.cardIds.map((id) => CARD_PROFILES[id]?.name).join(", ")})`);
  }
  for (const house of facts.houses.slice(0, 12)) {
    const def = HOUSE_THEMES[house.house];
    lines.push(`House ${house.house} (${def}): ${CARD_PROFILES[house.cardId]?.name}`);
  }
  lines.push(`Symbolic direction: ${plan.direction}`);
  const dominant = aggregation.dominant;
  if (dominant) {
    lines.push(
      `Supporting evidence: ${dominant.evidence
        .slice(0, 4)
        .map((evidence) => `${evidence.scope} (${evidence.relation})`)
        .join("; ")}`,
    );
  }
  lines.push(`Units selected: ${plan.coverage.selected}`);
  if (plan.unresolved.length) lines.push(`Unresolved: ${plan.unresolved.join(" ")}`);
  return lines;
}

const HOUSE_THEMES: Record<number, string> = {
  1: "news and movement", 2: "small luck and chance", 3: "journeys and distance",
  4: "home and family", 5: "health and slow growth", 6: "doubt and confusion",
  7: "complication and desire", 8: "endings and rest", 9: "gifts and pleasantness",
  10: "sudden decisions and cuts", 11: "conflict and repetition", 12: "conversation and nerves",
  13: "beginnings and smallness", 14: "work and self-interest", 15: "strength and resources",
  16: "hope and direction", 17: "change and movement", 18: "friendship and loyalty",
  19: "institutions and boundaries", 20: "public and social life", 21: "obstacles and delay",
  22: "choices and alternatives", 23: "erosion and worry", 24: "love and feelings",
  25: "commitment and agreements", 26: "knowledge and secrets", 27: "documents and messages",
  28: "the man in the situation", 29: "the woman in the situation", 30: "peace and maturity",
  31: "success and vitality", 32: "recognition and mood", 33: "solutions and importance",
  34: "money and flow", 35: "stability and work", 36: "burdens and duty",
};

export function buildContextualNarrative(input: ContextualNarrativeInput): ContextualNarrativeResult {
  const domain = meaningDomain(input.plan.analysis.subject);
  const frame = extractQuestionFrame(input.question);
  const answer = buildAnswer(input, domain, frame);
  const sections =
    input.facts.layout === "single"
      ? singleSections(input, domain, frame)
      : input.facts.layout === "line"
        ? lineSections(input, domain, frame)
        : gridSections(input, domain, frame);
  const reading = sections
    .map((item) => item.paragraphs.join("\n\n"))
    .filter(Boolean)
    .join("\n\n");
  const wordCount = reading.split(/\s+/).filter(Boolean).length;
  return {
    answer,
    reading,
    sections,
    wordCount,
    missing: [],
    technical: buildTechnicalDetails(input, domain),
  };
}
