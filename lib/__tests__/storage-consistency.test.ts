import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildNativeReading } from "@/lib/interpretation/narrative";

const store = new Map<string, string>();
const control = { failWrites: false };

vi.stubGlobal("window", {});
vi.stubGlobal("localStorage", {
  getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
  setItem: (key: string, value: string) => {
    if (control.failWrites) throw new Error("quota exceeded");
    store.set(key, String(value));
  },
  removeItem: (key: string) => {
    store.delete(key);
  },
});

import {
  addReading,
  attachAIInterpretation,
  getReadings,
} from "@/lib/reading-storage";
import type { SavedReading } from "@/lib/types/reading";

const base = (id: string, timestamp = 100): SavedReading => ({
  id,
  timestamp,
  question: "How should I communicate?",
  spreadType: "3-Card Sentence",
  cards: [{ id: 27, name: "Letter", position: "Card 1" }],
  hasAIInterpretation: false,
});

beforeEach(() => {
  store.clear();
  control.failWrites = false;
});

describe("history consistency and attachment hardening", () => {
  it("upserts by id so a reading/spread keeps one history entry", async () => {
    await addReading(base("same", 100));
    await addReading({ ...base("same", 200), question: "Updated question" });
    await addReading(base("other", 150));
    const saved = await getReadings();
    expect(saved.map((item) => item.id)).toEqual(["same", "other"]);
    expect(saved[0]?.question).toBe("Updated question");
  });

  it("clears a stale native fallback reason when a successful AI narrative attaches", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "How should I communicate with Alex?",
      cardIds: [27, 6, 21],
      understanding: {
        normalizedQuestion: "How should I communicate with Alex?",
        subject: "communication",
        subjects: ["communication"],
        intent: "communication-guidance",
        intents: ["communication-guidance"],
        requestedAnswerType: "communication-guidance",
        temporalOrientation: "present",
        uncertain: false,
      },
    });
    await addReading(base("ai-entry"));
    await attachAIInterpretation("ai-entry", {
      preview: "Native preview",
      full: "## Answer\nNative answer.\n\n## Reading\nNative reading.",
      plan: reading.plan,
      analysis: reading.plan.analysis,
      readingSource: "native",
      narrativeFallbackReason: "validation-failed",
    });
    expect((await getReadings())[0]?.narrativeFallbackReason).toBe("validation-failed");

    const attached = await attachAIInterpretation("ai-entry", {
      preview: "AI preview",
      full: "## Answer\nAI answer.\n\n## Reading\nAI reading.",
      plan: reading.plan,
      analysis: reading.plan.analysis,
      readingSource: "ai",
      narrativeFallbackReason: null,
    });
    expect(attached).toBe(true);
    const saved = (await getReadings())[0]!;
    expect(saved.narrativeFallbackReason).toBeUndefined();
    expect(saved.readingSource).toBe("ai");
    expect(saved.plan).toEqual(reading.plan);
    expect(saved.analysis).toEqual(reading.plan.analysis);
  });

  it("rejects empty attachments and write failures without corrupting history", async () => {
    await addReading(base("entry"));
    await expect(attachAIInterpretation("entry", { preview: "", full: "" })).resolves.toBe(false);
    expect((await getReadings())[0]?.interpretationFull).toBeUndefined();

    control.failWrites = true;
    await expect(addReading(base("blocked"))).resolves.toBeUndefined();
    await expect(
      attachAIInterpretation("entry", { preview: "p", full: "full text" }),
    ).resolves.toBe(false);
    control.failWrites = false;
    const saved = await getReadings();
    expect(saved.find((item) => item.id === "entry")?.interpretationFull).toBeUndefined();
  });

  it("sanitizes invalid cached plans/analysis while preserving the reading entry", async () => {
    store.set("lenormand_readings", JSON.stringify([
      {
        ...base("legacy"),
        plan: { forged: true },
        analysis: { subject: "not-a-subject" },
        hasAIInterpretation: "yes",
        readingSource: "other",
        narrativeFallbackReason: "   ",
      },
    ]));
    const [saved] = await getReadings();
    expect(saved?.id).toBe("legacy");
    expect(saved?.plan).toBeUndefined();
    expect(saved?.analysis).toBeUndefined();
    expect(saved?.hasAIInterpretation).toBeUndefined();
    expect(saved?.readingSource).toBeUndefined();
    expect(saved?.narrativeFallbackReason).toBeUndefined();
  });
});
