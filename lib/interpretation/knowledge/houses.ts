export interface HouseDefinition {
  house: number;
  cardName: string;
  theme: string;
  text: string;
}

export const HOUSE_DEFINITIONS: HouseDefinition[] = [
  { house: 1, cardName: "Rider", theme: "news and movement", text: "The house of news, messages and what is on its way. Whatever falls here is arriving or in motion." },
  { house: 2, cardName: "Clover", theme: "small luck and chance", text: "The house of small luck and brief opportunity. Whatever falls here has a modest, time-sensitive quality." },
  { house: 3, cardName: "Ship", theme: "journeys and distance", text: "The house of travel, distance and trade. Whatever falls here reaches across space or moves between worlds." },
  { house: 4, cardName: "House", theme: "home and family", text: "The house of home, family and belonging. Whatever falls here touches the foundations of daily life." },
  { house: 5, cardName: "Tree", theme: "health and slow growth", text: "The house of health, roots and slow development. Whatever falls here grows or declines over time." },
  { house: 6, cardName: "Clouds", theme: "doubt and confusion", text: "The house of uncertainty and doubt. Whatever falls here is not yet clear, to itself or to others." },
  { house: 7, cardName: "Snake", theme: "complication and desire", text: "The house of complication, detours and desire. Whatever falls here rarely takes the straight path." },
  { house: 8, cardName: "Coffin", theme: "endings and rest", text: "The house of endings, illness and rest. Whatever falls here is closing, pausing or withdrawing." },
  { house: 9, cardName: "Bouquet", theme: "gifts and pleasantness", text: "The house of gifts, invitations and pleasant things. Whatever falls here comes with grace." },
  { house: 10, cardName: "Scythe", theme: "sudden decisions and cuts", text: "The house of sudden cuts, decisions and risk. Whatever falls here is sharp-edged and decisive." },
  { house: 11, cardName: "Whip", theme: "conflict and repetition", text: "The house of arguments, repetition and effort. Whatever falls here is contested or rehearsed." },
  { house: 12, cardName: "Birds", theme: "conversation and nerves", text: "The house of conversation, chatter and nervousness. Whatever falls here is talked about." },
  { house: 13, cardName: "Child", theme: "beginnings and smallness", text: "The house of children, beginnings and small things. Whatever falls here is young in some way." },
  { house: 14, cardName: "Fox", theme: "work and self-interest", text: "The house of work, cunning and self-interest. Whatever falls here serves a livelihood or a hidden purpose." },
  { house: 15, cardName: "Bear", theme: "strength and resources", text: "The house of strength, resources and authority. Whatever falls here has weight or backing." },
  { house: 16, cardName: "Stars", theme: "hope and direction", text: "The house of hope, guidance and clear aims. Whatever falls here points toward something larger." },
  { house: 17, cardName: "Stork", theme: "change and movement", text: "The house of change, relocation and new cycles. Whatever falls here is shifting." },
  { house: 18, cardName: "Dog", theme: "friendship and loyalty", text: "The house of friends and loyalty. Whatever falls here is supported by companionship." },
  { house: 19, cardName: "Tower", theme: "institutions and boundaries", text: "The house of institutions, authority and isolation. Whatever falls here stands within structure or apart from it." },
  { house: 20, cardName: "Garden", theme: "public and social life", text: "The house of public life, community and gatherings. Whatever falls here is visible to others." },
  { house: 21, cardName: "Mountain", theme: "obstacles and delay", text: "The house of obstacles and delay. Whatever falls here meets resistance or stands before a climb." },
  { house: 22, cardName: "Paths", theme: "choices and alternatives", text: "The house of choices and alternatives. Whatever falls here stands at a fork." },
  { house: 23, cardName: "Mice", theme: "erosion and worry", text: "The house of erosion, worry and small losses. Whatever falls here is being nibbled at." },
  { house: 24, cardName: "Heart", theme: "love and feelings", text: "The house of love and emotional matters. Whatever falls here is felt." },
  { house: 25, cardName: "Ring", theme: "commitment and agreements", text: "The house of commitments, contracts and bonds. Whatever falls here is tied to a promise." },
  { house: 26, cardName: "Book", theme: "knowledge and secrets", text: "The house of knowledge, study and what is not yet known. Whatever falls here holds or seeks information." },
  { house: 27, cardName: "Letter", theme: "documents and messages", text: "The house of letters, documents and information. Whatever falls here exists in writing or is about to." },
  { house: 28, cardName: "Man", theme: "a man in the matter", text: "The house of the man in the matter. Whatever falls here concerns him or is seen through him." },
  { house: 29, cardName: "Woman", theme: "a woman in the matter", text: "The house of the woman in the matter. Whatever falls here concerns her or is seen through her." },
  { house: 30, cardName: "Lily", theme: "peace and maturity", text: "The house of peace, maturity and integrity. Whatever falls here is settled or settling." },
  { house: 31, cardName: "Sun", theme: "success and vitality", text: "The house of success, vitality and clarity. Whatever falls here is bright or heading toward brightness." },
  { house: 32, cardName: "Moon", theme: "recognition and mood", text: "The house of recognition, reputation and feeling. Whatever falls here is honoured or deeply felt." },
  { house: 33, cardName: "Key", theme: "solutions and importance", text: "The house of solutions and certainty. Whatever falls here opens things or is decisive." },
  { house: 34, cardName: "Fish", theme: "money and flow", text: "The house of money, business and flow. Whatever falls here has financial substance." },
  { house: 35, cardName: "Anchor", theme: "stability and work", text: "The house of stability, work and endurance. Whatever falls here holds fast." },
  { house: 36, cardName: "Cross", theme: "burdens and duty", text: "The house of burdens, hardship and duty. Whatever falls here carries weight." },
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
