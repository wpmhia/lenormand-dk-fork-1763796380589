import { SavedReading } from "@/lib/types/reading";

const STORAGE_KEY = "lenormand_readings";
const MAX_READINGS = 30;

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
    return parsed.filter(
      (item): item is SavedReading =>
        Boolean(item) && typeof item === "object" && typeof (item as SavedReading).id === "string",
    );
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
    readingSource?: "native" | "enhanced";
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
