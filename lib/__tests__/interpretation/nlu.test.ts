import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { classifyQuestion, detectPersonNames, maskPersonNames, resetNluReaders } from "@/lib/nlu/engine";
import { normalizeDomainSpelling } from "@/lib/nlu/spelling";
import { TRAINING_CORPUS } from "@/lib/nlu/corpus";
import { VALIDATION_CASES } from "@/lib/nlu/validation";
import { isClearlyOutOfDomain, resolveQuestionAnalysis } from "@/lib/interpretation/question-router";

const root = resolve(__dirname, "..", "..", "..");

function normalized(question: string): string {
  return maskPersonNames(
    question.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim(),
    detectPersonNames(question),
  );
}

describe("English NLU model and corpus", () => {
  it("ships a fixed English-only versioned model artefact", () => {
    const file = resolve(root, "lib/nlu/model.json");
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeGreaterThan(10_000);
    const model = JSON.parse(readFileSync(file, "utf8")) as { version: number; locale: string; kinds: Record<string, unknown> };
    expect(model.version).toBe(1);
    expect(model.locale).toBe("en");
    expect(Object.keys(model.kinds).sort()).toEqual(["intent", "subject"]);
    expect(TRAINING_CORPUS.subject.length).toBeGreaterThan(200);
    expect(TRAINING_CORPUS.intent.length).toBeGreaterThan(150);
  });

  it("keeps the held-out validation corpus separate from training", () => {
    const training = new Set(
      [...TRAINING_CORPUS.subject, ...TRAINING_CORPUS.intent].map((item) => normalized(item.utterance)),
    );
    const overlaps = VALIDATION_CASES.filter((item) => training.has(normalized(item.question)));
    expect(overlaps.map((item) => item.question)).toEqual([]);
    expect(VALIDATION_CASES.length).toBeGreaterThanOrEqual(70);
  });

  it("classifies deterministically and masks unseen names", async () => {
    resetNluReaders();
    const first = await classifyQuestion("How does Casey feel about me?");
    const second = await classifyQuestion("How does Casey feel about me?");
    expect(second).toEqual(first);
    expect(detectPersonNames("How does Casey feel about me?")).toContain("Casey");
    expect(first.maskedQuestion).toContain("person");
    expect(first.maskedQuestion).not.toContain("Casey");
    expect(first.intent.intent).toBe("emotional");
  });

  it("repairs short domain spelling slips without breaking common words", () => {
    expect(normalizeDomainSpelling("Will I get the jb?")).toBe("Will I get the job?");
    expect(normalizeDomainSpelling("Will my reltionship get better?")).toBe("Will my relationship get better?");
    expect(normalizeDomainSpelling("What does the next stretch of my career look like?")).toBe(
      "What does the next stretch of my career look like?",
    );
    expect(normalizeDomainSpelling("Will he come back to me?")).toBe("Will he come back to me?");
  });

  it("rejects clearly unrelated requests instead of forcing a subject", async () => {
    for (const question of [
      "What is the capital of Norway?",
      "How do I repair a bicycle?",
      "How do I bake sourdough bread?",
    ]) {
      expect(isClearlyOutOfDomain(question), question).toBe(true);
      const nlu = await classifyQuestion(question);
      const analysis = resolveQuestionAnalysis(question, {}, nlu);
      expect(analysis.understood, question).toBe(false);
      expect(analysis.subject, question).toBeNull();
    }
  });

  it("uses the local model for natural questions the old keyword list missed", async () => {
    const nlu = await classifyQuestion("Will the property transaction close?");
    const analysis = resolveQuestionAnalysis("Will the property transaction close?", {}, nlu);
    expect(analysis.understood).toBe(true);
    expect(analysis.subject).toBe("housing");
    expect(analysis.intent).toBe("yes-no");
  });
});
