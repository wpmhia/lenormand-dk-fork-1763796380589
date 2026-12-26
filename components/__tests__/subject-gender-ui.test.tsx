import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

globalThis.React = React;

import { ReadingSetup } from "@/components/reading/ReadingSetup";
import { DEFAULT_SPREAD } from "@/lib/spreads";

const baseProps = {
  question: "Hoe kijkt Mahican op dit moment naar ons huwelijk?",
  onQuestionChange: () => {},
  spread: DEFAULT_SPREAD,
  onSpreadChange: () => {},
  method: "virtual" as const,
  onMethodChange: () => {},
  onContinue: () => {},
};

describe("subject gender selector", () => {
  it("shows the exact label, three options and Unspecified selected by default", () => {
    const html = renderToStaticMarkup(React.createElement(ReadingSetup, baseProps));
    expect(html).toContain("Subject gender (optional)");
    expect(html).toContain(">Male<");
    expect(html).toContain(">Female<");
    expect(html).toContain(">Unspecified<");
    const selector = html.slice(
      html.indexOf('data-testid="subject-gender-selector"'),
      html.indexOf("</div>", html.indexOf('data-testid="subject-gender-selector"')),
    );
    expect(selector).toMatch(/aria-checked="true"[^>]*>Unspecified</);
    expect(selector).toMatch(/aria-checked="false"[^>]*>Male</);
    expect(selector).toMatch(/aria-checked="false"[^>]*>Female</);
  });

  it("is placed directly below the question and before spread and draw controls", () => {
    const html = renderToStaticMarkup(React.createElement(ReadingSetup, baseProps));
    const questionAt = html.indexOf('id="question"');
    const genderAt = html.indexOf("Subject gender (optional)");
    const spreadAt = html.indexOf("Choose your spread");
    const methodAt = html.indexOf("How do you want to draw?");
    const actionAt = html.indexOf('data-testid="reading-continue"');
    expect(questionAt).toBeGreaterThan(-1);
    expect(genderAt).toBeGreaterThan(questionAt);
    expect(genderAt).toBeLessThan(spreadAt);
    expect(genderAt).toBeLessThan(methodAt);
    expect(genderAt).toBeLessThan(actionAt);
  });

  it("wires one subjectGender state through setup, reading, follow-up, history and share", () => {
    const root = resolve(__dirname, "../..");
    const read = (path: string) => readFileSync(resolve(root, path), "utf8");
    const page = read("app/read/new/page.tsx");
    const hook = read("hooks/useReading.ts");
    const storage = read("hooks/useAutoSaveReading.ts");

    expect(page).toContain("useState<SubjectGender>(DEFAULT_SUBJECT_GENDER)");
    expect(page).toContain("subjectGender={subjectGender}");
    expect(page).toContain("onSubjectGenderChange={setSubjectGender}");
    expect(page).toContain("subjectGender,");
    expect(page).toContain("setSubjectGender(DEFAULT_SUBJECT_GENDER)");
    expect(hook).toContain("subjectGender,");
    expect(storage).toContain("subjectGender,");
    expect(read("components/NativeReadingDisplay.tsx")).toContain("subjectGender={subjectGender}");
    expect(read("components/CopyForAIButton.tsx")).toContain("subjectGender,");
    expect(read("app/read/shared/[encoded]/SharedReadingClient.tsx")).toContain("subjectGender");
    expect(page).not.toContain("significatorType");
    expect(page).not.toContain("significatorToPreference");
    expect(hook).not.toContain("significatorType");
    expect(hook).toContain('significatorPreference: "both"');
    expect(read("components/reading/ReadingHeader.tsx")).not.toContain("Reading focus");
  });
});
