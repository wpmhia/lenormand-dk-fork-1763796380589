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
  love: "love and relationships",
  marriage: "marriage and commitment",
  attraction: "attraction and intimacy",
  communication: "communication",
  family: "family and children",
  friendship: "friendship",
  career: "career and employment",
  business: "business",
  money: "money and finances",
  housing: "housing and relocation",
  education: "education",
  travel: "travel",
  development: "personal development",
  health: "health and well-being",
  decisions: "decisions and changes",
  general: "general questions",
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
  "yes-no": "a yes or no question",
  prediction: "what is coming",
  current: "the current situation",
  emotional: "feelings in the situation",
  intentions: "someone's intentions",
  future: "future development",
  obstacles: "what stands in the way",
  opportunities: "what openings exist",
  explanation: "why things are as they are",
  timing: "when something happens",
  advice: "what to do",
  action: "a proposed course of action",
  decision: "a choice between alternatives",
  "behavioral-guidance": "how to behave or respond",
  "communication-guidance": "how to communicate",
  "relationship-dynamics": "the dynamics between people",
  "event-interpretation": "the meaning of an event",
  conditions: "the conditions for change",
  retrospective: "what can be said about something already past",
  comparative: "a comparison between options",
  general: "a general reading",
};

export const SEMANTIC_EFFECTS = [
  "reinforcement",
  "modification",
  "obstruction",
  "delay",
  "resolution",
  "continuation",
  "stabilisation",
  "transformation",
  "opportunity",
  "uncertainty",
  "contradiction",
  "escalation",
  "diminishment",
  "closure",
  "reopening",
] as const;

export type SemanticEffect = (typeof SEMANTIC_EFFECTS)[number];

export const reviewStatusSchema = z.enum([
  "source-compared",
  "source-reviewed",
  "tradition-dependent",
  "original-contextual",
  "unreviewed",
]);
export type ReviewStatus = z.infer<typeof reviewStatusSchema>;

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

export const semanticConceptSchema = z.string().min(2);
export type SemanticConcept = z.infer<typeof semanticConceptSchema>;

export const entrySchema = z.object({
  id: z.string().min(1),
  cardIds: z.array(z.number().int().min(1).max(36)),
  relationType: relationTypeSchema,
  subjects: z.array(z.enum(QUESTION_SUBJECTS)).default([]),
  concepts: z.array(semanticConceptSchema).default([]),
  effects: z.array(z.enum(SEMANTIC_EFFECTS)).default([]),
  applicableIntents: z.array(z.enum(QUESTION_INTENTS)).default([]),
  conditions: z.record(z.string(), z.unknown()).optional(),
  exclusions: z.record(z.string(), z.unknown()).optional(),
  sourceIds: z.array(z.string()).default([]),
  reviewStatus: reviewStatusSchema,
  textKeys: z.array(z.string()).default([]),
});
export type InterpretationEntry = z.infer<typeof entrySchema>;

export interface CardProfile {
  id: number;
  name: string;
  concepts: string[];
  effects: SemanticEffect[];
  polarity: "supportive" | "neutral" | "challenging" | "mixed";
  /** Subject the card speaks to most directly, used for question relevance. */
  subjects: QuestionSubject[];
  tempo: "fast" | "moderate" | "slow";
  person: boolean;
  sourceIds: string[];
}

export interface PairOverride {
  cards: [number, number];
  concepts: string[];
  effects: SemanticEffect[];
  subjects: QuestionSubject[];
  /** The relation class this pair carries when it is not derivable from the cards. */
  relation?: string;
  sourceIds: string[];
  reviewStatus: ReviewStatus;
}

export const pairTextSchema = z.string().min(40);
export const pairBankSchema = z.record(z.string().min(3), pairTextSchema);

export const symbolicDirectionSchema = z.enum(["favourable", "mixed", "unfavourable", "unclear"]);
export type SymbolicDirection = z.infer<typeof symbolicDirectionSchema>;

export const synthesisKindSchema = z.enum([
  "resolution",
  "obstruction",
  "closure",
  "opportunity",
  "mitigation",
  "support",
  "mixed",
  "develops",
  "single",
]);
export type SynthesisKind = z.infer<typeof synthesisKindSchema>;

export const evidenceRefSchema = z.object({
  cards: z.array(z.number().int().min(1).max(36)),
  positions: z.array(z.number().int().min(1).max(36)),
  relationType: relationTypeSchema,
  description: z.string(),
});
export type EvidenceRef = z.infer<typeof evidenceRefSchema>;

export const synthesisCardSchema = z.object({
  cardId: z.number().int().min(1).max(36),
  name: z.string(),
  noun: z.string(),
  position: z.number().int().min(1).max(36),
  relation: z.string().nullable(),
});
export type SynthesisCard = z.infer<typeof synthesisCardSchema>;

export const planSynthesisSchema = z.object({
  direction: symbolicDirectionSchema,
  focus: z.string(),
  summary: z.string(),
  obstruction: synthesisCardSchema.nullable(),
  resolution: synthesisCardSchema.nullable(),
  opportunity: synthesisCardSchema.nullable(),
  supportive: z.array(synthesisCardSchema),
  evidence: z.array(evidenceRefSchema),
});
export type PlanSynthesis = z.infer<typeof planSynthesisSchema>;

export const planGuidanceSchema = z.object({
  approach: z.string(),
  caution: z.string().nullable(),
});
export type PlanGuidance = z.infer<typeof planGuidanceSchema>;


export const plannedCombinationSchema = z.object({
  key: z.string(),
  cardIds: z.array(z.number().int().min(1).max(36)),
  positions: z.array(z.number().int().min(1).max(36)),
  relationType: relationTypeSchema,
  relation: z.string(),
  priority: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  group: z.string().nullable(),
  domain: z.string(),
  evidence: evidenceRefSchema,
});
export type PlannedCombination = z.infer<typeof plannedCombinationSchema>;

export const planAnalysisSchema = z.object({
  subject: z.enum(QUESTION_SUBJECTS).nullable(),
  intent: z.enum(QUESTION_INTENTS).nullable(),
  originalQuestion: z.string().optional(),
  normalizedQuestion: z.string().nullable().optional(),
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
  direction: symbolicDirectionSchema,
  combinations: z.array(plannedCombinationSchema),
  supporting: z.array(plannedCombinationSchema),
  contradicting: z.array(plannedCombinationSchema),
  secondary: z.array(plannedCombinationSchema),
  unresolved: z.array(z.string()),
  coverage: z.object({ selected: z.number().int().min(0), missingKeys: z.array(z.string()) }),
  synthesis: planSynthesisSchema.optional(),
  guidance: planGuidanceSchema.optional(),
  gridLines: z.array(z.array(z.number().int())).optional(),
});
export type InterpretationPlan = z.infer<typeof interpretationPlanSchema>;

export interface Section {
  id: string;
  title: string;
  paragraphs: string[];
  keys: string[];
}
