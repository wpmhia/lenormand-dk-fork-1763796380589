import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";

globalThis.React = React;

vi.mock("next/link", () => ({ default: ({ children }: { children: unknown }) => children }));
vi.mock("@/lib/analytics", () => ({ trackEvent: () => {} }));
vi.mock("@/lib/spread-completion", () => ({ reportCompletion: () => {} }));
vi.mock("@/components/CopyForAIButton", () => ({ CopyForAIButton: () => null }));

import { NativeReadingDisplay } from "@/components/NativeReadingDisplay";

const QUESTION = "Will my project advance this year?";
const READING = {
  answer: "The cards favour the project.",
  reading: "The project paragraph. The road paragraph.",
  sections: [],
  plan: {
    question: QUESTION,
    spreadId: "sentence-3",
    analysis: { subject: "career", subjects: ["career"], intent: "yes-no", intents: ["yes-no"], negation: false, conditional: false, assumption: null, ambiguous: false, understood: true },
    primaryTheme: { concept: "work", label: "Fox" },
    dominant: null,
    combinations: [],
    supporting: [],
    contradicting: [],
    secondary: [],
    unresolved: [],
    direction: "favourable" as const,
    conclusion: { key: "answer.favourable.yes-no", evidence: [] },
    coverage: { selected: 1, missingKeys: [] },
  },
  missing: [],
  wordCount: 10,
  engineVersion: "lenormand-native.v1",
  facts: {
    spreadId: "sentence-3" as const,
    cardCount: 3,
    layout: "line" as const,
    rows: 1,
    columns: 3,
    hasHouses: false,
    cards: [],
    pairs: [],
    triples: [],
    groups: [],
    centre: null,
    houses: [],
    significator: null,
  },
  technical: ["Spread: sentence-3 (3 cards)"],
};

const base: Record<string, unknown> = {
  reading: null,
  isPending: false,
  error: null,
  followUpReading: null,
  followUpPending: false,
  followUpError: null,
  followUpHistory: [],
  onFollowUp: () => {},
  spreadId: "sentence-3" as const,
  question: QUESTION,
  drawnCards: [1, 2, 3].map((id, position) => ({ id, position })),
  significatorPreference: "both" as const,
  completionId: null,
};

function render(props: Record<string, unknown>) {
  return renderToStaticMarkup(
    React.createElement(NativeReadingDisplay, { ...base, ...props } as never),
  );
}

describe("NativeReadingDisplay: answer first, reading below, states honest", () => {
  it("shows the premium portrait preparation state while the engine runs", () => {
    const html = render({ isPending: true, reading: null });
    expect(html).toContain('data-testid="reading-preparing"');
    expect(html).toContain("Preparing your reading…");
    expect(html).toContain("lenormand-reader-reveal-mobile");
    expect(html).not.toContain("Reading your cards");
  });

  it("shows the error state with retry and traditional-reading options", () => {
    const html = render({
      error: "boom",
      reading: null,
      onRetry: () => {},
      onContinueTraditional: () => {},
    });
    expect(html).toContain("boom");
    expect(html).toContain("Try again");
    expect(html).toContain("Continue with a traditional reading");
    expect(html).toContain('data-testid="continue-traditional-reading"');
  });

  it("discloses degraded traditional readings without claiming question-specific understanding", () => {
    const html = render({
      reading: READING,
      degradedMode: true,
      onRetry: () => {},
    });
    expect(html).toContain('data-testid="degraded-reading-notice"');
    expect(html).toContain("Question-specific understanding is temporarily unavailable");
    expect(html).toContain("traditional, question-independent reading");
    expect(html).toContain("The cards favour the project.");
  });

  it("renders the Answer above Your reading", () => {
    const html = render({ reading: READING });
    const answerAt = html.indexOf("The cards favour the project.");
    const titleAt = html.indexOf("Your reading");
    const readingAt = html.indexOf("The project paragraph.");
    expect(answerAt).toBeGreaterThan(-1);
    expect(titleAt).toBeGreaterThan(-1);
    expect(answerAt).toBeLessThan(titleAt);
    expect(titleAt).toBeLessThan(readingAt);
  });

  it("keeps manual correction optional after the reading", () => {
    const without = render({ reading: READING });
    expect(without).not.toContain("correct reading focus");
    const withCorrection = render({
      reading: READING,
      focus: null,
      onFocusChange: () => {},
    });
    expect(withCorrection).toContain("Advanced: correct reading focus");
    expect(withCorrection).toContain("Life area");
    expect(withCorrection).toContain("Question type");
  });

  it("offers Reading details as a secondary view", () => {
    const html = render({ reading: READING });
    expect(html).toContain("Reading details");
    expect(html).toContain("Spread: sentence-3 (3 cards)");
  });

  it("offers the follow-up block", () => {
    const html = render({ reading: READING });
    expect(html).toContain("Ask a follow-up question");
    expect(html).toContain("Same cards");
  });

  it("renders the follow-up answer when one exists", () => {
    const html = render({
      reading: READING,
      followUpReading: { ...READING, answer: "The follow-up answer." },
      followUpHistory: [{ role: "user", content: "And later?" }],
    });
    expect(html).toContain("Follow-up answer");
    expect(html).toContain("The follow-up answer.");
    expect(html).toContain("And later?");
  });
  it("hides the internal native answer while answer formulation is pending", () => {
    const html = render({ isPending: true, reading: READING });
    expect(html).toContain('data-testid="reading-preparing"');
    expect(html).not.toContain("The cards favour the project.");
    expect(html).not.toContain('data-testid="native-answer"');
  });

  it("uses the shared preparation state while a follow-up is pending and never shows a stale follow-up answer", () => {
    const html = render({
      reading: READING,
      followUpPending: true,
      followUpReading: { ...READING, answer: "Old follow-up answer." },
      followUpHistory: [{ role: "user", content: "And later?" }],
    });
    expect(html).toContain('data-testid="follow-up-preparing"');
    expect(html).toContain('data-testid="reading-preparing"');
    expect(html).not.toContain("Old follow-up answer.");
  });

});
