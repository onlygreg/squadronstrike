// Animated modern-army units. Each unit is a small rig (legs, torso, arms, head, weapon / hull, wheels, turret,
// rotors) posed in code and baked into a frame strip: 6 walk frames (w0..w5) and 3 attack frames (a0 aim, a1 fire
// with muzzle flash, a2 recoil). Everything faces right; the scene flips side 1.
import type { UnitDef } from '../data/types';
import { canvas, ellipse, INK, ink, RES, rrect, shade, TEAM, unitArt } from './sideArt';

type Ctx = CanvasRenderingContext2D;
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

interface Pose {
  /** Walk phase 0..1, or -1 when standing. */
  walk: number;
  /** 0 aim, 1 fire (flash), 2 recoil; -1 when walking. */
  fire: number;
}

type Painter = (ctx: Ctx, s: number, lw: number, team: string, p: Pose, hero: boolean) => void;

// ───────────────────────────── palette (Iron Division) ─────────────────────────────
const OLIVE = '#6f7d3c';
const OLIVE_D = '#4f5a2a';
const KHAKI = '#a89a62';
const SKIN = '#f0c49a';
const BOOT = '#3a3226';
const GUN = '#3b3f48';
const STEEL = '#7b8496';

const TAU = Math.PI * 2;

function muzzle(ctx: Ctx, x: number, y: number, r: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const rr = i % 2 ? r * 0.45 : r;
    const sx = Math.cos(a) * rr * (i % 4 === 0 ? 1.5 : 1);
    ctx.lineTo(sx + r * 0.4, Math.sin(a) * rr * 0.75);
  }
  ctx.closePath();
  ctx.fillStyle = '#ffe14a';
  ctx.fill();
  ctx.strokeStyle = '#ff8a1a';
  ctx.lineWidth = r * 0.18;
  ctx.stroke();
  ellipse(ctx, r * 0.3, 0, r * 0.4, r * 0.3);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.restore();
}

function limb(ctx: Ctx, x: number, y: number, ang: number, len: number, wid: number, col: string, lw: number, foot?: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  rrect(ctx, -wid / 2, 0, wid, len, wid * 0.45);
  ink(ctx, col, lw);
  if (foot) {
    rrect(ctx, -wid * 0.55, len - wid * 0.35, wid * 1.6, wid * 0.7, wid * 0.3);
    ink(ctx, foot, lw * 0.8);
  }
  ctx.restore();
}

/** Chibi soldier: legs and torso; returns the shoulder point for arms and weapon. */
function soldier(ctx: Ctx, s: number, lw: number, team: string, p: Pose, opt: { helmet: string; uniform: string; vest: string; pack?: boolean }) {
  const swing = p.walk >= 0 ? Math.sin(p.walk * TAU) * 0.55 : 0;
  const bob = p.walk >= 0 ? -Math.abs(Math.cos(p.walk * TAU)) * s * 0.03 : 0;
  const hipY = -s * 0.3 + bob;
  // back leg, then front leg
  limb(ctx, -s * 0.04, hipY, swing, s * 0.27, s * 0.12, shade(opt.uniform, -0.2), lw, BOOT);
  limb(ctx, s * 0.04, hipY, -swing, s * 0.27, s * 0.12, opt.uniform, lw, BOOT);
  // backpack
  if (opt.pack) {
    rrect(ctx, -s * 0.27, hipY - s * 0.3, s * 0.14, s * 0.24, s * 0.04);
    ink(ctx, shade(opt.vest, -0.15), lw);
    for (const y of [0.08, 0.16]) {
      rrect(ctx, -s * 0.3, hipY - s * 0.3 + s * y, s * 0.08, s * 0.05, s * 0.02);
      ink(ctx, '#c0392b', lw * 0.6);
    }
  }
  // torso with vest
  rrect(ctx, -s * 0.15, hipY - s * 0.32, s * 0.3, s * 0.36, s * 0.08);
  ink(ctx, opt.uniform, lw);
  rrect(ctx, -s * 0.13, hipY - s * 0.29, s * 0.26, s * 0.22, s * 0.05);
  ink(ctx, opt.vest, lw * 0.7);
  ctx.fillStyle = shade(opt.vest, -0.25);
  for (const x of [-0.08, 0.02]) ctx.fillRect(s * x, hipY - s * 0.21, s * 0.06, s * 0.06);
  // team arm band patch on the shoulder
  rrect(ctx, -s * 0.13, hipY - s * 0.31, s * 0.09, s * 0.05, s * 0.02);
  ink(ctx, team, lw * 0.5);
  // head: face, helmet with team stripe, goggles
  const hx = s * 0.03;
  const hy = hipY - s * 0.47 + (p.fire === 2 ? s * 0.01 : 0);
  const r = s * 0.17;
  ellipse(ctx, hx, hy, r, r * 0.98);
  ink(ctx, SKIN, lw);
  ctx.beginPath();
  ctx.arc(hx, hy - r * 0.05, r * 1.08, Math.PI * 1.02, TAU * 0.995);
  ctx.lineTo(hx + r * 1.12, hy + r * 0.08);
  ctx.lineTo(hx - r * 1.12, hy + r * 0.08);
  ctx.closePath();
  ink(ctx, opt.helmet, lw);
  ctx.fillStyle = team;
  ctx.fillRect(hx - r * 1.0, hy - r * 0.18, r * 2.0, r * 0.2);
  rrect(ctx, hx + r * 0.15, hy + r * 0.12, r * 0.8, r * 0.3, r * 0.12);
  ink(ctx, '#20252e', lw * 0.6);
  ellipse(ctx, hx + r * 0.55, hy + r * 0.27, r * 0.12, r * 0.08);
  ctx.fillStyle = '#9fe8ff';
  ctx.fill();
  // mouth
  ctx.beginPath();
  ctx.moveTo(hx + r * 0.45, hy + r * 0.62);
  ctx.lineTo(hx + r * 0.8, hy + r * 0.58);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.5;
  ctx.stroke();
  return { sx: s * 0.02, sy: hipY - s * 0.24, hx, hy, r };
}

/** Rifle held at the chest, arms included. kick: recoil offset. */
function rifle(ctx: Ctx, s: number, lw: number, at: { sx: number; sy: number }, p: Pose, len = 0.46, heavy = false) {
  const kick = p.fire === 2 ? -s * 0.05 : p.fire === 1 ? -s * 0.02 : 0;
  const aimUp = p.fire >= 0 ? 0 : 0.08;
  ctx.save();
  ctx.translate(at.sx + kick, at.sy);
  ctx.rotate(-aimUp);
  // back arm
  limb(ctx, -s * 0.02, -s * 0.02, -1.2, s * 0.16, s * 0.08, shade(OLIVE, -0.25), lw * 0.8);
  // gun body + barrel + stock + mag
  rrect(ctx, -s * 0.06, -s * 0.06, s * 0.28, s * (heavy ? 0.1 : 0.08), s * 0.02);
  ink(ctx, GUN, lw * 0.8);
  rrect(ctx, s * 0.2, -s * 0.045, s * len - s * 0.2, s * 0.035, s * 0.015);
  ink(ctx, shade(GUN, 0.2), lw * 0.6);
  rrect(ctx, -s * 0.14, -s * 0.05, s * 0.1, s * 0.07, s * 0.02);
  ink(ctx, '#6a4a32', lw * 0.6);
  rrect(ctx, s * 0.06, s * 0.0, s * 0.05, s * 0.09, s * 0.015);
  ink(ctx, GUN, lw * 0.6);
  // front arm holding the foregrip
  limb(ctx, s * 0.02, -s * 0.03, -1.75, s * 0.2, s * 0.08, OLIVE, lw * 0.8);
  ellipse(ctx, s * 0.2, -s * 0.02, s * 0.045, s * 0.045);
  ink(ctx, SKIN, lw * 0.6);
  if (p.fire === 1) muzzle(ctx, s * len + s * 0.02, -s * 0.028, s * (heavy ? 0.14 : 0.1));
  ctx.restore();
}

const PAINTERS: Record<string, Painter> = {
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
const H: Record<string, number> = { rivetjack: 54, ticker: 52, sootSapper: 56, searchlight: 52, gatling: 60, anvil: 88 };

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
      ctx.translate(0, -s * (def.flying ? 1.35 : 1.0));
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
  const top = (def.flying ? s * 1.25 : s * (def.id === 'anvil' ? 0.7 : def.id === 'gatling' ? 0.66 : 0.98)) / RES;
  return { canvas: c, cellW: cw, cellH: ch, ox: fx / cw, oy: fy / ch, top, animated: true };
}
