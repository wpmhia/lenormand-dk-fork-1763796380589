import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
vi.stubGlobal("window", {});
vi.stubGlobal("localStorage", {
  getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
  setItem: (key: string, value: string) => void store.set(key, String(value)),
  removeItem: (key: string) => void store.delete(key),
});

import { buildCopyForAiContext } from "@/lib/copy-for-ai";
import { generateInterpretation } from "@/lib/interpretation/service";
import { readInterpretationConfig } from "@/lib/interpretation/config";
import { INTERPRETATION_PROMPT_VERSION } from "@/lib/interpretation/prompt";
import { interpretSpread, createReadingInputSchema } from "@/lib/mcp/service";
import { normalizeReadingRequest } from "@/lib/reading-contract";
import { addReading, getReadings } from "@/lib/reading-storage";
import {
  normalizeSubjectGender,
  subjectGenderInstruction,
} from "@/lib/subject-gender";
import type { SavedReading } from "@/lib/types/reading";
import type { Card } from "@/lib/types";

const cardsMap = new Map<number, Card>(
  Array.from({ length: 36 }, (_, index) => {
    const id = index + 1;
    return [
      id,
      {
        id,
        name: `Card ${id}`,
        number: id,
        keywords: [],
        uprightMeaning: "",
        meaning: { general: "", positive: [], negative: [] },
        combos: [],
        imageUrl: null,
      } satisfies Card,
    ];
  }),
);

const config = readInterpretationConfig({
  DEEPSEEK_API_KEY: "test-key",
  DEEPSEEK_MODEL: "deepseek-flash",
});

function providerResponse(content: string) {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content }, finish_reason: "stop" }],
      usage: { prompt_tokens: 100, completion_tokens: 30 },
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

beforeEach(() => store.clear());

describe("subject gender normalization and instructions", () => {
  it("defaults every missing or invalid value to unspecified", () => {
    expect(normalizeSubjectGender(undefined)).toBe("unspecified");
    expect(normalizeSubjectGender("female")).toBe("female");
    expect(normalizeSubjectGender("male")).toBe("male");
    expect(normalizeSubjectGender("other")).toBe("unspecified");
  });

  it("keeps female, male and unspecified guidance pronoun-only and scoped to the subject", () => {
    expect(subjectGenderInstruction("female")).toContain("she/her");
    expect(subjectGenderInstruction("male")).toContain("he/him");
    expect(subjectGenderInstruction("unspecified")).toContain("do not guess");
    expect(subjectGenderInstruction("unspecified")).toContain("they/them");
    for (const gender of ["female", "male", "unspecified"] as const) {
      const instruction = subjectGenderInstruction(gender);
      expect(instruction).toContain("other people");
      expect(instruction).toContain("does not change card meanings, significators or the reading");
    }
  });
});

describe("subject gender in the single answer-generation flow", () => {
  it.each(["female", "male", "unspecified"] as const)(
    "sends %s in the one prompt call and leaves the deterministic Reading unchanged",
    async (subjectGender) => {
      const bodies: Record<string, unknown>[] = [];
      const input = {
        spreadId: "sentence-3" as const,
        question: "Hoe kijkt Mahican op dit moment naar ons huwelijk?",
        cardIds: [24, 29, 21],
        significatorPreference: "woman" as const,
        subjectGender,
      };
      const result = await generateInterpretation(input, {
        config,
        fetchImpl: (async (_url, init) => {
          bodies.push(JSON.parse(String(init?.body ?? "{}")));
          return providerResponse("Answer: A calm, steady view.");
        }) as typeof fetch,
      });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(bodies).toHaveLength(1);
      const messages = JSON.stringify(bodies[0]?.messages);
      expect(messages).toContain(`Subject gender of the person asked about: ${subjectGender}`);
      expect(messages).toContain("Significators present: Woman");
      expect(result.value.reading).toContain("**Heart** and **Woman**");
      expect(result.value.reading).toContain("With **Heart** and **Woman**, emotion centres on her part in the situation, and tenderness shapes the theme.");
      expect(bodies[0]?.max_tokens).toBe(260);
    },
  );

  it("keeps the deterministic Reading identical across every subject gender", async () => {
    const readings: string[] = [];
    for (const subjectGender of ["female", "male", "unspecified"] as const) {
      const result = await generateInterpretation(
        {
          spreadId: "sentence-5",
          question: "Hoe kijkt Mahican op dit moment naar ons huwelijk?",
          cardIds: [24, 29, 21, 33, 16],
          significatorPreference: "woman",
          subjectGender,
        },
        {
          config,
          fetchImpl: (async () => providerResponse("Answer: A steady answer.")) as typeof fetch,
        },
      );
      expect(result.ok).toBe(true);
      if (result.ok) readings.push(result.value.reading);
    }
    expect(new Set(readings).size).toBe(1);
  });

  it("keeps the prompt version stable for backward-compatible callers", () => {
    expect(INTERPRETATION_PROMPT_VERSION).toBe("lenormand.hybrid.v1");
  });
});

describe("subject gender in Copy for AI", () => {
  it("includes the selected gender and pronoun rules without changing card facts", () => {
    const cards = [29, 24, 21].map((id, position) => ({ id, position }));
    const female = buildCopyForAiContext("sentence-3", "Question?", cards, "woman", {
      subjectGender: "female",
    });
    const unspecified = buildCopyForAiContext("sentence-3", "Question?", cards, "woman");
    expect(female).toContain("## Subject gender");
    expect(female).toContain("Subject gender of the person asked about: female");
    expect(female).toContain("she/her");
    expect(female).toContain("Significator: Woman at position 1 (anima)");
    expect(unspecified).toContain("Subject gender of the person asked about: unspecified");
    expect(unspecified).toMatch(/do not guess/i);
  });
});

describe("subject gender in MCP", () => {
  it("accepts the field in tool input schemas, echoes it and keeps the native reading unchanged", () => {
    expect(createReadingInputSchema.parse({
      question: "Question?",
      subjectGender: "female",
    }).subjectGender).toBe("female");
    expect(createReadingInputSchema.parse({ question: "Question?" }).subjectGender).toBeUndefined();

    const base = interpretSpread({
      question: "Hoe kijkt Mahican op dit moment naar ons huwelijk?",
      spreadId: "sentence-3",
      cardIds: [24, 29, 21],
    });
    const female = interpretSpread({
      question: "Hoe kijkt Mahican op dit moment naar ons huwelijk?",
      spreadId: "sentence-3",
      cardIds: [24, 29, 21],
      subjectGender: "female",
    });
    expect(base.subjectGender).toBe("unspecified");
    expect(female.subjectGender).toBe("female");
    expect(female.reading).toBe(base.reading);
    expect(female.cards).toEqual(base.cards);
  });
});

describe("subject gender in history persistence", () => {
  const reading = (overrides: Partial<SavedReading> = {}): SavedReading => ({
    id: "reading-1",
    timestamp: 1,
    question: "Question?",
    spreadType: "3-Card Sentence",
    cards: [{ id: 1, name: "Rider", position: "Card 1" }],
    hasAIInterpretation: false,
    ...overrides,
  });

  it("stores and restores a selected gender", async () => {
    await addReading(reading({ subjectGender: "female" }));
    const [saved] = await getReadings();
    expect(saved?.subjectGender).toBe("female");
  });

  it("defaults older entries without a gender to unspecified", async () => {
    store.set("lenormand_readings", JSON.stringify([reading()]));
    const [saved] = await getReadings();
    expect(saved?.subjectGender).toBe("unspecified");
  });
});

describe("subject gender in reading contract validation", () => {
  it("defaults to unspecified, accepts all options and rejects invalid values", () => {
    const body = {
      question: "Question?",
      spreadId: "sentence-3",
      cards: [1, 2, 3].map((id, position) => ({ id, position })),
    };
    expect(normalizeReadingRequest(body, cardsMap).subjectGender).toBe("unspecified");
    expect(normalizeReadingRequest({ ...body, subjectGender: "female" }, cardsMap).subjectGender).toBe("female");
    expect(normalizeReadingRequest({ ...body, subjectGender: "male" }, cardsMap).subjectGender).toBe("male");
    expect(() =>
      normalizeReadingRequest({ ...body, subjectGender: "unsupported" }, cardsMap),
    ).toThrow("expected one of");
  });
});
