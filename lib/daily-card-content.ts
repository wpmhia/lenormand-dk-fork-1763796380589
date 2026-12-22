export interface DailyCardContent {
  id: number;
  title: string;
  keywords: readonly [string, string, string];
  headline: string;
  interpretation: string;
  focus: string;
}

export const DAILY_CARD_CONTENT: Readonly<Record<number, DailyCardContent>> = {
  1: {
    id: 1,
    title: "The Rider",
    keywords: ["News", "Movement", "Arrival"],
    headline: "Something is on its way.",
    interpretation:
      "A message, an invitation or a small change of plan may arrive today and set things in motion. Stay ready to respond, but do not rush past the detail that matters. Movement is welcome; let it bring clarity rather than noise. One useful step is enough.",
    focus: "Answer the message or make the call you have been postponing.",
  },
  2: {
    id: 2,
    title: "The Clover",
    keywords: ["Opportunity", "Luck", "Small pleasures"],
    headline: "Notice the little opportunities.",
    interpretation:
      "Today is about the unexpected pleasures and small chances that are easily overlooked. Not every opportunity has to change your life to be worth taking. Say yes to the small opening in front of you, and enjoy it without asking it to become more.",
    focus: "Be open to a pleasant surprise.",
  },
  3: {
    id: 3,
    title: "The Ship",
    keywords: ["Travel", "Distance", "Journey"],
    headline: "Give distance its proper place.",
    interpretation:
      "Thoughts may turn today toward somewhere else: a journey, a person far away or a plan that has not yet arrived. Distance is part of the picture, not a reason to force closeness. Let longing point you toward a practical next step, however modest.",
    focus: "Make one practical plan for something you want to reach.",
  },
  4: {
    id: 4,
    title: "The House",
    keywords: ["Home", "Family", "Stability"],
    headline: "Return to what grounds you.",
    interpretation:
      "Home, family and the familiar rhythms of your surroundings ask for attention today. Small acts of care within your own walls can steady more than you expect. Tend to the place where you rest, and let one ordinary comfort remind you what you are building.",
    focus: "Tend to one corner of your home or one person under your roof.",
  },
  5: {
    id: 5,
    title: "The Tree",
    keywords: ["Health", "Roots", "Growth"],
    headline: "Let something grow at its own pace.",
    interpretation:
      "Today favours what develops slowly: health, roots, patience and the quiet work that cannot be hurried. You may not see much movement yet, but steady care is taking root. Choose one lasting habit and give it your attention without demanding an immediate reward.",
    focus: "Choose one small habit worth tending for the long term.",
  },
  6: {
    id: 6,
    title: "The Clouds",
    keywords: ["Uncertainty", "Doubt", "Confusion"],
    headline: "Not everything needs an answer today.",
    interpretation:
      "Something may feel less clear than you would like. Give yourself time to distinguish what you know from what you merely suspect. A little distance may help you see the situation more clearly. You do not have to resolve every question before the day has begun.",
    focus: "Avoid making important decisions based on assumptions.",
  },
  7: {
    id: 7,
    title: "The Snake",
    keywords: ["Complication", "Desire", "Caution"],
    headline: "Pause before taking the shortest way.",
    interpretation:
      "Something may be more tangled today than it first appears, or a desire may be pulling you toward a complicated path. You do not need to assume bad faith, but it is wise to look twice at the details. Choose the route that keeps your motives clear and your commitments honest.",
    focus: "Check one assumption before you commit to a plan.",
  },
  8: {
    id: 8,
    title: "The Coffin",
    keywords: ["Endings", "Rest", "Closure"],
    headline: "Allow something to come to rest.",
    interpretation:
      "Today may bring your attention to something that has run its course. Rather than forcing progress, consider what needs closure, acceptance or simply a pause. Rest is not failure here; it is how the next chapter makes room for itself. Let quiet do its work before you decide what comes next.",
    focus: "Give yourself permission to let go of something that no longer serves a purpose.",
  },
  9: {
    id: 9,
    title: "The Bouquet",
    keywords: ["Gift", "Invitation", "Pleasure"],
    headline: "Receive the day's small graces.",
    interpretation:
      "A kind word, an invitation, an unexpected compliment or a moment of simple pleasure may brighten today. Let yourself receive it fully instead of deflecting or wondering what it costs. Appreciation is part of the gift, and generosity looks good on you. Share the warmth where you can.",
    focus: "Notice one pleasant thing and let yourself enjoy it.",
  },
  10: {
    id: 10,
    title: "The Scythe",
    keywords: ["Decision", "Cut", "Risk"],
    headline: "Make the cut clean.",
    interpretation:
      "A decision may present itself sharply today, or something may need to end so that the rest can breathe. This is not the day for half-measures or drawn-out explanations. Act with care, but once you have seen what must be cut, let the line be clear.",
    focus: "Settle one small decision you have been leaving open.",
  },
  11: {
    id: 11,
    title: "The Whip",
    keywords: ["Conflict", "Repetition", "Effort"],
    headline: "Notice where the same knot keeps tightening.",
    interpretation:
      "Friction, repetition or a difficult exchange may press on your patience today. The temptation is to push harder or say the same thing more loudly. Instead, notice the pattern and choose one honest, measured action. Strength here lies in breaking the loop, not winning it.",
    focus: "Pause before repeating an argument you already know by heart.",
  },
  12: {
    id: 12,
    title: "The Birds",
    keywords: ["Conversation", "Chatter", "Anxiety"],
    headline: "Let the chatter settle before you answer.",
    interpretation:
      "Conversations and nervous energy may fill the day, with more being said than understood today. Notice which words are useful and which are simply anxiety looking for company. One calm, honest conversation is worth more than a dozen restless exchanges; choose the one that matters.",
    focus: "Ask one clear question instead of guessing at what someone meant.",
  },
  13: {
    id: 13,
    title: "The Child",
    keywords: ["Beginning", "Smallness", "Curiosity"],
    headline: "Begin small and begin gently.",
    interpretation:
      "Something fresh may appear today, still small and a little unformed. Give it room to develop before judging whether it is serious or lasting. Curiosity suits this card better than pressure. Let yourself be a beginner at something, and protect the first fragile steps.",
    focus: "Try one small new thing without insisting it be perfect.",
  },
  14: {
    id: 14,
    title: "The Fox",
    keywords: ["Work", "Strategy", "Discernment"],
    headline: "Keep your eyes on the practical truth.",
    interpretation:
      "Work, strategy and self-interest are in the air today. Someone may be watching the angles closely, and your own interests deserve attention too. Be discerning rather than suspicious: ask what a plan actually protects, and make sure your choices are as honest as they are clever.",
    focus: "Check who benefits from the plan before you agree.",
  },
  15: {
    id: 15,
    title: "The Bear",
    keywords: ["Strength", "Resources", "Authority"],
    headline: "Use your strength on purpose.",
    interpretation:
      "This card brings resources, authority and steady strength within reach today. The day may ask you to take charge of something, or to protect what is vulnerable. Power works best when it is calm and generous. Stand firm where it matters, and share the weight rather than carrying everything alone.",
    focus: "Take responsibility for one thing you can steady today.",
  },
  16: {
    id: 16,
    title: "The Stars",
    keywords: ["Hope", "Guidance", "Goals"],
    headline: "Look up long enough to remember your direction.",
    interpretation:
      "Today may bring a clearer glimpse of what you hope for and where you want to go. Even a small sign of progress can restore your sense of direction. Keep your hopes practical enough to act on, and let guidance arrive through ideas, people or quiet reflection.",
    focus: "Write down one goal that still feels worth reaching.",
  },
  17: {
    id: 17,
    title: "The Stork",
    keywords: ["Change", "Movement", "New cycle"],
    headline: "Let the day move you forward.",
    interpretation:
      "Change is stirring today, perhaps through a shift of place, routine or perspective. Something may be ready to move from where it has been waiting. You do not have to force a dramatic leap; cooperate with the change that is already beginning and make room for a fresh cycle.",
    focus: "Make one small adjustment to a routine that has become stale.",
  },
  18: {
    id: 18,
    title: "The Dog",
    keywords: ["Loyalty", "Friendship", "Support"],
    headline: "Lean on the loyalty that shows itself.",
    interpretation:
      "A steady companion, a loyal friend or a dependable source of support may matter more than a grand plan today. Notice who shows up, and let yourself be equally present for them. Trust is built in ordinary acts, so a simple message or favour can strengthen the bond.",
    focus: "Check in on someone who has been quietly reliable.",
  },
  19: {
    id: 19,
    title: "The Tower",
    keywords: ["Boundaries", "Structure", "Solitude"],
    headline: "Give yourself a clear boundary.",
    interpretation:
      "Boundaries, institutions or a sense of distance may shape the day. Today you might need to step back from noise, follow a proper process or protect your time. Solitude is not rejection here; it can be the structure that keeps you steady. Choose where you need a wall and where a door.",
    focus: "Name one boundary you need to keep today.",
  },
  20: {
    id: 20,
    title: "The Garden",
    keywords: ["Community", "Gathering", "Belonging"],
    headline: "Let other people into the picture.",
    interpretation:
      "Community, social spaces and shared plans come into focus today. A gathering or a small exchange may remind you that you are not solving everything alone. Show up with warmth and curiosity, but keep your own sense of what belongs in the group. Connection is the quiet gift here.",
    focus: "Reach out to one person or group you have been neglecting.",
  },
  21: {
    id: 21,
    title: "The Mountain",
    keywords: ["Obstacle", "Delay", "Patience"],
    headline: "Make peace with the pause.",
    interpretation:
      "Obstacles, delays or a steep climb may meet you today. That does not mean the goal is wrong; it means the path needs patience and better footing. Stop pushing at the same wall and look for the step you can actually take. Some things simply take longer.",
    focus: "Break the obstacle in front of you into one manageable step.",
  },
  22: {
    id: 22,
    title: "The Paths",
    keywords: ["Choices", "Alternatives", "Direction"],
    headline: "Choose deliberately, not by default.",
    interpretation:
      "A choice or fork may ask for your attention today, even if neither road is certain. Do not drift simply because the decision feels uncomfortable. Weigh what each direction asks of you, then take the step that feels honest. You can revise later; today you only need to choose.",
    focus: "Name the option you are avoiding and give it a fair look.",
  },
  23: {
    id: 23,
    title: "The Mice",
    keywords: ["Worry", "Loss", "Erosion"],
    headline: "Catch the small leak early.",
    interpretation:
      "Worry or a small loss may wear at your energy today. What feels minor can become heavier if it is left unattended. Look closely at where time, money or attention is leaking, and mend one small gap. You do not need to solve everything at once; one honest repair is enough for today.",
    focus: "Check one small expense, habit or worry before it grows.",
  },
  24: {
    id: 24,
    title: "The Heart",
    keywords: ["Love", "Affection", "Connection"],
    headline: "Make room for what you love.",
    interpretation:
      "Today invites you to pay attention to the people and moments that genuinely warm your heart. A small gesture of affection may mean more than an elaborate declaration. Let what you love set the tone, and offer your warmth without making it complicated.",
    focus: "Express something you might otherwise leave unsaid.",
  },
  25: {
    id: 25,
    title: "The Ring",
    keywords: ["Commitment", "Agreement", "Cycle"],
    headline: "Take your promises seriously.",
    interpretation:
      "A commitment, agreement or repeating cycle may ask for your attention today. Words given now may carry more weight than they seem to at first. Be clear about what you are saying yes to, and honour the agreements that still matter. A simple renewal of trust can steady a longer bond.",
    focus: "Be specific about one promise you intend to keep.",
  },
  26: {
    id: 26,
    title: "The Book",
    keywords: ["Knowledge", "Learning", "Mystery"],
    headline: "Let a little more light reach the page.",
    interpretation:
      "Something may still be unread, undisclosed or not quite understood today. You are not required to know everything; learning and honest inquiry are enough. Ask the question you have been avoiding, or open the book that keeps inviting you back. Knowledge comes gradually, one page at a time.",
    focus: "Read or investigate one thing that has been left unclear.",
  },
  27: {
    id: 27,
    title: "The Letter",
    keywords: ["Message", "Document", "News"],
    headline: "Put the important words in writing.",
    interpretation:
      "A message, document or piece of paperwork may move things forward today. Clarity matters more than length; say the essential thing plainly. If you have been waiting for the right moment to send a note or sign a form, this card favours a clear, timely step. Read it once before you send it.",
    focus: "Send the message or finish the piece of paperwork today.",
  },
  28: {
    id: 28,
    title: "The Man",
    keywords: ["Presence", "Initiative", "Directness"],
    headline: "Meet the day with steady initiative.",
    interpretation:
      "A man may shape the day's tone today, whether as a person in your life or as a reminder to take direct, grounded action. Notice where a clear decision is needed and who is carrying it. Avoid assumptions about motives; let behaviour and words tell you what you need to know.",
    focus: "Take one direct step instead of waiting for someone else to lead.",
  },
  29: {
    id: 29,
    title: "The Woman",
    keywords: ["Intuition", "Presence", "Receptivity"],
    headline: "Trust the quiet strength in the room.",
    interpretation:
      "A woman may shape the day's tone today, whether as someone near you or as a reminder to listen to your own intuition. Notice what is being communicated without force, and honour the feelings that sit beneath the surface. Gentleness here is not passivity; it is a different kind of clarity.",
    focus: "Listen closely to someone who may not say everything outright.",
  },
  30: {
    id: 30,
    title: "The Lily",
    keywords: ["Maturity", "Peace", "Integrity"],
    headline: "Choose calm over proving a point.",
    interpretation:
      "Maturity, harmony and long experience are available today. You may be asked to be the steady one in a situation that wants to escalate. Peace does not mean ignoring what is wrong; it means responding from a grounded place. Let patience set the tone, and let your integrity be quiet.",
    focus: "Answer one tense moment with calm rather than a sharp reaction.",
  },
  31: {
    id: 31,
    title: "The Sun",
    keywords: ["Success", "Vitality", "Clarity"],
    headline: "Let the light reach the work.",
    interpretation:
      "Warmth, vitality and a sense of progress may lift the day. What you have been trying to move forward today can find a little more clarity now. Enjoy the encouragement without treating it as a promise of perfection. Share the good energy where you can; it tends to grow when it is offered.",
    focus: "Make visible progress on something you are proud to be building.",
  },
  32: {
    id: 32,
    title: "The Moon",
    keywords: ["Mood", "Recognition", "Intuition"],
    headline: "Honour the feeling beneath the mood.",
    interpretation:
      "Moods, imagination and the need for recognition run deep today. You may feel more sensitive to what others think, or more aware of what you quietly hope for. Do not dismiss the feeling, but do not let it make every decision either. Give it space and let the day settle.",
    focus: "Name what you feel without immediately acting on it.",
  },
  33: {
    id: 33,
    title: "The Key",
    keywords: ["Solution", "Access", "Breakthrough"],
    headline: "A door is ready to open.",
    interpretation:
      "A solution, a piece of access or a clear answer may appear today. It could arrive through a conversation, a small realisation or one practical step you were not sure would work. Take the opening seriously and turn the key. Certainty need not be dramatic; sometimes it is simply enough to move.",
    focus: "Follow through on the one practical solution within reach.",
  },
  34: {
    id: 34,
    title: "The Fish",
    keywords: ["Money", "Flow", "Abundance"],
    headline: "Follow the flow of resources.",
    interpretation:
      "Money, trade, generosity or practical opportunity may move through the day. Notice where value is circulating and where you are leaking energy by holding too tightly or spending carelessly. Let one practical exchange work in your favour today. Abundance here is about movement, not grasping.",
    focus: "Review one small exchange of money, time or energy.",
  },
  35: {
    id: 35,
    title: "The Anchor",
    keywords: ["Stability", "Persistence", "Security"],
    headline: "Steady what can hold.",
    interpretation:
      "Stability, persistence and the work of staying put matter today. You may feel the pull to change course, but something in your life is asking for commitment and patient effort. Secure the foundation you already have before reaching for more. What you anchor now can carry you through later weather.",
    focus: "Finish one steady task that makes your life feel more secure.",
  },
  36: {
    id: 36,
    title: "The Cross",
    keywords: ["Burden", "Duty", "Endurance"],
    headline: "Carry what is yours to carry.",
    interpretation:
      "A burden, duty or difficult truth may weigh on you today. This card does not promise that everything will lift at once, and pretending otherwise would not help. Notice what is genuinely yours to bear and what you can set down or share. Enduring something honestly can make it lighter than fighting it alone.",
    focus: "Name one burden clearly and ask for help if you need it.",
  },
};

export function getDailyCardContent(cardId: number): DailyCardContent | null {
  return DAILY_CARD_CONTENT[cardId] ?? null;
}
