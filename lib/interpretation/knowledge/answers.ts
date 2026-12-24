import type { QuestionSubject } from "../schema";

/** The subject the answer speaks about, in the words of the question's life area. */
export const SUBJECT_PHRASES: Record<QuestionSubject | "daily", string> = {
  love: "the relationship",
  marriage: "the commitment",
  attraction: "the attraction between you",
  communication: "the conversation",
  family: "the family matter",
  friendship: "the friendship",
  career: "the work matter",
  business: "the business",
  money: "the money matter",
  housing: "the housing matter",
  education: "the studies",
  travel: "the journey",
  development: "the path you are on",
  health: "the health matter",
  decisions: "the decision",
  general: "the situation",
  daily: "today",
};
