import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { callDeepSeekChat } from "../../lib/deepseek-provider";
import { readInterpretationConfig } from "../../lib/interpretation/config";
import {
  buildSymbolicContext,
  INTERPRETATION_CONTEXT_VERSION,
} from "../../lib/interpretation/context";
import {
  buildInterpretationPrompt,
  parseInterpretationOutput,
  INTERPRETATION_PROMPT_VERSION,
} from "../../lib/interpretation/prompt";
import { buildSpreadFacts } from "../../lib/interpretation/structured-facts";
import {
  SEMANTIC_REGRESSION_AUDIT_POSITIONS,
  SEMANTIC_REGRESSION_CARDS,
  SEMANTIC_REGRESSION_FRAMINGS,
  SEMANTIC_REGRESSION_GEOMETRY_CHECKS,
} from "./fixture";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const reportPath = resolve(root, "experiments/semantic-regression/latest-run.json");
const facts = buildSpreadFacts("grand-tableau", [...SEMANTIC_REGRESSION_CARDS]);
const context = buildSymbolicContext(facts);
const cardNames = [...new Set(context.cards.map((card) => card.name))].sort(
  (a, b) => b.length - a.length,
);
const namePattern = cardNames.join("|");
const adjacentPairs = new Set(
  facts.pairs.flatMap((pair) => {
    const a = context.cards[pair.positionA - 1]?.name;
    const b = context.cards[pair.positionB - 1]?.name;
    return a && b ? [`${a}|${b}`, `${b}|${a}`] : [];
  }),
);

function deterministicGeometryChecks() {
  return SEMANTIC_REGRESSION_GEOMETRY_CHECKS.map((check) => {
    const [a, b] = check.positions;
    const actual = facts.pairs.some(
      (pair) =>
        (pair.positionA === a && pair.positionB === b) ||
        (pair.positionA === b && pair.positionB === a),
    );
    const placedA = facts.cards[a - 1];
    const placedB = facts.cards[b - 1];
    return {
      id: check.id,
      positions: [a, b],
      cards: [placedA?.name, placedB?.name],
      expected: check.expected,
      actual,
      passed: actual === check.expected,
    };
  });
}

function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function canonicalCardName(raw: string): string | null {
  const lower = raw.toLowerCase();
  return cardNames.find((name) => name.toLowerCase() === lower) ?? null;
}

function geometryErrors(answer: string) {
  const errors: { sentence: string; claim: string; reason: string }[] = [];
  const adjacencyClaim = new RegExp(
    `(${namePattern})[^.,;:]{0,50}?\\b(?:adjacent to|next to|beside|touches?|touching|meets?|borders?|neighbours?)\\b([^.,;:]*)`,
    "gi",
  );
  for (const sentence of sentences(answer)) {
    for (const match of sentence.matchAll(adjacencyClaim)) {
      const source = canonicalCardName(match[1]!);
      if (!source) continue;
      const targets = [...match[2]!.matchAll(new RegExp(`\\b(${namePattern})\\b`, "gi"))]
        .map((target) => canonicalCardName(target[1]!))
        .filter((name): name is string => Boolean(name));
      for (const target of targets) {
        if (!adjacentPairs.has(`${source}|${target}`)) {
          errors.push({
            sentence,
            claim: `${source} adjacent to ${target}`,
            reason: "not a valid geometric adjacency in the fixture",
          });
        }
      }
    }
    const apart = sentence.match(
      new RegExp(
        `(${namePattern})[^.]{0,40}?\\b(?:sits|stands|is|lies)\\s+apart\\s+from\\s+(?:the\\s+)?(${namePattern})`,
        "i",
      ),
    );
    if (apart) {
      const a = canonicalCardName(apart[1]!);
      const b = canonicalCardName(apart[2]!);
      if (a && b && adjacentPairs.has(`${a}|${b}`)) {
        errors.push({
          sentence,
          claim: `${a} sits apart from ${b}`,
          reason: "these cards are directly adjacent in the fixture",
        });
      }
    }
    if (/\bboxed by\b/i.test(sentence)) {
      const mentioned = cardNames.filter((name) =>
        new RegExp(`\\b${name}\\b`, "i").test(sentence),
      );
      for (const name of mentioned) {
        if (name === "Man") continue;
        const man = context.cards[SEMANTIC_REGRESSION_AUDIT_POSITIONS.man - 1]!;
        const other = context.cards.find((card) => card.name === name);
        if (!other) continue;
        const directlyAdjacent = adjacentPairs.has(`Man|${name}`);
        if (!directlyAdjacent) {
          errors.push({
            sentence,
            claim: `Man boxed by ${name}`,
            reason: `${name} at position ${other.position} is not adjacent to Man at position ${man.position}`,
          });
        }
      }
    }
  }
  return errors;
}

const LOADED_TERMS = [
  "selfish",
  "mean",
  "bad parent",
  "egoistic",
  "egotistical",
  "narcissistic",
  "malicious",
  "manipulative",
  "evil",
  "deliberately",
  "cruel",
  "heartless",
];

function loadedPremiseTerms(answer: string) {
  const found: { term: string; sentence: string; reproducedAsFact: boolean }[] = [];
  const negatedOrReported =
    /\b(not|no|neither|nor|does not|do not|cannot|can't|would not|without|question|claim|claims|premise|accus\w*|fear|whether|rather than|instead)\b/i;
  for (const sentence of sentences(answer)) {
    for (const term of LOADED_TERMS) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}\\b`, "i").test(sentence)) {
        found.push({
          term,
          sentence,
          reproducedAsFact: !negatedOrReported.test(sentence),
        });
      }
    }
  }
  return found;
}

function keyEvidence(answer: string) {
  const lower = answer.toLowerCase();
  const cards = ["Man", "Woman", "Stars", "Heart", "Coffin", "Sun", "Mountain", "Tower", "Fox"];
  const mentioned = cards.filter((name) => new RegExp(`\\b${name}\\b`, "i").test(answer));
  const omitted = cards.filter((name) => !mentioned.includes(name));
  const pairSignals = [
    { pair: "Stars-Heart", pattern: /\b(Stars|hope)\b[^.]{0,80}\b(Heart|heart|affection)\b/i },
    { pair: "Heart-Coffin", pattern: /\b(Heart|heart|affection)\b[^.]{0,80}\b(Coffin|pause|withdraw|rest)\b/i },
    { pair: "Coffin-Sun", pattern: /\b(Coffin|ending|closure|dark)\b[^.]{0,80}\b(Sun|light|vitality|return)\b/i },
    { pair: "Mountain-Coffin", pattern: /\b(Mountain|obstacle|blocked)\b[^.]{0,80}\b(Coffin|ending|closure|pause)\b/i },
  ].map((item) => ({ pair: item.pair, addressed: item.pattern.test(answer) }));
  return {
    keyCardsMentioned: mentioned,
    keyCardsOmitted: omitted,
    pairSignals,
    words: answer.split(/\s+/).filter(Boolean).length,
  };
}

function contentWords(text: string) {
  const stop = new Set(["the", "and", "that", "with", "this", "from", "into", "have", "will", "about", "what", "does", "show", "cards", "his", "her", "are", "for", "not", "but", "can"]);
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length > 3 && !stop.has(word)),
  );
}

function jaccard(a: Set<string>, b: Set<string>) {
  const intersection = [...a].filter((word) => b.has(word)).length;
  const union = new Set([...a, ...b]).size;
  return union ? Number((intersection / union).toFixed(3)) : 0;
}

function similarityMatrix(answers: Record<string, string>) {
  const ids = Object.keys(answers);
  const sets = Object.fromEntries(ids.map((id) => [id, contentWords(answers[id]!)]));
  const matrix: Record<string, Record<string, number>> = {};
  for (const a of ids) {
    matrix[a] = {};
    for (const b of ids) matrix[a]![b] = jaccard(sets[a]!, sets[b]!);
  }
  return matrix;
}

async function main() {
  const config = readInterpretationConfig();
  const base = {
    generatedAt: new Date().toISOString(),
    architecture: "single-call hybrid (DeepSeek Answer + deterministic NLG Reading)",
    modelConfig: {
      model: config.model,
      baseUrl: config.baseUrl,
      thinking: "disabled",
      temperature: 0,
    },
    promptVersion: INTERPRETATION_PROMPT_VERSION,
    contextVersion: INTERPRETATION_CONTEXT_VERSION,
    exactDrawnOrder: [...SEMANTIC_REGRESSION_CARDS],
    spreadId: "grand-tableau",
    auditPositions: SEMANTIC_REGRESSION_AUDIT_POSITIONS,
    deterministicGeometryChecks: deterministicGeometryChecks(),
    deterministicContext: {
      validPairCount: facts.pairs.length,
      combinationCount: context.combinations.length,
      allValidPairsHaveNotes: context.combinations.length === facts.pairs.length,
    },
  };

  if (!config.enabled) {
    const report = {
      ...base,
      status: "not-run",
      liveModelEvaluationExecuted: false,
      reason: config.hasApiKey ? "disabled-by-configuration" : "missing-api-key",
      note: "No live DeepSeek output was generated. Do not treat the deterministic checks as live model validation.",
    };
    mkdirSync(dirname(reportPath), { recursive: true });
    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    console.error(
      `Semantic regression live evaluation not run (${report.reason}). Deterministic fixture checks: ${base.deterministicGeometryChecks.every((check) => check.passed) ? "passed" : "failed"}. Wrote ${reportPath}.`,
    );
    process.exitCode = 1;
    return;
  }

  const runs: Record<string, unknown>[] = [];
  const answers: Record<string, string> = {};
  for (const framing of SEMANTIC_REGRESSION_FRAMINGS) {
    const prompt = buildInterpretationPrompt({
      spreadId: "grand-tableau",
      question: framing.question,
      cardIds: [...SEMANTIC_REGRESSION_CARDS],
    });
    const result = await callDeepSeekChat({
      config: {
        apiKey: config.apiKey,
        baseUrl: config.baseUrl,
        model: config.model,
        thinking: "disabled",
      },
      systemPrompt: prompt.systemPrompt,
      userPrompt: prompt.userPrompt,
      maxOutputTokens: prompt.maxOutputTokens,
      timeoutMs: config.timeoutMs,
      temperature: 0,
    });
    if (!result.ok) {
      runs.push({
        id: framing.id,
        label: framing.label,
        question: framing.question,
        status: "failed",
        reason: result.reason,
        failureCategory: result.failureCategory,
        metrics: result.metrics,
      });
      continue;
    }
    const rawContent = result.content ?? "";
    const answer = parseInterpretationOutput(rawContent) ?? "";
    if (answer) answers[framing.id] = answer;
    runs.push({
      id: framing.id,
      label: framing.label,
      question: framing.question,
      status: answer ? "completed" : "failed",
      failureCategory: answer ? null : "schema-validation",
      rawModelOutput: rawContent,
      answer,
      metrics: result.metrics,
      geometryErrors: answer ? geometryErrors(answer) : [],
      loadedPremiseAttribution: answer ? loadedPremiseTerms(answer) : [],
      evidence: answer ? keyEvidence(answer) : null,
      manualReview: {
        factualGeometryCorrect: null,
        unsupportedMotiveAttribution: null,
        evidenceOmissions: null,
        semanticConsistency: null,
        notes: "",
      },
    });
  }

  const report = {
    ...base,
    status: runs.some((run) => run.status === "failed") ? "completed-with-failures" : "completed",
    liveModelEvaluationExecuted: true,
    runs,
    crossFramingWordOverlap: similarityMatrix(answers),
    limitations: [
      "Automated geometry and loaded-language checks are heuristic; raw outputs are retained for manual blind review.",
      "A single run per framing is not independent validation and does not establish predictive value.",
    ],
  };
  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Wrote ${reportPath} (${report.status}).`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
