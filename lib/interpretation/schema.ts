import { z } from "zod";
import { SEMANTIC_TARGETS } from "./semantic-target";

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

/** Semantic roles preserved from the question through planning and realisation. */
export const semanticRolesSchema = z.object({
  actor: z.string().nullable(),
  recipient: z.string().nullable(),
  action: z.string().nullable(),
  purpose: z.string().nullable(),
  temporalContext: z.string().nullable(),
  outcome: z.string().nullable().optional(),
});
export type SemanticRoles = z.infer<typeof semanticRolesSchema>;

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
  kind: synthesisKindSchema,
  relation: z.string().nullable(),
  direction: symbolicDirectionSchema,
  focus: z.string(),
  summary: z.string(),
  roles: semanticRolesSchema,
  obstruction: synthesisCardSchema.nullable(),
  resolution: synthesisCardSchema.nullable(),
  mitigation: synthesisCardSchema.nullable(),
  opportunity: synthesisCardSchema.nullable(),
  closure: synthesisCardSchema.nullable(),
  laterSupport: z.array(synthesisCardSchema),
  supportive: z.array(synthesisCardSchema),
  mixedEvidence: z.boolean(),
  evidence: z.array(evidenceRefSchema),
});
export type PlanSynthesis = z.infer<typeof planSynthesisSchema>;

export const planAnswerShapeSchema = z.object({
  mode: z.enum([
    "unrecognised",
    "guidance",
    "prediction",
    "yes-no",
    "description",
    "explanation",
    "decision",
    "comparison",
    "timing",
    "obstacles",
    "opportunities",
    "conditions",
    "temporal-description",
    "compound",
  ]),
  requestedAnswerType: z.string(),
  modality: z.enum([
    "factual",
    "prediction",
    "possibility",
    "decision",
    "recommendation",
    "conditional",
    "hypothetical",
    "other",
  ]).nullable(),
  possibility: z.boolean(),
  recommendation: z.boolean(),
  presentState: z.boolean(),
  compound: z.boolean(),
  compoundYesNo: z.boolean(),
  temporalDescription: z.boolean(),
  suspicion: z.boolean(),
  fearedOutcome: z.boolean(),
  recurrence: z.boolean(),
  reportedPast: z.boolean(),
  presentConnection: z.boolean(),
  temporalWindow: z.string().nullable(),
  futurePartIndex: z.number().int().nullable(),
  timingChoice: z.boolean(),
  contactDecision: z.boolean(),
  otherAction: z.boolean(),
  explanationRequested: z.boolean(),
  otherPersonDevelopment: z.boolean(),
  relationshipAdvice: z.boolean(),
  trustFramed: z.boolean(),
});
export type PlanAnswerShape = z.infer<typeof planAnswerShapeSchema>;

export const supportAssessmentSchema = z.enum(["supported", "contradicted", "mixed", "unclear"]);
export type SupportAssessment = z.infer<typeof supportAssessmentSchema>;

export const actionOutcomeAssessmentSchema = z.object({
  proposedAction: z.string().nullable(),
  desiredOutcome: z.string().nullable(),
  actionSupport: supportAssessmentSchema,
  outcomeSupport: supportAssessmentSchema,
  negated: z.boolean(),
  directive: z.boolean(),
});
export type ActionOutcomeAssessment = z.infer<typeof actionOutcomeAssessmentSchema>;

export const planGuidanceSchema = z.object({
  requested: z.boolean(),
  communication: z.boolean(),
  action: z.string().nullable(),
  recipient: z.string().nullable(),
  purpose: z.string().nullable(),
  temporal: z.string().nullable(),
  actionSupport: supportAssessmentSchema.optional(),
  outcomeSupport: supportAssessmentSchema.optional(),
  negated: z.boolean().optional(),
  proposedAction: z.string().nullable().optional(),
  desiredOutcome: z.string().nullable().optional(),
  directive: z.boolean().optional(),
  approach: z.string(),
  basis: z.string().nullable(),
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

export const questionDesirabilitySchema = z.enum(["desirable", "undesirable", "neutral"]);
export type QuestionDesirability = z.infer<typeof questionDesirabilitySchema>;
export const propositionSupportSchema = z.enum(["supported", "contradicted", "mixed", "unclear"]);
export type PropositionSupport = z.infer<typeof propositionSupportSchema>;

export const questionPartSchema = z.object({
  text: z.string(),
  yesNo: z.boolean(),
  action: z.boolean(),
  timingChoice: z.boolean(),
  explanationRequested: z.boolean(),
  otherPersonDevelopment: z.boolean(),
  obstacleQuestion: z.boolean(),
  relationshipAdvice: z.boolean(),
});
export type QuestionPartContract = z.infer<typeof questionPartSchema>;

export const placedCardSchema = z.object({
  position: z.number().int().min(1).max(36),
  cardId: z.number().int().min(1).max(36),
  name: z.string(),
  row: z.number().int().nullable(),
  column: z.number().int().nullable(),
});

export const clauseCardHitSchema = z.object({
  card: placedCardSchema,
  noun: z.string(),
  lean: z.number(),
  conditionScore: z.number(),
  outcomeScore: z.number(),
  score: z.number(),
});

export const clauseEvaluationSchema = z.object({
  part: questionPartSchema,
  direction: symbolicDirectionSchema,
  outcomeRequested: z.boolean(),
  hits: z.array(clauseCardHitSchema),
  conditionHits: z.array(clauseCardHitSchema),
  outcomeHits: z.array(clauseCardHitSchema),
});

export const planAnalysisSchema = z.object({
  subject: z.enum(QUESTION_SUBJECTS).nullable(),
  subjects: z.array(z.enum(QUESTION_SUBJECTS)),
  intent: z.enum(QUESTION_INTENTS).nullable(),
  intents: z.array(z.enum(QUESTION_INTENTS)),
  negation: z.boolean(),
  conditional: z.boolean(),
  assumption: z.string().nullable(),
  ambiguous: z.boolean(),
  understood: z.boolean(),
  stakes: z.enum(["medical", "legal", "financial"]).nullable().optional(),
  temporalContext: z.string().nullable().optional(),
  timeframe: z.string().nullable().optional(),
  originalQuestion: z.string().optional(),
  normalizedQuestion: z.string().nullable().optional(),
  semanticTarget: z.enum(SEMANTIC_TARGETS).nullable().optional(),
  propositionText: z.string().nullable().optional(),
  propositionKind: z.enum(["state", "action", "event", "relationship", "property", "other"]).nullable().optional(),
  temporalAspect: z.enum(["continuity", "transition", "event", "habitual", "unspecified"]).nullable().optional(),
  modality: z.enum(["factual", "prediction", "possibility", "decision", "recommendation", "conditional", "hypothetical", "other"]).nullable().optional(),
  negationScope: z.enum(["main", "subordinate", "background", "none"]).nullable().optional(),
  actionStance: z.enum(["directive", "descriptive", "none"]).nullable().optional(),
  actionPhrase: z.string().nullable().optional(),
  geographicConstraints: z.array(z.string()).optional(),
  reportedFacts: z.array(z.string()).optional(),
  detectedLanguage: z.string().optional(),
  normalizedLanguage: z.string().nullable().optional(),
  entities: z.array(z.object({
    text: z.string(),
    type: z.enum(["person", "brand", "platform", "place", "organization", "other", "unknown"]),
  })).optional(),
  alternatives: z.array(z.string()).optional(),
  focus: z.object({
    subject: z.enum(QUESTION_SUBJECTS).nullable().optional(),
    intent: z.enum(QUESTION_INTENTS).nullable().optional(),
  }).nullable().optional(),
  understandingSource: z.string().optional(),
  uncertain: z.boolean().optional(),
  requestedAnswerType: z.string().nullable().optional(),
  temporalOrientation: z.enum(["past", "present", "future", "mixed", "unspecified"]).nullable().optional(),
  referencedEvents: z.array(z.string()).optional(),
  embeddedAssumptions: z.array(z.string()).optional(),
  unresolvedAmbiguities: z.array(z.string()).optional(),
  missingInformation: z.array(z.string()).optional(),
  implicitSubjects: z.array(z.enum(QUESTION_SUBJECTS)).optional(),
  semanticConfidence: z.number().min(0).max(1).optional(),
  semanticRoles: semanticRolesSchema.nullable().optional(),
  isProposition: z.boolean().optional(),
  propositionDesirability: questionDesirabilitySchema.nullable().optional(),
  propositionConcepts: z.array(z.string()).optional(),
});
export type PlanQuestionAnalysis = z.infer<typeof planAnalysisSchema>;

export const interpretationPlanSchema = z.object({
  question: z.string(),
  spreadId: z.string(),
  analysis: planAnalysisSchema,
  primaryTheme: z.object({ concept: z.string(), label: z.string() }),
  frame: z.object({
    action: z.string().nullable(),
    personName: z.string().nullable(),
    negativeOutcome: z.boolean(),
    actor: z.string().nullable().optional(),
    recipient: z.string().nullable().optional(),
    actionVerb: z.string().nullable().optional(),
    purpose: z.string().nullable().optional(),
    temporalContext: z.string().nullable().optional(),
  }),
  focalCard: z.object({
    position: z.number().int().min(1),
    cardId: z.number().int().min(1).max(36),
    name: z.string(),
    basis: z.enum(["significator", "centre", "opening"]),
  }),
  proposition: z.object({
    desirability: questionDesirabilitySchema,
    polarity: z.enum(["affirmative", "negative"]),
    support: supportAssessmentSchema,
    action: z.string().nullable().optional(),
    desiredOutcome: z.string().nullable().optional(),
    actionSupport: supportAssessmentSchema.optional(),
    outcomeSupport: supportAssessmentSchema.optional(),
    negated: z.boolean().optional(),
    directive: z.boolean().optional(),
  }),
  actionOutcome: actionOutcomeAssessmentSchema.optional(),
  evidenceRoles: z.object({
    obstruction: evidenceRefSchema.nullable(),
    mitigation: evidenceRefSchema.nullable(),
    renewal: evidenceRefSchema.nullable(),
    resolution: evidenceRefSchema.nullable(),
  }),
  dominant: plannedCombinationSchema.nullable(),
  combinations: z.array(plannedCombinationSchema),
  supporting: z.array(plannedCombinationSchema),
  contradicting: z.array(plannedCombinationSchema),
  secondary: z.array(plannedCombinationSchema),
  unresolved: z.array(z.string()),
  direction: symbolicDirectionSchema,
  alternativeComparison: z.string().nullable().optional(),
  compoundClauses: z.array(clauseEvaluationSchema).optional(),
  conclusion: z.object({
    key: z.string(),
    evidence: z.array(evidenceRefSchema),
    summary: z.string().optional(),
    kind: synthesisKindSchema.optional(),
    relation: z.string().nullable().optional(),
    focus: z.string().optional(),
    roles: semanticRolesSchema.optional(),
  }),
  coverage: z.object({ selected: z.number().int().min(0), missingKeys: z.array(z.string()) }),
  synthesis: planSynthesisSchema.optional(),
  answerShape: planAnswerShapeSchema.optional(),
  guidance: planGuidanceSchema.optional(),
  questionParts: z.array(questionPartSchema).optional(),
  gridLines: z.array(z.array(z.number().int())).optional(),
});
export type InterpretationPlan = z.infer<typeof interpretationPlanSchema>;

export interface Section {
  id: string;
  title: string;
  paragraphs: string[];
  keys: string[];
}
