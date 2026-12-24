import { UNIT_BY_ID } from '../data/units';
import { stillArt } from '../render/rigs';
import UNITS3D from '../render/units3d.json';

const cache = new Map<string, string>();
/** Data-URL icon of a unit, generated once from the same procedural art as the battlefield. */
export function iconUrl(typeId: string, side: 0 | 1 = 0, hero = false): string {
  if (typeId in UNITS3D) return `units/${typeId}_icon.png`;
  const k = `${typeId}_${side}_${hero ? 1 : 0}`;
  let u = cache.get(k);
  if (!u) {
    u = trim(stillArt(UNIT_BY_ID[typeId], side, hero)).toDataURL();
    cache.set(k, u);
  }
  return u;
}

/** Crop transparent margins and pad to a square so icons fill their slot. */
function trim(c: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = c.getContext('2d')!;
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
  let x0 = width, y0 = height, x1 = 0, y1 = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < x0) return c;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const n = Math.max(w, h) + 8;
  const out = document.createElement('canvas');
  out.width = out.height = n;
  out.getContext('2d')!.drawImage(c, x0, y0, w, h, (n - w) / 2, (n - h) / 2, w, h);
  return out;
}
