import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const evalDir = resolve(root, "experiments/shadow/evaluation/abc");
const key = JSON.parse(
  readFileSync(resolve(root, "experiments/shadow/results/blind/blind-key.json"), "utf8"),
) as { blindId: string; caseId: string; architecture: string; variant: string }[];

const dimensions = [
  "directness",
  "question_fidelity",
  "traditional_card_fidelity",
  "spread_fidelity",
  "coherence",
  "unsupported_claims",
  "appropriate_uncertainty",
  "language_fidelity",
] as const;

interface Row {
  blind_id: string;
  case_id: string;
  directness: number;
  question_fidelity: number;
  traditional_card_fidelity: number;
  spread_fidelity: number;
  coherence: number;
  unsupported_claims: number;
  appropriate_uncertainty: number;
  language_fidelity: number;
  rank_within_case: number;
  notes: string;
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i]!;
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      fields.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  fields.push(current);
  return fields;
}

function readScores(path: string): Row[] {
  const lines = readFileSync(path, "utf8").trim().split(/\r?\n/);
  const header = parseCsvLine(lines[0]!);
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    const raw = Object.fromEntries(header.map((name, index) => [name, values[index] ?? ""]));
    return {
      blind_id: raw.blind_id!,
      case_id: raw.case_id!,
      directness: Number(raw.directness),
      question_fidelity: Number(raw.question_fidelity),
      traditional_card_fidelity: Number(raw.traditional_card_fidelity),
      spread_fidelity: Number(raw.spread_fidelity),
      coherence: Number(raw.coherence),
      unsupported_claims: Number(raw.unsupported_claims),
      appropriate_uncertainty: Number(raw.appropriate_uncertainty),
      language_fidelity: Number(raw.language_fidelity),
      rank_within_case: Number(raw.rank_within_case),
      notes: raw.notes ?? "",
    };
  });
}

const evaluators = {
  e1: readScores(resolve(evalDir, "primary-scores-e1.csv")),
  e2: readScores(resolve(evalDir, "primary-scores-e2.csv")),
};
const keyMap = new Map(key.map((item) => [item.blindId, item]));
const corpus = JSON.parse(
  readFileSync(resolve(root, "experiments/shadow/corpus.json"), "utf8"),
) as { id: string; spreadId: string; group: string }[];
const caseMap = new Map(corpus.map((item) => [item.id, item]));
const rowsByEval: Record<
  "e1" | "e2",
  (Row & { architecture: string; variant: string })[]
> = {
  e1: evaluators.e1.map((row) => ({ ...row, ...keyMap.get(row.blind_id)! })),
  e2: evaluators.e2.map((row) => ({ ...row, ...keyMap.get(row.blind_id)! })),
};

function mean(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function summarize(rows: (Row & { architecture: string })[]) {
  const byArchitecture: Record<string, unknown> = {};
  for (const architecture of ["A", "B", "C"]) {
    const subset = rows.filter((row) => row.architecture === architecture);
    const result: Record<string, unknown> = {
      n: subset.length,
      rank1: subset.filter((row) => row.rank_within_case === 1).length,
      rank2: subset.filter((row) => row.rank_within_case === 2).length,
      rank3: subset.filter((row) => row.rank_within_case === 3).length,
      meanRank: Number(mean(subset.map((row) => row.rank_within_case)).toFixed(3)),
    };
    for (const dimension of dimensions) {
      result[dimension] = Number(mean(subset.map((row) => row[dimension])).toFixed(2));
    }
    const noLanguage = subset.filter((row) => row.question_fidelity !== 0);
    const englishOnly = noLanguage.filter((row) => {
      return ![
        "multilingual-dutch",
        "multilingual-spanish",
        "multilingual-japanese",
      ].includes(row.case_id);
    });
    result.nonMultilingualLanguageFidelity = Number(
      mean(englishOnly.map((row) => row.language_fidelity)).toFixed(2),
    );
    result.multilingualLanguageFidelity = Number(
      mean(
        subset
          .filter((row) => row.case_id.startsWith("multilingual-"))
          .map((row) => row.language_fidelity),
      ).toFixed(2),
    );
    byArchitecture[architecture] = result;
  }
  return byArchitecture;
}

const interRater = (() => {
  const e1Map = new Map(rowsByEval.e1.map((row) => [row.blind_id, row]));
  const diffs: number[] = [];
  for (const row2 of rowsByEval.e2) {
    const row1 = e1Map.get(row2.blind_id);
    if (!row1) continue;
    for (const dimension of dimensions) diffs.push(Math.abs(row1[dimension] - row2[dimension]));
  }
  return { meanAbsoluteDifference: Number(mean(diffs).toFixed(3)), n: diffs.length };
})();

const combinedRows = rowsByEval.e1.map((row1) => {
  const row2 = rowsByEval.e2.find((candidate) => candidate.blind_id === row1.blind_id)!;
  const combined: Row & { architecture: string } = {
    ...row1,
    rank_within_case: Math.round((row1.rank_within_case + row2.rank_within_case) / 2),
    notes: row1.notes,
  };
  for (const dimension of dimensions) {
    combined[dimension] = Number(((row1[dimension] + row2[dimension]) / 2).toFixed(2));
  }
  return combined;
});

const lengthEvaluators = {
  e1: readScores(resolve(evalDir, "length-scores-e1.csv")),
  e2: readScores(resolve(evalDir, "length-scores-e2.csv")),
};
const lengthRowsByEval: Record<
  "e1" | "e2",
  (Row & { architecture: string; variant: string })[]
> = {
  e1: lengthEvaluators.e1.map((row) => ({ ...row, ...keyMap.get(row.blind_id)! })),
  e2: lengthEvaluators.e2.map((row) => ({ ...row, ...keyMap.get(row.blind_id)! })),
};

function summarizeLength(rows: (Row & { architecture: string; variant: string })[]) {
  const byVariant: Record<string, unknown> = {};
  for (const architecture of ["B", "C"]) {
    for (const variant of ["80", "140", "220"]) {
      const keyName = `${architecture}/${variant}`;
      const subset = rows.filter(
        (row) => row.architecture === architecture && row.variant === variant,
      );
      const result: Record<string, unknown> = {
        n: subset.length,
        meanRank: Number(mean(subset.map((row) => row.rank_within_case)).toFixed(3)),
      };
      for (const dimension of dimensions) {
        result[dimension] = Number(mean(subset.map((row) => row[dimension])).toFixed(2));
      }
      byVariant[keyName] = result;
    }
  }
  return byVariant;
}

const combinedLengthRows = lengthRowsByEval.e1.map((row1) => {
  const row2 = lengthRowsByEval.e2.find(
    (candidate) => candidate.blind_id === row1.blind_id,
  )!;
  const combined: Row & { architecture: string; variant: string } = {
    ...row1,
    rank_within_case: (row1.rank_within_case + row2.rank_within_case) / 2,
    notes: row1.notes,
  };
  for (const dimension of dimensions) {
    combined[dimension] = Number(((row1[dimension] + row2[dimension]) / 2).toFixed(2));
  }
  return combined;
});

const bySpread = (() => {
  const result: Record<string, Record<string, unknown>> = {};
  for (const spreadId of Array.from(new Set(corpus.map((item) => item.spreadId)))) {
    result[spreadId] = {};
    for (const architecture of ["A", "B", "C"]) {
      const subset = combinedRows.filter(
        (row) =>
          row.architecture === architecture &&
          caseMap.get(row.case_id)?.spreadId === spreadId,
      );
      result[spreadId]![architecture] = {
        n: subset.length,
        meanRank: Number(mean(subset.map((row) => row.rank_within_case)).toFixed(3)),
        spread_fidelity: Number(
          mean(subset.map((row) => row.spread_fidelity)).toFixed(2),
        ),
        directness: Number(mean(subset.map((row) => row.directness)).toFixed(2)),
      };
    }
  }
  return result;
})();

const summary = {
  evaluator: "two independent blind LLM assessors; not a human panel",
  interRater,
  e1: summarize(rowsByEval.e1),
  e2: summarize(rowsByEval.e2),
  averagedItems: summarize(combinedRows),
  bySpread,
  length: {
    e1: summarizeLength(lengthRowsByEval.e1),
    e2: summarizeLength(lengthRowsByEval.e2),
    averagedItems: summarizeLength(combinedLengthRows),
  },
  languageNote:
    "language_fidelity is reported separately per architecture; B/C output English only by their tested prompt, D will be tested in the question language.",
};
writeFileSync(
  resolve(evalDir, "primary-summary.json"),
  `${JSON.stringify(summary, null, 2)}\n`,
);
console.log(JSON.stringify(summary.length.averagedItems, null, 2));
