import { RADIUS } from '../data/balance';
import { RACES } from '../data/races';
import type { UnitDef } from '../data/types';

/** World pixels per cell. Textures are drawn at TEX_RES x this and scaled down. */
export const PX = 48;
export const TEX_RES = 2;
export const SIDE_COLORS = ['#3fd0ff', '#ff4d6a'] as const;
export const SIDE_HEX = [0x3fd0ff, 0xff4d6a] as const;

type Ctx = CanvasRenderingContext2D;

function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return [c, c.getContext('2d')!];
}

function poly(ctx: Ctx, n: number, r: number, rot = 0, wobble = 0) {
  ctx.beginPath();
  // precomputed unit polygon via rotation-free recurrence would be overkill; rendering may use trig.
  for (let i = 0; i <= n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    const rr = r * (1 + (wobble ? Math.sin(i * 2.7) * wobble : 0));
    const x = Math.cos(a) * rr;
    const y = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

const GLYPH: Record<string, string> = {
  rivetjack: 'hammer', ticker: 'barrel', searchlight: 'eye', sootSapper: 'bomb', gatling: 'triple', anvil: 'anvil',
  mossling: 'dot', thornspitter: 'spike', sapTender: 'plus', sporelobber: 'pod', truffleHound: 'nose', canopyWhale: 'whale',
  lantern: 'flame', ashmoth: 'wings', hushblade: 'blade', duskwing: 'wings2', lampSnuffer: 'snuff', mourningGiant: 'tear',
  sprout: 'dot',
};

function drawGlyph(ctx: Ctx, g: string, s: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, s * 0.12);
  ctx.lineCap = 'round';
  ctx.beginPath();
  switch (g) {
    case 'hammer':
      ctx.fillRect(-s * 0.45, -s * 0.5, s * 0.9, s * 0.3);
      ctx.fillRect(-s * 0.08, -s * 0.25, s * 0.16, s * 0.7);
      break;
    case 'barrel':
      ctx.fillRect(-s * 0.1, -s * 0.75, s * 0.2, s * 0.9);
      ctx.arc(0, s * 0.2, s * 0.25, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'eye':
      ctx.arc(0, 0, s * 0.32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -s * 0.05, s * 0.14, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'bomb':
      ctx.arc(0, s * 0.08, s * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(s * 0.15, -s * 0.2);
      ctx.lineTo(s * 0.35, -s * 0.5);
      ctx.stroke();
      break;
    case 'triple':
      for (const x of [-0.25, 0, 0.25]) ctx.fillRect(x * s - s * 0.06, -s * 0.7, s * 0.12, s * 0.9);
      break;
    case 'anvil':
      ctx.moveTo(-s * 0.6, -s * 0.3);
      ctx.lineTo(s * 0.6, -s * 0.3);
      ctx.lineTo(s * 0.3, 0);
      ctx.lineTo(s * 0.3, s * 0.35);
      ctx.lineTo(-s * 0.3, s * 0.35);
      ctx.lineTo(-s * 0.3, 0);
      ctx.closePath();
      ctx.fill();
      break;
    case 'dot':
      ctx.arc(0, 0, s * 0.18, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'spike':
      ctx.moveTo(0, -s * 0.7);
      ctx.lineTo(s * 0.2, s * 0.1);
      ctx.lineTo(-s * 0.2, s * 0.1);
      ctx.closePath();
      ctx.fill();
      break;
    case 'plus':
      ctx.fillRect(-s * 0.08, -s * 0.35, s * 0.16, s * 0.7);
      ctx.fillRect(-s * 0.35, -s * 0.08, s * 0.7, s * 0.16);
      break;
    case 'pod':
      ctx.arc(0, -s * 0.15, s * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-s * 0.25, s * 0.3, s * 0.12, 0, Math.PI * 2);
      ctx.arc(s * 0.25, s * 0.3, s * 0.12, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'nose':
      ctx.moveTo(0, -s * 0.6);
      ctx.lineTo(s * 0.35, s * 0.2);
      ctx.lineTo(-s * 0.35, s * 0.2);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -s * 0.35, s * 0.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'whale':
      ctx.ellipse(0, 0, s * 0.35, s * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (const x of [-0.15, 0.15]) {
        ctx.beginPath();
        ctx.arc(x * s, -s * 0.2, s * 0.06, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'flame':
      ctx.moveTo(0, -s * 0.55);
      ctx.quadraticCurveTo(s * 0.35, 0, 0, s * 0.3);
      ctx.quadraticCurveTo(-s * 0.35, 0, 0, -s * 0.55);
      ctx.fill();
      break;
    case 'wings':
    case 'wings2':
      ctx.moveTo(0, -s * 0.1);
      ctx.quadraticCurveTo(-s * 0.7, -s * 0.6, -s * 0.55, s * 0.25);
      ctx.lineTo(0, s * 0.05);
      ctx.lineTo(s * 0.55, s * 0.25);
      ctx.quadraticCurveTo(s * 0.7, -s * 0.6, 0, -s * 0.1);
      if (g === 'wings2') ctx.fill();
      else ctx.stroke();
      break;
    case 'blade':
      ctx.moveTo(0, -s * 0.75);
      ctx.lineTo(s * 0.14, s * 0.2);
      ctx.lineTo(-s * 0.14, s * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-s * 0.3, s * 0.2, s * 0.6, s * 0.1);
      break;
    case 'snuff':
      ctx.moveTo(-s * 0.35, s * 0.2);
      ctx.lineTo(0, -s * 0.45);
      ctx.lineTo(s * 0.35, s * 0.2);
      ctx.closePath();
      ctx.stroke();
      ctx.fillRect(-s * 0.05, s * 0.2, s * 0.1, s * 0.3);
      break;
    case 'tear':
      ctx.moveTo(0, -s * 0.55);
      ctx.quadraticCurveTo(s * 0.4, s * 0.1, 0, s * 0.35);
      ctx.quadraticCurveTo(-s * 0.4, s * 0.1, 0, -s * 0.55);
      ctx.stroke();
      break;
  }
  ctx.restore();
}

/** Draws one unit body pointing up (forward for the bottom player). */
export function unitTexture(def: UnitDef, side: 0 | 1, hero: boolean): HTMLCanvasElement {
  const race = RACES[def.race];
  const r = RADIUS[def.tier] * PX * TEX_RES;
  const size = r * 2 + 40 * TEX_RES;
  const [c, ctx] = canvas(size, size);
  ctx.translate(size / 2, size / 2);
  const outline = def.tier === 1 ? 2 : def.tier === 2 ? 3.5 : 5;
  // team base ring
  ctx.save();
  ctx.shadowColor = SIDE_COLORS[side];
  ctx.shadowBlur = 10 * TEX_RES;
  ctx.strokeStyle = SIDE_COLORS[side];
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 2 * TEX_RES;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.08, 0, Math.PI * 2);
  ctx.stroke();
  // facing chevron
  ctx.fillStyle = SIDE_COLORS[side];
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.32);
  ctx.lineTo(r * 0.22, -r * 1.08);
  ctx.lineTo(-r * 0.22, -r * 1.08);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.shadowColor = race.colors.glow;
  ctx.shadowBlur = (8 + def.tier * 4) * TEX_RES;
  const grad = ctx.createRadialGradient(0, -r * 0.3, r * 0.1, 0, 0, r);
  if (def.race === 'cog') {
    grad.addColorStop(0, '#ffe2a0');
    grad.addColorStop(0.5, race.colors.main);
    grad.addColorStop(1, race.colors.accent);
    if (def.tier >= 2) {
      // gear teeth
      ctx.fillStyle = race.colors.accent;
      const teeth = def.tier === 3 ? 12 : 8;
      for (let i = 0; i < teeth; i++) {
        ctx.save();
        ctx.rotate((i / teeth) * Math.PI * 2);
        ctx.fillRect(-r * 0.12, -r * 1.02, r * 0.24, r * 0.25);
        ctx.restore();
      }
    }
    poly(ctx, 6, r * 0.88, Math.PI / 6);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = outline * TEX_RES;
    ctx.strokeStyle = '#ffd890';
    ctx.stroke();
    // rivets
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#5a3412';
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68, r * 0.06 + 1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (def.race === 'bloom') {
    grad.addColorStop(0, '#b6ffb0');
    grad.addColorStop(0.6, race.colors.main);
    grad.addColorStop(1, '#1d6b3c');
    poly(ctx, 18, r * 0.82, 0, 0.06);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = outline * TEX_RES;
    ctx.strokeStyle = race.colors.glow;
    ctx.stroke();
    // magenta cap
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.35, r * 0.62, r * 0.36, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = race.colors.accent;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffd6f4';
    for (const [x, y] of [[-0.3, -0.5], [0.05, -0.6], [0.32, -0.45]]) {
      ctx.beginPath();
      ctx.arc(x * r, y * r, r * 0.07 + 1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    grad.addColorStop(0, '#d8c8ff');
    grad.addColorStop(0.55, race.colors.main);
    grad.addColorStop(1, '#2a1b5e');
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    // crescent cut
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(r * 0.45, -r * 0.45, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth = outline * TEX_RES * 0.8;
    ctx.strokeStyle = race.colors.accent;
    ctx.setLineDash([r * 0.3, r * 0.12]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = race.colors.glow;
    ctx.beginPath();
    ctx.arc(-r * 0.4, r * 0.35, r * 0.1 + 1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  if (def.tier === 3) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2 * TEX_RES;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawGlyph(ctx, GLYPH[def.id] ?? 'dot', r * 0.75, def.race === 'cog' ? '#3a1d08' : def.race === 'bloom' ? '#0b3a1f' : '#f2ecff');
  if (hero) {
    ctx.save();
    ctx.shadowColor = '#ffd24a';
    ctx.shadowBlur = 14 * TEX_RES;
    ctx.strokeStyle = '#ffd24a';
    ctx.lineWidth = 3.5 * TEX_RES;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  return c;
}

export function shadowTexture(): HTMLCanvasElement {
  const s = 64;
  const [c, ctx] = canvas(s, s);
  const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  return c;
}

export function glowDot(color: string, size = 32, core = '#fff'): HTMLCanvasElement {
  const [c, ctx] = canvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, core);
  g.addColorStop(0.25, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

export function streakTexture(color: string): HTMLCanvasElement {
  const [c, ctx] = canvas(8, 40);
  const g = ctx.createLinearGradient(0, 0, 0, 40);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.3, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.shadowColor = color;
  ctx.shadowBlur = 4;
  ctx.fillRect(2, 0, 4, 40);
  return c;
}

export function ringTexture(color: string, size = 128, width = 3): HTMLCanvasElement {
  const [c, ctx] = canvas(size, size);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.shadowColor = color;
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - width - 4, 0, Math.PI * 2);
  ctx.stroke();
  return c;
}

export function sparkTexture(): HTMLCanvasElement {
  const s = 24;
  const [c, ctx] = canvas(s, s);
  ctx.translate(s / 2, s / 2);
  ctx.strokeStyle = '#e8f0ff';
  ctx.shadowColor = '#9fb8d8';
  ctx.shadowBlur = 4;
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(8, 0);
    ctx.stroke();
  }
  return c;
}

export function bastionTexture(side: 0 | 1): HTMLCanvasElement {
  const w = 8 * PX;
  const h = 2 * PX;
  const [c, ctx] = canvas(w, h + 20);
  const col = SIDE_COLORS[side];
  ctx.shadowColor = col;
  ctx.shadowBlur = 16;
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  ctx.fillStyle = side === 0 ? 'rgba(20,60,90,0.9)' : 'rgba(90,20,40,0.9)';
  // crenellated wall
  ctx.beginPath();
  const y0 = side === 0 ? 10 : h + 10;
  const y1 = side === 0 ? h + 10 : 10;
  ctx.moveTo(4, y0);
  const teeth = 8;
  for (let i = 0; i < teeth; i++) {
    const x = 4 + (i * (w - 8)) / teeth;
    const x2 = 4 + ((i + 0.5) * (w - 8)) / teeth;
    const x3 = 4 + ((i + 1) * (w - 8)) / teeth;
    const yt = side === 0 ? 10 : h + 10;
    const yb = side === 0 ? 22 : h - 2;
    ctx.lineTo(x, yt);
    ctx.lineTo(x2, yt);
    ctx.lineTo(x2, yb);
    ctx.lineTo(x3, yb);
  }
  ctx.lineTo(w - 4, y1);
  ctx.lineTo(4, y1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2 + 10, 14, 0, Math.PI * 2);
  ctx.fill();
  return c;
}
