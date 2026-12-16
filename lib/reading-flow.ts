export type ReadingStep = "setup" | "drawing" | "results";
export type DrawingMethod = "virtual" | "physical";

export const QUESTION_REQUIRED_ERROR = "Please enter a question to guide your reading.";

export function validateQuestionForReading(question: string): string | null {
  return question.trim().length > 0 ? null : QUESTION_REQUIRED_ERROR;
}

export function resolveDrawingMethod(method: DrawingMethod | null | undefined): DrawingMethod {
  return method ?? "virtual";
}

export function primaryActionLabel(method: DrawingMethod | null | undefined): string {
  return resolveDrawingMethod(method) === "physical" ? "Enter My Cards" : "Draw the Cards";
}

export function clearQuestionValidationError(error: string): string {
  return error === QUESTION_REQUIRED_ERROR ? "" : error;
}

export function previousStep(step: ReadingStep): ReadingStep {
  if (step === "results") return "drawing";
  if (step === "drawing") return "setup";
  return "setup";
}
