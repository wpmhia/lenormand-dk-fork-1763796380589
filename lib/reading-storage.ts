import { SavedReading } from "@/lib/types/reading";
import {
  interpretationPlanSchema,
  planAnalysisSchema,
} from "@/lib/interpretation/schema";

const STORAGE_KEY = "lenormand_readings";
const MAX_READINGS = 30;

function sanitizeSavedReading(item: unknown): SavedReading | null {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  const raw = item as Partial<SavedReading>;
  if (typeof raw.id !== "string" || !raw.id.trim()) return null;
  if (typeof raw.timestamp !== "number" || !Number.isFinite(raw.timestamp)) return null;

  const cards = Array.isArray(raw.cards)
    ? raw.cards.flatMap((card) => {
        if (!card || typeof card !== "object") return [];
        const candidate = card as { id?: unknown; name?: unknown; position?: unknown };
        const id = Number(candidate.id);
        if (!Number.isInteger(id) || id < 1 || id > 36) return [];
        return [{
          id,
          name: typeof candidate.name === "string" && candidate.name.trim()
            ? candidate.name
            : `Card ${id}`,
          position:
            typeof candidate.position === "string" || typeof candidate.position === "number"
              ? String(candidate.position)
              : "",
        }];
      })
    : [];

  const clean: SavedReading = {
    ...raw,
    id: raw.id,
    timestamp: raw.timestamp,
    question: typeof raw.question === "string" ? raw.question : "",
    spreadType: typeof raw.spreadType === "string" ? raw.spreadType : "",
    cards,
    hasAIInterpretation:
      typeof raw.hasAIInterpretation === "boolean" ? raw.hasAIInterpretation : undefined,
    interpretationPreview:
      typeof raw.interpretationPreview === "string" ? raw.interpretationPreview : undefined,
    interpretationFull:
      typeof raw.interpretationFull === "string" ? raw.interpretationFull : undefined,
    readingSource:
      raw.readingSource === "native" || raw.readingSource === "ai" ? raw.readingSource : undefined,
    answerSource:
      raw.answerSource === "native" || raw.answerSource === "ai" ? raw.answerSource : undefined,
    explanationSource:
      raw.explanationSource === "native-deterministic" ? raw.explanationSource : undefined,
    narrativeFallbackReason:
      typeof raw.narrativeFallbackReason === "string" && raw.narrativeFallbackReason.trim()
        ? raw.narrativeFallbackReason
        : undefined,
    notes: typeof raw.notes === "string" ? raw.notes : undefined,
    analysis: undefined,
    plan: undefined,
  };
  if (raw.analysis !== undefined) {
    const parsedAnalysis = planAnalysisSchema.safeParse(raw.analysis);
    if (parsedAnalysis.success) clean.analysis = parsedAnalysis.data;
  }
  if (raw.plan !== undefined) {
    const parsedPlan = interpretationPlanSchema.safeParse(raw.plan);
    if (parsedPlan.success) clean.plan = parsedPlan.data;
  }
  return clean;
}

function getReadingsSafe(): SavedReading[] {
  if (typeof window === "undefined") return [];
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    if (!data) return [];
    const parsed = JSON.parse(data);
    if (!Array.isArray(parsed)) {
      localStorage.setItem(STORAGE_KEY, "[]");
      return [];
    }
    return parsed
      .map(sanitizeSavedReading)
      .filter((item): item is SavedReading => item !== null);
  } catch {
    try {
      localStorage.setItem(STORAGE_KEY, "[]");
    } catch {
      // Storage may be unavailable; keep the in-memory result empty.
    }
    return [];
  }
}

export async function addReading(reading: SavedReading): Promise<void> {
  if (typeof window === "undefined") return;
  const readings = getReadingsSafe();
  const existingIndex = readings.findIndex((item) => item.id === reading.id);
  if (existingIndex !== -1) readings[existingIndex] = reading;
  else readings.push(reading);
  readings.sort((a, b) => b.timestamp - a.timestamp);
  if (readings.length > MAX_READINGS) readings.splice(MAX_READINGS);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(readings));
  } catch {
    // Storage may be unavailable or full; keep the reading flow usable.
  }
}

export async function getReadings(): Promise<SavedReading[]> {
  const readings = getReadingsSafe();
  return readings.sort((a, b) => b.timestamp - a.timestamp);
}

/**
 * Adds the AI interpretation to an existing saved reading, matched by id. The classic entry is
 * kept as it was; nothing is duplicated. Returns false when the id is not stored.
 */
export async function attachAIInterpretation(
  id: string,
  interpretation: {
    preview: string;
    full: string;
    analysis?: unknown;
    plan?: unknown;
    readingSource?: "native" | "ai";
    answerSource?: "native" | "ai";
    explanationSource?: "native-deterministic";
    narrativeFallbackReason?: string | null;
  },
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const preview = typeof interpretation.preview === "string" ? interpretation.preview.trim() : "";
  const full = typeof interpretation.full === "string" ? interpretation.full.trim() : "";
  if (!preview || !full) return false;
  const readings = getReadingsSafe();
  const target = readings.find((r) => r.id === id);
  if (!target) return false;
  target.interpretationPreview = preview;
  target.interpretationFull = full;
  target.hasAIInterpretation = true;
  if (interpretation.analysis !== undefined) {
    const parsedAnalysis = planAnalysisSchema.safeParse(interpretation.analysis);
    if (parsedAnalysis.success) target.analysis = parsedAnalysis.data;
  }
  if (interpretation.plan !== undefined) {
    const parsedPlan = interpretationPlanSchema.safeParse(interpretation.plan);
    if (parsedPlan.success) target.plan = parsedPlan.data;
  }
  if (interpretation.readingSource) target.readingSource = interpretation.readingSource;
  if (interpretation.answerSource) target.answerSource = interpretation.answerSource;
  if (interpretation.explanationSource) {
    target.explanationSource = interpretation.explanationSource;
  }
  if (
    interpretation.readingSource === "ai" ||
    interpretation.narrativeFallbackReason === null ||
    (typeof interpretation.narrativeFallbackReason === "string" &&
      interpretation.narrativeFallbackReason.trim().length === 0)
  ) {
    delete target.narrativeFallbackReason;
  } else if (
    typeof interpretation.narrativeFallbackReason === "string" &&
    interpretation.narrativeFallbackReason.trim()
  ) {
    target.narrativeFallbackReason = interpretation.narrativeFallbackReason.trim();
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(readings));
  } catch {
    return false;
  }
  return true;
}

export async function deleteReading(id: string): Promise<void> {
  if (typeof window === "undefined") return;
  const readings = getReadingsSafe();
  const filtered = readings.filter((r) => r.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  } catch {
    // Ignore storage failures while clearing/deleting history.
  }
}

export async function clearAllReadings(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage failures while clearing history.
  }
}
