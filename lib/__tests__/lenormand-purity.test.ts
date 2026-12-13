import { describe, it, expect } from "vitest";
import { KNOWLEDGE_BANK } from "@/lib/interpretation/knowledge/bank";
import { getPositionInfo } from "@/components/reading/SpreadPositions";
import { CARD_CATALOG } from "@/lib/card-catalog";

/**
 * Lenormand purity: no Tarot/New Age vocabulary anywhere the reader or an exported
 * assistant prompt sees it. One sweep per surface, not one test per word.
 */

const HARD_BANNED = [
  "shadow work",
  "higher self",
  "soul lesson",
  "chakra",
  "archetype",
  "the universe",
  "spiritual journey",
  "divine guidance",
  "soul-purpose",
  "soul purpose",
];

describe("Lenormand purity", () => {
  it("contains no hard-banned New Age term anywhere in the knowledge bank", () => {
    for (const [key, text] of Object.entries(KNOWLEDGE_BANK)) {
      for (const term of HARD_BANNED) {
        expect(text.toLowerCase(), `"${term}" found in ${key}`).not.toContain(term.toLowerCase());
      }
    }
  });

  it("contains no banned or review-term vocabulary in card data or spread position labels", () => {
    const banned = [
      "unique energy and insights",
      "combined with",
      "Kilimanjaro",
      "internet router",
      "masculine energy",
      "feminine energy",
    ];
    for (const card of CARD_CATALOG) {
      expect(card.meaning?.general, card.name).toBeTruthy();
      for (const b of banned) {
        expect(card.meaning.general.toLowerCase(), card.name).not.toContain(b.toLowerCase());
        for (const combo of card.combos ?? []) {
          expect((combo.meaning || "").toLowerCase()).not.toContain(b.toLowerCase());
        }
      }
    }
    for (const pos of [0, 1, 2, 3, 4, 5, 6, 7, 8]) {
      const info = getPositionInfo(pos, "comprehensive");
      expect(info.label.toLowerCase()).not.toMatch(/past|present|future|energy/);
      expect(info.meaning.toLowerCase()).not.toMatch(/past|present|future|energy/);
    }
  });

  it("never invents timing dates in the knowledge bank", () => {
    for (const [key, text] of Object.entries(KNOWLEDGE_BANK)) {
      expect(text, key).not.toMatch(/\\b(january|february|march|april|may|june|july|august|september|october|november|december)\\b/i);
      expect(text, key).not.toMatch(/\\b(19|20)\\d{2}\\b/);
    }
  });
});
