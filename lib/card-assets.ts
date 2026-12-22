/**
 * Authoritative asset registry for the default Lenormand deck.
 * Faces are keyed by canonical card id; all face-down cards share one back.
 */
export const DECK_ID = "victorian";
export const DECK_ASSET_ROOT = "/images/deck/victorian";
export const CARD_BACK_URL = `${DECK_ASSET_ROOT}/card-back.webp`;

export const CARD_FACE_FILES: Readonly<Record<number, string>> = {
  1: "01-rider.webp",
  2: "02-clover.webp",
  3: "03-ship.webp",
  4: "04-house.webp",
  5: "05-tree.webp",
  6: "06-clouds.webp",
  7: "07-snake.webp",
  8: "08-coffin.webp",
  9: "09-bouquet.webp",
  10: "10-scythe.webp",
  11: "11-whip.webp",
  12: "12-birds.webp",
  13: "13-child.webp",
  14: "14-fox.webp",
  15: "15-bear.webp",
  16: "16-stars.webp",
  17: "17-stork.webp",
  18: "18-dog.webp",
  19: "19-tower.webp",
  20: "20-garden.webp",
  21: "21-mountain.webp",
  22: "22-paths.webp",
  23: "23-mice.webp",
  24: "24-heart.webp",
  25: "25-ring.webp",
  26: "26-book.webp",
  27: "27-letter.webp",
  28: "28-man.webp",
  29: "29-woman.webp",
  30: "30-lily.webp",
  31: "31-sun.webp",
  32: "32-moon.webp",
  33: "33-key.webp",
  34: "34-fish.webp",
  35: "35-anchor.webp",
  36: "36-cross.webp",
};

export const CARD_FACE_REVISIONS: Readonly<Record<number, string>> = {
  28: "dd3edc7fe786",
  29: "c12ae3b34906",
};

export const CARD_FACE_URLS: Readonly<Record<number, string>> = Object.fromEntries(
  Object.entries(CARD_FACE_FILES).map(([id, file]) => {
    const base = `${DECK_ASSET_ROOT}/cards/${file}`;
    const revision = CARD_FACE_REVISIONS[Number(id)];
    return [Number(id), revision ? `${base}?v=${revision}` : base];
  }),
);

export function getCardFaceUrl(cardId: number): string {
  return CARD_FACE_URLS[cardId] ?? CARD_BACK_URL;
}

export const CARD_ASSETS = {
  deckId: DECK_ID,
  cardBack: CARD_BACK_URL,
  faces: CARD_FACE_URLS,
  getFace: getCardFaceUrl,
} as const;
