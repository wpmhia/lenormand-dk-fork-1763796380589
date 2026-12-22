import type { InterpretationPlan, PlanQuestionAnalysis } from "@/lib/interpretation/schema";

export interface SavedReading {
  id: string;
  timestamp: number;
  question: string;
  spreadType: string;
  cards: {
    id: number;
    name: string;
    position: string;
  }[];
  /** AI interpretation preview and full text. Absent for a classic-only saved reading. */
  interpretationPreview?: string;
  interpretationFull?: string;
  /** Whether an AI interpretation was generated for this reading. Older entries predate the flag. */
  hasAIInterpretation?: boolean;
  /** Authoritative effective question analysis and plan used for this reading (when saved). */
  analysis?: PlanQuestionAnalysis;
  plan?: InterpretationPlan;
  readingSource?: "native" | "ai";
  answerSource?: "native" | "ai";
  explanationSource?: "native-deterministic";
  narrativeFallbackReason?: string;
  notes?: string;
}
