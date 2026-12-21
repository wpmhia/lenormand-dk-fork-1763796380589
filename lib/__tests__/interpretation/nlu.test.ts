import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { isClearlyOutOfDomain, resolveQuestionAnalysis, routeQuestion } from "@/lib/interpretation/question-router";
import { buildNativeReading } from "@/lib/interpretation/narrative";

const root = resolve(__dirname, "..", "..", "..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

describe("local NLU removal and question-understanding boundary", () => {
  it("removes obsolete language-detection and NLP.js dependencies", () => {
    const pkg = JSON.parse(read("package.json")) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const name of [
      "@nlpjs/core",
      "@nlpjs/lang-en",
      "@nlpjs/neural",
      "@nlpjs/nlu",
      "@nlpjs/similarity",
      "franc-min",
      "languagedetect",
    ]) {
      expect(all[name], name).toBeUndefined();
    }
  });

  it("keeps production sources free of local NLP classifiers and language detection", () => {
    for (const file of [
      "lib/interpretation/narrative.ts",
      "lib/interpretation/question-router.ts",
      "lib/interpretation/engine.ts",
      "lib/interpretation/language-codes.ts",
      "hooks/useNativeReading.ts",
    ]) {
      const source = read(file);
      expect(source, file).not.toMatch(/@nlpjs|franc-min|languagedetect|lib\/nlu|nlu\/engine/);
    }
  });

  it("trusts a validated understanding hint instead of locally deriving or overriding subject and intent", () => {
    const question = "Will she stay because she is angry?";
    const analysis = resolveQuestionAnalysis(question, {
      understanding: {
        normalizedQuestion: question,
        subject: "love",
        subjects: ["love"],
        intent: "explanation",
        intents: ["explanation"],
        requestedAnswerType: "explanation",
        temporalOrientation: "future",
        uncertain: false,
      },
    });
    expect(analysis.subject).toBe("love");
    expect(analysis.intent).toBe("explanation");
    expect(analysis.requestedAnswerType).toBe("explanation");
    expect(analysis.understandingSource).toBe("understanding-service");
  });

  it("does not recover a neutral understanding hint through local rules", () => {
    const question = "Will my relationship improve?";
    const analysis = resolveQuestionAnalysis(question, {
      understanding: {
        normalizedQuestion: question,
        subject: null,
        subjects: [],
        intent: null,
        intents: [],
        uncertain: true,
      },
    });
    expect(analysis.subject).toBeNull();
    expect(analysis.intents).toEqual(["general"]);
    expect(analysis.understood).toBe(false);
    expect(analysis.uncertain).toBe(true);
    expect(analysis.understandingSource).toBe("understanding-service");
  });

  it("rejects clearly unrelated requests instead of forcing a subject", () => {
    for (const question of [
      "What is the capital of Norway?",
      "How do I repair a bicycle?",
      "How do I bake sourdough bread?",
    ]) {
      expect(isClearlyOutOfDomain(question), question).toBe(true);
      const analysis = resolveQuestionAnalysis(question);
      expect(analysis.understood, question).toBe(false);
      expect(analysis.subject, question).toBeNull();
    }
  });

  it("keeps native readings deterministic without local NLP", async () => {
    const first = await buildNativeReading({
      spreadId: "sentence-3",
      question: "",
      cardIds: [24, 21, 33],
    });
    const second = await buildNativeReading({
      spreadId: "sentence-3",
      question: "",
      cardIds: [24, 21, 33],
    });
    expect(second.answer).toBe(first.answer);
    expect(second.reading).toBe(first.reading);
    expect(first.plan.analysis.understandingSource).toBe("native-predefined");
    expect(routeQuestion("How is the weather on Mars?").understood).toBe(false);
  });
});
