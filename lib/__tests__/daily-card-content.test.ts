import { describe, expect, it } from "vitest";
import { DAILY_CARD_CONTENT, getDailyCardContent } from "@/lib/daily-card-content";
import { DAILY_TEXTS } from "@/lib/interpretation/knowledge/daily";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { CARD_CATALOG } from "@/lib/card-catalog";

const cardsById = new Map(CARD_CATALOG.map((card) => [card.id, card]));

describe("authoritative daily card content", () => {
  it("provides one complete, distinct authored daily interpretation for every card", () => {
    expect(Object.keys(DAILY_CARD_CONTENT).map(Number).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 36 }, (_, index) => index + 1),
    );
    const headlines = new Set<string>();
    const interpretations = new Set<string>();
    const focuses = new Set<string>();
    for (let id = 1; id <= 36; id += 1) {
      const content = getDailyCardContent(id);
      const card = cardsById.get(id);
      expect(content, `card ${id}`).not.toBeNull();
      expect(card, `card ${id}`).toBeDefined();
      expect(content!.id).toBe(id);
      expect(content!.title).toBe(`The ${card!.name}`);
      expect(content!.keywords).toHaveLength(3);
      expect(content!.keywords.every((keyword) => keyword.trim().length > 2)).toBe(true);
      expect(content!.headline.trim().length).toBeGreaterThan(8);
      const words = content!.interpretation.split(/\s+/).filter(Boolean).length;
      expect(words, `card ${id} interpretation words`).toBeGreaterThanOrEqual(40);
      expect(words, `card ${id} interpretation words`).toBeLessThanOrEqual(65);
      expect(`${content!.headline} ${content!.interpretation}`).toMatch(/today/i);
      expect(content!.interpretation).not.toMatch(
        /the card drawn for today|because this is a one-card draw|keep the day's emphasis|algorithm|one-card draw/i,
      );
      expect(content!.focus.trim().length).toBeGreaterThan(12);
      headlines.add(content!.headline);
      interpretations.add(content!.interpretation);
      focuses.add(content!.focus);
    }
    expect(headlines.size).toBe(36);
    expect(interpretations.size).toBe(36);
    expect(focuses.size).toBe(36);
    expect(getDailyCardContent(0)).toBeNull();
    expect(getDailyCardContent(37)).toBeNull();
  });

  it("keeps the supplied editorial examples and their traditional tone", () => {
    const heart = getDailyCardContent(24)!;
    expect(heart.title).toBe("The Heart");
    expect(heart.keywords).toEqual(["Love", "Affection", "Connection"]);
    expect(heart.headline).toBe("Make room for what you love.");
    expect(heart.interpretation).toContain(
      "A small gesture of affection may mean more than an elaborate declaration.",
    );
    expect(heart.focus).toBe("Express something you might otherwise leave unsaid.");

    const clouds = getDailyCardContent(6)!;
    expect(clouds.headline).toBe("Not everything needs an answer today.");
    expect(clouds.interpretation).toContain(
      "A little distance may help you see the situation more clearly.",
    );
    expect(clouds.focus).toBe("Avoid making important decisions based on assumptions.");

    const coffin = getDailyCardContent(8)!;
    expect(coffin.headline).toBe("Allow something to come to rest.");
    expect(coffin.focus).toBe(
      "Give yourself permission to let go of something that no longer serves a purpose.",
    );

    const cross = getDailyCardContent(36)!;
    expect(cross.interpretation).toMatch(/burden|duty|difficult/i);
    expect(cross.interpretation).not.toMatch(/amazing|wonderful|perfect|guaranteed/i);
  });

  it("uses the same content for the knowledge bank and the native daily narrative", async () => {
    for (let id = 1; id <= 36; id += 1) {
      const content = DAILY_CARD_CONTENT[id]!;
      expect(DAILY_TEXTS[`daily.${id}`]).toBe(content.interpretation);
      const reading = await buildNativeReading({
        spreadId: "daily-card",
        question: "What does today hold for me?",
        cardIds: [id],
      });
      expect(reading.answer).toBe(`${content.headline} ${content.interpretation}`);
      expect(reading.reading).toContain(content.title);
      expect(reading.reading).toContain(content.headline);
      expect(reading.reading).toContain(content.interpretation);
      expect(reading.reading).toContain(content.focus);
      expect(reading.reading).not.toMatch(
        /the card drawn for today|because this is a one-card draw|keep the day's emphasis/i,
      );
      expect(reading.plan.analysis.understandingSource).toBe("native-predefined");
    }
  });
});
