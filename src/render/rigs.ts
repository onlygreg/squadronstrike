// Animated modern-army units. Each unit is a small rig (legs, torso, arms, head, weapon / hull, wheels, turret,
// rotors) posed in code and baked into a frame strip: 6 walk frames (w0..w5) and 3 attack frames (a0 aim, a1 fire
// with muzzle flash, a2 recoil). Everything faces right; the scene flips side 1.
import type { UnitDef } from '../data/types';
import { canvas, ellipse, INK, ink, RES, rrect, shade, TEAM, unitArt } from './sideArt';
import { BOOT, GUN, KHAKI, limb, muzzle, OLIVE, OLIVE_D, rifle, soldier, STEEL, TAU, type Painter, type Pose } from './rigKit';
import { RAPID } from './rigsRapid';
import { SPECTRE } from './rigsSpectre';

export const FRAMES = ['w0', 'w1', 'w2', 'w3', 'w4', 'w5', 'a0', 'a1', 'a2'] as const;
export type FrameName = (typeof FRAMES)[number];

export interface Sheet {
  canvas: HTMLCanvasElement;
  cellW: number;
  cellH: number;
  /** Origin (feet) as a fraction of one cell. */
  ox: number;
  oy: number;
  /** Height above the feet in world px at scale 1/RES (for HP bars). */
  top: number;
  /** True when the strip is a real animation (otherwise all frames are the same picture). */
  animated: boolean;
}

const PAINTERS: Record<string, Painter> = {
  ...RAPID,
  ...SPECTRE,
  // Shield Trooper: riot shield in front, breaching hammer that swings down on attack
  rivetjack(ctx, s, lw, team, p) {
    const at = soldier(ctx, s, lw, team, p, { helmet: OLIVE_D, uniform: OLIVE, vest: KHAKI });
    // hammer arm (behind shield)
    const swing = p.fire === 1 ? 0.6 : p.fire === 2 ? 1.1 : p.fire === 0 ? -1.2 : -0.5;
    ctx.save();
    ctx.translate(at.sx, at.sy - s * 0.04);
    ctx.rotate(swing);
    rrect(ctx, -s * 0.025, -s * 0.42, s * 0.05, s * 0.44, s * 0.02);
    ink(ctx, '#6a4a32', lw * 0.7);
    rrect(ctx, -s * 0.1, -s * 0.5, s * 0.2, s * 0.12, s * 0.03);
    ink(ctx, STEEL, lw * 0.8);
    ctx.restore();
    // shield
    const push = p.fire === 1 ? s * 0.03 : 0;
    rrect(ctx, s * 0.14 + push, -s * 0.72, s * 0.14, s * 0.6, s * 0.05);
    ink(ctx, '#8fa0b3', lw);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(s * 0.17 + push, -s * 0.66, s * 0.03, s * 0.45);
    ctx.fillStyle = team;
    ctx.fillRect(s * 0.15 + push, -s * 0.5, s * 0.12, s * 0.05);
  },
  ticker(ctx, s, lw, team, p) {
    const at = soldier(ctx, s, lw, team, p, { helmet: OLIVE_D, uniform: OLIVE, vest: KHAKI });
    rifle(ctx, s, lw, at, p);
  },
  sootSapper(ctx, s, lw, team, p) {
    const at = soldier(ctx, s, lw, team, p, { helmet: '#3d4430', uniform: '#55603a', vest: '#7a6a45', pack: true });
    if (p.fire < 0) {
      rifle(ctx, s, lw, at, p, 0.32);
      return;
    }
    // throwing a sticky charge
    const ang = p.fire === 0 ? -2.6 : p.fire === 1 ? -1.2 : -0.6;
    ctx.save();
    ctx.translate(at.sx, at.sy);
    ctx.rotate(ang);
    limb(ctx, 0, 0, 0, s * 0.2, s * 0.08, OLIVE, lw * 0.8);
    rrect(ctx, -s * 0.05, s * 0.18, s * 0.1, s * 0.08, s * 0.02);
    ink(ctx, '#c0392b', lw * 0.7);
    ctx.restore();
  },
  // Recon Drone: quadcopter, two rotors visible, camera
  searchlight(ctx, s, lw, team, p) {
    const y = -s * 1.0;
    const t = p.walk >= 0 ? p.walk : (p.fire + 1) / 3;
    for (const x of [-0.3, 0.3]) {
      rrect(ctx, s * x - s * 0.02, y - s * 0.16, s * 0.04, s * 0.12, s * 0.02);
      ink(ctx, GUN, lw * 0.6);
      // spinning blur: width oscillates per frame
      const w = s * (0.12 + 0.1 * Math.abs(Math.cos(t * TAU * 3 + x)));
      ellipse(ctx, s * x, y - s * 0.17, w, s * 0.025);
      ctx.fillStyle = 'rgba(40,45,55,0.55)';
      ctx.fill();
    }
    rrect(ctx, -s * 0.36, y - s * 0.08, s * 0.72, s * 0.06, s * 0.03);
    ink(ctx, '#5a6070', lw * 0.7);
    rrect(ctx, -s * 0.18, y - s * 0.08, s * 0.36, s * 0.18, s * 0.07);
    ink(ctx, OLIVE, lw);
    ctx.fillStyle = team;
    ctx.fillRect(-s * 0.16, y - s * 0.06, s * 0.08, s * 0.04);
    ellipse(ctx, s * 0.1, y + s * 0.12, s * 0.07, s * 0.06);
    ink(ctx, '#20252e', lw * 0.6);
    ellipse(ctx, s * 0.12, y + s * 0.12, s * 0.03, s * 0.03);
    ctx.fillStyle = p.fire === 1 ? '#ff4040' : '#ff9090';
    ctx.fill();
    if (p.fire === 1) muzzle(ctx, s * 0.24, y + s * 0.12, s * 0.07);
  },
  // Autocannon IFV: 4 wheels, angled hull, small turret
  gatling(ctx, s, lw, team, p) {
    const roll = p.walk >= 0 ? p.walk : 0;
    const bounce = p.walk >= 0 ? Math.sin(p.walk * TAU * 2) * s * 0.008 : 0;
    const kick = p.fire === 2 ? -s * 0.04 : p.fire === 1 ? -s * 0.015 : 0;
    // hull
    ctx.beginPath();
    ctx.moveTo(-s * 0.62, -s * 0.16 + bounce);
    ctx.lineTo(-s * 0.62, -s * 0.44 + bounce);
    ctx.lineTo(s * 0.32, -s * 0.46 + bounce);
    ctx.lineTo(s * 0.62, -s * 0.3 + bounce);
    ctx.lineTo(s * 0.6, -s * 0.16 + bounce);
    ctx.closePath();
    ink(ctx, OLIVE, lw);
    ctx.fillStyle = OLIVE_D;
    ctx.fillRect(-s * 0.6, -s * 0.24 + bounce, s * 1.18, s * 0.06);
    // team stripe + hatch
    ctx.fillStyle = team;
    ctx.fillRect(-s * 0.5, -s * 0.38 + bounce, s * 0.2, s * 0.06);
    // turret + autocannon
    rrect(ctx, -s * 0.12 + kick * 0.3, -s * 0.6 + bounce, s * 0.34, s * 0.16, s * 0.05);
    ink(ctx, shade(OLIVE, 0.08), lw);
    rrect(ctx, s * 0.2 + kick, -s * 0.55 + bounce, s * 0.46, s * 0.05, s * 0.02);
    ink(ctx, GUN, lw * 0.7);
    if (p.fire === 1) muzzle(ctx, s * 0.68 + kick, -s * 0.525 + bounce, s * 0.1);
    // wheels with spokes that turn
    for (const x of [-0.42, -0.15, 0.15, 0.42]) {
      ellipse(ctx, s * x, -s * 0.11, s * 0.11, s * 0.11);
      ink(ctx, '#2a2c33', lw);
      ellipse(ctx, s * x, -s * 0.11, s * 0.05, s * 0.05);
      ink(ctx, STEEL, lw * 0.5);
      ctx.save();
      ctx.translate(s * x, -s * 0.11);
      ctx.rotate(roll * TAU);
      ctx.strokeStyle = INK;
      ctx.lineWidth = lw * 0.5;
      for (let i = 0; i < 3; i++) {
        ctx.rotate(TAU / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, s * 0.09);
        ctx.stroke();
      }
      ctx.restore();
    }
  },
  // Main Battle Tank: tracks with moving treads, road wheels, big turret and gun
  anvil(ctx, s, lw, team, p, hero) {
    void hero;
    const roll = p.walk >= 0 ? p.walk : 0;
    const kick = p.fire === 2 ? -s * 0.06 : p.fire === 1 ? -s * 0.02 : 0;
    const rock = p.fire === 1 ? -0.02 : 0;
    ctx.save();
    ctx.rotate(rock);
    // track
    rrect(ctx, -s * 0.62, -s * 0.24, s * 1.24, s * 0.24, s * 0.12);
    ink(ctx, '#2a2c33', lw);
    // tread teeth that move
    ctx.fillStyle = '#4a4d57';
    const step = s * 0.08;
    const off = (roll * step * 2) % step;
    for (let x = -s * 0.56 + off; x < s * 0.56; x += step) {
      ctx.fillRect(x, -s * 0.24, s * 0.03, s * 0.03);
      ctx.fillRect(x, -s * 0.03, s * 0.03, s * 0.03);
    }
    for (let i = 0; i < 6; i++) {
      const x = -s * 0.48 + i * s * 0.19;
      ellipse(ctx, x, -s * 0.12, s * 0.07, s * 0.07);
      ink(ctx, STEEL, lw * 0.6);
      ctx.save();
      ctx.translate(x, -s * 0.12);
      ctx.rotate(roll * TAU);
      ctx.fillStyle = INK;
      ctx.fillRect(-s * 0.01, -s * 0.06, s * 0.02, s * 0.12);
      ctx.restore();
    }
    // hull
    ctx.beginPath();
    ctx.moveTo(-s * 0.66, -s * 0.22);
    ctx.lineTo(-s * 0.6, -s * 0.38);
    ctx.lineTo(s * 0.48, -s * 0.38);
    ctx.lineTo(s * 0.68, -s * 0.26);
    ctx.lineTo(s * 0.62, -s * 0.2);
    ctx.closePath();
    ink(ctx, OLIVE, lw);
    ctx.fillStyle = team;
    ctx.fillRect(-s * 0.55, -s * 0.34, s * 0.18, s * 0.05);
    // turret
    ctx.beginPath();
    ctx.moveTo(-s * 0.34 + kick * 0.3, -s * 0.38);
    ctx.lineTo(-s * 0.3 + kick * 0.3, -s * 0.56);
    ctx.lineTo(s * 0.18 + kick * 0.3, -s * 0.58);
    ctx.lineTo(s * 0.3 + kick * 0.3, -s * 0.45);
    ctx.lineTo(s * 0.26 + kick * 0.3, -s * 0.38);
    ctx.closePath();
    ink(ctx, shade(OLIVE, 0.08), lw);
    // commander hatch + antenna
    rrect(ctx, -s * 0.18, -s * 0.63, s * 0.14, s * 0.06, s * 0.03);
    ink(ctx, OLIVE_D, lw * 0.7);
    ctx.beginPath();
    ctx.moveTo(-s * 0.28, -s * 0.56);
    ctx.lineTo(-s * 0.36, -s * 0.86);
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw * 0.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.36, -s * 0.86);
    ctx.lineTo(-s * 0.24, -s * 0.82);
    ctx.lineTo(-s * 0.35, -s * 0.78);
    ctx.closePath();
    ctx.fillStyle = team;
    ctx.fill();
    // main gun with muzzle brake
    rrect(ctx, s * 0.26 + kick, -s * 0.5, s * 0.6, s * 0.06, s * 0.02);
    ink(ctx, shade(OLIVE, -0.1), lw * 0.8);
    rrect(ctx, s * 0.82 + kick, -s * 0.515, s * 0.08, s * 0.09, s * 0.02);
    ink(ctx, GUN, lw * 0.7);
    if (p.fire === 1) muzzle(ctx, s * 0.92 + kick, -s * 0.47, s * 0.2);
    ctx.restore();
  },
};

/** Heavy units are drawn at their own size; this maps tier to art height (world px). */
const H: Record<string, number> = {
  rivetjack: 54, ticker: 52, sootSapper: 56, searchlight: 52, gatling: 60, anvil: 88,
  mossling: 42, thornspitter: 52, sapTender: 52, sporelobber: 58, truffleHound: 58, canopyWhale: 96,
  lantern: 54, ashmoth: 44, hushblade: 54, duskwing: 66, lampSnuffer: 62, mourningGiant: 112,
};
/** Height of the top of the unit above its feet, as a fraction of its size (for HP bars and the hero star). */
const TOPK: Record<string, number> = {
  anvil: 0.7, gatling: 0.66, sporelobber: 0.9, truffleHound: 0.95, canopyWhale: 0.95, lantern: 0.75,
  lampSnuffer: 0.9, mourningGiant: 0.95, duskwing: 1.0,
};

export function hasRig(id: string): boolean {
  return id in PAINTERS;
}

export function buildSheet(def: UnitDef, side: 0 | 1, hero: boolean): Sheet {
  const painter = PAINTERS[def.id];
  if (!painter) {
    // not rigged yet: one picture in every frame
    const a = unitArt(def, side, hero);
    const cw = a.canvas.width;
    const ch = a.canvas.height;
    const [c, ctx] = canvas(cw * FRAMES.length, ch);
    for (let i = 0; i < FRAMES.length; i++) ctx.drawImage(a.canvas, i * cw, 0);
    return { canvas: c, cellW: cw, cellH: ch, ox: a.ox, oy: a.oy, top: a.top, animated: false };
  }
  const s = (H[def.id] ?? 52) * RES;
  const cw = Math.ceil(s * 2.2);
  const ch = Math.ceil(s * 1.6);
  const fx = cw * 0.42;
  const fy = ch - 6 * RES;
  const [c, ctx] = canvas(cw * FRAMES.length, ch);
  const lw = Math.max(3, s * 0.045);
  FRAMES.forEach((f, i) => {
    const pose: Pose = f[0] === 'w' ? { walk: Number(f[1]) / 6, fire: -1 } : { walk: -1, fire: Number(f[1]) };
    ctx.save();
    ctx.beginPath();
    ctx.rect(i * cw, 0, cw, ch);
    ctx.clip();
    ctx.translate(i * cw + fx, fy);
    painter(ctx, s, lw, TEAM[side], pose, hero);
    if (hero) {
      // gold star badge above the unit
      ctx.translate(0, -s * ((TOPK[def.id] ?? (def.flying ? 1.25 : 0.98)) + 0.08));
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
  const top = (s * (TOPK[def.id] ?? (def.flying ? 1.25 : 0.98))) / RES;
  return { canvas: c, cellW: cw, cellH: ch, ox: fx / cw, oy: fy / ch, top, animated: true };
}

/** One still picture of a unit (the aim pose), for shop cards and info icons. */
export function stillArt(def: UnitDef, side: 0 | 1, hero: boolean): HTMLCanvasElement {
  if (!hasRig(def.id)) return unitArt(def, side, hero).canvas;
  const sh = buildSheet(def, side, hero);
  const [c, ctx] = canvas(sh.cellW, sh.cellH);
  ctx.drawImage(sh.canvas, FRAMES.indexOf('a0') * sh.cellW, 0, sh.cellW, sh.cellH, 0, 0, sh.cellW, sh.cellH);
  return c;
}
