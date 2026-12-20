import type { SpreadId } from "@/lib/spread-definitions";
import type { QuestionIntent, QuestionSubject } from "@/lib/interpretation/schema";
import type { SemanticTarget } from "@/lib/interpretation/semantic-target";

export interface ReferenceCase {
  id: string;
  spreadId: SpreadId;
  cardIds: number[];
  originalQuestion: string;
  normalizedQuestion: string;
  subject: QuestionSubject;
  subjects: QuestionSubject[];
  intent: QuestionIntent;
  intents: QuestionIntent[];
  semanticTarget: SemanticTarget;
  temporalOrientation: "past" | "present" | "future" | "mixed" | "unspecified";
  referencedEvents?: string[];
  assumption?: string | null;
  negation?: boolean;
  expectedSupport?: "supported" | "contradicted" | "mixed" | "unclear";
}

/** Reviewed semantic reference cases across spreads, domains, targets and polarity. */
export const REFERENCE_CORPUS: ReferenceCase[] = [
  {
    id: "love-state-five",
    spreadId: "sentence-5",
    cardIds: [22, 5, 36, 7, 2],
    originalQuestion: "Hoe voelt Mahican zich nou?",
    normalizedQuestion: "How does Mahican feel right now?",
    subject: "love",
    subjects: ["love"],
    intent: "emotional",
    intents: ["emotional", "current"],
    semanticTarget: "state",
    temporalOrientation: "present",
  },
  {
    id: "love-toward-person",
    spreadId: "sentence-3",
    cardIds: [24, 18, 25],
    originalQuestion: "Hoe voelt Casey over mij?",
    normalizedQuestion: "How does Casey feel about me?",
    subject: "love",
    subjects: ["love"],
    intent: "emotional",
    intents: ["emotional", "current"],
    semanticTarget: "person",
    temporalOrientation: "present",
  },
  {
    id: "relationship-negative-petit",
    spreadId: "comprehensive",
    cardIds: [6, 29, 16, 2, 5, 28, 27, 34, 11],
    originalQuestion: "Gaat mijn relatie kapot?",
    normalizedQuestion: "Is my relationship falling apart?",
    subject: "love",
    subjects: ["love"],
    intent: "yes-no",
    intents: ["yes-no", "current"],
    semanticTarget: "relationship",
    temporalOrientation: "present",
    assumption: "loss-feared",
    expectedSupport: "mixed",
  },
  {
    id: "career-positive-line",
    spreadId: "sentence-3",
    cardIds: [14, 19, 16],
    originalQuestion: "Krijg ik de baan?",
    normalizedQuestion: "Will I get the job?",
    subject: "career",
    subjects: ["career"],
    intent: "yes-no",
    intents: ["yes-no", "future"],
    semanticTarget: "event",
    temporalOrientation: "future",
  },
  {
    id: "money-grand-tableau",
    spreadId: "grand-tableau",
    cardIds: Array.from({ length: 36 }, (_, index) => index + 1),
    originalQuestion: "Wat betekent het geld voor mij?",
    normalizedQuestion: "What is the outlook for my money?",
    subject: "money",
    subjects: ["money"],
    intent: "current",
    intents: ["current"],
    semanticTarget: "situation",
    temporalOrientation: "present",
  },
  {
    id: "event-past" ,
    spreadId: "sentence-3",
    cardIds: [27, 1, 12],
    originalQuestion: "Wat gebeurde er na de autorit?",
    normalizedQuestion: "What happened after the car ride?",
    subject: "general",
    subjects: [],
    intent: "event-interpretation",
    intents: ["event-interpretation", "retrospective"],
    semanticTarget: "event",
    temporalOrientation: "past",
    referencedEvents: ["the car ride"],
  },
  {
    id: "intention-five",
    spreadId: "sentence-5",
    cardIds: [31, 25, 29, 7, 2],
    originalQuestion: "Wat wil Mahican doen?",
    normalizedQuestion: "What does Mahican intend to do?",
    subject: "love",
    subjects: ["love"],
    intent: "intentions",
    intents: ["intentions", "future"],
    semanticTarget: "action",
    temporalOrientation: "future",
  },
];
