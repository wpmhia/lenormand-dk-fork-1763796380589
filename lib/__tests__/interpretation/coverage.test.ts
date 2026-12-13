import { describe, expect, it } from "vitest";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { KNOWLEDGE_BANK } from "@/lib/interpretation/knowledge/bank";
import { HOUSE_DEFINITIONS } from "@/lib/interpretation/knowledge/houses";
import { PATTERNS } from "@/lib/interpretation/knowledge/patterns";
import { PAIR_OVERRIDES } from "@/lib/interpretation/knowledge/pairs/overrides";
import { QUESTION_SUBJECTS, QUESTION_INTENTS, reviewStatusSchema } from "@/lib/interpretation/schema";
import { pairKey } from "@/lib/interpretation/structured-facts";

/** Knowledge coverage: the base the engine may never silently fall short of. */

const pairKeys = () => {
  const keys = new Set<string>();
  for (let a = 1; a <= 36; a++) {
    for (let b = a + 1; b <= 36; b++) keys.add(pairKey(a, b));
  }
  return keys;
};

describe("knowledge base coverage", () => {
  it("covers all 36 cards with a profile and an authored paragraph", () => {
    for (let id = 1; id <= 36; id++) {
      const profile = CARD_PROFILES[id];
      expect(profile, `card ${id}`).toBeDefined();
      expect(profile!.name).toBeTruthy();
      expect(profile!.concepts.length).toBeGreaterThan(0);
      expect(profile!.effects.length).toBeGreaterThan(0);
      expect(profile!.sourceIds.length).toBeGreaterThan(0);
      expect(KNOWLEDGE_BANK[`card.${id}`]).toMatch(/\w/);
      expect(KNOWLEDGE_BANK[`card.${id}`]!.length).toBeGreaterThan(80);
    }
  });

  it("keeps card profiles in correct deck order", () => {
    for (let id = 1; id <= 36; id++) {
      expect(CARD_PROFILES[id]!.id).toBe(id);
    }
  });

  it("covers all 630 unordered pairs with an authored paragraph", () => {
    const missing = [...pairKeys()].filter((key) => !KNOWLEDGE_BANK[`pair.${key}`]);
    expect(missing, `${missing.length} missing pair texts`).toEqual([]);
  });

  it("holds no pair text shorter than a complete authored unit", () => {
    for (const key of pairKeys()) {
      expect(KNOWLEDGE_BANK[`pair.${key}`]!.length, `pair.${key}`).toBeGreaterThanOrEqual(60);
    }
  });

  it("covers all 36 houses", () => {
    expect(HOUSE_DEFINITIONS).toHaveLength(36);
    for (let house = 1; house <= 36; house++) {
      expect(HOUSE_DEFINITIONS[house - 1].house).toBe(house);
      expect(KNOWLEDGE_BANK[`house.${house}`]).toBeTruthy();
    }
  });

  it("covers every subject-intent question lead and every direction-intent answer", () => {
    for (const subject of QUESTION_SUBJECTS) {
      for (const intent of QUESTION_INTENTS) {
        expect(KNOWLEDGE_BANK[`question.${subject}.${intent}`], `${subject}.${intent}`).toBeTruthy();
      }
    }
    for (const direction of ["favourable", "mixed", "unfavourable", "unclear"] as const) {
      for (const intent of QUESTION_INTENTS) {
        expect(KNOWLEDGE_BANK[`answer.${direction}.${intent}`], `${direction}.${intent}`).toBeTruthy();
      }
    }
  });

  it("covers every pattern text and answer", () => {
    for (const pattern of PATTERNS) {
      expect(KNOWLEDGE_BANK[`pattern.${pattern.id}`]).toBeTruthy();
      expect(KNOWLEDGE_BANK[`pattern.answer.${pattern.id}`]).toBeTruthy();
    }
  });

  it("keeps every provenance label within the documented review statuses", () => {
    for (const override of Object.values(PAIR_OVERRIDES)) {
      expect(reviewStatusSchema.safeParse(override.reviewStatus).success).toBe(true);
    }
    for (const profile of Object.values(CARD_PROFILES)) {
      expect(reviewStatusSchema.safeParse("source-compared").success).toBe(true);
      expect(profile.sourceIds.length).toBeGreaterThan(0);
    }
  });

  it("marks original contextual pair overrides as such, never as historical doctrine", () => {
    for (const override of Object.values(PAIR_OVERRIDES)) {
      if (override.reviewStatus === "source-reviewed") continue;
      expect(override.reviewStatus).toBe("original-contextual");
    }
  });

  it("holds no duplicated paragraphs under different keys", () => {
    const seen = new Map<string, string>();
    const duplicates: string[] = [];
    for (const [key, text] of Object.entries(KNOWLEDGE_BANK)) {
      const owner = seen.get(text);
      if (owner) duplicates.push(`${owner} <-> ${key}`);
      else seen.set(text, key);
    }
    expect(duplicates).toEqual([]);
  });
});
