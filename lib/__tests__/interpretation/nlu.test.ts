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
      "hooks/useNativeReading.ts",
    ]) {
      const source = read(file);
      expect(source, file).not.toMatch(/@nlpjs|franc-min|languagedetect|lib\/nlu|nlu\/engine/);
    }
  });

  it("contextualizes the native reading from the normalized English question", () => {
    const analysis = resolveQuestionAnalysis("Wordt mijn relatie beter?", {
      understanding: {
        normalizedQuestion: "Will my relationship improve?",
        source: "ai",
      },
    });
    expect(analysis.subject).toBe("love");
    expect(analysis.intent).toBe("yes-no");
    expect(analysis.understood).toBe(true);
    expect(analysis.normalizedQuestion).toBe("Will my relationship improve?");
    expect(analysis.understandingSource).toBe("understanding-service");
  });

  it("uses native rules on the normalized question when no provider semantics are available", () => {
    const question = "Will my relationship improve?";
    const analysis = resolveQuestionAnalysis(question, {
      understanding: {
        normalizedQuestion: question,
        source: "ai",
      },
    });
    expect(analysis.subject).toBe("love");
    expect(analysis.intents).toContain("yes-no");
    expect(analysis.understood).toBe(true);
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
