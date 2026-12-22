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

export type SymbolicDirection = "favourable" | "mixed" | "unfavourable" | "unclear";

/** Semantic roles preserved from the question through planning and realisation. */
export interface SemanticRoles {
  actor: string | null;
  recipient: string | null;
  action: string | null;
  purpose: string | null;
  temporalContext: string | null;
  outcome?: string | null;
}

export type SynthesisKind =
  | "resolution"
  | "obstruction"
  | "closure"
  | "opportunity"
  | "mitigation"
  | "support"
  | "mixed"
  | "develops"
  | "single";

export interface SynthesisCard {
  cardId: number;
  name: string;
  noun: string;
  position: number;
  relation: string | null;
}

export interface PlanSynthesis {
  kind: SynthesisKind;
  relation: string | null;
  direction: SymbolicDirection;
  /** Question-specific focus phrase derived from the semantic roles and subject. */
  focus: string;
  /** Concise conclusion naming the actual cards and what they do to the asked focus. */
  summary: string;
  roles: SemanticRoles;
  obstruction: SynthesisCard | null;
  resolution: SynthesisCard | null;
  mitigation: SynthesisCard | null;
  opportunity: SynthesisCard | null;
  closure: SynthesisCard | null;
  laterSupport: SynthesisCard[];
  supportive: SynthesisCard[];
  mixedEvidence: boolean;
  evidence: EvidenceRef[];
}

export interface PlanAnswerShape {
  mode:
    | "unrecognised"
    | "guidance"
    | "prediction"
    | "yes-no"
    | "description"
    | "explanation"
    | "decision"
    | "comparison"
    | "timing"
    | "obstacles"
    | "opportunities"
    | "conditions"
    | "temporal-description"
    | "compound";
  requestedAnswerType: string;
  modality: "factual" | "prediction" | "possibility" | "decision" | "recommendation" | "conditional" | "hypothetical" | "other" | null;
  possibility: boolean;
  recommendation: boolean;
  presentState: boolean;
  compound: boolean;
  compoundYesNo: boolean;
  temporalDescription: boolean;
  suspicion: boolean;
  fearedOutcome: boolean;
  recurrence: boolean;
  reportedPast: boolean;
  presentConnection: boolean;
  temporalWindow: string | null;
  futurePartIndex: number | null;
  timingChoice: boolean;
  contactDecision: boolean;
  otherAction: boolean;
  explanationRequested: boolean;
  otherPersonDevelopment: boolean;
  relationshipAdvice: boolean;
  trustFramed: boolean;
}

export type SupportAssessment = "supported" | "contradicted" | "mixed" | "unclear";

export interface ActionOutcomeAssessment {
  proposedAction: string | null;
  desiredOutcome: string | null;
  actionSupport: SupportAssessment;
  outcomeSupport: SupportAssessment;
  negated: boolean;
  directive: boolean;
}

export interface PlanGuidance {
  requested: boolean;
  communication: boolean;
  action: string | null;
  recipient: string | null;
  purpose: string | null;
  temporal: string | null;
  actionSupport?: SupportAssessment;
  outcomeSupport?: SupportAssessment;
  negated?: boolean;
  proposedAction?: string | null;
  desiredOutcome?: string | null;
  directive?: boolean;
  /** Concrete card-derived recommendation opening the guidance answer. */
  approach: string;
  /** How the dominant and supporting combinations support that approach. */
  basis: string | null;
  /** What the obstructive/closure combinations advise avoiding or pacing. */
  caution: string | null;
}

export interface EvidenceRef {
  cards: number[];
  positions: number[];
  relationType: RelationType;
  description: string;
}

export interface PlannedCombination {
  key: string;
  cardIds: number[];
  positions: number[];
  relationType: RelationType;
  relation: string;
  priority: 0 | 1 | 2;
  group: string | null;
  domain: string;
  evidence: EvidenceRef;
}

export type QuestionDesirability = "desirable" | "undesirable" | "neutral";
export type PropositionSupport = "supported" | "contradicted" | "mixed" | "unclear";

export interface InterpretationPlan {
  question: string;
  spreadId: string;
  analysis: {
    subject: QuestionSubject | null;
    subjects: QuestionSubject[];
    intent: QuestionIntent | null;
    intents: QuestionIntent[];
    negation: boolean;
    conditional: boolean;
    assumption: string | null;
    ambiguous: boolean;
    understood: boolean;
    stakes?: "medical" | "legal" | "financial" | null;
    temporalContext?: string | null;
    timeframe?: string | null;
    originalQuestion?: string;
    normalizedQuestion?: string | null;
    semanticTarget?: string | null;
    propositionText?: string | null;
    propositionKind?: "state" | "action" | "event" | "relationship" | "property" | "other" | null;
    temporalAspect?: "continuity" | "transition" | "event" | "habitual" | "unspecified" | null;
    modality?: "factual" | "prediction" | "possibility" | "decision" | "recommendation" | "conditional" | "hypothetical" | "other" | null;
    negationScope?: "main" | "subordinate" | "background" | "none" | null;
    actionStance?: "directive" | "descriptive" | "none" | null;
    actionPhrase?: string | null;
    geographicConstraints?: string[];
    reportedFacts?: string[];
    detectedLanguage?: string;
    normalizedLanguage?: string | null;
    entities?: { text: string; type: string }[];
    alternatives?: string[];
    focus?: { subject?: QuestionSubject | null; intent?: QuestionIntent | null } | null;
    understandingSource?: string;
    uncertain?: boolean;
    requestedAnswerType?: string | null;
    temporalOrientation?: string | null;
    referencedEvents?: string[];
    embeddedAssumptions?: string[];
    unresolvedAmbiguities?: string[];
    missingInformation?: string[];
    implicitSubjects?: QuestionSubject[];
    semanticConfidence?: number;
    semanticRoles?: SemanticRoles;
  };
  primaryTheme: { concept: string; label: string };
  frame: {
    action: string | null;
    personName: string | null;
    negativeOutcome: boolean;
    actor?: string | null;
    recipient?: string | null;
    actionVerb?: string | null;
    purpose?: string | null;
    temporalContext?: string | null;
  };
  focalCard: { position: number; cardId: number; name: string; basis: "significator" | "centre" | "opening" };
  proposition: {
    desirability: QuestionDesirability;
    polarity: "affirmative" | "negative";
    support: PropositionSupport;
    action?: string | null;
    desiredOutcome?: string | null;
    actionSupport?: SupportAssessment;
    outcomeSupport?: SupportAssessment;
    negated?: boolean;
    directive?: boolean;
  };
  actionOutcome?: ActionOutcomeAssessment;
  evidenceRoles: { obstruction: EvidenceRef | null; mitigation: EvidenceRef | null; renewal: EvidenceRef | null; resolution: EvidenceRef | null };
  dominant: PlannedCombination | null;
  combinations: PlannedCombination[];
  supporting: PlannedCombination[];
  contradicting: PlannedCombination[];
  secondary: PlannedCombination[];
  unresolved: string[];
  direction: SymbolicDirection;
  alternativeComparison?: string | null;
  compoundClauses?: import("./engine").ClauseEvaluation[];
  conclusion: {
    key: string;
    evidence: EvidenceRef[];
    summary?: string;
    kind?: SynthesisKind;
    relation?: string | null;
    focus?: string;
    roles?: SemanticRoles;
  };
  coverage: { selected: number; missingKeys: string[] };
  synthesis?: PlanSynthesis;
  answerShape?: PlanAnswerShape;
  guidance?: PlanGuidance;
  questionParts?: import("./question-parts").QuestionPart[];
  gridLines?: number[][];
}

export const interpretationPlanSchema = z.object({
  question: z.string(),
  spreadId: z.string(),
  analysis: z.object({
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
    entities: z.array(z.object({ text: z.string(), type: z.string() })).optional(),
    alternatives: z.array(z.string()).optional(),
    focus: z.object({ subject: z.string().nullable().optional(), intent: z.string().nullable().optional() }).nullable().optional(),
    understandingSource: z.string().optional(),
    uncertain: z.boolean().optional(),
    requestedAnswerType: z.string().nullable().optional(),
    temporalOrientation: z.string().nullable().optional(),
    referencedEvents: z.array(z.string()).optional(),
    embeddedAssumptions: z.array(z.string()).optional(),
    unresolvedAmbiguities: z.array(z.string()).optional(),
    missingInformation: z.array(z.string()).optional(),
    implicitSubjects: z.array(z.enum(QUESTION_SUBJECTS)).optional(),
    semanticConfidence: z.number().min(0).max(1).optional(),
    semanticRoles: z.unknown().optional(),
  }),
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
  focalCard: z.object({ position: z.number(), cardId: z.number(), name: z.string(), basis: z.enum(["significator", "centre", "opening"]) }),
  proposition: z.object({
    desirability: z.enum(["desirable", "undesirable", "neutral"]),
    polarity: z.enum(["affirmative", "negative"]),
    support: z.enum(["supported", "contradicted", "mixed", "unclear"]),
    action: z.string().nullable().optional(),
    desiredOutcome: z.string().nullable().optional(),
    actionSupport: z.enum(["supported", "contradicted", "mixed", "unclear"]).optional(),
    outcomeSupport: z.enum(["supported", "contradicted", "mixed", "unclear"]).optional(),
    negated: z.boolean().optional(),
    directive: z.boolean().optional(),
  }),
  actionOutcome: z.unknown().optional(),
  evidenceRoles: z.object({ obstruction: z.unknown().nullable(), mitigation: z.unknown().nullable(), renewal: z.unknown().nullable(), resolution: z.unknown().nullable() }),
  dominant: z
    .object({
      key: z.string(),
      cardIds: z.array(z.number()),
      positions: z.array(z.number()),
      relationType: relationTypeSchema,
      relation: z.string(),
      priority: z.number(),
      group: z.string().nullable(),
      domain: z.string(),
      evidence: z.unknown(),
    })
    .nullable(),
  combinations: z.array(z.unknown()),
  supporting: z.array(z.unknown()),
  contradicting: z.array(z.unknown()),
  secondary: z.array(z.unknown()),
  unresolved: z.array(z.string()),
  direction: z.enum(["favourable", "mixed", "unfavourable", "unclear"]),
  alternativeComparison: z.string().nullable().optional(),
  compoundClauses: z.array(z.any()).optional(),
  conclusion: z.object({
    key: z.string(),
    evidence: z.array(z.unknown()),
    summary: z.string().optional(),
    kind: z.string().optional(),
    relation: z.string().nullable().optional(),
    focus: z.string().optional(),
    roles: z.unknown().optional(),
  }),
  coverage: z.object({ selected: z.number(), missingKeys: z.array(z.string()) }),
  synthesis: z.unknown().optional(),
  answerShape: z.unknown().optional(),
  guidance: z.unknown().optional(),
  questionParts: z.array(z.unknown()).optional(),
  gridLines: z.array(z.array(z.number())).optional(),
});


export interface Section {
  id: string;
  title: string;
  paragraphs: string[];
  keys: string[];
}
