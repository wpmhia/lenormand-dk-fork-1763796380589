import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const evalDir = resolve(root, "experiments/shadow/evaluation/d");
const key = JSON.parse(
  readFileSync(
    resolve(root, "experiments/shadow/results-d/combined-blind-key.json"),
    "utf8",
  ),
) as { blindId: string; caseId: string; architecture: string; variant: string }[];
const keyMap = new Map(key.map((item) => [item.blindId, item]));
const corpus = JSON.parse(
  readFileSync(resolve(root, "experiments/shadow/corpus.json"), "utf8"),
) as { id: string; spreadId: string; group: string }[];
const caseMap = new Map(corpus.map((item) => [item.id, item]));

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
  architecture: string;
  variant: string;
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
    const mapped = keyMap.get(raw.blind_id!)!;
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
      architecture: mapped.architecture,
      variant: mapped.variant,
    };
  });
}

function mean(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

const evaluators = {
  e1: readScores(resolve(evalDir, "d-ratings-e1.csv")),
  e2: readScores(resolve(evalDir, "d-ratings-e2.csv")),
};

function summarize(rows: Row[]) {
  const byArchitecture: Record<string, unknown> = {};
  for (const architecture of ["A", "B", "C", "D"]) {
    const subset = rows.filter((row) => row.architecture === architecture);
    const result: Record<string, unknown> = {
      n: subset.length,
      rank1: subset.filter((row) => row.rank_within_case === 1).length,
      rank2: subset.filter((row) => row.rank_within_case === 2).length,
      rank3: subset.filter((row) => row.rank_within_case === 3).length,
      rank4: subset.filter((row) => row.rank_within_case === 4).length,
      meanRank: Number(mean(subset.map((row) => row.rank_within_case)).toFixed(3)),
    };
    for (const dimension of dimensions) {
      result[dimension] = Number(mean(subset.map((row) => row[dimension])).toFixed(2));
    }
    const multilingual = subset.filter((row) => row.case_id.startsWith("multilingual-"));
    const nonMultilingual = subset.filter((row) => !row.case_id.startsWith("multilingual-"));
    result.multilingualLanguageFidelity = Number(
      mean(multilingual.map((row) => row.language_fidelity)).toFixed(2),
    );
    result.nonMultilingualLanguageFidelity = Number(
      mean(nonMultilingual.map((row) => row.language_fidelity)).toFixed(2),
    );
    byArchitecture[architecture] = result;
  }
  return byArchitecture;
}

const combined: Row[] = evaluators.e1.map((row1) => {
  const row2 = evaluators.e2.find((candidate) => candidate.blind_id === row1.blind_id)!;
  const result: Row = {
    ...row1,
    rank_within_case: (row1.rank_within_case + row2.rank_within_case) / 2,
    notes: row1.notes,
  };
  for (const dimension of dimensions) {
    result[dimension] = Number(((row1[dimension] + row2[dimension]) / 2).toFixed(2));
  }
  return result;
});

const bySpread: Record<string, Record<string, unknown>> = {};
for (const spreadId of Array.from(new Set(corpus.map((item) => item.spreadId)))) {
  bySpread[spreadId] = {};
  for (const architecture of ["A", "B", "C", "D"]) {
    const subset = combined.filter(
      (row) =>
        row.architecture === architecture &&
        caseMap.get(row.case_id)?.spreadId === spreadId,
    );
    bySpread[spreadId]![architecture] = {
      n: subset.length,
      meanRank: Number(mean(subset.map((row) => row.rank_within_case)).toFixed(3)),
      directness: Number(mean(subset.map((row) => row.directness)).toFixed(2)),
      spread_fidelity: Number(mean(subset.map((row) => row.spread_fidelity)).toFixed(2)),
      unsupported_claims: Number(
        mean(subset.map((row) => row.unsupported_claims)).toFixed(2),
      ),
    };
  }
}

const gtCases = ["reg-d-divorce-restore", "grand-tableau-finance"];
const gt: Record<string, unknown> = {};
for (const architecture of ["A", "B", "C", "D"]) {
  const subset = combined.filter(
    (row) => row.architecture === architecture && gtCases.includes(row.case_id),
  );
  gt[architecture] = {
    n: subset.length,
    meanRank: Number(mean(subset.map((row) => row.rank_within_case)).toFixed(3)),
    spread_fidelity: Number(mean(subset.map((row) => row.spread_fidelity)).toFixed(2)),
    directness: Number(mean(subset.map((row) => row.directness)).toFixed(2)),
  };
}

const caseRankMeans = new Map<string, Record<string, number>>();
for (const caseItem of corpus) {
  const ranks: Record<string, number> = {};
  for (const architecture of ["A", "B", "C", "D"]) {
    const subset = combined.filter(
      (row) => row.case_id === caseItem.id && row.architecture === architecture,
    );
    ranks[architecture] = mean(subset.map((row) => row.rank_within_case));
  }
  caseRankMeans.set(caseItem.id, ranks);
}

const pairwise = (() => {
  const result: Record<string, unknown> = {};
  for (const [left, right] of [
    ["D", "A"],
    ["D", "B"],
    ["D", "C"],
    ["C", "B"],
  ] as const) {
    let leftWins = 0;
    let ties = 0;
    let rightWins = 0;
    for (const ranks of caseRankMeans.values()) {
      if (ranks[left]! < ranks[right]!) leftWins += 1;
      else if (ranks[left]! > ranks[right]!) rightWins += 1;
      else ties += 1;
    }
    result[`${left}_vs_${right}`] = { leftWins, ties, rightWins };
  }
  return result;
})();

const byGroup = (() => {
  const result: Record<string, Record<string, unknown>> = {};
  for (const group of Array.from(new Set(corpus.map((item) => item.group)))) {
    result[group] = {};
    for (const architecture of ["A", "B", "C", "D"]) {
      const subset = combined.filter(
        (row) =>
          row.architecture === architecture &&
          caseMap.get(row.case_id)?.group === group,
      );
      result[group]![architecture] = {
        n: subset.length,
        meanRank: Number(mean(subset.map((row) => row.rank_within_case)).toFixed(3)),
        directness: Number(mean(subset.map((row) => row.directness)).toFixed(2)),
        spread_fidelity: Number(mean(subset.map((row) => row.spread_fidelity)).toFixed(2)),
        unsupported_claims: Number(
          mean(subset.map((row) => row.unsupported_claims)).toFixed(2),
        ),
      };
    }
  }
  return result;
})();

const interRater = (() => {
  const e1Map = new Map(evaluators.e1.map((row) => [row.blind_id, row]));
  const diffs: number[] = [];
  for (const row2 of evaluators.e2) {
    const row1 = e1Map.get(row2.blind_id);
    if (!row1) continue;
    for (const dimension of dimensions) diffs.push(Math.abs(row1[dimension] - row2[dimension]));
  }
  return { meanAbsoluteDifference: Number(mean(diffs).toFixed(3)), n: diffs.length };
})();

const summary = {
  evaluator: "two independent blind LLM assessors; not a human panel",
  interRater,
  e1: summarize(evaluators.e1),
  e2: summarize(evaluators.e2),
  averagedItems: summarize(combined),
  bySpread,
  byGroup,
  pairwise,
  grandTableau: gt,
};
writeFileSync(
  resolve(evalDir, "d-summary.json"),
  `${JSON.stringify(summary, null, 2)}\n`,
);
console.log(
  JSON.stringify(
    {
      averagedItems: summary.averagedItems,
      grandTableau: gt,
      pairwise: summary.pairwise,
    },
    null,
    2,
  ),
);
