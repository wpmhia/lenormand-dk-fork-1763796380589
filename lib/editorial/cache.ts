import { createHash } from "node:crypto";
import type { EditorialReading } from "./types";

export interface EditorialCacheEntry {
  reading: EditorialReading;
  createdAt: number;
  inputTokens: number;
  outputTokens: number;
  model: string;
}

const store = new Map<string, EditorialCacheEntry>();

export function hashEditorialKey(parts: unknown[]): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

export function getCachedEditorial(
  key: string,
  ttlMs: number,
  now = Date.now(),
): EditorialCacheEntry | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (ttlMs <= 0 || entry.createdAt + ttlMs < now) {
    store.delete(key);
    return null;
  }
  return entry;
}

export function setCachedEditorial(
  key: string,
  entry: EditorialCacheEntry,
  maxEntries: number,
): void {
  if (maxEntries <= 0) return;
  if (store.has(key)) store.delete(key);
  store.set(key, entry);
  while (store.size > maxEntries) {
    const oldest = store.keys().next().value as string | undefined;
    if (oldest === undefined) break;
    store.delete(oldest);
  }
}

export function resetEditorialCache(): void {
  store.clear();
}

export function editorialCacheSize(): number {
  return store.size;
}
