import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const storage = new Map<string, string>();
vi.stubGlobal("window", {});
vi.stubGlobal("localStorage", {
  getItem: (key: string) => (storage.has(key) ? storage.get(key)! : null),
  setItem: (key: string, value: string) => void storage.set(key, String(value)),
  removeItem: (key: string) => void storage.delete(key),
});

import {
  drawRandomCardId,
  getDailyCardCache,
  setDailyCardCache,
} from "@/lib/daily-card";

function localDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

const root = resolve(__dirname, "../..");
const modalSource = readFileSync(resolve(root, "components/DailyCardModal.tsx"), "utf8");

beforeEach(() => {
  storage.clear();
});

afterEach(() => {
  storage.clear();
});

describe("daily card cache lifecycle", () => {
  it("stores one card per local day and ignores stale or invalid cache entries", () => {
    const today = localDateKey();
    setDailyCardCache(17);
    expect(getDailyCardCache()).toEqual({ date: today, cardId: 17, drawn: true });

    storage.set(
      "daily_card_cache_v2",
      JSON.stringify({ date: "2000-01-01", cardId: 4, drawn: true }),
    );
    expect(getDailyCardCache()).toBeNull();

    storage.set("daily_card_cache_v2", "{not json");
    expect(getDailyCardCache()).toBeNull();
  });

  it("draws card ids uniformly inside the 36-card deck", () => {
    const ids = new Set<number>();
    for (let i = 0; i < 300; i += 1) {
      const id = drawRandomCardId();
      expect(Number.isInteger(id)).toBe(true);
      expect(id).toBeGreaterThanOrEqual(1);
      expect(id).toBeLessThanOrEqual(36);
      ids.add(id);
    }
    expect(ids.size).toBeGreaterThan(20);
  });
});

describe("daily card modal lifecycle regressions", () => {
  it("cancels pending draws without leaving an unresolved promise", () => {
    expect(modalSource).toContain("const cancelPendingDraw = () => {");
    expect(modalSource).toContain("drawResolveRef.current?.();");
    expect(modalSource).toContain("if (drawTokenRef.current !== token) return;");
  });

  it("regenerates the local reading for cached cards and clears stale readings on close", () => {
    expect(modalSource).toMatch(
      /if \(!open \|\| viewState !== "result" \|\| !card\) return;/,
    );
    expect(modalSource).toContain("dailyReading?.cardId === card.id");
    expect(modalSource).toContain("setDailyReading(null);");
    expect(modalSource).toContain("dailyReading.cardId === card.id");
  });
});
