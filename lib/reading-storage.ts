import { SavedReading } from "@/lib/types/reading";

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

  return {
    ...raw,
    id: raw.id,
    timestamp: raw.timestamp,
    question: typeof raw.question === "string" ? raw.question : "",
    spreadType: typeof raw.spreadType === "string" ? raw.spreadType : "",
    cards,
    interpretationPreview:
      typeof raw.interpretationPreview === "string" ? raw.interpretationPreview : undefined,
    interpretationFull:
      typeof raw.interpretationFull === "string" ? raw.interpretationFull : undefined,
    readingSource:
      raw.readingSource === "native" || raw.readingSource === "ai" ? raw.readingSource : undefined,
    narrativeFallbackReason:
      typeof raw.narrativeFallbackReason === "string" ? raw.narrativeFallbackReason : undefined,
    notes: typeof raw.notes === "string" ? raw.notes : undefined,
  };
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
  readings.push(reading);
  readings.sort((a, b) => b.timestamp - a.timestamp);
  if (readings.length > MAX_READINGS) readings.splice(MAX_READINGS);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(readings));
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
    narrativeFallbackReason?: string | null;
  },
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const readings = getReadingsSafe();
  const target = readings.find((r) => r.id === id);
  if (!target) return false;
  target.interpretationPreview = interpretation.preview;
  target.interpretationFull = interpretation.full;
  target.hasAIInterpretation = true;
  if (interpretation.analysis !== undefined) target.analysis = interpretation.analysis;
  if (interpretation.plan !== undefined) target.plan = interpretation.plan;
  if (interpretation.readingSource) target.readingSource = interpretation.readingSource;
  if (interpretation.narrativeFallbackReason) target.narrativeFallbackReason = interpretation.narrativeFallbackReason;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(readings));
  return true;
}

export async function deleteReading(id: string): Promise<void> {
  if (typeof window === "undefined") return;
  const readings = getReadingsSafe();
  const filtered = readings.filter((r) => r.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
}

export async function clearAllReadings(): Promise<void> {
  if (typeof window === "undefined") return;
  
  localStorage.removeItem(STORAGE_KEY);
}
