import { CARD_CATALOG, getCardCatalogMap } from "@/lib/card-catalog";
import { GRAND_TABLEAU_CARDS } from "@/lib/spread-examples";
import type { SpreadId } from "@/lib/spread-definitions";
import {
  buildSpreadFacts,
  type SpreadFacts,
} from "@/lib/interpretation/structured-facts";
import {
  buildRelationGraph,
  type RelationGraph,
} from "@/lib/interpretation/relation-graph";
import {
  classifyPairRelation,
  classifyTriple,
  RELATION_DIRECTION,
} from "@/lib/interpretation/engine-relations";
import {
  interpretPairContext,
  interpretTripleContext,
} from "@/lib/interpretation/contextual";
import type { MeaningDomain } from "@/lib/interpretation/knowledge/context";
import type { QuestionSubject } from "@/lib/interpretation/schema";
import { getRelationLabel } from "@/lib/learn/combinations";

export interface PracticeExercise {
  id: string;
  title: string;
  spreadId: SpreadId;
  question: string;
  cardIds: readonly number[];
  domain: MeaningDomain;
  subjects: QuestionSubject[];
  focusCardId?: number;
  hints: string[];
  sampleInterpretation: string;
}

export interface PracticeRelationNote {
  key: string;
  label: string;
  relation: string;
  relationLabel: string;
  direction: string;
  text: string;
  cardIds: number[];
  positions: number[];
}

export interface PracticeAnalysis {
  facts: SpreadFacts;
  relations: RelationGraph | null;
  notes: PracticeRelationNote[];
  focusPosition: number | null;
  houseNote: string | null;
}

export const PRACTICE_EXERCISES: readonly PracticeExercise[] = [
  {
    id: "single-card-focus",
    title: "A Single Card for the Day",
    spreadId: "single-card",
    question: "What deserves my attention today?",
    cardIds: [31],
    domain: "general",
    subjects: [],
    hints: [
      "A single card is read directly against the question.",
      "Stick to the card's core theme instead of inventing a concrete event.",
      "Notice what the question makes relevant; the card does not guarantee an outcome.",
    ],
    sampleInterpretation:
      "The Sun is read directly against the question. Its core themes are success, vitality, clarity and achievement. As a single card it offers a bright focal point: notice where energy and clarity are already available today. It does not promise a specific event, a guaranteed success or a forecast.",
  },
  {
    id: "three-card-career-decision",
    title: "Career Decision Spread",
    spreadId: "sentence-3",
    question: "Should I take the new job offer?",
    cardIds: [3, 21, 33],
    domain: "career",
    subjects: ["career", "decisions"],
    hints: [
      "Keep the order and positions clear.",
      "Read the three cards left to right as one connected line.",
      "The middle card, Mountain, is the focal point; the closing card is not a guaranteed outcome.",
    ],
    sampleInterpretation:
      "Read left to right, the line opens with the Ship, bringing travel, distance or change into view. The Mountain sits in the central position as the focal point, adding obstacle, delay or difficulty. The Key closes the line with access, importance or a possible solution. The adjacent pairs explain how distance meets obstruction and how obstruction meets a possible opening. The line is mixed: a change or journey runs into difficulty, while a possible solution appears at the end. The Key does not guarantee success or tell you whether to accept a real offer; compare the symbolism with the offer's actual terms and constraints.",
  },
  {
    id: "five-card-relocation",
    title: "A Five-Card Line on a Relocation Decision",
    spreadId: "sentence-5",
    question: "What should I weigh about accepting a promotion that requires relocating?",
    cardIds: [3, 21, 33, 4, 31],
    domain: "career",
    subjects: ["career", "decisions"],
    hints: [
      "Keep the five cards in drawn order and read the whole line first.",
      "The third card, Key, is the central focal point, not a verdict.",
      "Read neighbouring pairs and the three-card window around the centre before synthesising.",
    ],
    sampleInterpretation:
      "The ordered line opens with the Ship (distance, travel or trade) beside the Mountain (obstacle or delay). The Key stands as the central card and focal point, adding access, importance or a possible solution. Beside it sits the House, bringing home and security into the picture, and the line closes with the Sun's warmth and clarity. The neighbouring pairs show where distance meets obstruction, where obstruction meets a possible opening, and where security meets clarity. No final position guarantees an outcome: the spread frames the move as a mixture of distance, difficulty, a possible opening, home and brightness, and leaves the practical decision with the actual offer and its terms.",
  },
  {
    id: "petit-tableau-home",
    title: "A Petit Tableau on the Home Situation",
    spreadId: "comprehensive",
    question: "What is shaping the situation around my home at the moment?",
    cardIds: [4, 17, 34, 25, 24, 6, 3, 21, 31],
    domain: "housing",
    subjects: ["housing", "family"],
    focusCardId: 24,
    hints: [
      "This is a 3×3 grid: the centre Heart is a geometric focal point.",
      "Read rows, columns and diagonals together; position numbers do not imply time order.",
      "The top, middle and bottom rows each contribute a line of context.",
    ],
    sampleInterpretation:
      "In this 3×3 Petit Tableau the numbering gives position only. The centre card, Heart, is the geometric focal point: affection and emotional matters sit at the centre of the home question. The top row places House, Stork and Fish together (home, change and resources). The middle row links Ring, Heart and Clouds (commitment, affection and uncertainty). The bottom row brings Ship, Mountain and Sun (distance, obstacle and clarity). The columns and diagonals show how those themes intersect through the centre. Read them as connected lines, not as a chronology, and do not treat any single cell as a predetermined outcome.",
  },
  {
    id: "grand-tableau-partnership",
    title: "A Grand Tableau with a Selected Person Focus",
    spreadId: "grand-tableau",
    question: "What should I understand about a partnership decision?",
    cardIds: GRAND_TABLEAU_CARDS,
    domain: "business",
    subjects: ["business", "decisions"],
    focusCardId: 28,
    hints: [
      "All 36 cards are drawn in a 4×9 grid; rows, columns and positions are geometry.",
      "Man (#28) is a selected reading focus here, not automatically the querent or a partner.",
      "Neighbours are literal cells around the focus; houses and adjacency are separate facts.",
    ],
    sampleInterpretation:
      "This Grand Tableau uses all 36 cards in four rows of nine. Man (#28) is selected as the reading focus; the card is a person card, and selecting it does not establish that it is the querent, a business partner or any specific person. The focus sits in the second row, fourth column, at position 13 and in House 13 (Child). Its eight immediate neighbours are the surrounding cells: Clouds above, Tree below, House to the left, Birds to the right, and Sun, Stork, Moon and Mountain on the diagonals. Those neighbouring cards supply the immediate context around the focus, while the row and column through it give longer lines. The Woman card (#29) is also in the spread and is not automatically assigned as a partner or secondary person. Houses describe the life area in which an occupying card acts; they are separate from adjacency. Directions are literal geometry, not fixed past/future or psychological meanings.",
  },
] as const;

export const PRACTICE_EXERCISE_BY_ID = new Map(
  PRACTICE_EXERCISES.map((exercise) => [exercise.id, exercise]),
);

export const CARD_MAP = getCardCatalogMap();

export function getCardName(cardId: number): string {
  return CARD_MAP.get(cardId)?.name ?? `Card ${cardId}`;
}

export function getPracticeCard(cardId: number) {
  return CARD_MAP.get(cardId) ?? CARD_CATALOG[0]!;
}

function relationNote(
  key: string,
  label: string,
  cardIds: number[],
  positions: number[],
  relation: string,
  text: string,
  direction?: string,
): PracticeRelationNote {
  return {
    key,
    label,
    relation,
    relationLabel: getRelationLabel(relation),
    direction: direction ?? RELATION_DIRECTION[relation] ?? "unclear",
    text,
    cardIds,
    positions,
  };
}

/**
 * Derive position relationships and combination explanations from the same
 * native engine primitives used by readings. No network or AI calls.
 */
export function getPracticeAnalysis(
  exercise: PracticeExercise,
): PracticeAnalysis {
  const facts = buildSpreadFacts(exercise.spreadId, [...exercise.cardIds]);
  const notes: PracticeRelationNote[] = [];

  if (facts.layout === "line" && facts.cardCount > 1) {
    for (const pair of facts.pairs) {
      const relation = classifyPairRelation(
        pair.cardA,
        pair.cardB,
        exercise.subjects,
      );
      const interpretation = interpretPairContext(
        pair.cardA,
        pair.cardB,
        relation,
        exercise.domain,
      );
      notes.push(
        relationNote(
          `pair-${pair.positionA}-${pair.positionB}`,
          `Positions ${pair.positionA} + ${pair.positionB}: ${getCardName(pair.cardA)} + ${getCardName(pair.cardB)}`,
          [pair.cardA, pair.cardB],
          [pair.positionA, pair.positionB],
          relation,
          interpretation.text,
        ),
      );
    }
    if (facts.cardCount >= 3) {
      const centralPosition = facts.centre?.position ?? Math.ceil(facts.cardCount / 2);
      const centralTriple = facts.triples.find(
        (triple) => triple.positions[1] === centralPosition,
      );
      if (centralTriple) {
        const semantics = classifyTriple(centralTriple.cardIds, exercise.subjects);
        const interpretation = interpretTripleContext(
          centralTriple.cardIds,
          semantics,
          exercise.domain,
        );
        notes.push(
          relationNote(
            `triple-${centralTriple.positions.join("-")}`,
            `Central three-card window: positions ${centralTriple.positions.join(", ")}`,
            centralTriple.cardIds,
            centralTriple.positions,
            semantics.relation,
            interpretation.text,
            semantics.direction,
          ),
        );
      }
    }
  }

  if (facts.layout === "grid" && facts.spreadId === "comprehensive") {
    for (const triple of facts.triples.slice(0, 8)) {
      const semantics = classifyTriple(triple.cardIds, exercise.subjects);
      const interpretation = interpretTripleContext(
        triple.cardIds,
        semantics,
        exercise.domain,
        "grid",
      );
      const kind = triple.positions
        .map((position) => {
          const row = Math.floor((position - 1) / 3) + 1;
          const col = ((position - 1) % 3) + 1;
          return `r${row}c${col}`;
        })
        .join(" · ");
      notes.push(
        relationNote(
          `grid-${triple.positions.join("-")}`,
          `Line at positions ${triple.positions.join(", ")} (${kind})`,
          triple.cardIds,
          triple.positions,
          semantics.relation,
          interpretation.text,
          semantics.direction,
        ),
      );
    }
  }

  let focusPosition: number | null = null;
  let houseNote: string | null = null;
  let relations: RelationGraph | null = null;

  if (facts.spreadId === "grand-tableau") {
    relations = buildRelationGraph(facts, exercise.subjects);
    const focus =
      (exercise.focusCardId
        ? facts.cards.find((card) => card.cardId === exercise.focusCardId)
        : undefined) ??
      facts.significator ??
      null;
    focusPosition = focus?.position ?? null;

    if (focusPosition !== null) {
      const focusPos = focusPosition;
      const focusNeighbourPairs = facts.pairs.filter(
        (pair) =>
          pair.positionA === focusPos || pair.positionB === focusPos,
      );
      for (const pair of focusNeighbourPairs) {
        const relation = classifyPairRelation(
          pair.cardA,
          pair.cardB,
          exercise.subjects,
        );
        const interpretation = interpretPairContext(
          pair.cardA,
          pair.cardB,
          relation,
          exercise.domain,
        );
        const otherPosition =
          pair.positionA === focusPos ? pair.positionB : pair.positionA;
        notes.push(
          relationNote(
            `grand-neighbour-${pair.positionA}-${pair.positionB}`,
            `Neighbouring pair around position ${focusPos} (position ${otherPosition})`,
            [pair.cardA, pair.cardB],
            [pair.positionA, pair.positionB],
            relation,
            interpretation.text,
          ),
        );
      }

      const windows = facts.triples.filter((triple) =>
        triple.positions.includes(focusPos),
      );
      for (const window of windows.slice(0, 4)) {
        const semantics = classifyTriple(window.cardIds, exercise.subjects);
        const interpretation = interpretTripleContext(
          window.cardIds,
          semantics,
          exercise.domain,
          "grid",
        );
        notes.push(
          relationNote(
            `grand-window-${window.positions.join("-")}`,
            `Three-card window through the focus: positions ${window.positions.join(", ")}`,
            window.cardIds,
            window.positions,
            semantics.relation,
            interpretation.text,
            semantics.direction,
          ),
        );
      }

      const focusHouse = relations.houses.find(
        (house) => house.position === focusPos,
      );
      if (focusHouse) {
        houseNote = focusHouse.text;
      }
    }
  }

  return { facts, relations, notes, focusPosition, houseNote };
}
