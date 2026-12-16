import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  QUESTION_REQUIRED_ERROR,
  clearQuestionValidationError,
  previousStep,
  primaryActionLabel,
  resolveDrawingMethod,
  validateQuestionForReading,
} from "@/lib/reading-flow";

const pageSource = readFileSync(resolve(__dirname, "../../app/read/new/page.tsx"), "utf8");

describe("reading flow helpers", () => {
  it("defaults to the virtual deck and changes the primary action label by method", () => {
    expect(resolveDrawingMethod(null)).toBe("virtual");
    expect(resolveDrawingMethod(undefined)).toBe("virtual");
    expect(resolveDrawingMethod("virtual")).toBe("virtual");
    expect(resolveDrawingMethod("physical")).toBe("physical");
    expect(primaryActionLabel(null)).toBe("Draw the Cards");
    expect(primaryActionLabel("virtual")).toBe("Draw the Cards");
    expect(primaryActionLabel("physical")).toBe("Enter My Cards");
  });

  it("validates empty and whitespace-only questions", () => {
    expect(validateQuestionForReading("")).toBe(QUESTION_REQUIRED_ERROR);
    expect(validateQuestionForReading("   \n\t ")).toBe(QUESTION_REQUIRED_ERROR);
    expect(validateQuestionForReading("Will this situation move forward?")).toBeNull();
  });

  it("clears only the obsolete question-validation error when the user corrects the question", () => {
    expect(clearQuestionValidationError(QUESTION_REQUIRED_ERROR)).toBe("");
    expect(clearQuestionValidationError("Failed to load cards.")).toBe("Failed to load cards.");
    expect(clearQuestionValidationError("")).toBe("");
  });

  it("moves backwards without discarding the selected method", () => {
    expect(previousStep("results")).toBe("drawing");
    expect(previousStep("drawing")).toBe("setup");
    expect(previousStep("setup")).toBe("setup");
  });
});

describe("page wiring guards", () => {
  it("method selection only changes the method and never navigates", () => {
    const start = pageSource.indexOf("const handleMethodChange");
    const end = pageSource.indexOf("// The primary action independently validates");
    const handler = pageSource.slice(start, end);
    expect(handler).toContain("setMethod(selectedMethod);");
    expect(handler).not.toMatch(/setStep\(|router\.|setError\(/);
  });

  it("continue independently validates the question, clears obsolete errors and advances", () => {
    const start = pageSource.indexOf("const handleContinue");
    const end = pageSource.indexOf("return (", start);
    const handler = pageSource.slice(start, end);
    expect(handler).toContain("validateQuestionForReading(question)");
    expect(handler).toContain("setError(validationError);");
    expect(handler).toContain("setError(\"\");");
    expect(handler).toContain("setMethod(resolveDrawingMethod(method));");
    expect(handler).toContain('setStep("drawing");');
  });

  it("back navigation preserves the selected method", () => {
    const start = pageSource.indexOf("const handleBack");
    const end = pageSource.indexOf("// Handle virtual deck draw");
    const handler = pageSource.slice(start, end);
    expect(handler).toContain("setStep(previousStep(step));");
    expect(handler).not.toContain("setMethod(");
    expect(handler).not.toContain('setMethod("virtual")');
  });

  it("changing the question clears the obsolete validation error", () => {
    const start = pageSource.indexOf("onQuestionChange={(value)");
    const end = pageSource.indexOf("}}", start);
    const handler = pageSource.slice(start, end + 2);
    expect(handler).toContain("setQuestion(value);");
    expect(handler).toContain("clearQuestionValidationError(current)");
  });
});
