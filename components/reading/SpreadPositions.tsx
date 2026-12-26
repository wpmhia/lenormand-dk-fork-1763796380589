"use client";

import { SPREAD_DEFINITIONS, type SpreadDefinition } from "@/lib/spread-definitions";

export interface PositionInfo {
  label: string;
  meaning: string;
}

function buildSpreadPositions(): Record<string, Record<number, PositionInfo>> {
  const result: Record<string, Record<number, PositionInfo>> = {};
  const entries = Object.entries(SPREAD_DEFINITIONS) as [string, SpreadDefinition][];
  for (const [id, def] of entries) {
    if (def.positions) {
      const posMap: Record<number, PositionInfo> = {};
      for (const p of def.positions) {
        posMap[p.index] = { label: p.label, meaning: p.meaning };
      }
      result[id] = posMap;
    }
  }
  return result;
}

const SPREAD_POSITIONS = buildSpreadPositions();

export const getPositionInfo = (position: number, spreadId?: string): PositionInfo => {
  if (spreadId && SPREAD_POSITIONS[spreadId]) {
    return (
      SPREAD_POSITIONS[spreadId][position] || {
        label: "Position " + (position + 1),
        meaning: "",
      }
    );
  }
  return {
    label: "Position " + (position + 1),
    meaning: "",
  };
};
