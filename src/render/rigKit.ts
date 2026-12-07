// Shared rig parts: palette, limbs, the chibi soldier, rifles, muzzle flashes.
import { ellipse, INK, ink, rrect, shade } from './sideArt';

export type Ctx = CanvasRenderingContext2D;
export interface Pose {
  /** Walk phase 0..1, or -1 when standing. */
  walk: number;
  /** 0 aim, 1 fire (flash), 2 recoil; -1 when walking. */
  fire: number;
}

export type Painter = (ctx: Ctx, s: number, lw: number, team: string, p: Pose, hero: boolean) => void;

// ───────────────────────────── palette (Iron Division) ─────────────────────────────
export const OLIVE = '#6f7d3c';
export const OLIVE_D = '#4f5a2a';
export const KHAKI = '#a89a62';
export const SKIN = '#f0c49a';
export const BOOT = '#3a3226';
export const GUN = '#3b3f48';
export const STEEL = '#7b8496';

export const TAU = Math.PI * 2;

export function muzzle(ctx: Ctx, x: number, y: number, r: number, col?: string) {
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
  ctx.fillStyle = col ?? '#ffe14a';
  ctx.fill();
  ctx.strokeStyle = col ? shade(col, -0.3) : '#ff8a1a';
  ctx.lineWidth = r * 0.18;
  ctx.stroke();
  ellipse(ctx, r * 0.3, 0, r * 0.4, r * 0.3);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.restore();
}

export function limb(ctx: Ctx, x: number, y: number, ang: number, len: number, wid: number, col: string, lw: number, foot?: string) {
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
export function soldier(ctx: Ctx, s: number, lw: number, team: string, p: Pose, opt: { helmet: string; uniform: string; vest: string; pack?: boolean; head?: 'helmet' | 'boonie' | 'cap' | 'mask'; visor?: string; skin?: string; crouch?: number }) {
  const swing = p.walk >= 0 ? Math.sin(p.walk * TAU) * 0.55 : 0;
  const bob = p.walk >= 0 ? -Math.abs(Math.cos(p.walk * TAU)) * s * 0.03 : 0;
  const crouch = opt.crouch ?? 0;
  const hipY = -s * 0.36 + bob + crouch * s * 0.1;
  const legBend = crouch * 0.5;
  // back leg, then front leg
  limb(ctx, -s * 0.03, hipY, swing + legBend, s * 0.33, s * 0.1, shade(opt.uniform, -0.2), lw, BOOT);
  limb(ctx, s * 0.03, hipY, -swing - legBend * 1.6, s * 0.33, s * 0.1, opt.uniform, lw, BOOT);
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
  rrect(ctx, -s * 0.12, hipY - s * 0.36, s * 0.24, s * 0.4, s * 0.06);
  ink(ctx, opt.uniform, lw);
  rrect(ctx, -s * 0.11, hipY - s * 0.32, s * 0.22, s * 0.24, s * 0.04);
  ink(ctx, opt.vest, lw * 0.7);
  ctx.fillStyle = shade(opt.vest, -0.25);
  for (const x of [-0.07, 0.02]) ctx.fillRect(s * x, hipY - s * 0.22, s * 0.05, s * 0.06);
  // team arm band patch on the shoulder
  rrect(ctx, -s * 0.11, hipY - s * 0.35, s * 0.08, s * 0.05, s * 0.02);
  ink(ctx, team, lw * 0.5);
  // head: face, helmet with team stripe, goggles
  const hx = s * 0.03;
  const hy = hipY - s * 0.48 + (p.fire === 2 ? s * 0.01 : 0);
  const r = s * 0.125;
  // neck
  ctx.fillStyle = opt.skin ?? SKIN;
  ctx.fillRect(hx - s * 0.035, hy + r * 0.6, s * 0.07, s * 0.06);
  const head = opt.head ?? 'helmet';
  const skin = opt.skin ?? SKIN;
  ellipse(ctx, hx, hy, r, r * 0.98);
  ink(ctx, head === 'mask' ? opt.helmet : skin, lw);
  if (head === 'helmet' || head === 'mask') {
    ctx.beginPath();
    ctx.arc(hx, hy - r * 0.05, r * 1.08, Math.PI * 1.02, TAU * 0.995);
    ctx.lineTo(hx + r * 1.12, hy + r * 0.08);
    ctx.lineTo(hx - r * 1.12, hy + r * 0.08);
    ctx.closePath();
    ink(ctx, head === 'mask' ? shade(opt.helmet, 0.12) : opt.helmet, lw);
    ctx.fillStyle = team;
    ctx.fillRect(hx - r * 1.0, hy - r * 0.18, r * 2.0, r * 0.2);
  } else if (head === 'boonie') {
    // wide-brim jungle hat
    ellipse(ctx, hx, hy - r * 0.25, r * 1.45, r * 0.28);
    ink(ctx, shade(opt.helmet, -0.1), lw);
    ctx.beginPath();
    ctx.arc(hx, hy - r * 0.25, r * 0.85, Math.PI, TAU);
    ctx.closePath();
    ink(ctx, opt.helmet, lw);
    ctx.fillStyle = team;
    ctx.fillRect(hx - r * 0.82, hy - r * 0.48, r * 1.64, r * 0.18);
  } else {
    // ball cap with forward peak
    ctx.beginPath();
    ctx.arc(hx, hy - r * 0.1, r * 1.02, Math.PI * 1.05, TAU * 0.99);
    ctx.closePath();
    ink(ctx, opt.helmet, lw);
    rrect(ctx, hx + r * 0.4, hy - r * 0.22, r * 0.95, r * 0.22, r * 0.1);
    ink(ctx, shade(opt.helmet, -0.15), lw * 0.8);
    ctx.fillStyle = team;
    ctx.fillRect(hx - r * 0.6, hy - r * 0.75, r * 0.7, r * 0.22);
  }
  if (head === 'mask') {
    // glowing visor slit
    rrect(ctx, hx + r * 0.05, hy + r * 0.1, r * 0.95, r * 0.26, r * 0.12);
    ink(ctx, '#11151c', lw * 0.6);
    ctx.fillStyle = opt.visor ?? '#35e0ff';
    ctx.fillRect(hx + r * 0.2, hy + r * 0.17, r * 0.7, r * 0.1);
    return { sx: s * 0.02, sy: hipY - s * 0.27, hx, hy, r };
  }
  if (head === 'helmet') {
    rrect(ctx, hx + r * 0.15, hy + r * 0.12, r * 0.8, r * 0.3, r * 0.12);
    ink(ctx, '#20252e', lw * 0.6);
    ellipse(ctx, hx + r * 0.55, hy + r * 0.27, r * 0.12, r * 0.08);
    ctx.fillStyle = '#9fe8ff';
    ctx.fill();
  } else {
    // eye
    ellipse(ctx, hx + r * 0.5, hy + r * 0.15, r * 0.12, r * 0.16);
    ctx.fillStyle = INK;
    ctx.fill();
  }
  // mouth
  ctx.beginPath();
  ctx.moveTo(hx + r * 0.45, hy + r * 0.62);
  ctx.lineTo(hx + r * 0.8, hy + r * 0.58);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.5;
  ctx.stroke();
  return { sx: s * 0.02, sy: hipY - s * 0.27, hx, hy, r };
}

/** Rifle held at the chest, arms included. kick: recoil offset. */
export function rifle(ctx: Ctx, s: number, lw: number, at: { sx: number; sy: number }, p: Pose, len = 0.46, heavy = false, arm = OLIVE, opt: { scope?: boolean; flash?: string; skin?: string } = {}) {
  const kick = p.fire === 2 ? -s * 0.05 : p.fire === 1 ? -s * 0.02 : 0;
  const aimUp = p.fire >= 0 ? 0 : 0.08;
  ctx.save();
  ctx.translate(at.sx + kick, at.sy);
  ctx.rotate(-aimUp);
  // back arm
  limb(ctx, -s * 0.02, -s * 0.02, -1.2, s * 0.16, s * 0.08, shade(arm, -0.25), lw * 0.8);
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
  limb(ctx, s * 0.02, -s * 0.03, -1.75, s * 0.2, s * 0.08, arm, lw * 0.8);
  ellipse(ctx, s * 0.2, -s * 0.02, s * 0.045, s * 0.045);
  ink(ctx, opt.skin ?? SKIN, lw * 0.6);
  if (opt.scope) {
    rrect(ctx, s * 0.02, -s * 0.11, s * 0.16, s * 0.045, s * 0.02);
    ink(ctx, '#20252e', lw * 0.6);
  }
  if (p.fire === 1) muzzle(ctx, s * len + s * 0.02, -s * 0.028, s * (heavy ? 0.14 : 0.1), opt.flash);
  ctx.restore();
}

