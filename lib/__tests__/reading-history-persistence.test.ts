import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const storage = new Map<string, string>();
const control = { failReads: false, failWrites: false };

vi.stubGlobal("window", {});
vi.stubGlobal("localStorage", {
  getItem: (key: string) => {
    if (control.failReads) throw new Error("storage read denied");
    return storage.has(key) ? storage.get(key)! : null;
  },
  setItem: (key: string, value: string) => {
    if (control.failWrites) throw new Error("storage write denied");
    storage.set(key, String(value));
  },
  removeItem: (key: string) => {
    storage.delete(key);
  },
});

import {
  addReading,
  attachAIInterpretation,
  clearAllReadings,
  deleteReading,
  getReadings,
} from "@/lib/reading-storage";
import type { SavedReading } from "@/lib/types/reading";

const root = resolve(__dirname, "../..");

const reading = (id: string, timestamp: number): SavedReading => ({
  id,
  timestamp,
  question: `Question ${id}`,
  spreadType: "3-Card Sentence",
  cards: [{ id: 1, name: "Rider", position: "Card 1" }],
  hasAIInterpretation: false,
});

beforeEach(() => {
  storage.clear();
  control.failReads = false;
  control.failWrites = false;
});

describe("reading history persistence resilience", () => {
  it("recovers from a non-array stored value without crashing and accepts new readings", async () => {
    storage.set("lenormand_readings", JSON.stringify({ corrupted: true }));
    await expect(getReadings()).resolves.toEqual([]);
    expect(storage.get("lenormand_readings")).toBe("[]");

    await addReading(reading("after-recovery", 10));
    const saved = await getReadings();
    expect(saved).toHaveLength(1);
    expect(saved[0]?.id).toBe("after-recovery");
  });

  it("filters malformed entries out of a partially corrupted history array", async () => {
    storage.set(
      "lenormand_readings",
      JSON.stringify([null, { timestamp: 1 }, reading("valid", 5), "bad", { id: 42 }]),
    );
    const saved = await getReadings();
    expect(saved.map((item) => item.id)).toEqual(["valid"]);
  });

  it("does not throw when localStorage itself is blocked", async () => {
    control.failReads = true;
    control.failWrites = true;
    await expect(getReadings()).resolves.toEqual([]);
  });

  it("keeps one entry per reading while attaching interpretation, deleting and clearing", async () => {
    await addReading(reading("older", 1));
    await addReading(reading("newer", 2));
    expect((await getReadings()).map((item) => item.id)).toEqual(["newer", "older"]);

    await expect(
      attachAIInterpretation("newer", { preview: "preview", full: "full interpretation" }),
    ).resolves.toBe(true);
    const attached = await getReadings();
    expect(attached).toHaveLength(2);
    expect(attached.find((item) => item.id === "newer")?.interpretationFull).toBe(
      "full interpretation",
    );

    await deleteReading("older");
    expect((await getReadings()).map((item) => item.id)).toEqual(["newer"]);

    await clearAllReadings();
    expect(await getReadings()).toEqual([]);
  });
});

describe("new drawing resets the saved-reading guard", () => {
  it("both virtual and physical submissions clear readingSaved so a redraw is persisted", () => {
    const page = readFileSync(resolve(root, "app/read/new/page.tsx"), "utf8");
    const virtualStart = page.indexOf("const handleVirtualDraw");
    const physicalStart = page.indexOf("const handlePhysicalSubmit");
    const methodStart = page.indexOf("const handleMethodChange");
    const virtualHandler = page.slice(virtualStart, physicalStart);
    const physicalHandler = page.slice(physicalStart, methodStart);

    expect(virtualHandler).toContain("setReadingSaved(false)");
    expect(physicalHandler).toContain("setReadingSaved(false)");
  });
});
