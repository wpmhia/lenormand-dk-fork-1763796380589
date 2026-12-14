import { describe, expect, it } from "vitest";
import { buildNativeReading } from "@/lib/interpretation/narrative";

describe("manual focus overrides automatic recognition", () => {
  it("an explicit focus is used when the question cannot be classified", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "How is the weather on Mars?",
      cardIds: [2, 31, 33],
      focus: { subject: "money", intent: "yes-no" },
    });
    expect(reading.plan.analysis.subject).toBe("money");
    expect(reading.plan.analysis.intent).toBe("yes-no");
    expect(reading.answer).toMatch(/the money matter/i);
    expect(reading.reading.length).toBeGreaterThan(150);
  });

  it("without a focus the same question still gets a general reading with a useful summary", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "How is the weather on Mars?",
      cardIds: [2, 31, 33],
    });
    expect(reading.plan.analysis.subject).toBeNull();
    expect(reading.answer.length).toBeGreaterThan(60);
    expect(reading.reading.length).toBeGreaterThan(150);
  });
});
