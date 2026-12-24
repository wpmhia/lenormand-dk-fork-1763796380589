import { describe, expect, it } from "vitest";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { KNOWLEDGE_BANK, KNOWLEDGE_PROVENANCE } from "@/lib/interpretation/knowledge/bank";
import { HOUSE_DEFINITIONS } from "@/lib/interpretation/knowledge/houses";
import { QUESTION_SUBJECTS, QUESTION_INTENTS } from "@/lib/interpretation/schema";
import { pairKey } from "@/lib/interpretation/structured-facts";

const pairKeys = () => {
  const keys = new Set<string>();
  for (let a = 1; a <= 36; a++) {
    for (let b = a + 1; b <= 36; b++) keys.add(pairKey(a, b));
  }
  return keys;
};

describe("knowledge base coverage and provenance", () => {
  it("covers all 36 cards with a profile, source IDs and an authored paragraph", () => {
    for (let id = 1; id <= 36; id++) {
      const profile = CARD_PROFILES[id];
      expect(profile, `card ${id}`).toBeDefined();
      expect(profile!.name).toBeTruthy();
      expect(profile!.sourceIds.length).toBeGreaterThan(0);
      expect(KNOWLEDGE_BANK[`card.${id}`]).toMatch(/\w/);
      expect(KNOWLEDGE_BANK[`card.${id}`]!.length).toBeGreaterThan(80);
      expect(KNOWLEDGE_PROVENANCE.card(profile!.sourceIds)).toContain("expert review pending");
    }
  });

  it("keeps card profiles in correct deck order", () => {
    for (let id = 1; id <= 36; id++) expect(CARD_PROFILES[id]!.id).toBe(id);
  });

  it("covers all 630 unordered pairs with an authored paragraph", () => {
    const missing = [...pairKeys()].filter((key) => !KNOWLEDGE_BANK[`pair.${key}`]);
    expect(missing, `${missing.length} missing pair texts`).toEqual([]);
    for (const key of pairKeys()) {
      expect(KNOWLEDGE_BANK[`pair.${key}`]!.length, `pair.${key}`).toBeGreaterThanOrEqual(60);
    }
    expect(KNOWLEDGE_PROVENANCE.pair).toContain("original-contextual");
    expect(KNOWLEDGE_PROVENANCE.pair).toContain("no historical source claim");
  });

  it("covers all 36 houses and marks them as application-authored themes", () => {
    expect(HOUSE_DEFINITIONS).toHaveLength(36);
    for (let house = 1; house <= 36; house++) {
      expect(HOUSE_DEFINITIONS[house - 1]!.house).toBe(house);
      expect(KNOWLEDGE_BANK[`house.${house}`]).toBeTruthy();
    }
    expect(KNOWLEDGE_PROVENANCE.house).toContain("original-contextual");
    expect(KNOWLEDGE_PROVENANCE.house).toContain("no historical source claim");
  });

  it("keeps only documented card, pair, house and daily keys", () => {
    for (const key of Object.keys(KNOWLEDGE_BANK)) {
      expect(key, key).toMatch(/^(?:card\.|pair\.|house\.|daily\.)/);
    }
  });

  it("has no duplicated paragraphs under different keys", () => {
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
