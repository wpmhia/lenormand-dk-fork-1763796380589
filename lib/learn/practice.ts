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

export interface PracticeExercise {
  id: string;
  title: string;
  spreadId: SpreadId;
  question: string;
  cardIds: readonly number[];
  focusCardId?: number;
  hints: string[];
  sampleInterpretation: string;
}

export interface PracticeRelationNote {
  key: string;
  label: string;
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
  text: string,
): PracticeRelationNote {
  return { key, label, text, cardIds, positions };
}

/**
 * Derive geometry and knowledge-bank notes from the same native facts used by readings.
 * No network or AI calls, no relation classes or direction verdicts.
 */
export function getPracticeAnalysis(
  exercise: PracticeExercise,
): PracticeAnalysis {
  const facts = buildSpreadFacts(exercise.spreadId, [...exercise.cardIds]);
  const relations = buildRelationGraph(facts);
  const notes: PracticeRelationNote[] = [];
  const edgeMap = new Map(
    relations.edges.map((edge) => [
      `${Math.min(edge.pair.positionA, edge.pair.positionB)}-${Math.max(edge.pair.positionA, edge.pair.positionB)}`,
      edge,
    ]),
  );

  if (facts.layout === "line") {
    for (const edge of relations.edges) {
      notes.push(
        relationNote(
          `pair-${edge.pair.positionA}-${edge.pair.positionB}`,
          `Positions ${edge.pair.positionA} + ${edge.pair.positionB}: ${getCardName(edge.pair.cardA)} + ${getCardName(edge.pair.cardB)}`,
          [edge.pair.cardA, edge.pair.cardB],
          [edge.pair.positionA, edge.pair.positionB],
          edge.meaning,
        ),
      );
    }
  } else if (facts.layout === "grid" && facts.spreadId === "comprehensive") {
    for (const triple of facts.triples) {
      const first = edgeMap.get(
        `${Math.min(triple.positions[0]!, triple.positions[1]!)}-${Math.max(triple.positions[0]!, triple.positions[1]!)}`,
      );
      const second = edgeMap.get(
        `${Math.min(triple.positions[1]!, triple.positions[2]!)}-${Math.max(triple.positions[1]!, triple.positions[2]!)}`,
      );
      notes.push(
        relationNote(
          `grid-${triple.positions.join("-")}`,
          `Line at positions ${triple.positions.join(", ")}`,
          triple.cardIds,
          triple.positions,
          [first?.meaning, second?.meaning].filter(Boolean).join(" "),
        ),
      );
    }
  }

  let focusPosition: number | null = null;
  let houseNote: string | null = null;
  if (facts.spreadId === "grand-tableau") {
    const focus =
      (exercise.focusCardId
        ? facts.cards.find((card) => card.cardId === exercise.focusCardId)
        : undefined) ??
      facts.significator ??
      null;
    focusPosition = focus?.position ?? null;
    if (focusPosition !== null) {
      for (const edge of relations.edges) {
        if (edge.pair.positionA !== focusPosition && edge.pair.positionB !== focusPosition) continue;
        const otherPosition =
          edge.pair.positionA === focusPosition ? edge.pair.positionB : edge.pair.positionA;
        notes.push(
          relationNote(
            `grand-neighbour-${edge.pair.positionA}-${edge.pair.positionB}`,
            `Neighbouring pair around position ${focusPosition} (position ${otherPosition})`,
            [edge.pair.cardA, edge.pair.cardB],
            [edge.pair.positionA, edge.pair.positionB],
            edge.meaning,
          ),
        );
      }
      const focusHouse = relations.houses.find((house) => house.position === focusPosition);
      if (focusHouse) houseNote = focusHouse.meaning;
    }
  }

  return { facts, relations, notes, focusPosition, houseNote };
}
