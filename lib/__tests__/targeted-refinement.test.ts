import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  QUESTION_UNDERSTANDING_SYSTEM_PROMPT,
  parseQuestionUnderstandingContent,
} from "@/lib/interpretation/question-understanding";
import { extractNamedEntities } from "@/lib/interpretation/entities";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { validateResultsNarrative, RESULTS_NARRATIVE_SYSTEM_PROMPT } from "@/lib/interpretation/results-narrative";
import { validProviderContract } from "./helpers/provider-contract";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

const DUTCH = "Wordt Mahican nog romantisch nu hier in Nederland?";
const ENGLISH = "Will Mahican become romantic again now that we are here in the Netherlands?";

describe("targeted semantic refinement", () => {
  it("instructs the provider to recognise unfamiliar personal names from grammar without entity-classification noise", () => {
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toContain(DUTCH);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toContain(ENGLISH);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/known-name dictionary/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/unfamiliar/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/never mark the question uncertain or ambiguous merely because a name is unfamiliar/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/temporalOrientation is future/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/future change/i);
  });

  it("recognises the unfamiliar name Mahican in local grammatical extraction", () => {
    const entities = extractNamedEntities(ENGLISH);
    expect(entities).toContainEqual({ text: "Mahican", type: "person" });
    expect(entities.find((entity) => entity.text === "Netherlands")?.type).toBe("place");
  });

  it("preserves the validated future-change contract and keeps name uncertainty out of the final answer", async () => {
    const parsed = parseQuestionUnderstandingContent(JSON.stringify(validProviderContract({
      language: "Dutch",
      isEnglish: false,
      normalizedQuestion: ENGLISH,
      semanticTarget: "state",
      propositionText: "Mahican will become romantic again",
      propositionKind: "state",
      subject: "love",
      subjects: ["love"],
      intent: "yes-no",
      intents: ["yes-no", "future"],
      requestedAnswerType: "yes-no",
      temporalOrientation: "future",
      temporalAspect: "transition",
      timeframe: "now that we are here in the Netherlands",
      referencedEvents: [],
      reportedFacts: ["we are here in the Netherlands"],
      implicitSubjects: [],
      embeddedAssumptions: [],
      unresolvedAmbiguities: [],
      missingInformation: [],
      semanticConfidence: 0.9,
      uncertain: false,
      negation: false,
      negationScope: "none",
      conditional: false,
      modality: "prediction",
      entities: [{ text: "Mahican", type: "person" }, { text: "Netherlands", type: "place" }],
      geographicConstraints: ["Netherlands"],
      isProposition: true,
      propositionDesirability: "desirable",
      propositionConcepts: ["romantic", "change"],
      actionPhrase: null,
      actionStance: "none",
      semanticRoles: {
        actor: "Mahican",
        recipient: null,
        action: "become romantic",
        purpose: null,
        outcome: null,
        temporalContext: "now that we are here in the Netherlands",
      },
    })));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: DUTCH,
      cardIds: [24, 4, 28],
      understanding: {
        ...parsed.value,
        originalQuestion: DUTCH,
        entities: [{ text: "Mahican", type: "person" }, { text: "Netherlands", type: "place" }],
        unresolvedAmbiguities: ["The reading cannot confirm exactly who or what Mahican refers to"],
      },
    });
    expect(reading.plan.analysis.normalizedQuestion).toBe(ENGLISH);
    expect(reading.plan.analysis.temporalOrientation).toBe("future");
    expect(reading.plan.analysis.entities).toContainEqual({ text: "Mahican", type: "person" });
    expect(reading.plan.analysis.ambiguous).toBe(false);
    expect(reading.answer).toMatch(/Mahican/i);
    expect(reading.answer).not.toMatch(/cannot confirm exactly who or what|who or what Mahican refers to|unrecognized|unfamiliar name|does not name/i);
  });

  it("rejects narrative meta-commentary about entity classification and keeps direct answers concise", () => {
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/unfamiliar or culturally specific names/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/two or three sentences/i);
    const rejected = validateResultsNarrative({
      answer: "The reading cannot confirm exactly who or what Mahican refers to. The cards show warmth.",
      reading: "The cards describe warmth, openness and a slow change in how Mahican shows affection toward you.",
    });
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) expect(rejected.issues).toContain("entity-uncertainty-meta");
  });
});

describe("mobile results presentation refinement", () => {
  it("hides the duplicate answer avatar on mobile while retaining the Your reading avatar", () => {
    const answer = read("components/AnswerSection.tsx");
    expect(answer).toContain('className="mt-0.5 hidden sm:inline-flex"');
    expect(answer).toContain("sm:flex-row");
    expect(read("app/read/new/page.tsx")).toContain("<ReaderRevealPortrait />");
    const css = read("app/globals.css");
    expect(css).toMatch(/@media \(max-width: 639px\)\s*\{\s*\.reading-answer\s*\{[^}]*border-left:\s*0;[^}]*padding-left:\s*0;/);
  });

  it("reduces nested mobile padding and spacing on the results surface", () => {
    const display = read("components/NativeReadingDisplay.tsx");
    expect(display).toContain("space-y-4 sm:space-y-6");
    expect(display).toContain("space-y-5 px-3 py-4 sm:space-y-8 sm:px-8 sm:py-8");
    expect(display).toContain("pt-4 sm:pt-6");
    const page = read("app/read/new/page.tsx");
    expect(page).toContain("mb-3 sm:mb-5");
    expect(page).toContain("step-enter space-y-3 sm:space-y-6");
    expect(read("components/ReadingViewer.tsx")).toContain("space-y-3 sm:space-y-4");
  });
});
