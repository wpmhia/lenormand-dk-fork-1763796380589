/**
 * Anonymized multilingual semantic-equivalence fixtures. Names are synthetic ("Morgan").
 * Each category has one canonical English structure and the same real question in 10 languages.
 */
export const LANGUAGES = ["English", "Dutch", "Danish", "German", "French", "Spanish", "Turkish", "Arabic", "Chinese", "Japanese"] as const;
export type FixtureLanguage = (typeof LANGUAGES)[number];

export const CATEGORIES = [
  "relationship", "communication", "career", "finances", "family", "relocation",
  "future", "yes-no", "advice", "multiple-intentions", "named-individual", "temporal-context",
  "follow-up", "ambiguous", "implicit-subject",
] as const;
export type FixtureCategory = (typeof CATEGORIES)[number];

export const QUESTIONS: Record<FixtureCategory, Record<FixtureLanguage, string>> = {
  relationship: {
    English: "Will my relationship improve?", Dutch: "Gaat mijn relatie verbeteren?", Danish: "Vil mit forhold blive bedre?",
    German: "Wird sich meine Beziehung verbessern?", French: "Ma relation va-t-elle s'améliorer ?", Spanish: "¿Mejorará mi relación?",
    Turkish: "İlişkim düzelecek mi?", Arabic: "هل ستتحسن علاقتي؟", Chinese: "我的感情会改善吗？", Japanese: "私の関係は改善しますか？",
  },
  communication: {
    English: "Should I send him a message?", Dutch: "Moet ik hem een bericht sturen?", Danish: "Skal jeg sende ham en besked?",
    German: "Soll ich ihm eine Nachricht schicken?", French: "Dois-je lui envoyer un message ?", Spanish: "¿Debería enviarle un mensaje?",
    Turkish: "Ona mesaj göndermeli miyim?", Arabic: "هل يجب أن أرسل له رسالة؟", Chinese: "我应该给他发消息吗？", Japanese: "彼にメッセージを送るべきですか？",
  },
  career: {
    English: "Will I get the job?", Dutch: "Krijg ik de baan?", Danish: "Får jeg jobbet?", German: "Bekomme ich den Job?",
    French: "Vais-je obtenir le poste ?", Spanish: "¿Conseguiré el trabajo?", Turkish: "İşi alacak mıyım?",
    Arabic: "هل سأحصل على الوظيفة؟", Chinese: "我能得到这份工作吗？", Japanese: "その仕事に就けますか？",
  },
  finances: {
    English: "Will my savings recover this year?", Dutch: "Herstellen mijn spaargeld dit jaar?", Danish: "Vil mine opsparinger komme sig i år?",
    German: "Werden sich meine Ersparnisse dieses Jahr erholen?", French: "Mes économies vont-elles se rétablir cette année ?",
    Spanish: "¿Se recuperarán mis ahorros este año?", Turkish: "Birikimlerim bu yıl toparlanacak mı?",
    Arabic: "هل ستتعافى مدخراتي هذا العام؟", Chinese: "我的储蓄今年会恢复吗？", Japanese: "今年、貯蓄は回復しますか？",
  },
  family: {
    English: "Will we have children soon?", Dutch: "Krijgen we binnenkort kinderen?", Danish: "Får vi børn snart?",
    German: "Bekommen wir bald Kinder?", French: "Aurons-nous des enfants bientôt ?", Spanish: "¿Tendremos hijos pronto?",
    Turkish: "Yakında çocuğumuz olacak mı?", Arabic: "هل سننجب أطفالاً قريباً؟", Chinese: "我们很快会有孩子吗？", Japanese: "私たちは近いうちに子どもを持てますか？",
  },
  relocation: {
    English: "Will we move house next year?", Dutch: "Gaan we volgend jaar verhuizen?", Danish: "Flytter vi næste år?",
    German: "Ziehen wir nächstes Jahr um?", French: "Allons-nous déménager l'année prochaine ?", Spanish: "¿Nos mudaremos de casa el año que viene?",
    Turkish: "Gelecek yıl taşınacak mıyız?", Arabic: "هل سننتقل إلى منزل آخر العام المقبل؟", Chinese: "我们明年会搬家吗？", Japanese: "来年、引っ越しますか？",
  },
  future: {
    English: "What does the future hold for us?", Dutch: "Wat brengt de toekomst voor ons?", Danish: "Hvad bringer fremtiden for os?",
    German: "Was bringt die Zukunft für uns?", French: "Que nous réserve l'avenir ?", Spanish: "¿Qué nos depara el futuro?",
    Turkish: "Gelecek bize ne getirecek?", Arabic: "ماذا يحمل المستقبل لنا؟", Chinese: "未来会给我们带来什么？", Japanese: "私たちの未来はどうなりますか？",
  },
  "yes-no": {
    English: "Is my partner faithful?", Dutch: "Is mijn partner trouw?", Danish: "Er min partner trofast?",
    German: "Ist mein Partner treu?", French: "Mon partenaire est-il fidèle ?", Spanish: "¿Es fiel mi pareja?",
    Turkish: "Partnerim sadık mı?", Arabic: "هل شريكي مخلص؟", Chinese: "我的伴侣忠诚吗？", Japanese: "パートナーは誠実ですか？",
  },
  advice: {
    English: "What should I do about my neighbour?", Dutch: "Wat moet ik doen met mijn buurman?", Danish: "Hvad skal jeg gøre ved min nabo?",
    German: "Was soll ich wegen meines Nachbarn tun?", French: "Que dois-je faire au sujet de mon voisin ?", Spanish: "¿Qué debo hacer con mi vecino?",
    Turkish: "Komşum hakkında ne yapmalıyım?", Arabic: "ماذا أفعل بشأن جاري؟", Chinese: "我该怎么处理邻居的事？", Japanese: "隣人についてどうすべきですか？",
  },
  "multiple-intentions": {
    English: "Should I focus on my career or my family?", Dutch: "Moet ik mij op mijn carrière of mijn gezin richten?",
    Danish: "Skal jeg fokusere på min karriere eller min familie?", German: "Soll ich mich auf meine Karriere oder meine Familie konzentrieren?",
    French: "Dois-je me concentrer sur ma carrière ou ma famille ?", Spanish: "¿Debo centrarme en mi carrera o en mi familia?",
    Turkish: "Kariyerime mi yoksa aileme mi odaklanmalıyım?", Arabic: "هل يجب أن أركز على مسيرتي أم على عائلتي؟",
    Chinese: "我应该专注于事业还是家庭？", Japanese: "キャリアと家族のどちらに集中すべきですか？",
  },
  "named-individual": {
    English: "How does Morgan feel about me?", Dutch: "Hoe voelt Morgan over mij?", Danish: "Hvordan føler Morgan for mig?",
    German: "Wie empfindet Morgan für mich?", French: "Que ressent Morgan pour moi ?", Spanish: "¿Qué siente Morgan por mí?",
    Turkish: "Morgan benim hakkımda ne hissediyor?", Arabic: "كيف يشعر مورغان تجاهي؟", Chinese: "摩根对我有什么感觉？", Japanese: "モーガンは私をどう思っていますか？",
  },
  "temporal-context": {
    English: "What changed after the car ride?", Dutch: "Wat veranderde er na de autorit?", Danish: "Hvad ændrede sig efter bilturen?",
    German: "Was hat sich nach der Autofahrt verändert?", French: "Qu'est-ce qui a changé après le trajet en voiture ?",
    Spanish: "¿Qué cambió después del viaje en coche?", Turkish: "Araba yolculuğundan sonra ne değişti?",
    Arabic: "ما الذي تغير بعد رحلة السيارة؟", Chinese: "乘车之后发生了什么变化？", Japanese: "車の移動の後で何が変わりましたか？",
  },
  "follow-up": {
    English: "What stands in the way?", Dutch: "Wat staat er in de weg?", Danish: "Hvad står i vejen?",
    German: "Was steht im Weg?", French: "Qu'est-ce qui fait obstacle ?", Spanish: "¿Qué está en el camino?",
    Turkish: "Önünde ne engel var?", Arabic: "ما الذي يقف في الطريق؟", Chinese: "障碍是什么？", Japanese: "何が障害になっていますか？",
  },
  ambiguous: {
    English: "Will it work out?", Dutch: "Komt het goed?", Danish: "Skal det nok gå?",
    German: "Wird es gut ausgehen?", French: "Est-ce que ça va marcher ?", Spanish: "¿Saldrá bien?",
    Turkish: "İşler yoluna girecek mi?", Arabic: "هل ستسير الأمور على ما يرام؟", Chinese: "事情会顺利吗？", Japanese: "うまくいくでしょうか？",
  },
  "implicit-subject": {
    English: "Should I wait before deciding?", Dutch: "Moet ik wachten voordat ik beslis?", Danish: "Skal jeg vente før jeg beslutter mig?",
    German: "Soll ich warten, bevor ich entscheide?", French: "Dois-je attendre avant de décider ?", Spanish: "¿Debo esperar antes de decidir?",
    Turkish: "Karar vermeden önce beklemeli miyim?", Arabic: "هل يجب أن أنتظر قبل أن أقرر؟", Chinese: "决定之前我应该等待吗？", Japanese: "決める前に待つべきですか？",
  },
};

export const FOLLOW_UP_ORIGINAL: Record<FixtureLanguage, string> = {
  English: "Will my relationship improve?", Dutch: "Gaat mijn relatie verbeteren?", Danish: "Vil mit forhold blive bedre?",
  German: "Wird sich meine Beziehung verbessern?", French: "Ma relation va-t-elle s'améliorer ?", Spanish: "¿Mejorará mi relación?",
  Turkish: "İlişkim düzelecek mi?", Arabic: "هل ستتحسن علاقتي؟", Chinese: "我的感情会改善吗？", Japanese: "私の関係は改善しますか？",
};

export interface CanonicalFixture {
  languageKey: string;
  normalizedQuestion: string;
  subject: string | null;
  subjects: string[];
  intent: string | null;
  intents: string[];
  requestedAnswerType: string | null;
  temporalOrientation: string | null;
  temporalContext: string | null;
  timeframe: string | null;
  referencedEvents: string[];
  implicitSubjects: string[];
  embeddedAssumptions: string[];
  unresolvedAmbiguities: string[];
  missingInformation: string[];
  semanticConfidence: number;
  uncertain: boolean;
  negation: boolean;
  conditional: boolean;
  stakes: string | null;
  alternatives: string[];
  entities: { text: string; type: string }[];
  assumption: string | null;
  isEnglish: boolean;
}

const base = {
  temporalContext: null, timeframe: null, referencedEvents: [], implicitSubjects: [],
  embeddedAssumptions: [], unresolvedAmbiguities: [], missingInformation: [],
  semanticConfidence: 0.92, uncertain: false, negation: false, conditional: false,
  stakes: null, alternatives: [], entities: [], assumption: null, isEnglish: false,
  requestedAnswerType: null, temporalOrientation: null,
};

export const CANONICAL: Record<FixtureCategory, CanonicalFixture> = {
  relationship: { ...base, languageKey: "relationship", normalizedQuestion: "Will my relationship improve?", subject: "love", subjects: ["love"], intent: "yes-no", intents: ["yes-no", "future"], requestedAnswerType: "yes-no", temporalOrientation: "future" },
  communication: { ...base, languageKey: "communication", normalizedQuestion: "Should I send him a message?", subject: "communication", subjects: ["communication"], intent: "communication-guidance", intents: ["communication-guidance", "decision"], requestedAnswerType: "communication-guidance", temporalOrientation: "present" },
  career: { ...base, languageKey: "career", normalizedQuestion: "Will I get the job?", subject: "career", subjects: ["career"], intent: "yes-no", intents: ["yes-no", "future"], requestedAnswerType: "yes-no", temporalOrientation: "future" },
  finances: { ...base, languageKey: "finances", normalizedQuestion: "Will my savings recover this year?", subject: "money", subjects: ["money"], intent: "prediction", intents: ["prediction", "future"], requestedAnswerType: "prediction", temporalOrientation: "future", timeframe: "this year" },
  family: { ...base, languageKey: "family", normalizedQuestion: "Will we have children soon?", subject: "family", subjects: ["family"], intent: "yes-no", intents: ["yes-no", "future"], requestedAnswerType: "yes-no", temporalOrientation: "future", timeframe: "soon" },
  relocation: { ...base, languageKey: "relocation", normalizedQuestion: "Will we move house next year?", subject: "housing", subjects: ["housing"], intent: "yes-no", intents: ["yes-no", "future"], requestedAnswerType: "yes-no", temporalOrientation: "future", timeframe: "next year" },
  future: { ...base, languageKey: "future", normalizedQuestion: "What does the future hold for us?", subject: "love", subjects: ["love"], intent: "prediction", intents: ["prediction", "future"], requestedAnswerType: "prediction", temporalOrientation: "future" },
  "yes-no": { ...base, languageKey: "yes-no", normalizedQuestion: "Is my partner faithful?", subject: "love", subjects: ["love"], intent: "yes-no", intents: ["yes-no"], requestedAnswerType: "yes-no", temporalOrientation: "present" },
  advice: { ...base, languageKey: "advice", normalizedQuestion: "What should I do about my neighbour?", subject: "friendship", subjects: ["friendship"], intent: "advice", intents: ["advice", "behavioral-guidance"], requestedAnswerType: "guidance", temporalOrientation: "present" },
  "multiple-intentions": { ...base, languageKey: "multiple-intentions", normalizedQuestion: "Should I focus on my career or my family?", subject: "career", subjects: ["career", "family"], intent: "decision", intents: ["decision", "comparative"], requestedAnswerType: "decision", temporalOrientation: "present", alternatives: ["focus on my career", "focus on my family"] },
  "named-individual": { ...base, languageKey: "named-individual", normalizedQuestion: "How does Morgan feel about me?", subject: "love", subjects: ["love"], intent: "emotional", intents: ["emotional", "yes-no"], requestedAnswerType: "interpretation", temporalOrientation: "present", entities: [{ text: "Morgan", type: "person" }] },
  "temporal-context": { ...base, languageKey: "temporal-context", normalizedQuestion: "What changed after the car ride?", subject: null, subjects: [], intent: "event-interpretation", intents: ["event-interpretation", "retrospective"], requestedAnswerType: "interpretation", temporalOrientation: "mixed", temporalContext: "the car ride", referencedEvents: ["the car ride"] },
  "follow-up": { ...base, languageKey: "follow-up", normalizedQuestion: "What stands in the way of my relationship improving?", subject: "love", subjects: ["love"], intent: "obstacles", intents: ["obstacles", "behavioral-guidance"], requestedAnswerType: "guidance", temporalOrientation: "present" },
  ambiguous: { ...base, languageKey: "ambiguous", normalizedQuestion: "Will it work out?", subject: null, subjects: [], intent: "yes-no", intents: ["yes-no"], requestedAnswerType: "yes-no", temporalOrientation: "future", unresolvedAmbiguities: ["it"], missingInformation: ["the subject of 'it'"], uncertain: true },
  "implicit-subject": { ...base, languageKey: "implicit-subject", normalizedQuestion: "Should I wait before deciding?", subject: "decisions", subjects: ["decisions"], intent: "decision", intents: ["decision", "conditions"], requestedAnswerType: "decision", temporalOrientation: "present", conditional: true },
};

export const REAL_WORLD_DUTCH = [
  {
    id: "conversation-aftermath",
    question: "Is alles nu met Morgan uitgepraat? Moet ik nog iets bespreken?",
    originalQuestion: "Is alles nu met Morgan uitgepraat? Moet ik nog iets bespreken?",
    canonical: {
      ...base, languageKey: "nl", normalizedQuestion: "Is everything now settled with Morgan? Should I still discuss anything?",
      subject: "communication", subjects: ["communication", "love"], intent: "advice", intents: ["advice", "communication-guidance", "decision"],
      requestedAnswerType: "communication-guidance", temporalOrientation: "present", implicitSubjects: ["communication"],
      entities: [{ text: "Morgan", type: "person" }],
    },
  },
  {
    id: "behaviour-after-car-ride",
    question: "Hoe moet ik me vandaag gedragen na de autorit?",
    originalQuestion: "Hoe moet ik me vandaag gedragen na de autorit?",
    canonical: {
      ...base, languageKey: "nl", normalizedQuestion: "How should I behave today after the car ride?",
      subject: "communication", subjects: ["communication"], intent: "behavioral-guidance", intents: ["behavioral-guidance", "retrospective"],
      requestedAnswerType: "guidance", temporalOrientation: "mixed", temporalContext: "the car ride", timeframe: "today",
      referencedEvents: ["the car ride"], implicitSubjects: ["communication"],
    },
  },
  {
    id: "exclusivity-marriage",
    question: "Wat moet er gebeuren voordat zij definitief kiest voor exclusiviteit en het herstellen van ons huwelijk?",
    originalQuestion: "Wat moet er gebeuren voordat zij definitief kiest voor exclusiviteit en het herstellen van ons huwelijk?",
    canonical: {
      ...base, languageKey: "nl", normalizedQuestion: "What needs to happen before she definitively chooses exclusivity and restoring our marriage?",
      subject: "marriage", subjects: ["marriage", "love"], intent: "conditions", intents: ["conditions", "decision"],
      requestedAnswerType: "guidance", temporalOrientation: "future", conditional: true, referencedEvents: ["restoring our marriage"],
      embeddedAssumptions: ["exclusivity and restoration of the marriage are desired outcomes"],
    },
  },
  {
    id: "move-or-stay",
    question: "Gaan we volgend jaar verhuizen of blijven we hier wonen?",
    originalQuestion: "Gaan we volgend jaar verhuizen of blijven we hier wonen?",
    canonical: {
      ...base, languageKey: "nl", normalizedQuestion: "Will we move next year or stay living here?",
      subject: "housing", subjects: ["housing"], intent: "decision", intents: ["decision", "comparative"],
      requestedAnswerType: "decision", temporalOrientation: "future", timeframe: "next year",
      alternatives: ["move next year", "stay living here"],
    },
  },
];
