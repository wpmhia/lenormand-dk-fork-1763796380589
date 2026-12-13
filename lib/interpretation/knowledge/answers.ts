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

/** High-stakes framing: a spread is a symbolic reading, never a professional assessment. */
export const STAKES_TEXTS: Record<string, string> = {
  "stakes.medical": "One limit belongs in the answer itself: this is a symbolic reading of cards, and it is not an assessment of anyone's actual health. Questions that touch the body belong with a doctor, and the reading should not be the reason to seek or postpone care.",
  "stakes.legal": "One limit belongs in the answer itself: this is a symbolic reading of cards, and it is not legal assessment or advice. Questions with legal consequences belong with a qualified lawyer.",
  "stakes.financial": "One limit belongs in the answer itself: this is a symbolic reading of cards, and it is not a financial assessment. Decisions with real financial consequences belong with a qualified adviser who can see the actual numbers.",
};

/**
 * The direct verdict: what the cards support for the exact question asked. Each text is a
 * complete authored sentence; {subject} is filled with the question's life area.
 */
export const VERDICT_TEXTS: Record<string, string> = {
  "answer.verdict.favourable.yes-no": "Yes, with the cards leaning clearly behind it: {subject} has more support than resistance in this spread.",
  "answer.verdict.favourable.prediction": "The development the cards show for {subject} is a positive one: the forces at work carry it toward a good outcome.",
  "answer.verdict.favourable.current": "{subject} stands well right now: the ground under it is friendlier than not.",
  "answer.verdict.favourable.emotional": "The feelings the cards show around {subject} are warm and mutual: emotion here is being met, not blocked.",
  "answer.verdict.favourable.intentions": "The direction of the forces around {subject} suggests willingness: what the cards show leans toward yes rather than no.",
  "answer.verdict.favourable.future": "From here, the cards show {subject} developing well: growth rather than decline.",
  "answer.verdict.favourable.obstacles": "The obstacles in front of {subject} are real but outmatched: the cards carry more help than resistance.",
  "answer.verdict.favourable.opportunities": "The opening you ask about in {subject} is genuine, and the spread supports acting on it.",
  "answer.verdict.favourable.explanation": "The cards show {subject} supported by forces that are currently aligned in its favour.",
  "answer.verdict.favourable.timing": "The cards show {subject} quickening: the movement you ask about has already started, and it is not stalled.",
  "answer.verdict.favourable.advice": "The guidance the cards support for {subject} is to move with the direction already running in your favour.",
  "answer.verdict.favourable.action": "The step you describe for {subject} rides with the current in this spread: the forces it will meet are mostly behind it.",
  "answer.verdict.favourable.decision": "For the decision about {subject}, one of the paths carries clearly more support in the spread than the other.",
  "answer.verdict.favourable.general": "Looking at {subject} as a whole, the cards lean in your favour.",

  "answer.verdict.mixed.yes-no": "The cards give a divided answer on {subject}: real support and real resistance both present, and the outcome depends on how the difficulty is handled.",
  "answer.verdict.mixed.prediction": "What the cards show for {subject} develops unevenly: progress and resistance alternate rather than either dominating.",
  "answer.verdict.mixed.current": "{subject} stands divided in this spread: part supported, part under strain.",
  "answer.verdict.mixed.emotional": "The feelings the cards show around {subject} are unsettled: warmth and strain both present.",
  "answer.verdict.mixed.intentions": "The forces around {subject} point in different directions at once, and the cards will not pretend otherwise.",
  "answer.verdict.mixed.future": "The development the cards show for {subject} is uneven: not a straight decline, and not a straight rise.",
  "answer.verdict.mixed.obstacles": "The obstacles in front of {subject} are real, but so is the help on the other side of them.",
  "answer.verdict.mixed.opportunities": "The openings in {subject} are real, but each carries a condition attached.",
  "answer.verdict.mixed.explanation": "The cards show {subject} held in place by competing forces, which is why it has felt stuck.",
  "answer.verdict.mixed.timing": "The cards show {subject} moving unevenly: quickening in places, pausing in others.",
  "answer.verdict.mixed.advice": "The guidance the cards support for {subject} is to take the route that answers the difficulty directly rather than around it.",
  "answer.verdict.mixed.action": "The step you describe for {subject} walks into a divided field: part of what it meets will help, and part will push back.",
  "answer.verdict.mixed.decision": "In the choice about {subject}, the paths before you carry different kinds of support, and neither dominates cleanly in this spread.",
  "answer.verdict.mixed.general": "{subject} sits between pull and push in this spread: neither the help nor the resistance is decorative.",

  "answer.verdict.unfavourable.yes-no": "The honest answer is no for now: {subject} meets more resistance than help in this spread.",
  "answer.verdict.unfavourable.prediction": "The development the cards show for {subject} runs against the direction you hope for at present.",
  "answer.verdict.unfavourable.current": "{subject} stands under strain in this spread: resistance currently outweighs support.",
  "answer.verdict.unfavourable.emotional": "The feelings the cards show around {subject} are heavy or blocked right now.",
  "answer.verdict.unfavourable.intentions": "The forces the cards show around {subject} point away from the outcome you hope for.",
  "answer.verdict.unfavourable.future": "The development the cards show for {subject} runs against the hoped direction for the time being.",
  "answer.verdict.unfavourable.obstacles": "The obstacles in front of {subject} dominate this spread: help exists, but it is outmatched.",
  "answer.verdict.unfavourable.opportunities": "The openings in {subject} are thin in this spread, and what looks like a chance carries risk with it.",
  "answer.verdict.unfavourable.explanation": "The cards show {subject} held back by resisting forces that currently have the upper hand.",
  "answer.verdict.unfavourable.timing": "The cards show {subject} stalled: the movement you ask about is not happening quickly, and forcing it is unlikely to help.",
  "answer.verdict.unfavourable.advice": "The guidance the cards support for {subject} is to work with the obstruction rather than against it, since force alone is not moving it.",
  "answer.verdict.unfavourable.action": "The step you describe for {subject} runs into the resistance itself: this spread shows the pushback, not the opening.",
  "answer.verdict.unfavourable.decision": "In the choice about {subject}, neither path carries strong support in this spread; one is simply less burdened than the other.",
  "answer.verdict.unfavourable.general": "Looking at {subject} as a whole, resistance currently has the upper hand over the help available.",

  "answer.verdict.unclear.yes-no": "The cards do not settle the question about {subject} in either direction yet: the spread is too evenly divided to call, and that is the honest answer.",
  "answer.verdict.unclear.prediction": "What the cards show for {subject} is still taking shape: the spread holds process rather than outcome.",
  "answer.verdict.unclear.current": "{subject} stands in motion in this spread, without a settled direction yet.",
  "answer.verdict.unclear.emotional": "The feelings the cards show around {subject} are present but not yet legible.",
  "answer.verdict.unclear.intentions": "The forces the cards show around {subject} do not yet reveal a clear direction.",
  "answer.verdict.unclear.future": "The cards show {subject} continuing rather than concluding: the development is still open.",
  "answer.verdict.unclear.obstacles": "The cards show friction around {subject} without showing whether it resolves.",
  "answer.verdict.unclear.opportunities": "The cards show chances forming around {subject}, but none is firm enough to call yet.",
  "answer.verdict.unclear.explanation": "The cards show {subject} held by forces still in motion, which is why the picture is not settled.",
  "answer.verdict.unclear.timing": "The cards show {subject} moving at its usual pace, neither quickening nor stalling.",
  "answer.verdict.unclear.advice": "The guidance the cards support for {subject} is to let it develop a little further before forcing a direction.",
  "answer.verdict.unclear.action": "The step you describe for {subject} meets a situation still in motion: the spread shows movement, not yet a verdict on the step itself.",
  "answer.verdict.unclear.decision": "In the choice about {subject}, the paths are not yet distinguishable in weight in this spread.",
  "answer.verdict.unclear.general": "{subject} is a picture still developing: the spread shows motion without a settled tone.",
};

/** The story sentence: what the strongest semantic relation in the spread actually is. */
export const STORY_TEXTS: Record<string, string> = {
  "answer.story.adverse-resolved": "What weighs in this spread is met by a genuine way through: the difficulty and the solution are both real, and the solution comes after.",
  "answer.story.closure-then-renewal": "A chapter is ending in this spread, but the ending clears the ground for a fresh start rather than closing the whole story.",
  "answer.story.clarity-after-doubt": "Doubt comes first in this spread, and clarity follows it: the uncertainty is a stage, not the destination.",
  "answer.story.reopening": "What was closed in this spread is opening again: the stillness turns out not to be the final word.",
  "answer.story.resolution-blocked": "A way forward exists, but something stands between it and {subject}: the solution is real and currently out of reach.",
  "answer.story.closure-threat": "The goodwill at the start of this spread is contradicted by where it ends: the promise is interrupted rather than kept.",
  "answer.story.contradiction": "The cards contradict each other on {subject}, and the reading will not resolve that conflict by picking a favourite.",
  "answer.story.adverse-standing": "The difficulty in this spread outweighs the help around it: whatever relief the other cards offer, it does not turn the weight of this story.",
  "answer.story.escalation": "The pressure in this spread compounds: the difficulty is growing rather than easing.",
  "answer.story.diminishment": "Something in {subject} is being slowly worn down, and the spread shows the erosion rather than a turning point.",
  "answer.story.support-under-strain": "The support for {subject} is real but tested: it holds, under load.",
  "answer.story.adverse-mitigated": "The difficulty in this spread is met by real help, and neither side wins: what surrounds it softens it without solving it.",
  "answer.story.reinforcement": "The cards agree with each other: the forces around {subject} point the same way.",
  "answer.story.opportunity-firming": "The chance in this spread is small but solidifying: it grows more real the longer it holds.",
  "answer.story.persons-meet": "Two people stand at the centre of this spread, and what passes between them is the story the cards tell.",
  "answer.story.continuation": "The cards show {subject} continuing in the manner it has been continuing: process rather than turning point.",
  "answer.story.modification": "The cards shape {subject} rather than push it: what each one contributes depends on the ones beside it.",
};

/**
 * Whole-line shapes for multi-card linear spreads: what the storyline does from the opening
 * pair to the closing pair. Each text is scoped explicitly; the evaluation stays with the
 * verdict and story sentences, which are derived from the same relations.
 */
export const LINE_SHAPE_TEXTS: Record<string, string> = {
  "shape.favourable.favourable": "From the opening pair to the closing pair, this line stays on the friendly side of the deck: the beginning and the end are both carried by helpful combinations, and nothing in between turns the story around.",
  "shape.favourable.mixed": "Help comes first here: the opening combination is genuinely supportive, and though the closing stretch complicates what the beginning promised, it does not undo it outright.",
  "shape.favourable.unfavourable": "The arc of this line bends downward: the first pair carries goodwill that the closing combination does not honour, and the promise thins somewhere in between.",
  "shape.favourable.unclear": "What starts well does not finish decided: the opening combination is genuinely helpful, and the closing pair leaves the destination open.",
  "shape.mixed.favourable": "A qualified opening gives way to a friendly close: the closing combination pulls the line back toward the helpful side, and the end reads better than the middle.",
  "shape.mixed.mixed": "Neither end of the line gives a clean signal: both the opening pair and the closing pair qualify themselves, and the middle fills in which way the weight tips.",
  "shape.mixed.unfavourable": "Whatever warmth the first pair carries, the closing combination does not confirm it: the end of the line sits in harder territory than the start.",
  "shape.mixed.unclear": "An opening with qualifications, an ending left open: neither end settles the matter, and the middle of the line carries whatever direction there is.",
  "shape.unfavourable.favourable": "Pressure comes first in this line and relief at the end: the opening pair sets a difficulty that the closing combination actively works through.",
  "shape.unfavourable.mixed": "A hard start only partly recovers: the closing combination softens the opening difficulty without resolving it.",
  "shape.unfavourable.unfavourable": "Difficulty runs through this line from the first pair to the last: the opening sets a resistance that the closing combination confirms rather than lifts.",
  "shape.unfavourable.unclear": "A hard start, an open finish: the closing pair does not lift the opening difficulty, but neither does it confirm the difficulty as final.",
  "shape.unclear.favourable": "The most definite thing in this line is its ending: the opening pair signals without committing, and the closing combination lands on the friendly side.",
  "shape.unclear.mixed": "Definition arrives only partially along this line: an opening without a clear signal, a closing with a qualification attached.",
  "shape.unclear.unfavourable": "The difficulty announces itself late in this line: the opening pair signals nothing strong either way, and the closing combination is where the resistance appears.",
  "shape.unclear.unclear": "This line signals without deciding: neither the opening pair nor the closing pair commits to a direction, and the middle carries the process.",
};
