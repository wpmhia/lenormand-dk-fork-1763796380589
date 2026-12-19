/**
 * Held-out English validation cases for the Lenormand question reader.
 *
 * These questions are deliberately absent from the training corpus. They check
 * realistic phrasing, unseen personal names, paraphrases, spelling variants,
 * multiple subjects, ambiguity, negation, conditionals and out-of-domain input.
 */
export interface ValidationCase {
  question: string;
  subject: string | null;
  intent: string | null;
  multiSubject?: boolean;
  kind: "standard" | "unseen-name" | "paraphrase" | "spelling" | "ambiguous" | "conditional" | "negation" | "out-of-domain";
}

export const VALIDATION_CASES: ValidationCase[] = [
  // Natural questions in the style of real sitters.
  { question: "Will my relationship get better?", subject: "love", intent: "yes-no", kind: "standard" },
  { question: "Is she going to return?", subject: "love", intent: "yes-no", kind: "standard" },
  { question: "Should I message him first?", subject: "communication", intent: "action", kind: "standard" },
  { question: "What if I make no changes?", subject: "decisions", intent: "action", kind: "conditional" },
  { question: "Why has he gone completely silent?", subject: "communication", intent: "explanation", kind: "standard" },
  { question: "What message is in the cards for me?", subject: null, intent: "general", kind: "ambiguous" },
  { question: "Are we going to sell the house this year?", subject: "housing", intent: "yes-no", kind: "standard" },
  { question: "Is moving to a different town wise?", subject: "housing", intent: "yes-no", kind: "paraphrase" },
  { question: "Will a purchaser show up soon?", subject: "housing", intent: "yes-no", kind: "paraphrase" },
  { question: "How will things continue from here?", subject: null, intent: "future", kind: "ambiguous" },
  { question: "What is coming up next week?", subject: null, intent: "future", kind: "standard" },
  { question: "Why do I never hear back from her?", subject: "communication", intent: "explanation", kind: "negation" },

  // Unseen personal names.
  { question: "Does Mia have feelings for me?", subject: "love", intent: "emotional", kind: "unseen-name" },
  { question: "What is Priya's impression of me?", subject: "love", intent: "emotional", kind: "unseen-name" },
  { question: "Should I message Tomas?", subject: "communication", intent: "action", kind: "unseen-name" },
  { question: "Will Elif accept my apology?", subject: "friendship", intent: "yes-no", kind: "unseen-name" },
  { question: "What is Nova hoping to get from me?", subject: "love", intent: "intentions", kind: "unseen-name" },
  { question: "Why has Noor stopped writing back?", subject: "communication", intent: "explanation", kind: "unseen-name" },
  { question: "Should I lend Jonah the money?", subject: "money", intent: "action", kind: "unseen-name" },
  { question: "Is Sofia committed to us?", subject: "love", intent: "yes-no", kind: "unseen-name" },

  // Unseen paraphrases and conversational phrasing.
  { question: "Can this bond be repaired?", subject: "love", intent: "yes-no", kind: "paraphrase" },
  { question: "Are we growing apart?", subject: "love", intent: "yes-no", kind: "paraphrase" },
  { question: "Should I pursue the vacancy?", subject: "career", intent: "action", kind: "paraphrase" },
  { question: "Is my savings going to bounce back?", subject: "money", intent: "yes-no", kind: "paraphrase" },
  { question: "Will the property transaction close?", subject: "housing", intent: "yes-no", kind: "paraphrase" },
  { question: "How is life in the new flat?", subject: "housing", intent: "current", kind: "paraphrase" },
  { question: "What's delaying the sale?", subject: "housing", intent: "obstacles", kind: "paraphrase" },
  { question: "Is my friend being honest with me?", subject: "friendship", intent: "yes-no", kind: "paraphrase" },
  { question: "Should I answer my boss today?", subject: "career", intent: "action", kind: "paraphrase" },
  { question: "Are business prospects improving?", subject: "business", intent: "current", kind: "paraphrase" },
  { question: "Does the future look good for my course?", subject: "education", intent: "future", kind: "paraphrase" },
  { question: "What's the best way to handle my relatives?", subject: "family", intent: "advice", kind: "paraphrase" },
  { question: "Is now a good time for the holiday?", subject: "travel", intent: "yes-no", kind: "paraphrase" },
  { question: "How soon will I get an answer?", subject: "communication", intent: "timing", kind: "paraphrase" },
  { question: "Why do I keep procrastinating?", subject: "development", intent: "explanation", kind: "paraphrase" },
  { question: "Will my stamina return?", subject: "health", intent: "yes-no", kind: "paraphrase" },
  { question: "Should I hold on or move on?", subject: "decisions", intent: "decision", kind: "paraphrase" },

  // Spelling variations.
  { question: "Will my reltionship get better?", subject: "love", intent: "yes-no", kind: "spelling" },
  { question: "How does Casey fell about me?", subject: "love", intent: "emotional", kind: "spelling" },
  { question: "Should I send him a mesage?", subject: "communication", intent: "action", kind: "spelling" },
  { question: "Will I get the jb?", subject: "career", intent: "yes-no", kind: "spelling" },
  { question: "Is the busness struggling?", subject: "business", intent: "yes-no", kind: "spelling" },
  { question: "Will my housng application pass?", subject: "housing", intent: "yes-no", kind: "spelling" },

  // Multiple subjects.
  { question: "Should I accept the job or put my family first?", subject: "career", intent: "decision", kind: "standard", multiSubject: true },
  { question: "Will relocating help my career and my marriage?", subject: "housing", intent: "yes-no", kind: "standard", multiSubject: true },
  { question: "Should I pick work or love?", subject: "career", intent: "decision", kind: "standard", multiSubject: true },
  { question: "How will selling the house affect my family?", subject: "housing", intent: "future", kind: "standard", multiSubject: true },
  { question: "Can I sort out my money without harming my relationship?", subject: "money", intent: "yes-no", kind: "standard", multiSubject: true },

  // Ambiguous references.
  { question: "Will it turn out well?", subject: null, intent: "yes-no", kind: "ambiguous" },
  { question: "What should I do about it?", subject: null, intent: "advice", kind: "ambiguous" },
  { question: "Is there hope for this?", subject: null, intent: "opportunities", kind: "ambiguous" },
  { question: "Why is this happening to me now?", subject: null, intent: "explanation", kind: "ambiguous" },

  // Negation.
  { question: "Will he not get in touch again?", subject: "communication", intent: "yes-no", kind: "negation" },
  { question: "Is my marriage not going to last?", subject: "marriage", intent: "yes-no", kind: "negation" },
  { question: "Why is she not replying to my texts?", subject: "communication", intent: "explanation", kind: "negation" },
  { question: "Can I not clear my debts?", subject: "money", intent: "yes-no", kind: "negation" },

  // Conditional questions.
  { question: "Should I accept the job if they offer it?", subject: "career", intent: "decision", kind: "conditional" },
  { question: "What happens if I resign with no backup?", subject: "career", intent: "action", kind: "conditional" },
  { question: "If I relocate, will my relationship last?", subject: "housing", intent: "yes-no", kind: "conditional" },
  { question: "Would the business grow if I borrowed money?", subject: "business", intent: "yes-no", kind: "conditional" },
  { question: "What if I wait a month before deciding?", subject: "decisions", intent: "action", kind: "conditional" },

  // Yes/no questions with temporal context.
  { question: "Will the property sell this year?", subject: "housing", intent: "yes-no", kind: "standard" },
  { question: "Will I get promoted next month?", subject: "career", intent: "yes-no", kind: "standard" },
  { question: "Will I receive money soon?", subject: "money", intent: "yes-no", kind: "standard" },
  { question: "Will we reconcile before summer?", subject: "love", intent: "yes-no", kind: "standard" },
  { question: "Will the deal close this week?", subject: "business", intent: "yes-no", kind: "standard" },

  // Genuine out-of-domain requests.
  { question: "What is the capital of Norway?", subject: null, intent: null, kind: "out-of-domain" },
  { question: "How do I repair a bicycle?", subject: null, intent: null, kind: "out-of-domain" },
  { question: "Who won the election?", subject: null, intent: null, kind: "out-of-domain" },
  { question: "What is the price of gold?", subject: null, intent: null, kind: "out-of-domain" },
  { question: "How do I bake sourdough bread?", subject: null, intent: null, kind: "out-of-domain" },
  { question: "What time is the train to Paris?", subject: null, intent: null, kind: "out-of-domain" },
];
