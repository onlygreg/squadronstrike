// Side-view cartoon art, drawn in code: chunky shapes, thick dark outlines, flat colour + one shade.
// Every unit faces right (+x); the scene flips side 1. Textures are drawn at RES x and scaled down.
import { MELEE_RANGE } from '../data/balance';
import { RACES } from '../data/races';
import type { UnitDef } from '../data/types';
import { ROLE } from '../ai/bot';

export const RES = 2;
export const TEAM = ['#3fb6ff', '#ff4d5e'] as const;
export const TEAM_HEX = [0x3fb6ff, 0xff4d5e] as const;
export const INK = '#1d1530';

type Ctx = CanvasRenderingContext2D;

export function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  const ctx = c.getContext('2d')!;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return [c, ctx];
}

export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** Fill the current path, then ink it. */
export function ink(ctx: Ctx, fill: string, lw: number) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.stroke();
}
export function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
export function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}
function eye(ctx: Ctx, x: number, y: number, r: number, lw: number, glow?: string) {
  if (glow) {
    ctx.save();
    ctx.shadowColor = glow;
    ctx.shadowBlur = r * 3;
    ellipse(ctx, x, y, r * 0.8, r);
    ctx.fillStyle = glow;
    ctx.fill();
    ctx.restore();
    return;
  }
  ellipse(ctx, x, y, r, r * 1.15);
  ink(ctx, '#fff', lw * 0.6);
  ellipse(ctx, x + r * 0.35, y + r * 0.1, r * 0.48, r * 0.55);
  ctx.fillStyle = INK;
  ctx.fill();
  ellipse(ctx, x + r * 0.5, y - r * 0.15, r * 0.16, r * 0.16);
  ctx.fillStyle = '#fff';
  ctx.fill();
}

/** Base height in world px (feet to top of head) per tier. */
export const UNIT_H: Record<number, number> = { 1: 52, 2: 70, 3: 118 };

export interface UnitArt {
  canvas: HTMLCanvasElement;
  /** Origin for Phaser (feet point). */
  ox: number;
  oy: number;
  /** World-px height of the drawing above the feet (for HP bars / tags). */
  top: number;
}

export function unitArt(def: UnitDef, side: 0 | 1, hero: boolean): UnitArt {
  const H = (def.id === 'mossling' || def.id === 'sprout' ? 36 : def.id === 'ashmoth' ? 40 : def.id === 'canopyWhale' ? 78 : UNIT_H[def.tier] ?? 52) * RES;
  const W = H * 1.6;
  const pad = 8 * RES;
  const [c, ctx] = canvas(W + pad * 2, H * 1.6 + pad * 2);
  const fx = c.width / 2;
  const fy = c.height - pad;
  ctx.translate(fx, fy); // feet at (0,0), up is -y, forward is +x
  const lw = Math.max(3, H * 0.055);
  const race = RACES[def.race];
  const main = def.race === 'gloam' ? '#5b3f9e' : race.colors.main;
  const acc = race.colors.accent;
  const team = TEAM[side];
  const role = ROLE[def.id] ?? (def.attack ? 'ranged' : 'support');
  const s = H; // unit size

  // ground shadow is drawn by the scene; draw the body
  const special = SPECIAL[def.id];
  let head: { x: number; y: number; r: number };
  if (special) head = special(ctx, s, lw, main, acc, team);
  else if (def.race === 'cog') head = cogBody(ctx, s, lw, main, acc, team, def);
  else if (def.race === 'bloom') head = bloomBody(ctx, s, lw, main, acc, team);
  else head = gloamBody(ctx, s, lw, main, acc, team);

  if (!special || def.id === 'lantern' || def.id === 'hushblade') weapon(ctx, def, role, s, lw, acc, head);
  if (hero) crown(ctx, head.x, head.y - head.r * 0.95, head.r * 0.9, lw);
  return { canvas: c, ox: fx / c.width, oy: fy / c.height, top: (H * (def.flying ? 1.25 : 1.05)) / RES };
}

function scarf(ctx: Ctx, x: number, y: number, w: number, lw: number, team: string) {
  rrect(ctx, x - w / 2, y - w * 0.14, w, w * 0.28, w * 0.12);
  ink(ctx, team, lw * 0.7);
  ctx.beginPath();
  ctx.moveTo(x - w * 0.45, y);
  ctx.lineTo(x - w * 0.85, y + w * 0.12);
  ctx.lineTo(x - w * 0.75, y + w * 0.35);
  ctx.lineTo(x - w * 0.35, y + w * 0.12);
  ctx.closePath();
  ink(ctx, team, lw * 0.7);
}

function legs(ctx: Ctx, s: number, lw: number, col: string, spread = 0.16, len = 0.2, wid = 0.13) {
  for (const k of [-1, 1]) {
    rrect(ctx, k * s * spread - (s * wid) / 2, -s * len, s * wid, s * len, s * 0.04);
    ink(ctx, col, lw * 0.8);
    ellipse(ctx, k * s * spread + s * 0.03, -s * 0.02, s * wid * 0.75, s * 0.045);
    ink(ctx, shade(col, -0.35), lw * 0.7);
  }
}

function cogBody(ctx: Ctx, s: number, lw: number, main: string, acc: string, team: string, def: UnitDef) {
  legs(ctx, s, lw, shade(main, -0.3));
  // boxy torso
  rrect(ctx, -s * 0.27, -s * 0.62, s * 0.54, s * 0.44, s * 0.08);
  ink(ctx, main, lw);
  rrect(ctx, -s * 0.27, -s * 0.3, s * 0.54, s * 0.12, s * 0.04);
  ink(ctx, shade(main, -0.25), lw * 0.7);
  ctx.fillStyle = shade(main, -0.45);
  for (const [x, y] of [[-0.19, -0.54], [0.19, -0.54], [-0.19, -0.36], [0.19, -0.36]]) {
    ellipse(ctx, s * x, s * y, s * 0.025, s * 0.025);
    ctx.fill();
  }
  scarf(ctx, 0, -s * 0.62, s * 0.5, lw, team);
  // big helmet head
  const hx = s * 0.04;
  const hy = -s * 0.8;
  const r = s * 0.22;
  ctx.beginPath();
  ctx.arc(hx, hy, r, Math.PI, 0);
  ctx.lineTo(hx + r, hy + r * 0.6);
  ctx.lineTo(hx - r, hy + r * 0.6);
  ctx.closePath();
  ink(ctx, acc, lw);
  rrect(ctx, hx - r * 0.1, hy - r * 0.25, r * 1.05, r * 0.42, r * 0.15);
  ink(ctx, '#2a2238', lw * 0.6);
  ctx.save();
  ctx.shadowColor = def.detector ? '#fff6a0' : '#7ff3ff';
  ctx.shadowBlur = r * 0.8;
  ctx.fillStyle = def.detector ? '#fff6a0' : '#7ff3ff';
  rrect(ctx, hx + r * 0.25, hy - r * 0.13, r * 0.55, r * 0.18, r * 0.08);
  ctx.fill();
  ctx.restore();
  return { x: hx, y: hy, r };
}

function bloomBody(ctx: Ctx, s: number, lw: number, main: string, acc: string, team: string) {
  legs(ctx, s, lw, shade(main, -0.3), 0.13, 0.16, 0.12);
  // round blob
  ellipse(ctx, 0, -s * 0.45, s * 0.3, s * 0.32);
  ink(ctx, main, lw);
  ellipse(ctx, -s * 0.07, -s * 0.36, s * 0.16, s * 0.12);
  ctx.fillStyle = shade(main, 0.25);
  ctx.fill();
  scarf(ctx, 0, -s * 0.6, s * 0.42, lw, team);
  // leafy head
  const hx = s * 0.05;
  const hy = -s * 0.78;
  const r = s * 0.21;
  ellipse(ctx, hx, hy, r, r * 0.95);
  ink(ctx, shade(main, 0.12), lw);
  ctx.beginPath();
  ctx.moveTo(hx - r * 0.2, hy - r * 0.9);
  ctx.quadraticCurveTo(hx - r * 1.2, hy - r * 2.0, hx - r * 0.1, hy - r * 1.7);
  ctx.quadraticCurveTo(hx + r * 0.2, hy - r * 1.2, hx - r * 0.2, hy - r * 0.9);
  ink(ctx, shade(main, -0.15), lw * 0.7);
  ellipse(ctx, hx + r * 0.75, hy - r * 0.55, r * 0.3, r * 0.3);
  ink(ctx, acc, lw * 0.6);
  eye(ctx, hx + r * 0.45, hy - r * 0.05, r * 0.34, lw);
  return { x: hx, y: hy, r };
}

function gloamBody(ctx: Ctx, s: number, lw: number, main: string, acc: string, team: string) {
  // hooded cloak with a wispy hem (no legs: they float)
  ctx.beginPath();
  ctx.moveTo(-s * 0.08, -s * 0.98);
  ctx.quadraticCurveTo(s * 0.34, -s * 0.9, s * 0.3, -s * 0.4);
  ctx.lineTo(s * 0.32, -s * 0.06);
  ctx.quadraticCurveTo(s * 0.2, -s * 0.16, s * 0.1, -s * 0.04);
  ctx.quadraticCurveTo(0, -s * 0.16, -s * 0.1, -s * 0.04);
  ctx.quadraticCurveTo(-s * 0.2, -s * 0.16, -s * 0.32, -s * 0.06);
  ctx.lineTo(-s * 0.3, -s * 0.55);
  ctx.quadraticCurveTo(-s * 0.34, -s * 0.95, -s * 0.08, -s * 0.98);
  ctx.closePath();
  ink(ctx, main, lw);
  ctx.beginPath();
  ctx.moveTo(-s * 0.2, -s * 0.5);
  ctx.quadraticCurveTo(-s * 0.16, -s * 0.2, -s * 0.24, -s * 0.1);
  ctx.strokeStyle = shade(main, -0.35);
  ctx.lineWidth = lw * 0.7;
  ctx.stroke();
  scarf(ctx, 0, -s * 0.52, s * 0.5, lw, team);
  // dark face in the hood
  const hx = s * 0.08;
  const hy = -s * 0.74;
  const r = s * 0.17;
  ellipse(ctx, hx, hy, r, r * 0.95);
  ink(ctx, '#140c24', lw * 0.6);
  eye(ctx, hx + r * 0.1, hy, r * 0.22, lw, acc);
  eye(ctx, hx + r * 0.6, hy, r * 0.2, lw, acc);
  return { x: hx, y: hy, r: s * 0.24 };
}

function crown(ctx: Ctx, x: number, y: number, w: number, lw: number) {
  ctx.beginPath();
  ctx.moveTo(x - w * 0.5, y + w * 0.25);
  ctx.lineTo(x - w * 0.55, y - w * 0.3);
  ctx.lineTo(x - w * 0.25, y);
  ctx.lineTo(x, y - w * 0.45);
  ctx.lineTo(x + w * 0.25, y);
  ctx.lineTo(x + w * 0.55, y - w * 0.3);
  ctx.lineTo(x + w * 0.5, y + w * 0.25);
  ctx.closePath();
  ink(ctx, '#ffd24a', lw * 0.8);
}

function weapon(ctx: Ctx, def: UnitDef, role: string, s: number, lw: number, acc: string, head: { x: number; y: number; r: number }) {
  const a = def.attack;
  const hx = s * 0.3; // hand
  const hy = -s * 0.45;
  if (!a) {
    // support: glowing satchel / lamp
    ellipse(ctx, s * 0.3, -s * 0.4, s * 0.1, s * 0.1);
    ink(ctx, '#fff', lw * 0.7);
    ctx.fillStyle = def.id === 'lampSnuffer' ? '#2a2238' : '#3ddc6a';
    ctx.fillRect(s * 0.28, -s * 0.47, s * 0.04, s * 0.14);
    ctx.fillRect(s * 0.23, -s * 0.42, s * 0.14, s * 0.04);
    return;
  }
  if (def.id === 'lantern') {
    // pole with a glowing lantern
    ctx.beginPath();
    ctx.moveTo(hx, hy + s * 0.15);
    ctx.lineTo(hx + s * 0.08, -s * 1.0);
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw * 1.5;
    ctx.stroke();
    ctx.strokeStyle = '#8a6a3a';
    ctx.lineWidth = lw * 0.7;
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = '#ffd27a';
    ctx.shadowBlur = s * 0.25;
    rrect(ctx, hx + s * 0.02, -s * 1.0, s * 0.15, s * 0.18, s * 0.04);
    ink(ctx, '#ffe08a', lw * 0.7);
    ctx.restore();
    return;
  }
  const melee = a.range <= MELEE_RANGE + 0.01;
  if (melee) {
    // weapon raised forward
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(-0.6);
    rrect(ctx, -s * 0.03, -s * 0.42, s * 0.06, s * 0.48, s * 0.03);
    ink(ctx, '#8a6a3a', lw * 0.7);
    if (def.race === 'cog') {
      rrect(ctx, -s * 0.13, -s * 0.52, s * 0.26, s * 0.14, s * 0.03);
      ink(ctx, '#9aa3b5', lw * 0.8);
    } else if (def.race === 'bloom') {
      ellipse(ctx, 0, -s * 0.42, s * 0.08, s * 0.12);
      ink(ctx, shade(acc, -0.2), lw * 0.7);
    } else {
      ctx.beginPath();
      ctx.moveTo(-s * 0.04, -s * 0.35);
      ctx.lineTo(0, -s * 0.72);
      ctx.lineTo(s * 0.05, -s * 0.35);
      ctx.closePath();
      ink(ctx, '#cfe8ff', lw * 0.7);
    }
    ctx.restore();
    ellipse(ctx, hx, hy, s * 0.06, s * 0.06);
    ink(ctx, shade(acc, 0.2), lw * 0.6);
    return;
  }
  if (a.type === 'arcane') {
    // staff with orb
    ctx.beginPath();
    ctx.moveTo(hx, hy + s * 0.25);
    ctx.lineTo(hx + s * 0.1, -s * 0.95);
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw * 1.5;
    ctx.stroke();
    ctx.strokeStyle = '#7a5a9a';
    ctx.lineWidth = lw * 0.7;
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = '#d9a8ff';
    ctx.shadowBlur = s * 0.2;
    ellipse(ctx, hx + s * 0.1, -s * 0.98, s * 0.08, s * 0.08);
    ink(ctx, '#e2c2ff', lw * 0.6);
    ctx.restore();
    return;
  }
  if (a.type === 'blast' && (a.minRange ?? 0) > 0) {
    // mortar on the back
    ctx.save();
    ctx.translate(-s * 0.18, -s * 0.7);
    ctx.rotate(-0.5);
    rrect(ctx, -s * 0.09, -s * 0.3, s * 0.18, s * 0.34, s * 0.05);
    ink(ctx, '#6b5a4a', lw * 0.8);
    ctx.restore();
    return;
  }
  // gun: barrel(s) pointing forward
  const barrels = def.id === 'gatling' ? 3 : 1;
  const len = role === 'detector' ? 0.3 : 0.42;
  rrect(ctx, hx - s * 0.12, hy - s * 0.08, s * 0.22, s * 0.14, s * 0.04);
  ink(ctx, '#5a5f73', lw * 0.8);
  for (let i = 0; i < barrels; i++) {
    const off = (i - (barrels - 1) / 2) * s * 0.06;
    rrect(ctx, hx + s * 0.06, hy - s * 0.04 + off, s * len, s * 0.05, s * 0.02);
    ink(ctx, '#8b93a8', lw * 0.6);
  }
  void head;
}

type Special = (ctx: Ctx, s: number, lw: number, main: string, acc: string, team: string) => { x: number; y: number; r: number };

const SPECIAL: Record<string, Special> = {
  // flying gyro with a rotor and a searchlight eye
  searchlight(ctx, s, lw, main, acc, team) {
    const y = -s * 1.0;
    rrect(ctx, -s * 0.02, y - s * 0.42, s * 0.04, s * 0.14, s * 0.02);
    ink(ctx, '#5a5f73', lw * 0.6);
    rrect(ctx, -s * 0.42, y - s * 0.46, s * 0.84, s * 0.07, s * 0.03);
    ink(ctx, '#9aa3b5', lw * 0.7);
    ellipse(ctx, 0, y - s * 0.05, s * 0.3, s * 0.26);
    ink(ctx, main, lw);
    scarf(ctx, -s * 0.05, y + s * 0.18, s * 0.34, lw, team);
    ctx.save();
    ctx.shadowColor = '#fff6a0';
    ctx.shadowBlur = s * 0.3;
    ellipse(ctx, s * 0.18, y - s * 0.05, s * 0.12, s * 0.12);
    ink(ctx, '#fff6a0', lw * 0.7);
    ctx.restore();
    void acc;
    return { x: 0, y: y - s * 0.05, r: s * 0.28 };
  },
  anvil(ctx, s, lw, main, acc, team) {
    legs(ctx, s, lw, shade(main, -0.35), 0.18, 0.22, 0.16);
    rrect(ctx, -s * 0.34, -s * 0.75, s * 0.68, s * 0.55, s * 0.08);
    ink(ctx, main, lw);
    // anvil-shaped fists
    for (const k of [-1, 1]) {
      rrect(ctx, k * s * 0.36 - s * 0.1, -s * 0.55, s * 0.2, s * 0.26, s * 0.05);
      ink(ctx, '#7b8196', lw);
    }
    scarf(ctx, 0, -s * 0.75, s * 0.5, lw, team);
    const hx = s * 0.08;
    const hy = -s * 0.86;
    const r = s * 0.15;
    rrect(ctx, hx - r, hy - r, r * 2, r * 1.6, r * 0.3);
    ink(ctx, acc, lw);
    ctx.fillStyle = '#ff6a3a';
    rrect(ctx, hx + r * 0.1, hy - r * 0.4, r * 0.8, r * 0.3, r * 0.1);
    ctx.fill();
    return { x: hx, y: hy, r };
  },
  mossling(ctx, s, lw, main, acc, team) {
    const h = bloomBody(ctx, s, lw, main, acc, team);
    return h;
  },
  sprout(ctx, s, lw, main, _acc, team) {
    ellipse(ctx, 0, -s * 0.3, s * 0.22, s * 0.28);
    ink(ctx, shade(main, 0.15), lw);
    scarf(ctx, 0, -s * 0.48, s * 0.3, lw, team);
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.58);
    ctx.quadraticCurveTo(s * 0.3, -s * 0.95, s * 0.05, -s * 0.85);
    ink(ctx, shade(main, -0.1), lw * 0.7);
    eye(ctx, s * 0.08, -s * 0.36, s * 0.07, lw);
    return { x: 0, y: -s * 0.36, r: s * 0.2 };
  },
  truffleHound(ctx, s, lw, main, acc, team) {
    // four-legged hound
    for (const x of [-0.3, -0.18, 0.18, 0.3]) {
      rrect(ctx, s * x - s * 0.05, -s * 0.22, s * 0.1, s * 0.22, s * 0.03);
      ink(ctx, shade(main, -0.35), lw * 0.8);
    }
    ellipse(ctx, 0, -s * 0.34, s * 0.42, s * 0.18);
    ink(ctx, shade(main, -0.1), lw);
    scarf(ctx, s * 0.28, -s * 0.42, s * 0.24, lw, team);
    const hx = s * 0.42;
    const hy = -s * 0.52;
    const r = s * 0.17;
    ellipse(ctx, hx, hy, r, r * 0.9);
    ink(ctx, main, lw);
    ellipse(ctx, hx + r * 0.95, hy + r * 0.25, r * 0.28, r * 0.24);
    ink(ctx, acc, lw * 0.7);
    ellipse(ctx, hx - r * 0.5, hy - r * 0.7, r * 0.3, r * 0.5);
    ink(ctx, shade(main, -0.3), lw * 0.7);
    eye(ctx, hx + r * 0.25, hy - r * 0.2, r * 0.3, lw);
    return { x: hx, y: hy, r };
  },
  canopyWhale(ctx, s, lw, main, acc, team) {
    const y = -s * 0.95;
    ellipse(ctx, 0, y, s * 0.62, s * 0.3);
    ink(ctx, shade(main, -0.05), lw);
    ellipse(ctx, -s * 0.05, y + s * 0.12, s * 0.45, s * 0.13);
    ctx.fillStyle = shade(main, 0.35);
    ctx.fill();
    // tail
    ctx.beginPath();
    ctx.moveTo(-s * 0.55, y);
    ctx.lineTo(-s * 0.85, y - s * 0.2);
    ctx.lineTo(-s * 0.78, y + s * 0.02);
    ctx.lineTo(-s * 0.85, y + s * 0.2);
    ctx.closePath();
    ink(ctx, shade(main, -0.15), lw);
    // canopy garden on its back
    for (const [x, r] of [[-0.25, 0.12], [0, 0.16], [0.25, 0.11]]) {
      ellipse(ctx, s * x, y - s * 0.3, s * r, s * r * 0.8);
      ink(ctx, shade(main, 0.15), lw * 0.7);
    }
    ellipse(ctx, s * 0.05, y - s * 0.42, s * 0.05, s * 0.05);
    ink(ctx, acc, lw * 0.5);
    scarf(ctx, s * 0.2, y + s * 0.02, s * 0.3, lw, team);
    eye(ctx, s * 0.42, y - s * 0.05, s * 0.06, lw);
    return { x: s * 0.4, y: y - s * 0.1, r: s * 0.2 };
  },
  ashmoth(ctx, s, lw, main, acc, team) {
    const y = -s * 1.05;
    for (const k of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(-s * 0.05, y - k * s * 0.18, s * 0.32, s * 0.18, k * 0.5, 0, Math.PI * 2);
      ink(ctx, shade(main, 0.2), lw * 0.8);
    }
    ellipse(ctx, 0, y, s * 0.24, s * 0.14);
    ink(ctx, main, lw);
    scarf(ctx, s * 0.05, y + s * 0.02, s * 0.22, lw, team);
    eye(ctx, s * 0.2, y - s * 0.02, s * 0.06, lw, acc);
    return { x: s * 0.15, y, r: s * 0.15 };
  },
  duskwing(ctx, s, lw, main, acc, team) {
    const y = -s * 1.0;
    ctx.beginPath();
    ctx.moveTo(-s * 0.1, y);
    ctx.quadraticCurveTo(-s * 0.3, y - s * 0.55, -s * 0.65, y - s * 0.35);
    ctx.quadraticCurveTo(-s * 0.4, y - s * 0.1, -s * 0.5, y + s * 0.05);
    ctx.closePath();
    ink(ctx, shade(main, -0.2), lw * 0.8);
    ellipse(ctx, 0, y, s * 0.3, s * 0.17);
    ink(ctx, main, lw);
    ctx.beginPath();
    ctx.moveTo(s * 0.25, y - s * 0.05);
    ctx.lineTo(s * 0.45, y + s * 0.02);
    ctx.lineTo(s * 0.25, y + s * 0.06);
    ctx.closePath();
    ink(ctx, '#ffd27a', lw * 0.6);
    scarf(ctx, -s * 0.02, y + s * 0.05, s * 0.26, lw, team);
    eye(ctx, s * 0.17, y - s * 0.05, s * 0.06, lw, acc);
    return { x: s * 0.12, y, r: s * 0.17 };
  },
  mourningGiant(ctx, s, lw, main, acc, team) {
    const h = gloamBody(ctx, s, lw, shade(main, -0.15), acc, team);
    // huge scythe-like cleaver
    ctx.save();
    ctx.translate(s * 0.3, -s * 0.5);
    ctx.rotate(-0.4);
    rrect(ctx, -s * 0.025, -s * 0.5, s * 0.05, s * 0.6, s * 0.02);
    ink(ctx, '#6a5a7a', lw * 0.7);
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.5);
    ctx.quadraticCurveTo(s * 0.35, -s * 0.5, s * 0.3, -s * 0.25);
    ctx.quadraticCurveTo(s * 0.18, -s * 0.38, 0, -s * 0.36);
    ctx.closePath();
    ink(ctx, '#cfd8ff', lw * 0.7);
    ctx.restore();
    // tear
    ellipse(ctx, h.x + h.r * 0.4, h.y + h.r * 0.5, h.r * 0.08, h.r * 0.14);
    ctx.fillStyle = acc;
    ctx.fill();
    return h;
  },
  sootSapper(ctx, s, lw, main, acc, team) {
    const h = cogBody(ctx, s, lw, shade(main, -0.35), acc, team, { detector: 0 } as unknown as UnitDef);
    // bomb in hand
    ellipse(ctx, s * 0.32, -s * 0.42, s * 0.11, s * 0.11);
    ink(ctx, '#2a2a33', lw * 0.8);
    ctx.beginPath();
    ctx.moveTo(s * 0.36, -s * 0.52);
    ctx.lineTo(s * 0.42, -s * 0.6);
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = lw * 0.6;
    ctx.stroke();
    return h;
  },
  hushblade(ctx, s, lw, main, acc, team) {
    return gloamBody(ctx, s, lw, shade(main, -0.25), acc, team);
  },
  lantern(ctx, s, lw, main, acc, team) {
    return gloamBody(ctx, s, lw, main, acc, team);
  },
};

// ───────────────────────────── scenery ─────────────────────────────

export function skyTexture(): HTMLCanvasElement {
  const [c, ctx] = canvas(4, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#3a8fe0');
  g.addColorStop(0.55, '#8fd0ff');
  g.addColorStop(1, '#d8f1ff');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 512);
  return c;
}

/** Tileable rolling hills, width 1024. */
export function hillsTexture(base: string, top: number, amp: number, seed: number): HTMLCanvasElement {
  const w = 1024;
  const h = 400;
  const [c, ctx] = canvas(w, h);
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 8) {
    const t = (x / w) * Math.PI * 2;
    const y = top + amp * (0.5 * Math.sin(t * 2 + seed) + 0.3 * Math.sin(t * 5 + seed * 2) + 0.2 * Math.sin(t * 9 + seed * 3));
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = base;
  ctx.fill();
  ctx.strokeStyle = shade(base, -0.25);
  ctx.lineWidth = 4;
  ctx.stroke();
  // a few cartoon trees / rocks on the ridge
  for (let i = 0; i < 9; i++) {
    const x = ((i * 113 + seed * 97) % w);
    const t = (x / w) * Math.PI * 2;
    const y = top + amp * (0.5 * Math.sin(t * 2 + seed) + 0.3 * Math.sin(t * 5 + seed * 2) + 0.2 * Math.sin(t * 9 + seed * 3));
    ctx.beginPath();
    ctx.ellipse(x, y - 14, 12, 18, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(base, -0.12);
    ctx.fill();
    ctx.strokeStyle = shade(base, -0.35);
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  return c;
}

export function cloudTexture(): HTMLCanvasElement {
  const [c, ctx] = canvas(220, 100);
  ctx.beginPath();
  for (const [x, y, r] of [[60, 60, 34], [105, 45, 42], [150, 60, 32], [80, 72, 28], [130, 72, 28]]) {
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  return c;
}

/** A chunky fort, drawn facing right (the scene flips side 1). Origin bottom centre. */
export function fortTexture(side: 0 | 1): HTMLCanvasElement {
  const w = 230 * RES;
  const h = 330 * RES;
  const [c, ctx] = canvas(w, h);
  const lw = 5 * RES;
  const stone = '#b9b3c9';
  const team = TEAM[side];
  const s = RES;
  // keep
  rrect(ctx, 40 * s, 120 * s, 150 * s, 205 * s, 10 * s);
  ink(ctx, stone, lw);
  ctx.strokeStyle = shade(stone, -0.25);
  ctx.lineWidth = 3 * s;
  for (let y = 150; y < 320; y += 30) {
    ctx.beginPath();
    ctx.moveTo(44 * s, y * s);
    ctx.lineTo(186 * s, y * s);
    ctx.stroke();
    for (let x = 60 + ((y / 30) % 2) * 25; x < 186; x += 50) {
      ctx.beginPath();
      ctx.moveTo(x * s, y * s);
      ctx.lineTo(x * s, (y - 30) * s);
      ctx.stroke();
    }
  }
  // battlements
  for (let i = 0; i < 5; i++) {
    rrect(ctx, (40 + i * 32) * s, 98 * s, 22 * s, 28 * s, 4 * s);
    ink(ctx, shade(stone, 0.1), lw * 0.8);
  }
  // door
  ctx.beginPath();
  ctx.moveTo(95 * s, 325 * s);
  ctx.lineTo(95 * s, 270 * s);
  ctx.arc(115 * s, 270 * s, 20 * s, Math.PI, 0);
  ctx.lineTo(135 * s, 325 * s);
  ctx.closePath();
  ink(ctx, '#6a4a32', lw * 0.8);
  // team banner on the wall
  ctx.beginPath();
  ctx.moveTo(150 * s, 150 * s);
  ctx.lineTo(178 * s, 150 * s);
  ctx.lineTo(178 * s, 220 * s);
  ctx.lineTo(164 * s, 206 * s);
  ctx.lineTo(150 * s, 220 * s);
  ctx.closePath();
  ink(ctx, team, lw * 0.7);
  // turret cannon on top, pointing forward
  rrect(ctx, 120 * s, 62 * s, 80 * s, 22 * s, 8 * s);
  ink(ctx, '#4a4f63', lw * 0.8);
  ellipse(ctx, 112 * s, 78 * s, 28 * s, 26 * s);
  ink(ctx, '#62687e', lw * 0.8);
  // flag pole
  ctx.beginPath();
  ctx.moveTo(62 * s, 98 * s);
  ctx.lineTo(62 * s, 8 * s);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(64 * s, 10 * s);
  ctx.quadraticCurveTo(95 * s, 0, 120 * s, 22 * s);
  ctx.quadraticCurveTo(95 * s, 30 * s, 64 * s, 42 * s);
  ctx.closePath();
  ink(ctx, team, lw * 0.7);
  return c;
}

export function blobShadow(): HTMLCanvasElement {
  const [c, ctx] = canvas(64, 24);
  ctx.beginPath();
  ctx.ellipse(32, 12, 30, 10, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,20,40,0.35)';
  ctx.fill();
  return c;
}

/** Comic "pow" burst for big hits and deaths. */
export function powTexture(): HTMLCanvasElement {
  const [c, ctx] = canvas(96, 96);
  ctx.translate(48, 48);
  ctx.beginPath();
  for (let i = 0; i < 20; i++) {
    const r = i % 2 ? 22 : 44;
    const a = (i / 20) * Math.PI * 2;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = '#ffe14a';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();
  return c;
}

/** Round cartoon puff (dust, smoke, spores). White, tint it. */
export function puffTexture(): HTMLCanvasElement {
  const [c, ctx] = canvas(64, 64);
  ctx.beginPath();
  ctx.arc(32, 32, 26, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = 'rgba(29,21,48,0.5)';
  ctx.lineWidth = 4;
  ctx.stroke();
  return c;
}

/** Cartoon bullet / orb / shell (white, tinted per damage type). */
export function shotTexture(kind: 'bullet' | 'orb' | 'shell'): HTMLCanvasElement {
  const [c, ctx] = canvas(40, 40);
  ctx.translate(20, 20);
  if (kind === 'bullet') {
    rrect(ctx, -12, -3.5, 24, 7, 3.5);
  } else if (kind === 'shell') {
    ellipse(ctx, 0, 0, 9, 9);
  } else {
    ctx.save();
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 10;
    ellipse(ctx, 0, 0, 8, 8);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.restore();
    return c;
  }
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  return c;
}
