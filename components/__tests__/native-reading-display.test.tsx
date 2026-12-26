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
  source: "deepseek" as const,
  model: "deepseek-flash",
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

  it("shows the error state with a plain retry and no old-engine fallback", () => {
    const html = render({ error: "boom", reading: null, onRetry: () => {} });
    expect(html).toContain("boom");
    expect(html).toContain("Try again");
    expect(html).not.toContain("Continue with a traditional reading");
    expect(html).not.toContain('data-testid="continue-traditional-reading"');
    expect(html).not.toContain("degraded-reading-notice");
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

  it("uses identical headings, body typography, spacing and divider for Answer and Your reading", () => {
    const html = render({ reading: READING });
    const headings = [...html.matchAll(/<h2 class="([^"]+)">(Answer|Your reading)<\/h2>/g)];
    expect(headings.map((match) => match[2])).toEqual(["Answer", "Your reading"]);
    expect(headings[0]?.[1]).toBe(headings[1]?.[1]);
    expect(headings[0]?.[1]).toContain("font-display");
    expect(headings[0]?.[1]).toContain("text-primary");
    expect(headings[0]?.[1]).toContain("text-xl");
    expect(headings[0]?.[1]).toContain("font-medium");

    const bodyClasses = [
      ...html.matchAll(
        /class="([^"]*reading-copy[^"]*)" data-testid="native-(?:answer|reading-body)"/g,
      ),
    ].map((match) => match[1]);
    expect(bodyClasses).toHaveLength(2);
    expect(bodyClasses[0]).toBe(bodyClasses[1]);
    expect(bodyClasses[0]).toContain("text-foreground");
    expect(bodyClasses[0]).toContain("text-[1rem]");

    const readingSection = html.slice(html.indexOf('aria-label="Your reading"'));
    expect(readingSection).toContain("border-t");
    expect(readingSection).toContain("pt-4");
    expect(readingSection).toContain("sm:pt-6");
  });

  it("strips a legacy leading Reading heading from the displayed reading without duplicating Your reading", () => {
    const html = render({
      reading: { ...READING, reading: "Reading\n\n### Horizontal lines\n\n- **Heart with Mountain**: An obstacle before the heart." },
    });
    expect(html.match(/<h2[^>]*>Your reading<\/h2>/g)).toHaveLength(1);
    expect(html).not.toMatch(/<h1[^>]*>Reading<\/h1>|<h2[^>]*>Reading<\/h2>|<h3[^>]*>Reading<\/h3>/);
    expect(html).toContain("An obstacle before the heart.");
  });

  it("renders Grand Tableau evidence in one compact expandable section without a duplicate heading", () => {
    const html = render({
      reading: {
        ...READING,
        reading: "Main narrative with **Heart** at the centre.\n\n### Explore all card combinations and houses\n\n#### Houses\n\n- **House 1**: Rider in its own house.",
      },
    });
    expect(html.match(/Explore all card combinations and houses/g)).toHaveLength(1);
    expect(html).toContain("<details");
    expect(html).toContain("<summary");
    expect(html).not.toMatch(/<h3[^>]*>Explore all card combinations and houses<\/h3>/);
    expect(html).toContain("Rider in its own house.");
  });

  it("has no manual classification controls in the D reading view", () => {
    const html = render({ reading: READING });
    expect(html).not.toContain("correct reading focus");
    expect(html).not.toContain("Life area");
    expect(html).not.toContain("Question type");
  });

  it("does not render Reading details or internal diagnostics", () => {
    const html = render({ reading: READING });
    expect(html).not.toContain("Reading details");
    expect(html).not.toContain("Spread: sentence-3 (3 cards)");
    expect(html).not.toContain("deepseek");
  });

  it("offers a minimal follow-up input with the shortened placeholder", () => {
    const html = render({ reading: READING });
    expect(html).toContain("Ask a follow-up question");
    expect(html).toContain('placeholder="Ask a follow-up question…"');
    expect(html).not.toContain("Same cards");
    expect(html).not.toContain("interactive-card");
    const inputTag = html.slice(html.indexOf("<input"), html.indexOf("/>", html.indexOf("<input")));
    expect(inputTag).toContain('data-rr-is-password="true"');
    expect(inputTag).toContain("rr-mask");
    expect(inputTag).toContain("focus-visible:ring-2");
    expect(inputTag).not.toContain("ring-offset-2");
  });

  it("renders follow-up exchanges as reading prose without nested cards or repeated labels", () => {
    const html = render({
      reading: READING,
      followUpReading: { ...READING, answer: "The follow-up answer." },
      followUpHistory: [{ role: "user", content: "And later?" }],
    });
    expect(html).toContain("The follow-up answer.");
    expect(html).toContain("And later?");
    expect(html).not.toMatch(/>Follow-up (?:question|answer)</);
    expect(html).not.toContain("rounded-xl border border-selected-border");
    expect(html).toContain("reading-copy min-w-0 flex-1 text-[1rem] text-foreground sm:text-[1.06rem]");
    expect(html).toContain("font-medium leading-relaxed");
  });

  it("separates multiple follow-up exchanges with a subtle divider", () => {
    const html = render({
      reading: READING,
      followUpHistory: [
        { question: "First question?", answer: "First answer." },
        { question: "Second question?", answer: "Second answer." },
      ],
    });
    expect(html).toContain("border-t border-border/30 pt-5");
    expect(html.match(/data-testid="follow-up-answer"/g)).toHaveLength(2);
  });

  it("keeps the follow-up error retry action", () => {
    const html = render({
      reading: READING,
      followUpError: "The follow-up could not be generated.",
      onRetryFollowUp: () => {},
    });
    expect(html).toContain("The follow-up could not be generated.");
    expect(html).toContain("Try again");
  });
  it("hides the Answer while the one interpretation call is pending", () => {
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
