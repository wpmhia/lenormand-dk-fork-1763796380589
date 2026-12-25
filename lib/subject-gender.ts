export type SubjectGender = "male" | "female" | "unspecified";

export const DEFAULT_SUBJECT_GENDER: SubjectGender = "unspecified";

export const SUBJECT_GENDER_OPTIONS: readonly {
  value: SubjectGender;
  label: string;
}[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "unspecified", label: "Unspecified" },
];

export function normalizeSubjectGender(value: unknown): SubjectGender {
  if (value === "male" || value === "female" || value === "unspecified") {
    return value;
  }
  return DEFAULT_SUBJECT_GENDER;
}

/**
 * One English instruction shared by the model prompt and Copy for AI. Subject gender
 * controls pronouns for the person asked about only; it never changes significators,
 * card meanings or the deterministic Reading.
 */
export function subjectGenderInstruction(value: unknown): string {
  const gender = normalizeSubjectGender(value);
  if (gender === "female") {
    return "Subject gender of the person asked about: female. Use she/her pronouns when referring to the person asked about. Use this only for pronouns about that person; never apply it to other people mentioned in the question, and do not guess the gender of other people from their names. This affects pronouns only and does not change card meanings, significators or the reading.";
  }
  if (gender === "male") {
    return "Subject gender of the person asked about: male. Use he/him pronouns when referring to the person asked about. Use this only for pronouns about that person; never apply it to other people mentioned in the question, and do not guess the gender of other people from their names. This affects pronouns only and does not change card meanings, significators or the reading.";
  }
  return "Subject gender of the person asked about: unspecified. Do not guess the gender of the person asked about from their name; use gender-neutral wording or they/them when needed, and do not guess the gender of other people mentioned in the question either. This affects pronouns only and does not change card meanings, significators or the reading.";
}
