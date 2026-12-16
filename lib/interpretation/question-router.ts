import { QUESTION_SUBJECTS, QUESTION_INTENTS, type QuestionSubject, type QuestionIntent } from "./schema";
import { normalizeDomainSpelling } from "../nlu/spelling";

export type {
  QuestionSubject,
  QuestionIntent,
} from "./schema";

export interface QuestionAnalysis {
  question: string;
  subjects: QuestionSubject[];
  subject: QuestionSubject | null;
  intent: QuestionIntent | null;
  intents: QuestionIntent[];
  negation: boolean;
  conditional: boolean;
  assumption: string | null;
  ambiguous: boolean;
  understood: boolean;
  /** Set when the question carries legal or critical financial consequences; health maps to "medical". */
  stakes: "medical" | "legal" | "financial" | null;
  /** A concrete event the question places the reading around ("her visit to Denmark"). */
  temporalContext: string | null;
  /** The period the question asks about ("over the coming weeks"), when stated. */
  timeframe: string | null;
}

export interface EffectiveQuestionOptions {
  originalQuestion?: string;
  focus?: { subject?: QuestionSubject; intent?: QuestionIntent } | null;
}

export interface NluClassificationHint {
  intent: string | null;
  score: number;
  classifications: { intent: string; score: number }[];
  firstMention: Record<string, number>;
}

export interface NluHint {
  subject: NluClassificationHint;
  intent: NluClassificationHint;
  personNames: string[];
}

const OUT_OF_DOMAIN = /\b(weather|forecast|football|soccer|basketball|match score|election|capital of|washing machine|stock price|share price|price of gold|recipe|cook|cooking|bake|baking|bread|sourdough|repair|bicycle|train to|flight to|bus to|temperature|president|prime minister|king of|queen of|movie|film|song|album|planet|mars|jupiter|saturn|bitcoin|lottery number|homework|password|website|programming|javascript)\b/i;
const LENORMAND_CUE = /\b(cards?|spread|reading|oracle|lenormand|question|situation)\b/i;

export function isClearlyOutOfDomain(question: string): boolean {
  return OUT_OF_DOMAIN.test(question) && !LENORMAND_CUE.test(question);
}

const TEMPORAL_EVENT = /\b(?:after|before|during|following|around|until|since|by the time of|leading up to)\s+((?:her|his|their|my|our|your|the|a|an|this|that)\s+)?([^,.;?!]+)/i;
const TIMEFRAME_PATTERN = /\b(?:(?:over|in|during|across|throughout|within)?\s*(?:the\s+)?(?:coming|next|upcoming)\s+(?:few\s+)?(?:days?|weeks?|months?|years?)|(?:this|next)\s+(?:week|month|year|weekend|season)|in the (?:near )?future|tomorrow|long[- ]term)\b/i;

/** Extract a concrete event and period the question frames the reading around. */
export function extractTemporalContext(question: string): { phrase: string; full: string; index: number } | null {
  const match = TEMPORAL_EVENT.exec(question);
  if (!match || match.index === undefined) return null;
  const phrase = match[0].replace(/^\b(?:after|before|during|following|around|until|since|by the time of|leading up to)\s+/i, "").trim();
  if (!phrase || phrase.length > 90) return null;
  if (/^(?:what|which|how|why|when|who|whether)\b/i.test(phrase)) return null;
  return { phrase, full: match[0], index: match.index };
}

export function extractTimeframe(question: string): string | null {
  const match = TIMEFRAME_PATTERN.exec(question);
  return match ? match[0].trim().toLowerCase() : null;
}

function isSubject(value: string | null): value is QuestionSubject {
  return Boolean(value) && (QUESTION_SUBJECTS as readonly string[]).includes(value as string);
}

function isIntent(value: string | null): value is QuestionIntent {
  return Boolean(value) && (QUESTION_INTENTS as readonly string[]).includes(value as string);
}

const DUTCH_MARKER = /\b(?:worden|wordt|word|zullen|zou|zouden|gelukkig|geluk|samen|relatie|liefde|verliefd|trouwen|huwelijk|vriendin|gevoelens|wonen|woning|verhuizen|verhuis|nederland|nederlands|toekomst|waarom|wanneer|mijn|onze|ons|zijn|haar|niet|geen|naar|tussen|blijven|komen|gaan|hebben|heeft|jij|wij|ze|zij|hij|het|een|van|met|bij|ook|nog|baan|geld|werk)\b/i;

/** Detect Dutch input so the English-only NLU classifier is not allowed to invent a subject. */
export function isLikelyDutchQuestion(question: string): boolean {
  const matches = question.match(new RegExp(DUTCH_MARKER.source, "gi")) ?? [];
  const strong = /\b(?:worden|wordt|word|zullen|gelukkig|geluk|samen|relatie|liefde|verliefd|trouwen|huwelijk|vriendin|gevoelens|wonen|woning|verhuizen|verhuis|nederland|nederlands|toekomst|waarom|wanneer|mijn|onze|ons|niet|geen|naar|tussen|blijven|komen|gaan|hebben|heeft|jij|wij|zij|hij|het|een|van|met|bij|ook|nog|baan|geld)\b/i;
  return strong.test(question) || matches.length >= 2;
}

/**
 * Lightweight Dutch-to-English question normalisation so deterministic routing and the
 * English language pack can still understand common Dutch questions. Only used for analysis;
 * the user's original wording is preserved for the reading.
 */
export function translateDutchQuestion(question: string): string {
  const phrases: [RegExp, string][] = [
    [/\bworden we\b/gi, "will we be"],
    [/\bword ik\b/gi, "will i be"],
    [/\bwordt hij\b/gi, "will he be"],
    [/\bwordt zij\b/gi, "will she be"],
    [/\bzullen we\b/gi, "will we"],
    [/\bgaan we\b/gi, "will we"],
    [/\bblijven we\b/gi, "will we stay"],
    [/\bis het goed\b/gi, "is it good"],
    [/\bin nederland\b/gi, "in the Netherlands"],
    [/\bop reis\b/gi, "travel"],
    [/\bverhuizen naar\b/gi, "move to"],
  ];
  const words: Record<string, string> = {
    worden: "become", wordt: "becomes", word: "become", zullen: "will", zou: "would", zouden: "would",
    gelukkig: "happy", geluk: "happiness", samen: "together", relatie: "relationship", relaties: "relationships",
    liefde: "love", verliefd: "in love", trouwen: "marry", huwelijk: "marriage", partner: "partner",
    vriend: "friend", vriendin: "girlfriend", vrienden: "friends", gevoelens: "feelings", wonen: "live",
    woning: "home", huis: "house", verhuizen: "move", verhuis: "move", nederland: "Netherlands",
    nederlands: "Dutch", toekomst: "future", waarom: "why", wanneer: "when", hoe: "how", wat: "what",
    wie: "who", waar: "where", mijn: "my", onze: "our", ons: "us", haar: "her", zijn: "be", niet: "not",
    geen: "no", naar: "to", voor: "for", over: "about", tussen: "between", bij: "with", met: "with",
    blijven: "stay", komen: "come", komt: "comes", gaan: "go", gaat: "go",
    hebben: "have", heeft: "has", heb: "have", kan: "can", kunnen: "can", wil: "want", willen: "want",
    moet: "must", moeten: "must", baan: "job", werk: "work", geld: "money", ook: "also", nog: "still",
    vandaag: "today", morgen: "tomorrow", gisteren: "yesterday", nu: "now", ooit: "someday",
    samenwonen: "live together", scheiden: "divorce", scheiding: "divorce",
  };
  let translated = question;
  for (const [pattern, replacement] of phrases) translated = translated.replace(pattern, replacement);
  translated = translated.replace(/[\p{L}]+/gu, (word) => {
    const lower = word.toLowerCase();
    const mapped = words[lower];
    if (!mapped) return word;
    if (word[0] && word[0] === word[0].toUpperCase()) return mapped[0]!.toUpperCase() + mapped.slice(1);
    return mapped;
  });
  return translated;
}

/**
 * One authoritative analysis for every downstream consumer.
 *
 * A follow-up question can inherit the subject of the original question when it only
 * refers back to it ("What stands in the way?"), and a manual focus overrides only the
 * dimension the reader changed. Nothing downstream re-routes the question on its own.
 */
export function resolveQuestionAnalysis(
  question: string,
  options: EffectiveQuestionOptions = {},
  nlu?: NluHint | null,
): QuestionAnalysis {
  let effective = routeQuestion(question);
  const baseline = routeQuestion(question);

  if (options.originalQuestion) {
    const original = routeQuestion(options.originalQuestion);
    if (!effective.subject && !effective.subjects.length && original.subject) {
      const subjects = original.subjects.length ? original.subjects : [original.subject];
      effective = {
        ...effective,
        subject: subjects[0] ?? original.subject,
        subjects: [...subjects],
        understood: true,
        ambiguous: false,
      };
    }
    // A follow-up keeps the original event or period as background unless it names its own.
    effective = {
      ...effective,
      temporalContext: effective.temporalContext ?? original.temporalContext,
      timeframe: effective.timeframe ?? original.timeframe,
    };
  }

  if (
    /\bmove on\b/i.test(question) &&
    !/\b(house|home|move house|moving house|property|relocat|rent|landlord|tenant|buyer|purchase)\b/i.test(question) &&
    effective.subject === "housing"
  ) {
    effective = { ...effective, subject: null, subjects: [], ambiguous: false };
  }
  if (
    /\bwork out\b/i.test(question) &&
    !/\b(job|career|workplace|boss|colleague|employment|profession|business)\b/i.test(question) &&
    effective.subject === "career"
  ) {
    effective = { ...effective, subject: null, subjects: [], ambiguous: true };
  }

  const ood = isClearlyOutOfDomain(question);
  const unsupportedLanguage = isLikelyDutchQuestion(question);
  if (ood && !effective.subject) {
    effective = {
      ...effective,
      subject: null,
      subjects: [],
      intent: null,
      intents: [],
      understood: false,
      ambiguous: false,
    };
  }

  if (!effective.subject && /\b(cards?|spread|reading)\b/i.test(question) && !nlu) {
    effective = { ...effective, intent: "general", intents: ["general"], understood: true };
  }

  if (nlu && !ood && !unsupportedLanguage) {
    const vagueReference =
      (/\b(it|them)\b/i.test(question) ||
        /\b(this|that)\b(?!\s+(?:week|month|year|time|morning|evening|day|situation|relationship|job|house|move|decision|question|period|coming|summer|winter|spring|autumn))\b/i.test(question)) &&
      !effective.subject;
    const nluSubject = isSubject(nlu.subject.intent) ? nlu.subject.intent : null;
    const nluSubjectScore = nlu.subject.score;
    const nluIntent = isIntent(nlu.intent.intent) ? nlu.intent.intent : null;
    const nluIntentScore = nlu.intent.score;

    const subjects = [...effective.subjects];
    let primary = effective.subject;
    if (
      /\b(cards?|spread|reading)\b/i.test(question) &&
      nluSubject === "general" &&
      nluSubjectScore >= 0.85 &&
      effective.subject === "communication"
    ) {
      effective = { ...effective, subject: null, subjects: [] };
    }
    const allowNluSubject =
      !(effective.stakes === "legal" && !effective.subject) &&
      !(effective.stakes === "medical" && effective.subject === null);
    if (
      allowNluSubject &&
      !primary &&
      nluSubject &&
      nluSubject !== "general" &&
      nluSubjectScore >= 0.45 &&
      !effective.ambiguous &&
      !vagueReference
    ) {
      primary = nluSubject;
      if (!subjects.includes(nluSubject)) subjects.unshift(nluSubject);
    }
    if (primary && !subjects.includes(primary)) subjects.unshift(primary);
    for (const scored of nlu.subject.classifications) {
      if (!isSubject(scored.intent) || scored.intent === "general" || scored.score < 0.3) continue;
      if (!subjects.includes(scored.intent) && !vagueReference) subjects.push(scored.intent);
    }
    if (
      effective.temporalContext &&
      !baseline.subjects.includes("travel") &&
      primary === "travel"
    ) {
      const withoutTravel = subjects.filter((subject) => subject !== "travel");
      primary = withoutTravel[0] ?? null;
    }
    // A relational phrase ("emotional closeness", "between X and me") should not acquire a
    // friendship subject from the classifier when the question never mentions a friend.
    if (
      primary === "love" &&
      !/\b(friend|friends|friendship|mate|mates|buddy|buddies|neighbour|neighbor)\b/i.test(question)
    ) {
      const index = subjects.indexOf("friendship");
      if (index !== -1) subjects.splice(index, 1);
    }
    const ordered =
      primary && subjects.includes(primary)
        ? [primary, ...subjects.filter((subject) => subject !== primary)]
        : subjects;

    const intents = [...effective.intents];
    if (nluIntent && nluIntent !== "general" && nluIntentScore >= 0.3 && !intents.includes(nluIntent)) {
      intents.push(nluIntent);
    }
    let intent = effective.intent;
    if ((!intent || intent === "general") && nluIntent && nluIntent !== "general" && nluIntentScore >= 0.3) {
      intent = nluIntent;
    }
    const startsAuxiliary = /^(is|are|does|do|did|will|would|can|could|has|have|had)\b/i.test(question.trim());
    if (startsAuxiliary && !/^should\b/i.test(question.trim()) && ["action", "future", "prediction", "current", "obstacles"].includes(intent ?? "")) {
      intent = "yes-no";
      if (!intents.includes("yes-no")) intents.unshift("yes-no");
    }
    if (
      intent === "decision" &&
      nluIntent === "action" &&
      !/\bor\b/i.test(question) &&
      /\b(send|message|text|write|call|ask|tell|lend|apply|book|sign|confront|apologise|apologize|answer|pursue|respond|reply|contact)\b/i.test(question)
    ) {
      intent = "action";
      if (!intents.includes("action")) intents.unshift("action");
    }
    if (!primary && /\b(cards?|spread|reading)\b/i.test(question)) {
      intent = "general";
    }
    const orderedIntents = intent ? [intent, ...intents.filter((item) => item !== intent)] : intents;

    effective = {
      ...effective,
      subject: primary,
      subjects: ordered,
      intent,
      intents: orderedIntents,
      ambiguous: effective.ambiguous && !primary,
      understood: Boolean(primary) || Boolean(intent && intent !== "general") || effective.understood,
    };
  }

  if (options.focus) {
    const hasSubject = Boolean(options.focus.subject);
    const hasIntent = Boolean(options.focus.intent);
    if (hasSubject || hasIntent) {
      const subject = options.focus.subject ?? effective.subject;
      const intent = options.focus.intent ?? effective.intent;
      const subjects = hasSubject ? [options.focus.subject as QuestionSubject] : effective.subjects;
      const intents = hasIntent ? [options.focus.intent as QuestionIntent] : effective.intents;
      effective = {
        ...effective,
        subject,
        subjects: [...subjects],
        intent,
        intents: [...intents],
        understood: true,
      };
    }
  }

  return effective;
}

interface Pattern {
  words?: string[];
  stems?: string[];
}

const SUBJECT_PATTERNS: Record<QuestionSubject, Pattern> = {
  love: {
    words: [
      "love", "loves", "loving", "romance", "romantic", "relationship", "relationships", "connection",
      "boyfriend", "girlfriend", "partner", "partners", "dating", "date", "soulmate", "crush", "heart", "passion",
      "fall in love", "in love", "break up", "breakup", "get back together", "reconciliation", "ex", "meet someone", "someone else", "seeing someone", "other woman", "other man", "another woman", "another man", "back to each other", "way back to each other", "back to me", "back to us",
      "reconcile", "together again", "the one", "single", "lonely", "feel about me", "feelings for me",
      "growing apart", "drifting apart", "drift apart", "intentions", "closeness",
      "emotional closeness", "closer", "emotional connection", "bond", "between us", "between you and me",
    ],
    stems: ["romanc", "reconcil"],
  },
  marriage: {
    words: [
      "marriage", "marry", "married", "marrying", "wedding", "husband", "wife", "spouse",
      "engagement", "engaged", "divorce", "vows", "commitment", "committed", "settle down",
      "proposal", "propose",
    ],
    stems: ["marri", "engag"],
  },
  attraction: {
    words: [
      "attraction", "attracted", "attractive", "intimacy", "intimate", "chemistry", "fancy",
      "likes me", "like me", "fancies me", "feelings for me", "has feelings for", "secretly",
      "wants me", "interested in me", "into me",
    ],
  },
  communication: {
    words: [
      "communication", "communicate", "talk", "talking", "talk to", "conversation", "conversation",
      "text", "texting", "call", "calling", "argument", "arguments", "arguing", "fight",
      "fighting", "honest", "honesty", "lying", "lies", "truth", "apology", "apologize", "apologise",
      "discuss", "contact", "hear from", "hear back", "hear nothing", "response", "say", "silence",
      "answering", "answer me", "message", "messages", "texts", "texted", "send", "sent", "sending",
      "reply", "replying", "replied", "gone quiet", "stopped replying", "no reply", "get in touch",
      "write back", "hear back", "hear nothing",
    ],
    stems: ["messag", "repli", "respond", "convers", "argu"],
  },
  family: {
    words: [
      "family", "relatives", "relative", "parents", "mother", "mom", "mum", "father", "dad", "daughter", "brother",
      "sister", "siblings", "children", "child", "kids", "baby", "pregnant", "pregnancy", "grandmother",
      "grandfather", "in-laws", "aunt", "uncle", "cousin", "household", "upbringing", "my kid",
    ],
    stems: ["grandchild", "son "],
  },
  friendship: {
    words: [
      "friend", "friends", "friendship", "best friend", "mate", "mates", "buddy", "buddies", "neighbour", "neighbor",
      "social circle", "falling out", "my group", "forgive", "forgiveness", "forgiving",
    ],
  },
  career: {
    words: [
      "job", "jobs", "work", "working", "career", "employment", "employer", "boss", "colleague",
      "coworker", "promotion", "raise", "fired", "redundancy", "interview", "interviewer", "applying",
      "profession", "workplace", "unemployed", "resign", "office", "contract",
      "shift", "manager", "salary", "position at work", "new job", "job offer", "job opening", "vacancy", "opening",
    ],
    stems: ["employ", "sollicit"],
  },
  business: {
    words: [
      "business", "company", "startup", "start-up", "venture", "clients", "customers", "trade", "investor", "partnership", "partner in business",
      "sales", "market", "launch", "entrepreneur", "self-employed", "side hustle", "turnover",
    ],
  },
  money: {
    words: [
      "money", "finances", "financial", "income", "salary", "wage", "wages", "debt", "debts", "bankruptcy", "bankrupt", "insolvency",
      "savings", "afford", "budget", "investment", "invest", "inheritance", "payment", "paid",
      "loan", "mortgage", "broke", "spend", "spending", "earnings", "funds", "cash", "financially",
    ],
    stems: ["financ"],
  },
  housing: {
    words: [
      "house", "home", "housing", "apartment", "flat", "move", "moving", "relocation", "relocate", "rent",
      "renting", "landlord", "tenant", "buyer", "purchaser", "seller", "estate agent", "mortgage",
      "property", "neighbourhood", "neighborhood", "emigrate", "settle", "buy a place", "new place",
      "renovation", "renovating", "renovate", "viewing", "sale",
    ],
    stems: ["relocat", "emigrat", "moving"],
  },
  education: {
    words: [
      "study", "studies", "studying", "school", "university", "college", "exam", "exams", "test",
      "course", "degree", "thesis", "learn", "learning", "teacher", "training", "qualification",
      "grades", "pass", "diploma", "class", "lecture", "education",
    ],
  },
  travel: {
    words: [
      "travel", "travelling", "traveling", "trip", "journey", "vacation", "holiday", "flight",
      "abroad", "destination", "visit", "tour", "overseas",
    ],
  },
  development: {
    stems: ["grow"],
    words: [
      "growth", "personal development", "myself", "self-esteem", "confidence", "purpose",
      "direction in life", "goals", "goal", "habits", "habit", "better myself", "inner",
      "mindfulness", "potential", "happiness", "happy", "growth", "change myself", "spiritual",
      "self-improvement", "my future self", "life purpose",
    ],
  },
  health: {
    words: [
      "health", "healthy", "ill", "illness", "sick", "sickness", "disease", "recovery", "recover",
      "healing", "heal", "energy", "stamina", "vitality", "tired", "exhausted", "sleep", "insomnia", "stress", "anxious",
      "anxiety", "depression", "wellbeing", "well-being", "body", "diet", "surgery", "treatment",
      "diagnosis", "pain", "symptoms",
    ],
    stems: ["therap"],
  },
  decisions: {
    words: [
      "decision", "decide", "deciding", "choice", "choose", "choosing",
      "whether", "option", "options", "dilemma", "change", "quit", "leave", "stay", "give up",
      "ending", "end", "start", "new beginning", "take the plunge",
    ],
  },
  general: { words: [] },
};


const ASSUMPTION_FLAGS: { flag: string; phrases: string[] }[] = [
  { flag: "deception-suspected", phrases: ["cheating", "cheat", "affair", "lying", "lies", "unfaithful", "hiding something", "deceiving", "deceive", "doubt him", "doubt her", "doubt them", "trust him", "trust her", "trust them", "trust my"] },
  { flag: "loss-feared", phrases: ["losing", "lose", "lost", "ending", "falling apart", "fall apart", "ruin", "ruined", "ruining", "wreck"] },
  { flag: "reconciliation-hoped", phrases: ["get back together", "back together", "come back", "comes back", "coming back", "return", "returns", "reconcile", "rekindle"] },
  { flag: "success-assumed", phrases: ["will definitely", "is definitely", "certainly will", "sure to"] },
];

const LEGAL_WORDS = [
  "sue", "suing", "lawsuit", "court", "custody", "lawyer", "attorney", "solicitor", "legal case",
  "charges", "charged", "police case", "settlement", "contract dispute", "divorce lawyer", "case against",
];

const CRITICAL_FINANCIAL_WORDS = [
  "bankruptcy", "bankrupt", "insolvency", "foreclosure", "repossession", "eviction notice",
  "debt collectors", "bailiff", "garnish", "lawsuit money",
];

/** Subject words that can appear inside phrasal verbs ("work out", "moving in") and do not name a life area on their own. */
const WEAK_SUBJECT_WORDS = ["work", "move", "moving", "change", "end", "ending", "start", "chance", "choice", "stay", "leave", "quit", "fit", "test"];

const CONDITIONAL_WORDS = ["if", "whether", "suppose", "in case", "provided that", "assuming", "what happens if"];

const NEGATION_WORDS = [" not ", "n't", "never", "no longer", "doesn't", "don't", "won't", "isn't", "aren't", "didn't", "can't", "couldn't", "wouldn't", "hasn't", "haven't", "without", "stop"];

const AMBIGUOUS_REFERENCES = [" it ", " it?", " it,", " them ", " this ", " that ", " him ", " her ", " they "];

const YES_NO_STARTERS = [
  "will", "is", "are", "does", "do", "did", "can", "could", "would", "should", "am", "was",
  "has", "have", "had", "shall", "might", "may", "is it", "are they",
];

const INTENT_PATTERNS: Record<QuestionIntent, Pattern> = {
  decision: {
    words: ["should i", "should we", "which", "choose", "choosing", "better to", "worth it", "or", "either", "instead of", "dilemma", "decide", "decision", "weigh up"],
  },
  obstacles: {
    words: ["obstacle", "obstacles", "block", "blocked", "blocking", "stuck", "barrier", "hindrance", "stopping me", "preventing", "holding me back", "getting in the way", "stands in the way", "stand in the way", "in the way", "in my way", "why can't i", "why is it not", "holding back", "setback", "difficulties", "struggling", "struggle", "roadblock"],
    stems: ["obstruct"],
  },

  opportunities: {
    words: ["opportunity", "opportunities", "chance", "chances", "opening", "possibility", "possibilities", "luck", "lucky", "window of"],
  },
  timing: {
    words: ["when", "how long", "how soon", "by when", "which date", "what date", "timing", "how much longer", "how fast"],
  },
  advice: {
    words: ["what should i do", "advice", "what to do", "how do i", "how can i", "what would you", "help me", "guidance", "recommend", "best way", "any way"],
  },
  action: {
    words: ["if i", "what happens if", "is it a good idea", "good idea to", "worth doing", "apply", "ask them", "ask him", "ask her", "confront", "move to", "send", "propose", "take the job", "take it", "go ahead", "making a move", "make a move", "reach out"],
  },
  "yes-no": {
    words: ["or not", "yes or no"],
  },
  emotional: {
    words: ["feel", "feels", "feeling", "feelings", "loves me", "loves", "care", "cares", "caring", "happier", "emotion", "emotions", "miss me", "miss", "missing", "heart", "lonely", "connected", "bond"],
  },
  intentions: {
    words: ["intentions", "intends", "intend", "plans", "planning", "wants", "want", "willing", "going to", "about to", "thinks of me", "thinking of me", "planning to"],
  },
  prediction: {
    words: ["what will happen", "going to happen", "will happen", "outcome", "how will", "turn out", "unfold", "develop", "evolve", "what's next", "whats next", "expect", "expectation", "foresee", "future hold", "future holds", "holds for"],
  },
  future: {
    words: ["next", "soon", "coming weeks", "coming months", "this year", "coming year", "in the future", "future", "later", "eventually", "tomorrow", "next week", "next month", "next year", "going forward", "long term", "long-term", "one day", "someday", "down the line", "where is this going", "where is it going", "where are we going", "where is she going", "where is he going", "is this going", "relationship going", "friendship going", "career going", "situation going"],
  },
  current: {
    words: ["now", "currently", "at the moment", "right now", "present", "today", "how is", "how are", "these days", "lately", "at present", "situation", "state of", "where do we stand", "where i stand"],
  },
  explanation: {
    words: ["why", "how come", "what does it mean", "meaning", "reason", "explain", "explanation", "what caused", "what's behind", "whats behind", "because of what", "what is going on", "whats going on", "purpose", "life purpose"],
  },
  general: { words: [] },
};

const INTENT_PRIORITY: QuestionIntent[] = [
  "obstacles",
  "decision",
  "opportunities",
  "timing",
  "advice",
  "action",
  "yes-no",
  "emotional",
  "intentions",
  "prediction",
  "future",
  "explanation",
  "current",
  "general",
];

function normalize(text: string): string {
  return ` ${text.toLowerCase().replace(/[^\p{L}\p{N}'-]/gu, " ").replace(/\s+/g, " ").trim()} `;
}

function escape(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function indexOfWord(text: string, word: string): number {
  const needle = ` ${word.toLowerCase()} `;
  const at = text.indexOf(needle);
  if (at !== -1) return at + 1;
  const padded = text.toLowerCase();
  const exact = new RegExp(`(^| )${escape(word.toLowerCase())}( |$|\\?|!|,|\\.)`).exec(padded);
  return exact ? exact.index + 1 : -1;
}

function indexOfStem(text: string, stem: string): number {
  const match = new RegExp(`(^| )${escape(stem.toLowerCase())}[\\p{L}]*`, "u").exec(text);
  return match ? match.index + 1 : -1;
}

function firstMatch(text: string, pattern: Pattern): number {
  let best = -1;
  for (const word of pattern.words ?? []) {
    const at = indexOfWord(text, word);
    if (at !== -1 && (best === -1 || at < best)) best = at;
  }
  for (const stem of pattern.stems ?? []) {
    const at = indexOfStem(text, stem);
    if (at !== -1 && (best === -1 || at < best)) best = at;
  }
  return best;
}

function startsWithStarter(text: string): boolean {
  const first = text.trim().toLowerCase().split(/\s+/)[0] ?? "";
  return YES_NO_STARTERS.includes(first);
}

export function routeQuestion(question: string): QuestionAnalysis {
  const routedQuestion = isLikelyDutchQuestion(question) ? translateDutchQuestion(question) : question;
  const text = normalize(normalizeDomainSpelling(routedQuestion));
  const temporal = extractTemporalContext(routedQuestion);
  const temporalContext = temporal?.phrase ?? null;
  const timeframe = extractTimeframe(routedQuestion);
  const questionOutsideTemporal = temporal
    ? `${routedQuestion.slice(0, temporal.index)} ${routedQuestion.slice(temporal.index + temporal.full.length)}`
    : routedQuestion;
  const textOutsideTemporal = normalize(normalizeDomainSpelling(questionOutsideTemporal));

  const found: { subject: QuestionSubject; at: number }[] = [];
  for (const subject of QUESTION_SUBJECTS) {
    if (subject === "general") continue;
    const at = firstMatch(text, SUBJECT_PATTERNS[subject]);
    if (at !== -1) {
      // "after her visit to Denmark": the visit is temporal context, not a travel reading.
      if (
        subject === "travel" &&
        temporalContext &&
        /\b(visit|trip|journey|travel|holiday|vacation)\b/i.test(temporalContext) &&
        firstMatch(textOutsideTemporal, SUBJECT_PATTERNS.travel) === -1
      ) {
        continue;
      }
      found.push({ subject, at });
    }
  }
  found.sort((a, b) => a.at - b.at || QUESTION_SUBJECTS.indexOf(a.subject) - QUESTION_SUBJECTS.indexOf(b.subject));

  const KEEPING_WORDS = new Set(["at", "in", "on", "for", "with", "about", "to", "from", "or", "and"]);
  const strongFound: { subject: QuestionSubject; at: number }[] = [];
  for (const entry of found) {
    const pattern = SUBJECT_PATTERNS[entry.subject];
    const weakWords = (pattern.words ?? []).filter((w) => WEAK_SUBJECT_WORDS.includes(w));
    const strongWords = (pattern.words ?? []).filter((w) => !WEAK_SUBJECT_WORDS.includes(w));
    const strongStems = [...(pattern.stems ?? [])];
    let bestStrong = -1;
    for (const word of strongWords) {
      const at = indexOfWord(text, word);
      if (at !== -1 && (bestStrong === -1 || at < bestStrong)) bestStrong = at;
    }
    for (const stem of strongStems) {
      const at = indexOfStem(text, stem);
      if (at !== -1 && (bestStrong === -1 || at < bestStrong)) bestStrong = at;
    }
    if (bestStrong !== -1) {
      strongFound.push({ subject: entry.subject, at: bestStrong });
      continue;
    }
    const kept = weakWords
      .map((w) => indexOfWord(text, w))
      .filter((at) => at !== -1)
      .some((at) => {
        const before = text.slice(0, at).trim().split(/\s+/);
        const previous = before[before.length - 1] ?? "";
        return KEEPING_WORDS.has(previous);
      });
    if (kept) strongFound.push({ subject: entry.subject, at: weakWords.map((w) => indexOfWord(text, w)).filter((at) => at !== -1)[0] });
  }
  // Specificity first, position second: an explicit "partnership" (business) outranks a
  // generic "partner" (relation) even when the generic word appears first.
  const SPECIFICITY: Partial<Record<QuestionSubject, string[]>> = {
    business: ["partnership", "investor", "business relationship", "business", "company", "venture", "clients"],
    love: ["romance", "marriage", "relationship", "emotional closeness", "closeness", "emotional connection"],
  };
  const specificityOf = (subject: QuestionSubject): number =>
    Math.max(...(SPECIFICITY[subject] ?? []).map((word) => (firstMatch(text, { words: [word] }) !== -1 ? word.length : 0)), 0);
  strongFound.sort((a, b) => specificityOf(b.subject) - specificityOf(a.subject) || a.at - b.at);
  const subjectList = strongFound.map((f) => f.subject);
  const relationSubjects: QuestionSubject[] = ["love", "marriage", "attraction", "friendship"];
  const primary = subjectList[0] ?? null;
  const subjects =
    primary && relationSubjects.includes(primary)
      ? [primary, ...subjectList.filter((s) => s !== primary && !relationSubjects.includes(s))]
      : subjectList;

  const intents: QuestionIntent[] = [];
  for (const intent of INTENT_PRIORITY) {
    if (intent === "general") continue;
    if (firstMatch(text, INTENT_PATTERNS[intent]) !== -1) {
      intents.push(intent);
    }
  }
  if (intents.includes("advice") && intents.includes("decision") && text.includes(" what should i do ")) {
    const at = intents.indexOf("decision");
    intents.splice(at, 1);
  }
  // A question that names a concrete intent keeps that intent: the opening auxiliary only
  // signals a yes/no shape, it does not override what the question actually asks.
  const SPECIFIC_INTENTS = INTENT_PRIORITY.filter((intent) => !["yes-no", "general"].includes(intent));
  const hasSpecific = intents.some((intent) => SPECIFIC_INTENTS.includes(intent));
  if (startsWithStarter(routedQuestion) && !intents.includes("yes-no")) {
    intents.push("yes-no");
  }
  if (hasSpecific) {
    const firstSpecific = intents.findIndex((intent) => SPECIFIC_INTENTS.includes(intent));
    const yesNoAt = intents.indexOf("yes-no");
    if (yesNoAt !== -1 && firstSpecific !== -1 && yesNoAt < firstSpecific) {
      intents.splice(yesNoAt, 1);
    }
  }
  const priorityOrder = new Map(INTENT_PRIORITY.map((intent, index) => [intent, index]));
  intents.sort((a, b) => (priorityOrder.get(a) ?? 99) - (priorityOrder.get(b) ?? 99));
  if (!intents.length) intents.push("general");

  const negation = NEGATION_WORDS.some((w) => text.includes(w));
  const conditional = CONDITIONAL_WORDS.some((w) => indexOfWord(text, w) !== -1 || text.includes(` ${w} `));

  let assumption: string | null = null;
  for (const candidate of ASSUMPTION_FLAGS) {
    if (candidate.phrases.some((phrase) => text.includes(` ${phrase} `) || text.includes(`${phrase} `) || text.includes(` ${phrase}`))) {
      assumption = candidate.flag;
      break;
    }
  }

  const ambiguous =
    AMBIGUOUS_REFERENCES.some((ref) => text.includes(ref)) && !strongFound.length;

  const selfWords = ["i", "my", "me", "mine", "we", "our", "us", "myself", "reading", "cards", "horoscope"];
  const personal = selfWords.some((w) => indexOfWord(text, w) !== -1);

  if (!subjects.length) {
    const pronoun = ["he", "she", "him", "her", "his", "hers", "they", "them", "their"].some((w) => indexOfWord(text, w) !== -1);
    if (pronoun) {
      const referral: Partial<Record<QuestionIntent, QuestionSubject>> = {
        emotional: "love",
        intentions: "love",
        "yes-no": "love",
      };
      for (const intent of intents) {
        const subject = referral[intent];
        if (subject) {
          subjects.push(subject);
          break;
        }
      }
    }
  }
  const concreteIntent = intents.some((i) => ["decision", "obstacles", "opportunities", "timing", "advice", "action", "intentions", "prediction", "yes-no", "emotional", "future"].includes(i));
  const understood = subjects.length > 0 || concreteIntent || personal;

  let stakes: "medical" | "legal" | "financial" | null = null;
  if (subjects.includes("health")) stakes = "medical";
  else if (LEGAL_WORDS.some((w) => text.includes(` ${w} `) || text.includes(` ${w}`))) stakes = "legal";
  else if (CRITICAL_FINANCIAL_WORDS.some((w) => text.includes(` ${w} `) || text.includes(` ${w}`))) stakes = "financial";

  return {
    question,
    subjects,
    subject: subjects[0] ?? null,
    intent: understood ? intents[0] : null,
    intents,
    negation,
    conditional,
    assumption,
    ambiguous,
    understood,
    stakes,
    temporalContext,
    timeframe,
  };
}

/** Cards whose traditional themes connect a question subject to the spread. */
export const SUBJECT_CARD_RELEVANCE: Record<QuestionSubject, number[]> = {
  love: [24, 28, 29, 12],
  marriage: [25, 24, 28, 29],
  attraction: [24, 9, 32, 28, 29],
  communication: [27, 12, 11, 26],
  family: [4, 13, 15, 30],
  friendship: [18, 20, 12],
  career: [35, 14, 15, 16, 19],
  business: [34, 3, 15, 14, 22],
  money: [34, 2, 23, 15, 14],
  housing: [4, 17, 22],
  education: [26, 16, 13, 5],
  travel: [3, 22, 1, 27],
  development: [5, 16, 13, 31, 32],
  health: [5, 8, 23, 6, 36, 31],
  decisions: [22, 2, 33, 8, 10, 17],
  general: [],
};

export const SIGNIFICATOR_CARDS = { anima: 29, animus: 28 };
