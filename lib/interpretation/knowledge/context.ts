import type { QuestionSubject } from "../schema";
import { CARD_PROFILES } from "./cards";

/**
 * Context identifies the life area a reading is applied to. It never replaces the
 * documented traditional meaning of a card; card semantics remain the same in every domain.
 */
export type MeaningDomain =
  | "relationships"
  | "marriage"
  | "attraction"
  | "friendship"
  | "family"
  | "communication"
  | "career"
  | "business"
  | "money"
  | "housing"
  | "education"
  | "travel"
  | "wellbeing"
  | "decisions"
  | "general";

export interface ContextualCardMeaning {
  /** The card's traditional themes, stated as a noun phrase. */
  noun: string;
  /** The same documented themes stated as a clause. */
  clause: string;
}

export type CardContextMap = {
  general: ContextualCardMeaning;
} & Partial<Record<Exclude<MeaningDomain, "general">, ContextualCardMeaning>>;

export function meaningDomain(subject: QuestionSubject | null | undefined): MeaningDomain {
  switch (subject) {
    case "love":
      return "relationships";
    case "attraction":
      return "attraction";
    case "marriage":
      return "marriage";
    case "friendship":
      return "friendship";
    case "family":
      return "family";
    case "communication":
      return "communication";
    case "career":
      return "career";
    case "business":
      return "business";
    case "money":
      return "money";
    case "housing":
      return "housing";
    case "education":
      return "education";
    case "travel":
      return "travel";
    case "health":
    case "development":
      return "wellbeing";
    case "decisions":
      return "decisions";
    default:
      return "general";
  }
}

export const DOMAIN_LABELS: Record<MeaningDomain, string> = {
  relationships: "love and relationships",
  marriage: "marriage and commitment",
  attraction: "attraction and intimacy",
  friendship: "friendship",
  family: "family and home life",
  communication: "communication",
  career: "work and career",
  business: "business",
  money: "money and resources",
  housing: "home and housing",
  education: "study and learning",
  travel: "travel and distance",
  wellbeing: "health and personal wellbeing",
  decisions: "choices and decisions",
  general: "the situation",
};

export function contextualMeaning(
  cardId: number,
  _domain: MeaningDomain,
): ContextualCardMeaning {
  const profile = CARD_PROFILES[cardId];
  if (!profile) {
    return { noun: "its documented themes", clause: "the card's documented themes remain open" };
  }
  const concepts = profile.concepts.slice(0, 3).join(", ");
  return {
    noun: concepts,
    clause: `${profile.name} carries its documented themes of ${concepts}`,
  };
}

/** Generated compatibility view: one traditional entry per card, no domain inventions. */
export const CARD_CONTEXT: Record<number, CardContextMap> = Object.fromEntries(
  Object.keys(CARD_PROFILES).map((id) => [
    Number(id),
    { general: contextualMeaning(Number(id), "general") },
  ]),
);
