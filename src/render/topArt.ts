// Units drawn for the tilted overhead camera. Your side marches up the screen, so it is seen from behind;
// the enemy marches down, so it is seen from the front. Shapes are chunky and bright, with big team-colour
// parts, and each unit fits its tile. Same frame names as the side-view rigs (w0..w5 walk, a0 aim, a1 fire,
// a2 recoil), so the scene animates both the same way.
import type { UnitDef } from '../data/types';
import { canvas, ellipse, ink, RES, rrect, shade, TEAM } from './sideArt';
import { FRAMES, type Sheet } from './rigs';
import { muzzle, TAU, type Ctx, type Pose } from './rigKit';

/** front = seen from the front (enemy, facing down the screen); otherwise seen from behind (yours, facing up). */
type TopPainter = (ctx: Ctx, s: number, lw: number, team: string, p: Pose, front: boolean) => void;

// brighter, chunkier Iron Division palette for this camera
const OL = '#8a9c45';
const OL_D = '#647230';
const OL_L = '#b4c46a';
const KH = '#c9b57a';
const SKIN = '#f4c9a0';
const BOOT = '#40372a';
const GUN = '#2f333b';
const METAL = '#9aa3b2';

/** Muzzle flash pointing up (back view) or down (front view). */
function flashV(ctx: Ctx, x: number, y: number, r: number, down: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(down ? Math.PI / 2 : -Math.PI / 2);
  muzzle(ctx, 0, 0, r);
  ctx.restore();
}

function trooper(ctx: Ctx, s: number, lw: number, team: string, p: Pose, front: boolean) {
  const step = p.walk >= 0 ? Math.sin(p.walk * TAU) : 0;
  const bob = p.walk >= 0 ? -Math.abs(Math.cos(p.walk * TAU)) * s * 0.025 : 0;
  const kick = p.fire === 2 ? s * 0.04 : p.fire === 1 ? s * 0.015 : 0;
  // boots, stepping
  for (const k of [-1, 1]) {
    ellipse(ctx, k * s * 0.1, -s * 0.05 - k * step * s * 0.05, s * 0.075, s * 0.055);
    ink(ctx, BOOT, lw * 0.8);
  }
  ctx.save();
  ctx.translate(0, bob);
  // legs
  for (const k of [-1, 1]) {
    rrect(ctx, k * s * 0.1 - s * 0.06, -s * 0.24 - k * step * s * 0.04, s * 0.12, s * 0.18, s * 0.05);
    ink(ctx, OL_D, lw * 0.8);
  }
  if (!front) {
    // seen from behind: rifle out in front (above on screen), barrel showing past the right shoulder
    rrect(ctx, s * 0.1, -s * 0.86 + kick, s * 0.07, s * 0.42, s * 0.03);
    ink(ctx, GUN, lw * 0.8);
    if (p.fire === 1) flashV(ctx, s * 0.135, -s * 0.86 + kick, s * 0.13, false);
    // arms reaching forward
    for (const k of [-1, 1]) {
      rrect(ctx, k * s * 0.2 - s * 0.055, -s * 0.6 + kick * 0.5, s * 0.11, s * 0.2, s * 0.05);
      ink(ctx, OL, lw * 0.8);
    }
    // torso and vest
    rrect(ctx, -s * 0.21, -s * 0.5, s * 0.42, s * 0.3, s * 0.09);
    ink(ctx, KH, lw);
    // backpack with a team patch
    rrect(ctx, -s * 0.13, -s * 0.47, s * 0.26, s * 0.22, s * 0.05);
    ink(ctx, shade(KH, -0.2), lw * 0.8);
    rrect(ctx, -s * 0.08, -s * 0.42, s * 0.16, s * 0.07, s * 0.03);
    ink(ctx, team, lw * 0.6);
    // helmet from behind with a team band
    ellipse(ctx, 0, -s * 0.6, s * 0.17, s * 0.15);
    ink(ctx, OL, lw);
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.6, s * 0.17, s * 0.15, 0, Math.PI * 0.08, Math.PI * 0.92);
    ctx.strokeStyle = team;
    ctx.lineWidth = s * 0.05;
    ctx.stroke();
    ellipse(ctx, -s * 0.05, -s * 0.66, s * 0.05, s * 0.03);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fill();
  } else {
    // seen from the front: torso, then rifle held across and pointing down at us
    rrect(ctx, -s * 0.21, -s * 0.5, s * 0.42, s * 0.3, s * 0.09);
    ink(ctx, KH, lw);
    rrect(ctx, -s * 0.16, -s * 0.46, s * 0.32, s * 0.08, s * 0.03);
    ink(ctx, team, lw * 0.6);
    rrect(ctx, s * 0.05, -s * 0.44 - kick, s * 0.08, s * 0.34, s * 0.03);
    ink(ctx, GUN, lw * 0.8);
    if (p.fire === 1) flashV(ctx, s * 0.09, -s * 0.1 - kick, s * 0.13, true);
    for (const k of [-1, 1]) {
      rrect(ctx, k * s * 0.17 - s * 0.055 + (k < 0 ? s * 0.08 : 0), -s * 0.46 - kick * 0.5, s * 0.11, s * 0.2, s * 0.05);
      ink(ctx, OL, lw * 0.8);
    }
    // head: face under the helmet brim
    ellipse(ctx, 0, -s * 0.6, s * 0.15, s * 0.14);
    ink(ctx, SKIN, lw);
    for (const k of [-1, 1]) {
      ellipse(ctx, k * s * 0.05, -s * 0.585, s * 0.022, s * 0.028);
      ctx.fillStyle = '#1d1530';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.64, s * 0.18, s * 0.13, 0, Math.PI, TAU);
    ctx.closePath();
    ink(ctx, OL, lw);
    ctx.fillStyle = team;
    ctx.fillRect(-s * 0.16, -s * 0.67, s * 0.32, s * 0.035);
  }
  ctx.restore();
}

/** Main battle tank: tracks, hull, turret; the barrel points up the screen (yours) or down (enemy). */
function tank(ctx: Ctx, s: number, lw: number, team: string, p: Pose, front: boolean) {
  const roll = p.walk >= 0 ? p.walk : 0;
  const kick = p.fire === 2 ? s * 0.06 : p.fire === 1 ? s * 0.03 : 0;
  const top = -s * 0.78;
  const bot = -s * 0.12;
  // tracks with moving treads
  for (const k of [-1, 1]) {
    const x0 = k < 0 ? -s * 0.58 : s * 0.4;
    rrect(ctx, x0, top, s * 0.18, bot - top + s * 0.06, s * 0.06);
    ink(ctx, '#3a3d42', lw);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, top, s * 0.18, bot - top + s * 0.06);
    ctx.clip();
    ctx.fillStyle = '#25272b';
    const pitch = s * 0.07;
    const off = ((front ? roll : -roll) * pitch * 2) % pitch;
    for (let y = top - pitch + off; y < bot + s * 0.06; y += pitch) ctx.fillRect(x0 + s * 0.02, y, s * 0.14, s * 0.025);
    ctx.restore();
  }
  // hull: top deck, plus the face toward the camera (rear plate for yours, glacis for the enemy)
  rrect(ctx, -s * 0.42, top + s * 0.02, s * 0.84, bot - top - s * 0.06, s * 0.06);
  ink(ctx, OL, lw);
  rrect(ctx, -s * 0.42, bot - s * 0.1, s * 0.84, s * 0.13, s * 0.04);
  ink(ctx, front ? OL_L : OL_D, lw * 0.9);
  if (!front) {
    for (const k of [-1, 1]) {
      rrect(ctx, k * s * 0.22 - s * 0.05, bot - s * 0.07, s * 0.1, s * 0.06, s * 0.02);
      ink(ctx, '#2a2a2a', lw * 0.6);
    }
  } else {
    for (const k of [-1, 1]) {
      ellipse(ctx, k * s * 0.3, bot - s * 0.035, s * 0.045, s * 0.03);
      ink(ctx, '#fff3b0', lw * 0.5);
    }
  }
  // team stripes on the deck
  ctx.fillStyle = team;
  ctx.fillRect(-s * 0.4, top + s * 0.08, s * 0.8, s * 0.05);
  // turret and barrel
  const ty = -s * 0.46 + (front ? -kick * 0.4 : kick * 0.4);
  if (!front) {
    rrect(ctx, -s * 0.04, -s * 1.12 + kick, s * 0.08, s * 0.62, s * 0.03);
    ink(ctx, OL_D, lw * 0.8);
    rrect(ctx, -s * 0.06, -s * 1.14 + kick, s * 0.12, s * 0.08, s * 0.02);
    ink(ctx, GUN, lw * 0.7);
    if (p.fire === 1) flashV(ctx, 0, -s * 1.15 + kick, s * 0.22, false);
  }
  rrect(ctx, -s * 0.26, ty - s * 0.17, s * 0.52, s * 0.34, s * 0.12);
  ink(ctx, OL_L, lw);
  ellipse(ctx, -s * 0.1, ty - s * 0.03, s * 0.08, s * 0.065);
  ink(ctx, OL_D, lw * 0.7);
  ctx.fillStyle = team;
  ctx.fillRect(s * 0.04, ty - s * 0.1, s * 0.16, s * 0.06);
  if (front) {
    rrect(ctx, -s * 0.045, ty + s * 0.1 - kick, s * 0.09, s * 0.42, s * 0.03);
    ink(ctx, OL_D, lw * 0.8);
    rrect(ctx, -s * 0.065, ty + s * 0.48 - kick, s * 0.13, s * 0.08, s * 0.02);
    ink(ctx, GUN, lw * 0.7);
    if (p.fire === 1) flashV(ctx, 0, ty + s * 0.57 - kick, s * 0.22, true);
  }
}

/** Recon quadcopter, hovering: four spinning rotors, a body with a team light, a camera/gun pod. */
function quad(ctx: Ctx, s: number, lw: number, team: string, p: Pose, front: boolean) {
  const t = p.walk >= 0 ? p.walk : (p.fire + 1) / 3;
  const y = -s * 0.62;
  for (const [ax, ay] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(ax * s * 0.3, y + ay * s * 0.2);
    ctx.strokeStyle = '#1d1530';
    ctx.lineWidth = s * 0.08;
    ctx.stroke();
    ctx.strokeStyle = METAL;
    ctx.lineWidth = s * 0.045;
    ctx.stroke();
  }
  rrect(ctx, -s * 0.16, y - s * 0.12, s * 0.32, s * 0.24, s * 0.08);
  ink(ctx, OL, lw);
  ellipse(ctx, 0, y - s * 0.02, s * 0.07, s * 0.06);
  ink(ctx, team, lw * 0.6);
  // camera / gun pod on the facing side
  const py = front ? y + s * 0.15 : y - s * 0.15;
  ellipse(ctx, 0, py, s * 0.07, s * 0.055);
  ink(ctx, GUN, lw * 0.7);
  if (front) {
    ellipse(ctx, 0, py + s * 0.01, s * 0.03, s * 0.03);
    ctx.fillStyle = p.fire === 1 ? '#ff4040' : '#ff9a9a';
    ctx.fill();
  }
  if (p.fire === 1) flashV(ctx, 0, front ? py + s * 0.06 : py - s * 0.06, s * 0.12, front);
  for (const [ax, ay] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const rx = ax * s * 0.3;
    const ry = y + ay * s * 0.2;
    ellipse(ctx, rx, ry, s * 0.15, s * 0.1);
    ctx.fillStyle = 'rgba(220,230,240,0.35)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(29,21,48,0.6)';
    ctx.lineWidth = lw * 0.5;
    ctx.stroke();
    const a = t * TAU * 3 + ax + ay * 2;
    ctx.beginPath();
    ctx.moveTo(rx - Math.cos(a) * s * 0.14, ry - Math.sin(a) * s * 0.09);
    ctx.lineTo(rx + Math.cos(a) * s * 0.14, ry + Math.sin(a) * s * 0.09);
    ctx.strokeStyle = 'rgba(40,45,55,0.8)';
    ctx.lineWidth = s * 0.03;
    ctx.stroke();
    ellipse(ctx, rx, ry, s * 0.03, s * 0.025);
    ink(ctx, GUN, lw * 0.4);
  }
}

const TOP: Record<string, { paint: TopPainter; size: number; top: number }> = {
  ticker: { paint: trooper, size: 50, top: 0.76 },
  searchlight: { paint: quad, size: 50, top: 0.9 },
  anvil: { paint: tank, size: 90, top: 0.8 },
};

/** Set to false to fall back to the side-view rigs everywhere. */
export const TOP_VIEW = true;

export function hasTop(id: string): boolean {
  return TOP_VIEW && id in TOP;
}

export function buildTopSheet(def: UnitDef, side: 0 | 1, hero: boolean): Sheet {
  const t = TOP[def.id];
  const s = t.size * RES;
  const cw = Math.ceil(s * 1.4);
  const ch = Math.ceil(s * 1.55);
  const fx = cw / 2;
  const fy = ch - s * 0.3;
  const [c, ctx] = canvas(cw * FRAMES.length, ch);
  const lw = Math.max(3, s * 0.05);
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
