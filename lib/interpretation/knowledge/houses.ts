export interface HouseDefinition {
  house: number;
  cardName: string;
  theme: string;
  text: string;
}

export const HOUSE_DEFINITIONS: HouseDefinition[] = [
  { house: 1, cardName: "Rider", theme: "news and movement", text: "News and messages live in this house. Whatever falls here is arriving or on its way." },
  { house: 2, cardName: "Clover", theme: "small luck and chance", text: "This house deals in small chances. Whatever falls here carries a modest, time-sensitive quality." },
  { house: 3, cardName: "Ship", theme: "journeys and distance", text: "Distance is the theme here. Whatever falls here reaches across space or moves between worlds." },
  { house: 4, cardName: "House", theme: "home and family", text: "Home grounds this house. Whatever falls here touches the foundations of daily life." },
  { house: 5, cardName: "Tree", theme: "health and slow growth", text: "Slow growth belongs here. Whatever falls here develops over time, for better or worse." },
  { house: 6, cardName: "Clouds", theme: "doubt and confusion", text: "Doubt rules this house. Whatever falls here is not yet clear, to itself or to others." },
  { house: 7, cardName: "Snake", theme: "complication and desire", text: "Detours belong to this house. Whatever falls here rarely takes the straight path." },
  { house: 8, cardName: "Coffin", theme: "endings and rest", text: "Chapters close here. Whatever falls here is ending, pausing or withdrawing." },
  { house: 9, cardName: "Bouquet", theme: "gifts and pleasantness", text: "Kindness arrives in this house. Whatever falls here comes with grace." },
  { house: 10, cardName: "Scythe", theme: "sudden decisions and cuts", text: "This house cuts sharply. Whatever falls here is decisive and quick." },
  { house: 11, cardName: "Whip", theme: "conflict and repetition", text: "Friction repeats here. Whatever falls here is contested or rehearsed." },
  { house: 12, cardName: "Birds", theme: "conversation and nerves", text: "Talk fills this house. Whatever falls here is being discussed, with nerves attached." },
  { house: 13, cardName: "Child", theme: "beginnings and smallness", text: "Beginnings live here. Whatever falls here is young in some way." },
  { house: 14, cardName: "Fox", theme: "work and self-interest", text: "Work and interest meet here. Whatever falls here serves a livelihood or a hidden purpose." },
  { house: 15, cardName: "Bear", theme: "strength and resources", text: "Weight and provision belong here. Whatever falls here has backing behind it." },
  { house: 16, cardName: "Stars", theme: "hope and direction", text: "Direction is visible here. Whatever falls here points toward something larger." },
  { house: 17, cardName: "Stork", theme: "change and movement", text: "Change moves through this house. Whatever falls here is shifting." },
  { house: 18, cardName: "Dog", theme: "friendship and loyalty", text: "Companionship holds here. Whatever falls here is supported by loyalty." },
  { house: 19, cardName: "Tower", theme: "institutions and boundaries", text: "Structure defines this house. Whatever falls here stands within walls or apart from them." },
  { house: 20, cardName: "Garden", theme: "public and social life", text: "The public eye watches here. Whatever falls here is seen by others." },
  { house: 21, cardName: "Mountain", theme: "obstacles and delay", text: "Resistance meets everything here. Whatever falls here stands before a climb." },
  { house: 22, cardName: "Paths", theme: "choices and alternatives", text: "A fork stands in this house. Whatever falls here must choose a direction." },
  { house: 23, cardName: "Mice", theme: "erosion and worry", text: "Erosion works quietly here. Whatever falls here is being nibbled at." },
  { house: 24, cardName: "Heart", theme: "love and feelings", text: "Feeling is the register here. Whatever falls here is felt, not just known." },
  { house: 25, cardName: "Ring", theme: "commitment and agreements", text: "Promises bind here. Whatever falls here is tied to an agreement." },
  { house: 26, cardName: "Book", theme: "knowledge and secrets", text: "Not everything is open here. Whatever falls here holds or seeks knowledge." },
  { house: 27, cardName: "Letter", theme: "documents and messages", text: "Writing lives here. Whatever falls here exists on paper or soon will." },
  { house: 28, cardName: "Man", theme: "a man in the situation", text: "His house. Whatever falls here reads through the man in the situation." },
  { house: 29, cardName: "Woman", theme: "a woman in the situation", text: "Her house. Whatever falls here reads through the woman in the situation." },
  { house: 30, cardName: "Lily", theme: "peace and maturity", text: "Calm settles here. Whatever falls here is settling into maturity." },
  { house: 31, cardName: "Sun", theme: "success and vitality", text: "Brightness belongs here. Whatever falls here shines or heads toward it." },
  { house: 32, cardName: "Moon", theme: "recognition and mood", text: "Recognition runs deep here. Whatever falls here is honoured or strongly felt." },
  { house: 33, cardName: "Key", theme: "solutions and importance", text: "Doors open here. Whatever falls here unlocks things or decides them." },
  { house: 34, cardName: "Fish", theme: "money and flow", text: "Resources flow here. Whatever falls here has financial substance." },
  { house: 35, cardName: "Anchor", theme: "stability and work", text: "Endurance anchors here. Whatever falls here holds fast." },
  { house: 36, cardName: "Cross", theme: "burdens and duty", text: "Weight is carried here. Whatever falls here bears a load that cannot be put down." },
];

export const HOUSE_TEXTS: Record<string, string> = Object.fromEntries(
  HOUSE_DEFINITIONS.map((h) => [`house.${h.house}`, `${h.text} ${h.theme.charAt(0).toUpperCase() + h.theme.slice(1)} colour what lands in it.`]),
);

export const HOUSE_CARD_ADVERB: Record<string, string> = {
  "supportive.in.obstructive": "against the grain of",
  "supportive.in.supportive": "happily within",
  "challenging.in.supportive": "uninvited in",
  "challenging.in.obstructive": "doubly resisted in",
  "neutral.in.supportive": "carried along in",
  "neutral.in.obstructive": "slowed within",
  "supportive.in.neutral": "at work in",
  "challenging.in.neutral": "at work in",
  "neutral.in.neutral": "resting in",
  "supportive.in.challenging": "out of place in",
  "neutral.in.challenging": "adrift in",
  "challenging.in.challenging": "compounding in",
};
