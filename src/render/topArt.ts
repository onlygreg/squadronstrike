// Units drawn for the tilted overhead camera. Your side marches up the screen, so it is seen from behind;
// the enemy marches down, so it is seen from the front. Painted in the cyberpunk style of neon.ts, at NRES,
// and each unit fits its tile. Same frame names as the side-view rigs (w0..w5 walk, a0 aim, a1 fire,
// a2 recoil), so the scene animates both the same way.
import type { UnitDef } from '../data/types';
import { canvas, ink, RES, TEAM } from './sideArt';
import { NRES, quad, tank, trooper, type NeonPainter } from './neon';
import { FRAMES, type Sheet } from './rigs';
import { TAU, type Pose } from './rigKit';

const TOP: Record<string, { paint: NeonPainter; size: number; top: number }> = {
  ticker: { paint: trooper, size: 50, top: 0.82 },
  searchlight: { paint: quad, size: 50, top: 0.9 },
  anvil: { paint: tank, size: 92, top: 0.85 },
};

/** Set to false to fall back to the side-view rigs everywhere. */
export const TOP_VIEW = true;

export function hasTop(id: string): boolean {
  return TOP_VIEW && id in TOP;
}

export function buildTopSheet(def: UnitDef, side: 0 | 1, hero: boolean): Sheet {
  const t = TOP[def.id];
  const s = t.size * NRES;
  const cw = Math.ceil(s * 1.4);
  const ch = Math.ceil(s * 1.8);
  const fx = cw / 2;
  const fy = ch - s * 0.5;
  const [c, ctx] = canvas(cw * FRAMES.length, ch);
  const lw = Math.max(2, s * 0.022);
  FRAMES.forEach((f, i) => {
    const pose: Pose = f[0] === 'w' ? { walk: Number(f[1]) / 6, fire: -1 } : { walk: -1, fire: Number(f[1]) };
    ctx.save();
    ctx.beginPath();
    ctx.rect(i * cw, 0, cw, ch);
    ctx.clip();
    ctx.translate(i * cw + fx, fy);
    t.paint(ctx, s, lw, TEAM[side], pose, side === 1);
    if (hero) {
      ctx.translate(0, -s * (t.top + 0.12));
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k / 10) * TAU;
        const r = k % 2 ? s * 0.05 : s * 0.12;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ink(ctx, '#ffd24a', lw * 0.7);
    }
    ctx.restore();
  });
  return { canvas: c, cellW: cw, cellH: ch, ox: fx / cw, oy: fy / ch, top: (s * t.top) / RES, animated: true };
}
