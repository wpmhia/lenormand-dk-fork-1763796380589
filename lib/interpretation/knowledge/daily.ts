import { DAILY_CARD_CONTENT } from "../../daily-card-content";

/** Derived from the single authoritative daily-card content source. */
export const DAILY_TEXTS: Record<string, string> = Object.fromEntries(
  Object.values(DAILY_CARD_CONTENT).map((entry) => [
    `daily.${entry.id}`,
    entry.interpretation,
  ]),
);
