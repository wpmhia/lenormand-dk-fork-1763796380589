import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  getSwipeDirection,
  wrapCardIndex,
  LIGHTBOX_MAX_ZOOM,
  LIGHTBOX_MIN_ZOOM,
} from "@/components/CardLightbox";
import { CANONICAL_PAIRS } from "@/lib/card-catalog";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("reusable card artwork lightbox", () => {
  it("wraps previous/next navigation across a card list", () => {
    expect(wrapCardIndex(0, -1, 36)).toBe(35);
    expect(wrapCardIndex(35, 1, 36)).toBe(0);
    expect(wrapCardIndex(2, 1, 3)).toBe(0);
    expect(wrapCardIndex(0, 1, 1)).toBe(0);
    expect(wrapCardIndex(0, 1, 0)).toBe(0);
  });

  it("only treats clear horizontal swipes as card navigation", () => {
    expect(getSwipeDirection({ x: 200, y: 100 }, { x: 120, y: 110 })).toBe(1);
    expect(getSwipeDirection({ x: 100, y: 100 }, { x: 190, y: 95 })).toBe(-1);
    expect(getSwipeDirection({ x: 100, y: 100 }, { x: 149, y: 100 })).toBe(0);
    expect(getSwipeDirection({ x: 100, y: 100 }, { x: 140, y: 100 })).toBe(0);
    expect(getSwipeDirection({ x: 100, y: 100 }, { x: 140, y: 180 })).toBe(0);
    expect(getSwipeDirection({ x: 100, y: 100 }, { x: 130, y: 130 })).toBe(0);
  });

  it("provides zoom, keyboard navigation, escape, and touch handlers", () => {
    const source = read("components/CardLightbox.tsx");
    expect(existsSync(resolve(root, "components/CardArtworkButton.tsx"))).toBe(true);
    expect(source).toContain("ArrowLeft");
    expect(source).toContain("ArrowRight");
    expect(source).toContain("<Dialog");
    expect(source).toContain("onOpenChange");
    expect(source).toContain("Zoom in");
    expect(source).toContain("Zoom out");
    expect(source).toContain("LIGHTBOX_MAX_ZOOM");
    expect(LIGHTBOX_MAX_ZOOM).toBeGreaterThan(LIGHTBOX_MIN_ZOOM);
    expect(source).toContain("onTouchStart");
    expect(source).toContain("onTouchEnd");
    expect(source).toContain("object-contain");
    expect(source).toContain("getCardFaceUrl");
    expect(source).not.toMatch(/object-cover/);
    expect(source).not.toContain("rounded-2xl");
  });

  it("is wired through the library, detail, results, daily card and history", () => {
    expect(read("components/CardArtworkButton.tsx")).toContain("CardLightbox");
    expect(read("components/CardArtworkButton.tsx")).toContain("stopPropagation");
    expect(read("components/Card.tsx")).toContain("previewCards");
    expect(read("app/cards/CardsClient.tsx")).toContain("previewCards={filteredCardsMemo}");
    expect(read("app/cards/[id]/CardDetailClient.tsx")).toContain("CardArtworkButton");
    expect(read("components/ReadingViewer.tsx")).toContain("CardArtworkButton");
    expect(read("components/DailyCardModal.tsx")).toContain("CardArtworkButton");
    expect(read("app/history/page.tsx")).toContain("CardArtworkButton");
    expect(read("app/HomeClient.tsx")).toContain("CardArtworkButton");
    expect(read("app/learn/card-meanings/[id]/page.tsx")).toContain("CardDetailClient");
    expect(read("app/cards/[id]/CardDetailClient.tsx")).toContain("CardArtworkButton");
    expect(read("app/learn/practice/page.tsx")).toContain("CardArtworkButton");
    expect(read("app/learn/case-studies/page.tsx")).toContain("CardArtworkButton");
    expect(read("app/learn/flashcards/page.tsx")).toContain("CardArtworkButton");
  });
});

describe("card detail layout and pair information", () => {
  const detail = read("app/cards/[id]/CardDetailClient.tsx");
  const sections = read("components/CardDetailSections.tsx");

  it("places larger artwork left of the card information on desktop", () => {
    expect(detail).toContain("lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]");
    expect(detail).toContain("lg:max-w-[380px]");
    expect(detail).toContain("CardArtworkButton");
    expect(detail).toContain("Core keywords");
    expect(detail).toContain("card.uprightMeaning");
  });

  it("does not repeat the general meaning or render empty aspect sections", () => {
    expect(detail).toContain("meaning.general.trim() !== card.uprightMeaning.trim()");
    expect(detail).toContain("hasAdditionalMeanings");
    expect(detail).not.toContain("card.combos || []");
  });

  it("uses the canonical source-reviewed pair registry and labels native-derived readings separately", () => {
    expect(CANONICAL_PAIRS).toEqual([]);
    expect(detail).toContain("CANONICAL_PAIRS");
    expect(detail).toContain("sourceReviewedCombos");
    expect(detail).toContain("cardName={card.name}");
    expect(sections).toContain("Source-reviewed combinations");
    expect(sections).toContain("0 recorded");
    expect(sections).toContain("Native engine-derived interpretations");
    expect(sections).toContain("not\n            source-reviewed historical definitions");
    expect(sections).not.toContain("CURATED_PAIR_MEANINGS = [");
  });
});
