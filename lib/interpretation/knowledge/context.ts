import type { CardProfile, QuestionSubject, SemanticEffect } from "../schema";
import { CARD_PROFILES } from "./cards";

/**
 * Contextual card semantics.
 *
 * A card keeps its traditional core, but what it *means* in a reading depends on the
 * life domain of the question. These are structured semantic units, not finished
 * paragraphs: the contextual interpreter combines them with the relation between the
 * drawn cards and the grammar of the narrative layer.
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
  /** A noun phrase that can stand as "what the card brings". */
  noun: string;
  /** A complete lower-case clause describing the card's action in this domain. */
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

export const CARD_CONTEXT: Record<number, CardContextMap> = {
  1: {
    general: { noun: "news, a message or a new arrival", clause: "news or a visitor sets something in motion" },
    relationships: { noun: "a message, a visit or a step toward contact", clause: "contact or a new arrival changes the emotional distance" },
    communication: { noun: "a message, reply or piece of news", clause: "word arrives and moves the conversation forward" },
    career: { noun: "news about work, an interview or a new role", clause: "a work message or opportunity sets things moving" },
    business: { noun: "news about a deal, client or venture", clause: "a commercial message or visitor moves the business forward" },
    housing: { noun: "news about a property, viewing or move", clause: "word about housing or a move arrives" },
    travel: { noun: "a journey, departure or arrival", clause: "movement or travel sets the pace" },
  },
  2: {
    general: { noun: "a small chance or brief piece of luck", clause: "a modest opening appears and may not stay long" },
    relationships: { noun: "a brief warm moment, invitation or light opportunity", clause: "a small pleasant opening lightens the connection" },
    career: { noun: "a modest chance or timely opening at work", clause: "a small opportunity appears and rewards quick attention" },
    business: { noun: "a small commercial opening or lucky contact", clause: "a modest chance favours a timely move" },
    money: { noun: "a small gain or brief financial relief", clause: "a modest sum or small economy eases the pressure" },
    housing: { noun: "a lucky opening in the property search or move", clause: "a small favourable chance touches the housing situation" },
    decisions: { noun: "a short window of opportunity", clause: "a brief chance gives one option a lighter opening" },
  },
  3: {
    general: { noun: "distance, movement or a pull toward something far off", clause: "the situation reaches beyond its present place" },
    relationships: { noun: "distance, longing or a partner who is far away", clause: "distance shapes the bond and keeps something out of reach" },
    career: { noun: "a role or opportunity at a distance", clause: "work or a professional prospect pulls beyond the present setting" },
    business: { noun: "trade, a distant market or a venture reaching outward", clause: "commerce or a distant opportunity moves the business" },
    housing: { noun: "a move to another place or a distant property", clause: "relocation or distance from the current home is in view" },
    travel: { noun: "a journey, departure or travel across distance", clause: "travel or a journey away from home sets the movement" },
  },
  4: {
    general: { noun: "home, familiar surroundings or a need for security", clause: "the situation rests on domestic life and what feels secure" },
    relationships: { noun: "home life, familiar surroundings or a need for security", clause: "the bond is tied to shared domestic life and a sense of safety" },
    family: { noun: "the family home, familiar surroundings or household base", clause: "family life and the household stand at the centre" },
    housing: { noun: "the property, household or place of residence", clause: "the home itself and the security it offers are in view" },
    money: { noun: "household expenses or property security", clause: "domestic costs and the security of the home shape the finances" },
    career: { noun: "a secure role or a home-based working life", clause: "work is tied to stability and a secure base" },
  },
  5: {
    general: { noun: "slow growth, rootedness or a long duration", clause: "what is happening develops steadily and cannot be rushed" },
    relationships: { noun: "slow growth or deep roots in the bond", clause: "the connection develops patiently and is not moved quickly" },
    family: { noun: "family roots, health or a long family history", clause: "what belongs to the family grows slowly and runs deep" },
    housing: { noun: "a settled home or a long-term property matter", clause: "the home situation is stable but slow to change" },
    wellbeing: { noun: "health, stamina or a slow recovery of energy", clause: "wellbeing develops gradually and needs patience" },
  },
  6: {
    general: { noun: "doubt, confusion or an unclear picture", clause: "the facts or feelings in this situation are still obscured" },
    relationships: { noun: "uncertainty about where things stand", clause: "the bond is clouded by doubt and an unclear sense of direction" },
    communication: { noun: "an unclear message or a conversation left in the fog", clause: "what is being said is ambiguous or not yet understood" },
    career: { noun: "confusion about a role or professional direction", clause: "the work situation is hard to read clearly" },
    money: { noun: "unclear finances or uncertainty about money", clause: "the financial picture is still obscured" },
    housing: { noun: "doubt about a property or an uncertain move", clause: "the housing situation lacks a clear answer for now" },
    decisions: { noun: "uncertainty that makes the choice harder", clause: "the options are difficult to see clearly" },
  },
  7: {
    general: { noun: "a complication, a detour or a winding desire", clause: "the straight path is blocked by something indirect or complicated" },
    relationships: { noun: "complication, jealousy or a winding desire", clause: "the bond takes a complicated turn and trust has to be watched" },
    career: { noun: "workplace politics or a professional detour", clause: "the career path bends through complication or rivalry" },
    business: { noun: "a complicated deal or a hidden interest", clause: "the business route is indirect and motives deserve scrutiny" },
    money: { noun: "a complicated obligation or a quiet financial drain", clause: "money is entangled in something indirect" },
    decisions: { noun: "a tempting detour rather than a direct choice", clause: "the decision carries a complication that is not obvious at first" },
  },
  8: {
    general: { noun: "an ending, a pause or a withdrawal", clause: "a chapter is closing or energy is withdrawing" },
    relationships: { noun: "an ending, emotional withdrawal or a long pause", clause: "the connection is closing a chapter or going quiet" },
    career: { noun: "a role ending or a professional pause", clause: "a work chapter is closing or being set aside" },
    business: { noun: "a venture closing or a deal coming to an end", clause: "a commercial chapter is ending or pausing" },
    money: { noun: "a financial loss or an account closing", clause: "the flow of money is stopping or being cut back" },
    housing: { noun: "a home chapter ending or a property being closed", clause: "the current home situation is coming to an end" },
    wellbeing: { noun: "a low-energy period or a need for rest", clause: "energy is withdrawn and rest is needed" },
  },
  9: {
    general: { noun: "a gift, an invitation or a conciliatory gesture", clause: "something kind, pleasant or conciliatory is offered" },
    communication: { noun: "a gift, an invitation or a conciliatory gesture", clause: "a warm, conciliatory gesture eases the exchange" },
    relationships: { noun: "affection, an invitation or a conciliatory gesture", clause: "warmth is shown through a generous, conciliatory or pleasant act" },
    career: { noun: "recognition, a welcome offer or a pleasant opening", clause: "work brings a welcome sign of appreciation or invitation" },
    business: { noun: "a pleasant deal, client or offer", clause: "the business receives a gracious opening" },
    money: { noun: "a modest gift, bonus or pleasant financial surprise", clause: "a small material kindness improves the picture" },
    housing: { noun: "a pleasing home or a welcome invitation", clause: "the home or move carries a pleasant quality" },
  },
  10: {
    general: { noun: "a sudden decision, a sharp cut or a risk", clause: "something is ended or decided abruptly" },
    relationships: { noun: "a sharp decision or a sudden break", clause: "the bond faces an abrupt choice or cut" },
    communication: { noun: "a sharp cut or interruption in contact", clause: "contact is cut off or interrupted abruptly" },
    career: { noun: "a sudden dismissal or decisive professional move", clause: "work is cut or decided quickly" },
    business: { noun: "a quick cut or decisive deal", clause: "the business faces a sharp decision or severance" },
    money: { noun: "a sudden expense or a decisive financial cut", clause: "money is cut or committed in a single stroke" },
    housing: { noun: "an abrupt decision about the home or property", clause: "the housing situation is settled or severed suddenly" },
    decisions: { noun: "a decisive cut through hesitation", clause: "the decision is made sharply rather than gradually" },
  },
  11: {
    general: { noun: "conflict, repeated effort or friction", clause: "the situation is contested or repeated under strain" },
    relationships: { noun: "repeated arguments or emotional friction", clause: "the bond is tested by recurring tension" },
    communication: { noun: "a heated exchange or recurring argument", clause: "the conversation keeps returning to the same friction" },
    career: { noun: "pressure, conflict or repeated effort at work", clause: "work demands persistence and tolerance for friction" },
    business: { noun: "a dispute or demanding pace", clause: "the business faces conflict or repeated pressure" },
    money: { noun: "recurring bills or financial strain", clause: "the same expense or pressure keeps returning" },
    family: { noun: "repeat friction at home", clause: "the same conflict resurfaces within the family" },
  },
  12: {
    general: { noun: "conversation, chatter or nervous talk", clause: "the situation is being discussed, with some anxiety attached" },
    relationships: { noun: "a conversation, nervous talk or a couple's exchange", clause: "talk and nerves run through the relationship" },
    communication: { noun: "a nervous conversation, a message or a piece of chatter", clause: "words are exchanged, though the talk may be restless or anxious" },
    career: { noun: "workplace talk, an interview or a meeting", clause: "conversation shapes the work situation" },
    business: { noun: "negotiation or market chatter", clause: "the business is discussed and negotiated" },
    housing: { noun: "conversations about a move or property", clause: "the housing situation is being talked through" },
  },
  13: {
    general: { noun: "a new beginning, something small or inexperience", clause: "something starts young and needs room to grow" },
    relationships: { noun: "a fresh start or something still young in the bond", clause: "the connection is beginning a new and unformed stage" },
    communication: { noun: "a simple, brief or uncomplicated message", clause: "communication stays short, plain and unforced" },
    family: { noun: "a child, a new addition or a young family member", clause: "a child or a new beginning touches the family" },
    career: { noun: "a new role, junior position or fresh start at work", clause: "work begins a new and early stage" },
    business: { noun: "a startup, small venture or fresh commercial start", clause: "the business is young and still taking shape" },
    housing: { noun: "a fresh start in a home or a small move", clause: "the home situation begins a new chapter" },
    education: { noun: "a new course or early stage of study", clause: "learning begins at an early stage" },
  },
  14: {
    general: { noun: "caution, strategy or self-interest", clause: "someone is watching their own interests and keeping a careful eye on the situation" },
    relationships: { noun: "caution, suspicion or guarded self-interest", clause: "one side is watching closely and keeping something of themselves back" },
    career: { noun: "work, employment or workplace strategy", clause: "employment and careful positioning shape the work situation" },
    business: { noun: "commercial strategy or a shrewd move", clause: "the business calls for sharp strategy and guarded trust" },
    money: { noun: "careful management or self-interest around money", clause: "money is handled cautiously and with an eye to advantage" },
    housing: { noun: "a cautious look at a property or move", clause: "the housing matter invites careful inspection" },
    communication: { noun: "a guarded message or carefully chosen words", clause: "what is said is measured and not entirely open" },
  },
  15: {
    general: { noun: "strength, resources or authority", clause: "power, backing or resources are present" },
    relationships: { noun: "a protective or strong presence", clause: "a forceful or protective figure shapes the bond" },
    communication: { noun: "a firm boundary, protective strength or authority", clause: "a firm boundary, protective strength or authority shapes the exchange" },
    career: { noun: "a boss, mentor or powerful backer", clause: "authority or professional backing is in view" },
    business: { noun: "financial backing or a major client", clause: "resources and influence support the venture" },
    money: { noun: "savings, capital or a large sum", clause: "substantial resources or financial strength are present" },
    family: { noun: "a protective parent or family provider", clause: "a strong or providing figure holds the family" },
    housing: { noun: "a substantial property or strong foundation", clause: "the home rests on solid resources" },
  },
  16: {
    general: { noun: "hope, direction or clarity", clause: "the situation looks toward a larger goal or clearer horizon" },
    relationships: { noun: "hope for the bond or shared ideals", clause: "the connection is guided by hope and a shared sense of direction" },
    career: { noun: "ambition and a clear professional goal", clause: "work is pointed toward a larger aim" },
    business: { noun: "long-term vision or a guiding plan", clause: "the venture is guided by a larger idea of where it can go" },
    money: { noun: "financial hopes or long-term planning", clause: "money is viewed in the light of a future goal" },
    housing: { noun: "hope about a home or a desired location", clause: "the housing situation is oriented toward a clearer ideal" },
    education: { noun: "a clear study goal or academic guidance", clause: "study is guided by a clear aim" },
  },
  17: {
    general: { noun: "change, movement or a new phase", clause: "the situation is shifting toward a different arrangement" },
    relationships: { noun: "a change in the bond or a new phase together", clause: "the relationship is moving into a different stage" },
    career: { noun: "a job change, promotion or new professional phase", clause: "work is shifting toward a new arrangement" },
    business: { noun: "a new phase, market or direction for the venture", clause: "the business is changing shape or moving into new ground" },
    money: { noun: "a change in income or financial circumstances", clause: "the financial situation is shifting" },
    housing: { noun: "relocation, a move or a change of home", clause: "the home situation is changing place or arrangement" },
    family: { noun: "a change in the household or family pattern", clause: "the household is entering a different phase" },
  },
  18: {
    general: { noun: "trusted companionship, loyalty or dependable support", clause: "a steady ally or familiar bond is present" },
    relationships: { noun: "loyalty, trusted companionship or a dependable partner", clause: "the bond rests on trust and steady companionship" },
    communication: { noun: "friendly, dependable or respectful communication", clause: "the message is carried with loyalty, good faith and steadiness" },
    friendship: { noun: "a loyal friend or dependable support", clause: "friendship and reliability carry the connection" },
    career: { noun: "a supportive colleague or mentor", clause: "loyalty and reliable help are present at work" },
    business: { noun: "a trustworthy partner or dependable ally", clause: "the venture is supported by a reliable contact" },
    family: { noun: "trusted companionship or loyalty within the family", clause: "a family member stands dependably by" },
  },
  19: {
    general: { noun: "privacy, distance, boundaries or official structures", clause: "the situation is shaped by separation, privacy, rules or an institution" },
    relationships: { noun: "emotional distance, privacy or a defended boundary", clause: "a wall, private reserve or a stretch of distance stands between the two sides" },
    family: { noun: "privacy, boundaries or an official structure", clause: "private space, distance or formal rules shape the family matter" },
    career: { noun: "an institution, employer or hierarchy", clause: "official structures and authority shape the work situation" },
    business: { noun: "a corporate structure or formal boundary", clause: "formal rules or a large organisation govern the venture" },
    money: { noun: "a bank, institution or official financial boundary", clause: "an institution or formal rule controls the money" },
    housing: { noun: "an official building or a boundary around the home", clause: "formal ownership or boundaries define the property" },
  },
  20: {
    general: { noun: "public life, community or a wider social circle", clause: "other people and the public setting play a part" },
    relationships: { noun: "social life, friends or meeting through others", clause: "the bond is played out among other people or in public" },
    career: { noun: "a public role, network or team", clause: "colleagues and public visibility shape the work" },
    business: { noun: "clients, market or public exposure", clause: "the market and wider public determine the business picture" },
    family: { noun: "a family gathering or wider social circle", clause: "the family is seen in its wider social setting" },
    friendship: { noun: "a social circle or group activity", clause: "the friendship belongs to a wider group or community" },
  },
  21: {
    general: { noun: "an obstacle, delay or blocked path", clause: "progress is slowed or stopped for now" },
    relationships: { noun: "distance, an emotional wall or a long delay", clause: "the bond meets a blockage or a long stretch of distance" },
    career: { noun: "a blocked promotion or slow professional process", clause: "work runs into resistance or delay" },
    business: { noun: "a stalled deal or obstacle in the market", clause: "the business faces a real blockage" },
    money: { noun: "a financial block or large expense", clause: "money is held up or consumed by a heavy demand" },
    housing: { noun: "a delayed sale, move or property obstacle", clause: "the housing process is blocked or slowed" },
    wellbeing: { noun: "a slow or heavy period", clause: "energy is limited and progress feels slow" },
  },
  22: {
    general: { noun: "a choice, alternatives or a fork in the road", clause: "more than one direction is open and a decision is required" },
    relationships: { noun: "a choice about the bond or two possible directions", clause: "the connection faces a fork and a decision about where it goes" },
    career: { noun: "a career choice or alternative role", clause: "work presents more than one direction to weigh" },
    business: { noun: "two options or a strategic fork", clause: "the business faces a choice between paths" },
    money: { noun: "a financial decision or competing uses of money", clause: "money requires a choice between alternatives" },
    housing: { noun: "a choice between properties or moving and staying", clause: "the housing matter presents more than one route" },
    decisions: { noun: "the decision itself and the alternatives before you", clause: "the question turns on choosing one direction deliberately" },
  },
  23: {
    general: { noun: "erosion, worry or small ongoing loss", clause: "something is being worn down gradually" },
    relationships: { noun: "worry or small ongoing hurts in the bond", clause: "the connection is worn down by small persistent worries" },
    career: { noun: "workplace stress or eroding motivation", clause: "energy and steadiness at work are being chipped away" },
    business: { noun: "shrinking margins or small commercial losses", clause: "the venture loses ground in small repeated amounts" },
    money: { noun: "leaking money or mounting small expenses", clause: "resources are being drained in small repeated amounts" },
    housing: { noun: "deterioration or worry about a property", clause: "the home situation is worn down by small problems" },
    wellbeing: { noun: "worry, fatigue or depleted energy", clause: "energy is being drained by worry or small stresses" },
  },
  24: {
    general: { noun: "affection, emotional connection or a preference", clause: "feeling is at the centre of the situation" },
    relationships: { noun: "love, affection or an emotional connection", clause: "warmth and emotional preference shape the bond" },
    family: { noun: "love or emotional warmth within the family", clause: "family feeling is warm and close" },
    friendship: { noun: "warmth and affection in the friendship", clause: "the friendship is carried by genuine care" },
    career: { noun: "what you genuinely care about in your work", clause: "personal commitment and care shape the work" },
    business: { noun: "passion for the venture or a valued relationship", clause: "the business is driven by genuine care or loyalty" },
  },
  25: {
    general: { noun: "established routines, a commitment or an agreement", clause: "a promise, contract or repeating pattern binds the situation" },
    relationships: { noun: "commitment, a promise or a repeating routine in the bond", clause: "a promise or long-term bond frames the connection" },
    communication: { noun: "an established routine, ongoing contact or an agreement", clause: "an established routine, ongoing contact or an agreement frames the exchange" },
    marriage: { noun: "the marriage bond or a lasting commitment", clause: "formal commitment and fidelity define the situation" },
    career: { noun: "a contract, role or formal agreement", clause: "a contract or long-term understanding shapes the work" },
    business: { noun: "a partnership, deal or signed agreement", clause: "a signed deal or partnership binds the venture" },
    money: { noun: "a loan, debt or financial obligation", clause: "money is tied to a fixed obligation or agreement" },
    housing: { noun: "a purchase contract, lease or property agreement", clause: "the home or sale is tied to a formal agreement" },
    family: { noun: "a lasting family bond, routine or obligation", clause: "a lasting family tie, routine or duty binds the situation" },
    friendship: { noun: "a lasting agreement or loyalty in friendship", clause: "the friendship rests on a steady bond" },
  },
  26: {
    general: { noun: "knowledge, a secret or something not yet disclosed", clause: "part of the situation is not yet open or known" },
    relationships: { noun: "something unspoken or not yet known in the bond", clause: "the connection holds something unspoken or undisclosed" },
    career: { noun: "training, qualifications or a hidden plan", clause: "work depends on knowledge that is still being acquired or kept quiet" },
    business: { noun: "confidential information or research", clause: "the business holds information that is not yet public" },
    money: { noun: "accounts or undisclosed finances", clause: "the financial picture contains something not yet known or shared" },
    housing: { noun: "a survey, title or unknown property detail", clause: "part of the property picture still has to be uncovered" },
    education: { noun: "study, an exam or a body of learning", clause: "learning and study shape the situation" },
    communication: { noun: "information not yet shared", clause: "something important has not yet been said" },
  },
  27: {
    general: { noun: "a written message, document or information", clause: "something is being communicated in writing or on record" },
    relationships: { noun: "a message, letter or written contact", clause: "written words carry the contact or the feelings" },
    career: { noun: "a contract, application or reference", clause: "written work or a formal application shapes the situation" },
    business: { noun: "a formal document or written offer", clause: "the business moves through a written offer or document" },
    money: { noun: "a bill, statement or invoice", clause: "written financial information arrives or matters" },
    housing: { noun: "a lease, contract or official letter", clause: "a property document or written notice defines the housing picture" },
    education: { noun: "an application or exam result", clause: "written information or a result decides the next step" },
    communication: { noun: "a written message or reply", clause: "words on paper or screen carry the conversation" },
  },
  28: {
    general: { noun: "a male figure in the situation", clause: "a man's presence or role matters here" },
    relationships: { noun: "a male figure in the relationship", clause: "his role is in view without assuming what he feels or has done or fixing him as a partner" },
    family: { noun: "a man in the family or household", clause: "his place in family life is part of the picture" },
    career: { noun: "a man at work or in the professional setting", clause: "his role at work shapes the situation" },
  },
  29: {
    general: { noun: "a female figure in the situation", clause: "a woman's presence or role matters here" },
    relationships: { noun: "a female figure in the relationship", clause: "her role is in view without assuming what she feels or has done or fixing her as a partner" },
    family: { noun: "a woman in the family or household", clause: "her place in family life is part of the picture" },
    career: { noun: "a woman at work or in the professional setting", clause: "her role at work shapes the situation" },
  },
  30: {
    general: { noun: "calm, maturity or peace", clause: "the situation asks for patience and settled judgement" },
    relationships: { noun: "calm, maturity or a settled bond", clause: "the connection is seen through a patient, adult perspective" },
    communication: { noun: "calm, maturity or patient composure", clause: "calm maturity and patient composure settle the exchange" },
    family: { noun: "calm, maturity or an elder family figure", clause: "calm experience and maturity shape the family matter" },
    career: { noun: "long experience or professional maturity", clause: "work is approached with patience and seasoned judgement" },
    business: { noun: "reputation and steady practice", clause: "the venture rests on an established name and measured conduct" },
    housing: { noun: "a peaceful, long-held home", clause: "the home carries a settled and mature quality" },
    wellbeing: { noun: "rest, calm or patient care", clause: "wellbeing is supported by calm and unhurried attention" },
  },
  31: {
    general: { noun: "success, clarity or vitality", clause: "the situation brightens and energy is available" },
    relationships: { noun: "warmth, clarity or a positive turn", clause: "the bond opens into greater warmth and openness" },
    career: { noun: "success or recognition at work", clause: "work moves toward achievement and visibility" },
    business: { noun: "a bright result or growth", clause: "the venture finds momentum and clear success" },
    money: { noun: "financial gain or clarity", clause: "money matters become clearer and more favourable" },
    housing: { noun: "a bright, desirable property or successful move", clause: "the property or move comes into a good light" },
    wellbeing: { noun: "vitality and clearer energy", clause: "energy and assurance return" },
    education: { noun: "success or clarity in study", clause: "learning is confirmed by assurance and understanding" },
  },
  32: {
    general: { noun: "mood, recognition or deep feeling", clause: "emotion and recognition colour the situation" },
    relationships: { noun: "deep feeling, mood or recognition in the bond", clause: "feeling runs deep and the emotional atmosphere is significant" },
    communication: { noun: "mood, emotional preoccupation or recognition", clause: "mood or emotional preoccupation colours the exchange" },
    career: { noun: "reputation or public recognition", clause: "work is seen and judged in the light of reputation" },
    business: { noun: "the public mood or brand reputation", clause: "the market's feelings and the venture's image matter" },
    money: { noun: "emotional spending or fluctuating finances", clause: "the financial mood rises and falls with feeling" },
    housing: { noun: "the mood of a home or a private setting", clause: "the home carries a strong emotional atmosphere" },
    family: { noun: "family feelings or intuition", clause: "unspoken feeling runs through the family" },
  },
  33: {
    general: { noun: "a solution, an opening or a certainty", clause: "a way through exists and something important unlocks" },
    relationships: { noun: "a breakthrough or commitment that opens the bond", clause: "something previously stuck begins to open" },
    career: { noun: "the crucial opening or decisive qualification", clause: "a key opportunity or qualification opens the way at work" },
    business: { noun: "the key deal or decisive advantage", clause: "one crucial factor unlocks the commercial situation" },
    money: { noun: "a solution or access to funds", clause: "a way through the financial difficulty appears" },
    housing: { noun: "the key to a property or a successful agreement", clause: "the housing matter finds its decisive opening" },
    wellbeing: { noun: "a turning point or useful support", clause: "a helpful opening or support makes the difference" },
    education: { noun: "the key insight or a pass mark", clause: "a decisive piece of understanding opens the way" },
  },
  34: {
    general: { noun: "resources, flow or material exchange", clause: "resources are moving and material matters are in play" },
    relationships: { noun: "resources, give-and-take or a sense of flow in the bond", clause: "the bond is shaped by practical exchange and how freely things move between the two sides" },
    career: { noun: "income or a profitable role", clause: "work is tied to income and material return" },
    business: { noun: "trade, revenue or clients", clause: "commerce and revenue flow through the business" },
    money: { noun: "money, cash flow or assets", clause: "money and material resources are moving" },
    housing: { noun: "the sale price, mortgage or financial side of a home", clause: "money determines the housing picture" },
    family: { noun: "shared resources or family finances", clause: "family resources and shared money are in view" },
  },
  35: {
    general: { noun: "stability, persistence or security", clause: "something is being held steady or made to last" },
    relationships: { noun: "steadiness and commitment", clause: "the bond is anchored in reliability and staying power" },
    career: { noun: "stable work, a long-term role or security", clause: "work rests on persistence and a settled position" },
    business: { noun: "a reliable venture or long-term agreement", clause: "the business is built on stability and endurance" },
    money: { noun: "savings and financial security", clause: "money is held steady and protected" },
    housing: { noun: "a settled home or a long-term move", clause: "the home situation is anchored and stable" },
    wellbeing: { noun: "steady habits or lasting support", clause: "wellbeing is built on routine and persistence" },
    family: { noun: "family stability or a lasting obligation", clause: "family life rests on steadiness and duty" },
  },
  36: {
    general: { noun: "a burden, duty or hardship", clause: "a weight must be carried and cannot be brushed aside" },
    relationships: { noun: "a heavy burden or duty in the bond", clause: "the connection carries a weight or obligation that is not easy to put down" },
    career: { noun: "workload, duty or a demanding role", clause: "work carries pressure and an unavoidable obligation" },
    business: { noun: "a difficult obligation or burden", clause: "the venture carries a heavy duty or pressure" },
    money: { noun: "debt or financial hardship", clause: "money is weighed down by obligation or strain" },
    housing: { noun: "a burdensome property or obligation", clause: "the home carries a duty or heavy responsibility" },
    family: { noun: "family duty or responsibility", clause: "family life carries an obligation that must be borne" },
    wellbeing: { noun: "fatigue or a heavy period", clause: "energy is weighed down and rest is scarce" },
  },
};

/**
 * Attraction, desire and physical intimacy are their own semantic domain. The same card
 * that speaks about money or institutional obstacles in other domains can describe
 * pleasure, autonomy or trust here; it keeps the card's traditional core without
 * importing a financial or obstructive reading from a different context.
 */
export const ATTRACTION_CONTEXT: Record<number, ContextualCardMeaning> = {
  1: { noun: "a spark of pursuit, anticipation or flirtatious momentum", clause: "a new pull or playful approach sets the attraction in motion" },
  2: { noun: "a light, playful chance or spontaneous chemistry", clause: "a small opening brings easy pleasure and a moment of luck" },
  3: { noun: "longing, romantic distance or the pull of something new", clause: "desire reaches outward and draws toward a new experience" },
  4: { noun: "comfort, privacy and feeling at home in intimacy", clause: "safety and familiar closeness create the setting for desire" },
  5: { noun: "slow-growing desire with deep roots and steady energy", clause: "attraction builds patiently and becomes more grounded over time" },
  6: { noun: "mixed signals, moodiness or uncertainty about desire", clause: "the pull is clouded by doubt or a changing mood" },
  7: { noun: "seductive charm, magnetic allure or a tempting complication", clause: "desire has a magnetic, indirect or complicated edge" },
  8: { noun: "a fading spark, a needed pause or an ending of old patterns", clause: "an old way of desiring closes down so energy can return later" },
  9: { noun: "flirtation, pleasure and the joy of feeling admired", clause: "delight and appreciation awaken the senses" },
  10: { noun: "a sharp spark, sudden boundary or decisive turn-on", clause: "desire arrives abruptly or is clarified by a clean cut" },
  11: { noun: "intense passion, physical friction or charged repetition", clause: "magnetic tension and recurring heat run through the attraction" },
  12: { noun: "nervous excitement, flirty talk and lively anticipation", clause: "conversation and nervous energy heighten the pull" },
  13: { noun: "playful curiosity, fresh inexperience or a tentative new desire", clause: "attraction begins lightly and needs room to explore safely" },
  14: { noun: "strategic flirting, self-interest or a guarded temptation", clause: "desire is playful but calculating and keeps part of itself back" },
  15: { noun: "confident presence, protective strength and physical appetite", clause: "warmth, strength and embodied confidence draw the other closer" },
  16: { noun: "fantasy, imagination and an idealized dream of desire", clause: "the mind and imagination ignite a longing for something more" },
  17: { noun: "a changing desire, new phase or sensual renewal", clause: "attraction shifts into a fresh and more alive phase" },
  18: { noun: "familiar trust, loyal affection and comfortable intimacy", clause: "desire grows safe and steady through familiarity and loyalty" },
  19: { noun: "autonomy, personal space and firm boundaries", clause: "the attraction respects independence and needs room to breathe" },
  20: { noun: "social chemistry, charm and meeting in a shared scene", clause: "other people and public settings spark a lively connection" },
  21: { noun: "distance, a blocked spark or inhibited desire", clause: "desire meets a pause, a wall or slow-moving caution" },
  22: { noun: "a choice of direction, novelty or exploration", clause: "attraction opens different paths and asks which one feels alive" },
  23: { noun: "insecurity, worry or desire that erodes under doubt", clause: "small anxieties nibble at confidence and dampen the spark" },
  24: { noun: "affection, romance and warm emotional desire", clause: "the heart opens with tenderness and longing" },
  25: { noun: "reciprocity, commitment and a binding bond", clause: "the pull becomes mutual and asks for a clear agreement" },
  26: { noun: "private fantasy, mystery and undiscovered desire", clause: "something stays hidden, intriguing and not yet disclosed" },
  27: { noun: "flirty messages, written chemistry and anticipation", clause: "words and messages carry the tension and keep it alive" },
  28: { noun: "a person of interest or masculine presence", clause: "a man or masculine figure is in view without fixing his identity" },
  29: { noun: "a person of interest or feminine presence", clause: "a woman or feminine figure is in view without fixing her identity" },
  30: { noun: "mature sensuality, peace and sensual familiarity", clause: "desire ripens into calm, experienced and unhurried pleasure" },
  31: { noun: "warmth, radiance, joy and visible attraction", clause: "radiance and pleasure make the attraction unmistakable" },
  32: { noun: "mood, romantic longing and imaginative desire", clause: "emotional tides and fantasy colour the attraction" },
  33: { noun: "being opened, reached or touched in a meaningful way", clause: "attraction turns on being unlocked and genuinely reached" },
  34: { noun: "free-flowing pleasure, abundance and spontaneity", clause: "desire moves freely with generosity, ease and spontaneity" },
  35: { noun: "steady attraction, security and grounded intimacy", clause: "the pull feels stable, reliable and worth staying with" },
  36: { noun: "guilt, pressure or desire carrying a heavy charge", clause: "attraction is entangled with duty, conflict or an old burden" },
};

const CONDITIONAL_ADVERSE_EFFECTS = new Set<SemanticEffect>([
  "obstruction", "escalation", "closure", "diminishment", "delay",
]);

/**
 * Effective card profile for a question's subjects. The traditional profile stays the base:
 * a mixed-polarity card keeps its polarity, but when the queried subject lies outside the
 * card's traditional subject field its adverse effects are conditional rather than automatic.
 * Actual difficulty is then established by the relation graph and surrounding evidence, while
 * domain-aligned readings (for example Tower in career) retain the traditional obstruction.
 */
export function cardProfileForSubjects(
  cardId: number,
  subjects: readonly QuestionSubject[] = [],
): CardProfile | undefined {
  const base = CARD_PROFILES[cardId];
  if (!base || subjects.length === 0) return base;
  const domainAligned = base.subjects.some((subject) => subjects.includes(subject));
  if (base.polarity === "mixed" && !domainAligned) {
    return {
      ...base,
      effects: base.effects.filter((effect) => !CONDITIONAL_ADVERSE_EFFECTS.has(effect)),
    };
  }
  return base;
}

export function contextualMeaning(
  cardId: number,
  domain: MeaningDomain,
): ContextualCardMeaning {
  if (domain === "attraction") {
    const attraction = ATTRACTION_CONTEXT[cardId];
    if (attraction) return attraction;
  }
  const entry = CARD_CONTEXT[cardId];
  if (!entry) return { noun: "an unresolved card theme", clause: "the card's theme remains open" };
  const specific = domain !== "general" ? entry[domain] : undefined;
  const fallback =
    domain === "marriage" || domain === "friendship" ? entry.relationships : undefined;
  return specific ?? fallback ?? entry.general;
}
