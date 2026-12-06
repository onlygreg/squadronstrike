import { BASTION_DEPTH, FIELD_H, FIELD_W, GRID_COLS, GRID_ROWS } from '../data/balance';
import type { UnitDef } from '../data/types';

/** Footprint of a card: T3 = 2x2, else 1x1. Row 1 is the front line. */
export function footprint(def: UnitDef): number {
  return def.tier === 3 ? 2 : 1;
}

export interface GridCardLike { id: number; typeId: string; col: number; row: number }

export function fitsGrid(def: UnitDef, col: number, row: number): boolean {
  const f = footprint(def);
  return col >= 0 && row >= 1 && col + f <= GRID_COLS && row + f - 1 <= GRID_ROWS;
}

export function overlaps(
  cards: readonly GridCardLike[], defOf: (id: string) => UnitDef, def: UnitDef, col: number, row: number, ignoreId = -1,
): boolean {
  const f = footprint(def);
  for (const c of cards) {
    if (c.id === ignoreId) continue;
    const cf = footprint(defOf(c.typeId));
    if (col < c.col + cf && c.col < col + f && row < c.row + cf && c.row < row + f) return true;
  }
  return false;
}

/** World-space spawn center for a card, from the given side's perspective. */
export function spawnCenter(side: 0 | 1, def: UnitDef, col: number, row: number): { x: number; y: number } {
  const f = footprint(def);
  const x = col + f / 2;
  // row 1 = front (furthest from own Bastion). Rows extend backward (row+1) for 2x2.
  const yFront = BASTION_DEPTH + (GRID_ROWS - row) + 1; // top edge of the row in side-0 coords
  const y = yFront - f / 2;
  if (side === 0) return { x, y };
  return { x: FIELD_W - x, y: FIELD_H - y };
}

/** Bounding box of a card's footprint in world coords (side applied). */
export function footprintRect(side: 0 | 1, def: UnitDef, col: number, row: number) {
  const c = spawnCenter(side, def, col, row);
  const h = footprint(def) / 2;
  return { x0: c.x - h, x1: c.x + h, y0: c.y - h, y1: c.y + h };
}

export function cellAt(cards: readonly GridCardLike[], defOf: (id: string) => UnitDef, col: number, row: number) {
  for (const c of cards) {
    const f = footprint(defOf(c.typeId));
    if (col >= c.col && col < c.col + f && row >= c.row && row < c.row + f) return c;
  }
  return null;
}
