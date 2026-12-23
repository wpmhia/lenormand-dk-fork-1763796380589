import { describe, expect, it } from "vitest";
import { buildNativeReading } from "@/lib/interpretation/narrative";

describe("manual focus overrides automatic recognition", () => {
  it("uses an explicit focus when the question cannot be classified", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "How is the weather on Mars?",
      cardIds: [2, 31, 33],
      focus: { subject: "money", intent: "yes-no" },
    });
    expect(reading.plan.analysis.subject).toBe("money");
    expect(reading.plan.analysis.intent).toBe("yes-no");
    expect(reading.plan.analysis.understood).toBe(true);
    expect(reading.missing).toEqual([]);
  });

  it("keeps the same question neutral without a focus", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "How is the weather on Mars?",
      cardIds: [2, 31, 33],
    });
    expect(reading.plan.analysis.subject).toBeNull();
    expect(reading.plan.analysis.understood).toBe(false);
    expect(reading.missing).toEqual([]);
  });
});
