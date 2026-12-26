import { normalizeSubjectGender } from "@/lib/subject-gender";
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

  const clean: SavedReading = {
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
    subjectGender: normalizeSubjectGender(raw.subjectGender),
    notes: typeof raw.notes === "string" ? raw.notes : undefined,
  };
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
  const stored: SavedReading = {
    ...reading,
    subjectGender: normalizeSubjectGender(reading.subjectGender),
  };
  const existingIndex = readings.findIndex((item) => item.id === reading.id);
  if (existingIndex !== -1) readings[existingIndex] = stored;
  else readings.push(stored);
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
