import { z } from "zod";

export const QUESTION_SUBJECTS = [
  "love",
  "marriage",
  "attraction",
  "communication",
  "family",
  "friendship",
  "career",
  "business",
  "money",
  "housing",
  "education",
  "travel",
  "development",
  "health",
  "decisions",
  "general",
] as const;
export type QuestionSubject = (typeof QUESTION_SUBJECTS)[number];

export const SUBJECT_LABELS: Record<QuestionSubject, string> = {
  love: "Love and relationships",
  marriage: "Marriage and commitment",
  attraction: "Attraction",
  communication: "Communication",
  family: "Family and home",
  friendship: "Friendship",
  career: "Career and work",
  business: "Business",
  money: "Money and resources",
  housing: "Housing",
  education: "Education",
  travel: "Travel",
  development: "Development",
  health: "Health",
  decisions: "Decisions",
  general: "General",
};

export const QUESTION_INTENTS = [
  "yes-no",
  "prediction",
  "current",
  "emotional",
  "intentions",
  "future",
  "obstacles",
  "opportunities",
  "explanation",
  "timing",
  "advice",
  "action",
  "decision",
  "behavioral-guidance",
  "communication-guidance",
  "relationship-dynamics",
  "event-interpretation",
  "conditions",
  "retrospective",
  "comparative",
  "general",
] as const;
export type QuestionIntent = (typeof QUESTION_INTENTS)[number];

export const INTENT_LABELS: Record<QuestionIntent, string> = {
  "yes-no": "Yes/no question",
  prediction: "Prediction",
  current: "Current situation",
  emotional: "Emotional reading",
  intentions: "Intentions",
  future: "Future",
  obstacles: "Obstacles",
  opportunities: "Opportunities",
  explanation: "Explanation",
  timing: "Timing",
  advice: "Advice",
  action: "Action",
  decision: "Decision",
  "behavioral-guidance": "Behavioural guidance",
  "communication-guidance": "Communication guidance",
  "relationship-dynamics": "Relationship dynamics",
  "event-interpretation": "Event interpretation",
  conditions: "Conditions",
  retrospective: "Retrospective",
  comparative: "Comparative",
  general: "General",
};

export const relationTypeSchema = z.enum([
  "single-card",
  "adjacent-pair",
  "directed-pair",
  "sequence",
  "row",
  "column",
  "diagonal",
  "centre",
  "house-relation",
  "significator-relation",
]);
export type RelationType = z.infer<typeof relationTypeSchema>;

export const pairTextSchema = z.string().min(40);
export const pairBankSchema = z.record(z.string().min(3), pairTextSchema);

export interface CardProfile {
  id: number;
  name: string;
  sourceIds: string[];
}

export const planSynthesisSchema = z.object({
  focus: z.string(),
  /** The completed native answer, built from documented meanings and spread structure. */
  summary: z.string(),
});
export type PlanSynthesis = z.infer<typeof planSynthesisSchema>;

export const plannedCombinationSchema = z.object({
  key: z.string(),
  cardIds: z.array(z.number().int().min(1).max(36)),
  positions: z.array(z.number().int().min(1).max(36)),
  relationType: relationTypeSchema,
  /** Authoritative documented card, pair or house meaning, preserved verbatim. */
  meaning: z.string().default(""),
  /** Source status of the meaning: source-compared, original-contextual, etc. */
  provenance: z.string().default(""),
});
export type PlannedCombination = z.infer<typeof plannedCombinationSchema>;

export const planAnalysisSchema = z.object({
  subject: z.enum(QUESTION_SUBJECTS).nullable(),
  intent: z.enum(QUESTION_INTENTS).nullable(),
  originalQuestion: z.string().optional(),
  normalizedQuestion: z.string().nullable().optional(),
  outcome: z.string().nullable().optional(),
  options: z.array(z.string()).optional(),
  focus: z.object({
    subject: z.enum(QUESTION_SUBJECTS).nullable().optional(),
    intent: z.enum(QUESTION_INTENTS).nullable().optional(),
  }).nullable().optional(),
  understandingSource: z.string().optional(),
  understood: z.boolean(),
});
export type PlanQuestionAnalysis = z.infer<typeof planAnalysisSchema>;

export const interpretationPlanSchema = z.object({
  question: z.string(),
  spreadId: z.string(),
  analysis: planAnalysisSchema,
  combinations: z.array(plannedCombinationSchema),
  synthesis: planSynthesisSchema.optional(),
});
export type InterpretationPlan = z.infer<typeof interpretationPlanSchema>;

export interface Section {
  id: string;
  title: string;
  paragraphs: string[];
  keys: string[];
}
