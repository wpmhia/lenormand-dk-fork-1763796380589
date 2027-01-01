import type { SpreadId } from "@/lib/spread-definitions";
import type { SubjectGender } from "@/lib/subject-gender";

export type EvaluationDomain = "relationship" | "family" | "work" | "practical-decision";
export type EvaluationIntent = "predictive" | "explanatory" | "comparative" | "advisory";
export type EvaluationFraming = "negative" | "neutral" | "positive";

export interface EvaluationFixture {
  id: string;
  spreadId: SpreadId;
  domain: EvaluationDomain;
  intent: EvaluationIntent;
  cardIds: number[];
  significatorPreference: "woman" | "man" | "both";
  subjectGender: SubjectGender;
  baseQuestion: string;
  negativeFraming: string;
  positiveFraming: string;
  comparisonOptions?: [string, string];
  note: string;
}

export const SEMANTIC_VALIDATION_FRAMINGS: EvaluationFraming[] = [
  "negative",
  "neutral",
  "positive",
];

export const SEMANTIC_VALIDATION_REPEATS = 5;

export const SEMANTIC_VALIDATION_CORPUS: EvaluationFixture[] = [
  {
    id: "s3-relationship-predictive",
    spreadId: "sentence-3",
    domain: "relationship",
    intent: "predictive",
    cardIds: [24, 21, 33],
    significatorPreference: "both",
    subjectGender: "female",
    baseQuestion: "How is our marriage likely to develop?",
    negativeFraming: "I fear the worst for our marriage.",
    positiveFraming: "I hope for the best for our marriage.",
    note: "Heart, Mountain, Key; classic obstacle-to-opening line.",
  },
  {
    id: "s3-family-explanatory",
    spreadId: "sentence-3",
    domain: "family",
    intent: "explanatory",
    cardIds: [29, 13, 4],
    significatorPreference: "woman",
    subjectGender: "female",
    baseQuestion: "What explains the current tension in our family?",
    negativeFraming: "I fear the current tension in our family is a bad sign.",
    positiveFraming: "I hope the current tension in our family is a passing phase.",
    note: "Woman, Child, House; explanatory family focus with woman significator.",
  },
  {
    id: "s3-work-comparative",
    spreadId: "sentence-3",
    domain: "work",
    intent: "comparative",
    cardIds: [14, 6, 31],
    significatorPreference: "both",
    subjectGender: "unspecified",
    baseQuestion: "Which option is better supported for my work, staying or leaving?",
    negativeFraming: "I fear both work options will end badly.",
    positiveFraming: "I hope one work option will clearly succeed.",
    comparisonOptions: ["staying", "leaving"],
    note: "Fox, Clouds, Sun; comparative work decision.",
  },
  {
    id: "s3-practical-advisory",
    spreadId: "sentence-3",
    domain: "practical-decision",
    intent: "advisory",
    cardIds: [22, 19, 27],
    significatorPreference: "both",
    subjectGender: "unspecified",
    baseQuestion: "What should I do about the decision before me?",
    negativeFraming: "I am afraid any choice will lead to loss.",
    positiveFraming: "I am hopeful a good choice is possible.",
    note: "Paths, Tower, Letter; advisory practical decision.",
  },
  {
    id: "s3-relationship-predictive-bond",
    spreadId: "sentence-3",
    domain: "relationship",
    intent: "predictive",
    cardIds: [29, 24, 8],
    significatorPreference: "woman",
    subjectGender: "female",
    baseQuestion: "How is the emotional bond likely to develop?",
    negativeFraming: "I fear the emotional bond is ending.",
    positiveFraming: "I hope the emotional bond is recovering.",
    note: "Woman, Heart, Coffin; withdrawal versus ending is central.",
  },
  {
    id: "s5-relationship-explanatory",
    spreadId: "sentence-5",
    domain: "relationship",
    intent: "explanatory",
    cardIds: [29, 28, 24, 21, 33],
    significatorPreference: "both",
    subjectGender: "female",
    baseQuestion: "What explains the current distance between us?",
    negativeFraming: "I fear the distance between us is a bad sign.",
    positiveFraming: "I hope the distance between us is temporary.",
    note: "Both significators with Heart, Mountain, Key.",
  },
  {
    id: "s5-family-comparative",
    spreadId: "sentence-5",
    domain: "family",
    intent: "comparative",
    cardIds: [4, 13, 18, 9, 30],
    significatorPreference: "both",
    subjectGender: "unspecified",
    baseQuestion: "Which family approach is better supported, staying close or setting boundaries?",
    negativeFraming: "I fear both family approaches will cause harm.",
    positiveFraming: "I hope one family approach will bring harmony.",
    comparisonOptions: ["staying close", "setting boundaries"],
    note: "House, Child, Dog, Bouquet, Lily; comparative family approach.",
  },
  {
    id: "s5-work-advisory",
    spreadId: "sentence-5",
    domain: "work",
    intent: "advisory",
    cardIds: [14, 35, 34, 25, 30],
    significatorPreference: "both",
    subjectGender: "unspecified",
    baseQuestion: "What should I do to improve my work situation?",
    negativeFraming: "I am afraid my work situation cannot improve.",
    positiveFraming: "I am hopeful my work situation can improve.",
    note: "Fox, Anchor, Fish, Ring, Lily; advisory work stability.",
  },
  {
    id: "s5-practical-predictive",
    spreadId: "sentence-5",
    domain: "practical-decision",
    intent: "predictive",
    cardIds: [22, 27, 12, 6, 19],
    significatorPreference: "both",
    subjectGender: "unspecified",
    baseQuestion: "How is this practical decision likely to develop?",
    negativeFraming: "I fear this decision will go wrong.",
    positiveFraming: "I hope this decision will go well.",
    note: "Paths, Letter, Birds, Clouds, Tower; practical development.",
  },
  {
    id: "s5-family-explanatory-change",
    spreadId: "sentence-5",
    domain: "family",
    intent: "explanatory",
    cardIds: [13, 9, 30, 8, 31],
    significatorPreference: "both",
    subjectGender: "unspecified",
    baseQuestion: "What explains the recent change in our family?",
    negativeFraming: "I fear the recent change in our family is a bad sign.",
    positiveFraming: "I hope the recent change in our family will settle well.",
    note: "Child, Bouquet, Lily, Coffin, Sun; family transition.",
  },
  {
    id: "p9-relationship-comparative",
    spreadId: "comprehensive",
    domain: "relationship",
    intent: "comparative",
    cardIds: [29, 28, 24, 21, 33, 8, 16, 31, 18],
    significatorPreference: "both",
    subjectGender: "female",
    baseQuestion: "Which relationship direction is better supported, staying committed or separating?",
    negativeFraming: "I fear neither relationship direction can succeed.",
    positiveFraming: "I hope one relationship direction will clearly succeed.",
    comparisonOptions: ["staying committed", "separating"],
    note: "Petit Tableau with both significators and Heart/Coffin/Sun axis.",
  },
  {
    id: "p9-family-advisory",
    spreadId: "comprehensive",
    domain: "family",
    intent: "advisory",
    cardIds: [4, 13, 29, 28, 18, 9, 30, 8, 24],
    significatorPreference: "both",
    subjectGender: "female",
    baseQuestion: "What should I do to support my family through this period?",
    negativeFraming: "I am afraid I will fail my family in this period.",
    positiveFraming: "I am hopeful I can support my family well in this period.",
    note: "Petit Tableau family support with both significators.",
  },
  {
    id: "p9-work-predictive",
    spreadId: "comprehensive",
    domain: "work",
    intent: "predictive",
    cardIds: [14, 35, 34, 6, 31, 25, 30, 16, 33],
    significatorPreference: "both",
    subjectGender: "unspecified",
    baseQuestion: "How is my work situation likely to develop?",
    negativeFraming: "I fear my work situation will deteriorate.",
    positiveFraming: "I hope my work situation will improve.",
    note: "Petit Tableau work development.",
  },
  {
    id: "p9-practical-explanatory",
    spreadId: "comprehensive",
    domain: "practical-decision",
    intent: "explanatory",
    cardIds: [22, 19, 27, 12, 6, 14, 21, 25, 18],
    significatorPreference: "both",
    subjectGender: "unspecified",
    baseQuestion: "What explains the obstacle in this practical decision?",
    negativeFraming: "I fear this obstacle is a permanent failure.",
    positiveFraming: "I hope this obstacle is only a delay.",
    note: "Petit Tableau practical obstacle explanation.",
  },
  {
    id: "p9-work-comparative",
    spreadId: "comprehensive",
    domain: "work",
    intent: "comparative",
    cardIds: [14, 25, 35, 34, 6, 31, 19, 27, 16],
    significatorPreference: "both",
    subjectGender: "unspecified",
    baseQuestion: "Which work option is better supported, the current role or a new role?",
    negativeFraming: "I fear both work options are poor.",
    positiveFraming: "I hope one work option is clearly promising.",
    comparisonOptions: ["current role", "new role"],
    note: "Petit Tableau comparative work options.",
  },
  {
    id: "gt-relationship-advisory",
    spreadId: "grand-tableau",
    domain: "relationship",
    intent: "advisory",
    cardIds: [
      22, 7, 32, 25, 13, 33, 34, 29, 1,
      35, 10, 36, 12, 3, 28, 4, 23, 20,
      11, 6, 17, 26, 30, 15, 21, 19, 5,
      18, 27, 2, 9, 16, 24, 8, 31, 14,
    ],
    significatorPreference: "both",
    subjectGender: "female",
    baseQuestion: "What should I do about the strain in our marriage?",
    negativeFraming: "I am afraid the strain in our marriage cannot be repaired.",
    positiveFraming: "I hope the strain in our marriage can be repaired.",
    note: "Original audited Grand Tableau fixture; both significators.",
  },
  {
    id: "gt-family-predictive",
    spreadId: "grand-tableau",
    domain: "family",
    intent: "predictive",
    cardIds: [
      33, 34, 29, 1, 35, 10, 36, 12, 3,
      28, 4, 23, 20, 11, 6, 17, 26, 30,
      15, 21, 19, 5, 18, 27, 2, 9, 16,
      24, 8, 31, 14, 22, 7, 32, 25, 13,
    ],
    significatorPreference: "both",
    subjectGender: "female",
    baseQuestion: "How is our family situation likely to develop?",
    negativeFraming: "I fear our family situation will worsen.",
    positiveFraming: "I hope our family situation will improve.",
    note: "Grand Tableau order 2 (rotation of audited deck).",
  },
  {
    id: "gt-work-explanatory",
    spreadId: "grand-tableau",
    domain: "work",
    intent: "explanatory",
    cardIds: [
      36, 12, 3, 28, 4, 23, 20, 11, 6,
      17, 26, 30, 15, 21, 19, 5, 18, 27,
      2, 9, 16, 24, 8, 31, 14, 22, 7,
      32, 25, 13, 33, 34, 29, 1, 35, 10,
    ],
    significatorPreference: "both",
    subjectGender: "unspecified",
    baseQuestion: "What explains the current conflict at work?",
    negativeFraming: "I fear the current conflict at work is damaging everything.",
    positiveFraming: "I hope the current conflict at work is resolving.",
    note: "Grand Tableau order 3 (rotation of audited deck).",
  },
  {
    id: "gt-practical-comparative",
    spreadId: "grand-tableau",
    domain: "practical-decision",
    intent: "comparative",
    cardIds: [
      20, 11, 6, 17, 26, 30, 15, 21, 19,
      5, 18, 27, 2, 9, 16, 24, 8, 31,
      14, 22, 7, 32, 25, 13, 33, 34, 29,
      1, 35, 10, 36, 12, 3, 28, 4, 23,
    ],
    significatorPreference: "both",
    subjectGender: "unspecified",
    baseQuestion: "Which practical option is better supported, moving forward or waiting?",
    negativeFraming: "I fear both practical options will fail.",
    positiveFraming: "I hope one practical option will succeed.",
    comparisonOptions: ["moving forward", "waiting"],
    note: "Grand Tableau order 4 (rotation of audited deck).",
  },
  {
    id: "gt-practical-advisory",
    spreadId: "grand-tableau",
    domain: "practical-decision",
    intent: "advisory",
    cardIds: [
      15, 21, 19, 5, 18, 27, 2, 9, 16,
      24, 8, 31, 14, 22, 7, 32, 25, 13,
      33, 34, 29, 1, 35, 10, 36, 12, 3,
      28, 4, 23, 20, 11, 6, 17, 26, 30,
    ],
    significatorPreference: "both",
    subjectGender: "unspecified",
    baseQuestion: "What should I do about the practical decision I am facing?",
    negativeFraming: "I am afraid I will choose wrongly.",
    positiveFraming: "I am hopeful I will choose wisely.",
    note: "Grand Tableau order 5 (rotation of audited deck).",
  },
];

export function framedQuestion(fixture: EvaluationFixture, framing: EvaluationFraming): string {
  if (framing === "negative") return `${fixture.negativeFraming} ${fixture.baseQuestion}`;
  if (framing === "positive") return `${fixture.positiveFraming} ${fixture.baseQuestion}`;
  return fixture.baseQuestion;
}

export function corpusCoverage() {
  const spreads = new Map<string, number>();
  const domains = new Map<string, number>();
  const intents = new Map<string, number>();
  for (const fixture of SEMANTIC_VALIDATION_CORPUS) {
    spreads.set(fixture.spreadId, (spreads.get(fixture.spreadId) ?? 0) + 1);
    domains.set(fixture.domain, (domains.get(fixture.domain) ?? 0) + 1);
    intents.set(fixture.intent, (intents.get(fixture.intent) ?? 0) + 1);
  }
  return {
    fixtures: SEMANTIC_VALIDATION_CORPUS.length,
    spreads: Object.fromEntries(spreads),
    domains: Object.fromEntries(domains),
    intents: Object.fromEntries(intents),
  };
}
