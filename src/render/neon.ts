// Cyberpunk / synthwave art for the overhead camera: dark gunmetal shapes with gradients, panel lines and
// highlights, lit by glowing team-colour lights (cyan = you, hot pink = enemy). Drawn on canvas at 3x so it
// stays sharp on a phone's high-density screen, then baked into frame strips like the other rigs.
import { TAU, type Ctx, type Pose } from './rigKit';
import { shade } from './sideArt';

/** Canvas pixels per world pixel for neon art. */
export const NRES = 3;

export const NEON = {
  bg: '#0a0716',
  you: '#27eeff',
  foe: '#ff2f7a',
  dark: '#07060f',
  armour: '#3b4569',
  armourL: '#6a7aab',
  armourD: '#222842',
  carbon: '#1a1c28',
  chrome: '#aab8d8',
  amber: '#ffb238',
  violet: '#a24bff',
};

// ───────────────────────────── drawing helpers ─────────────────────────────

/** Rounded plate with top-lit gradient, crisp dark outline and a highlight along its top edge. */
export function plate(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, base: string, lw: number) {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, shade(base, 0.28));
  g.addColorStop(0.45, base);
  g.addColorStop(1, shade(base, -0.4));
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = NEON.dark;
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + r, y + lw * 0.9);
  ctx.lineTo(x + w - r, y + lw * 0.9);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = lw * 0.6;
  ctx.stroke();
}

/** Polygon plate (points in pairs) with a gradient along y. */
export function poly(ctx: Ctx, pts: number[], base: string, lw: number, light = 0.28) {
  let y0 = Infinity;
  let y1 = -Infinity;
  for (let i = 1; i < pts.length; i += 2) {
    y0 = Math.min(y0, pts[i]);
    y1 = Math.max(y1, pts[i]);
  }
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, shade(base, light));
  g.addColorStop(1, shade(base, -0.38));
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = NEON.dark;
  ctx.lineWidth = lw;
  ctx.stroke();
}

/** Thin dark panel seam. */
export function seam(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, lw: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = 'rgba(5,4,12,0.75)';
  ctx.lineWidth = lw * 0.45;
  ctx.stroke();
}

/** Glowing light shape: a coloured core with bloom around it and a white-hot centre line. */
export function glowRect(ctx: Ctx, x: number, y: number, w: number, h: number, col: string, blur: number) {
  ctx.save();
  ctx.shadowColor = col;
  ctx.shadowBlur = blur;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(w, h) / 2);
  ctx.fill();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  const k = 0.32;
  ctx.beginPath();
  if (w >= h) ctx.roundRect(x + h * 0.3, y + h * (0.5 - k / 2), w - h * 0.6, h * k, h * k / 2);
  else ctx.roundRect(x + w * (0.5 - k / 2), y + w * 0.3, w * k, h - w * 0.6, w * k / 2);
  ctx.fill();
  ctx.restore();
}

export function glowDot(ctx: Ctx, x: number, y: number, r: number, col: string, blur: number) {
  ctx.save();
  ctx.shadowColor = col;
  ctx.shadowBlur = blur;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.45, 0, TAU);
  ctx.fill();
  ctx.restore();
}

export function glowLine(ctx: Ctx, pts: number[], col: string, w: number, blur: number, close = false) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  if (close) ctx.closePath();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = col;
  ctx.shadowBlur = blur;
  ctx.strokeStyle = col;
  ctx.lineWidth = w;
  ctx.stroke();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = w * 0.35;
  ctx.stroke();
  ctx.restore();
}

/** Plasma muzzle flash in the team colour, pointing up (dir -1) or down (dir 1). */
export function plasmaFlash(ctx: Ctx, x: number, y: number, r: number, col: string, dir: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = col;
  ctx.shadowBlur = r * 1.2;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(-r * 0.5, 0);
  ctx.quadraticCurveTo(-r * 0.35, dir * r * 0.9, 0, dir * r * 1.7);
  ctx.quadraticCurveTo(r * 0.35, dir * r * 0.9, r * 0.5, 0);
  ctx.closePath();
  ctx.fill();
  for (const k of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, dir * r * 0.2);
    ctx.lineTo(k * r * 0.95, dir * r * 0.55);
    ctx.lineTo(k * r * 0.2, dir * r * 0.5);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.ellipse(0, dir * r * 0.55, r * 0.22, r * 0.5, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// ───────────────────────────── units ─────────────────────────────

/** front = seen from the front (enemy, marching down the screen); otherwise from behind (yours, marching up). */
export type NeonPainter = (ctx: Ctx, s: number, lw: number, team: string, p: Pose, front: boolean) => void;

/** Cyber rifleman: armoured trooper with a smart rifle, glowing visor and power pack. */
export const trooper: NeonPainter = (ctx, s, lw, team, p, front) => {
  const A = NEON.armour;
  const step = p.walk >= 0 ? Math.sin(p.walk * TAU) : 0;
  const bob = p.walk >= 0 ? -Math.abs(Math.cos(p.walk * TAU)) * s * 0.02 : 0;
  const kick = p.fire === 2 ? s * 0.035 : p.fire === 1 ? s * 0.015 : 0;
  const dir = front ? 1 : -1;
  // boots and legs
  for (const k of [-1, 1]) {
    const dy = -k * step * s * 0.045;
    plate(ctx, k * s * 0.1 - s * 0.065, -s * 0.11 + dy, s * 0.13, s * 0.11, s * 0.03, NEON.armourD, lw);
    plate(ctx, k * s * 0.1 - s * 0.055, -s * 0.27 + dy * 0.8, s * 0.11, s * 0.18, s * 0.035, A, lw);
    plate(ctx, k * s * 0.1 - s * 0.045, -s * 0.22 + dy * 0.8, s * 0.09, s * 0.05, s * 0.02, NEON.armourL, lw * 0.7);
    if (!front) glowDot(ctx, k * s * 0.1, -s * 0.05 + dy, s * 0.016, team, s * 0.04);
  }
  ctx.save();
  ctx.translate(0, bob);
  const rifle = () => {
    // smart rifle: stock, body with rail, long barrel, glowing scope line
    const x = s * 0.085;
    const yB = front ? -s * 0.44 - kick : -s * 0.46 + kick;
    const len = s * 0.4;
    const yT = yB + dir * len;
    const y0 = Math.min(yB, yT);
    plate(ctx, x - s * 0.045, y0 + (front ? 0 : s * 0.1), s * 0.09, len - s * 0.1, s * 0.02, NEON.carbon, lw * 0.8);
    plate(ctx, x - s * 0.022, front ? yT - s * 0.12 : yT, s * 0.044, s * 0.12, s * 0.01, '#3a3f52', lw * 0.6);
    glowLine(ctx, [x - s * 0.03, yB + dir * s * 0.06, x - s * 0.03, yB + dir * s * 0.24], team, s * 0.018, s * 0.05);
    if (p.fire === 1) plasmaFlash(ctx, x, yT, s * 0.11, team, dir);
  };
  const arms = () => {
    for (const k of [-1, 1]) {
      const ax = k * s * 0.19 + (front && k < 0 ? s * 0.08 : 0);
      plate(ctx, ax - s * 0.05, front ? -s * 0.45 - kick * 0.5 : -s * 0.58 + kick * 0.5, s * 0.1, s * 0.2, s * 0.045, A, lw * 0.9);
      plate(ctx, ax - s * 0.045, front ? -s * 0.3 - kick * 0.5 : -s * 0.6 + kick * 0.5, s * 0.09, s * 0.06, s * 0.025, NEON.armourD, lw * 0.7);
    }
  };
  if (!front) {
    rifle();
    arms();
  }
  // torso armour
  plate(ctx, -s * 0.2, -s * 0.5, s * 0.4, s * 0.3, s * 0.08, A, lw);
  seam(ctx, 0, -s * 0.48, 0, -s * 0.22, lw);
  seam(ctx, -s * 0.18, -s * 0.33, s * 0.18, -s * 0.33, lw);
  if (!front) {
    // power pack with glowing vents
    plate(ctx, -s * 0.12, -s * 0.47, s * 0.24, s * 0.2, s * 0.04, NEON.armourD, lw * 0.9);
    glowRect(ctx, -s * 0.085, -s * 0.42, s * 0.17, s * 0.025, team, s * 0.06);
    glowRect(ctx, -s * 0.085, -s * 0.37, s * 0.17, s * 0.025, team, s * 0.06);
    seam(ctx, -s * 0.12, -s * 0.32, s * 0.12, -s * 0.32, lw);
  } else {
    // chest plate with a light bar
    plate(ctx, -s * 0.14, -s * 0.47, s * 0.28, s * 0.13, s * 0.04, NEON.armourL, lw * 0.8);
    glowRect(ctx, -s * 0.09, -s * 0.42, s * 0.18, s * 0.025, team, s * 0.06);
    arms();
    rifle();
  }
  // shoulder pads with neon edges
  for (const k of [-1, 1]) {
    plate(ctx, k * s * 0.2 - s * 0.08, -s * 0.53, s * 0.16, s * 0.1, s * 0.045, NEON.armourL, lw * 0.9);
    glowRect(ctx, k * s * 0.2 - s * 0.06, -s * 0.455, s * 0.12, s * 0.018, team, s * 0.04);
  }
  // helmet
  const hy = -s * 0.6;
  ctx.beginPath();
  ctx.ellipse(0, hy, s * 0.155, s * 0.145, 0, 0, TAU);
  const hg = ctx.createRadialGradient(-s * 0.05, hy - s * 0.06, s * 0.02, 0, hy, s * 0.17);
  hg.addColorStop(0, NEON.armourL);
  hg.addColorStop(1, NEON.armourD);
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.strokeStyle = NEON.dark;
  ctx.lineWidth = lw;
  ctx.stroke();
  if (front) {
    // wide visor
    ctx.save();
    ctx.shadowColor = team;
    ctx.shadowBlur = s * 0.08;
    ctx.beginPath();
    ctx.roundRect(-s * 0.12, hy - s * 0.02, s * 0.24, s * 0.06, s * 0.03);
    ctx.fillStyle = team;
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(-s * 0.09, hy - s * 0.005, s * 0.18, s * 0.012);
    plate(ctx, -s * 0.06, hy + s * 0.055, s * 0.12, s * 0.06, s * 0.02, NEON.armourD, lw * 0.6);
  } else {
    glowLine(ctx, [-s * 0.11, hy + s * 0.06, 0, hy + s * 0.1, s * 0.11, hy + s * 0.06], team, s * 0.022, s * 0.05);
    seam(ctx, 0, hy - s * 0.14, 0, hy + s * 0.04, lw);
  }
  // antenna
  ctx.beginPath();
  ctx.moveTo(s * 0.1, hy - s * 0.06);
  ctx.lineTo(s * 0.15, hy - s * 0.2);
  ctx.strokeStyle = NEON.dark;
  ctx.lineWidth = lw * 0.6;
  ctx.stroke();
  glowDot(ctx, s * 0.15, hy - s * 0.2, s * 0.014, team, s * 0.04);
  ctx.restore();
};

/** Battle tank: detailed tracks, angular hull with vents and neon trim, sensor turret, long rail gun. */
export const tank: NeonPainter = (ctx, s, lw, team, p, front) => {
  const roll = p.walk >= 0 ? p.walk : 0;
  const kick = p.fire === 2 ? s * 0.05 : p.fire === 1 ? s * 0.025 : 0;
  const dir = front ? 1 : -1;
  const top = -s * 0.8;
  const bot = -s * 0.1;
  // tracks
  for (const k of [-1, 1]) {
    const x0 = k < 0 ? -s * 0.6 : s * 0.42;
    const w = s * 0.18;
    plate(ctx, x0, top, w, bot - top, s * 0.05, '#22252f', lw);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x0 + lw * 0.5, top + lw * 0.5, w - lw, bot - top - lw, s * 0.04);
    ctx.clip();
    const pitch = s * 0.06;
    const off = ((front ? roll : 1 - roll) * pitch * 2) % pitch;
    for (let y = top - pitch + off; y < bot; y += pitch) {
      ctx.fillStyle = '#3c404d';
      ctx.fillRect(x0 + s * 0.015, y, w - s * 0.03, pitch * 0.55);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x0 + s * 0.015, y, w - s * 0.03, pitch * 0.12);
    }
    ctx.restore();
    // fender with a light strip
    plate(ctx, x0 - s * 0.01, top + s * 0.04, w + s * 0.02, s * 0.08, s * 0.02, NEON.armour, lw * 0.7);
    glowRect(ctx, x0 + s * 0.03, top + s * 0.07, w - s * 0.06, s * 0.02, team, s * 0.05);
  }
  // hull deck (angled nose toward the facing side)
  const n = s * 0.1;
  const hx = s * 0.43;
  const yF = front ? bot : top + s * 0.02; // nose end
  const yR = front ? top + s * 0.02 : bot;
  poly(ctx, [-hx, yR, hx, yR, hx, yF - dir * n, hx - n, yF, -hx + n, yF, -hx, yF - dir * n], NEON.armour, lw);
  // panel lines and vents
  seam(ctx, -hx + s * 0.05, top + s * 0.2, hx - s * 0.05, top + s * 0.2, lw);
  seam(ctx, -hx + s * 0.05, bot - s * 0.18, hx - s * 0.05, bot - s * 0.18, lw);
  const ventY = front ? top + s * 0.06 : bot - s * 0.15;
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = NEON.dark;
    ctx.fillRect(-s * 0.3 + i * s * 0.1, ventY, s * 0.06, s * 0.08);
  }
  // face toward the camera: rear engines (yours) or glacis with lamps (enemy)
  if (!front) {
    plate(ctx, -hx, bot - s * 0.05, hx * 2, s * 0.08, s * 0.02, NEON.armourD, lw * 0.8);
    for (const k of [-1, 1]) glowRect(ctx, k * s * 0.22 - s * 0.07, bot - s * 0.03, s * 0.14, s * 0.035, team, s * 0.09);
  } else {
    plate(ctx, -hx + n, bot - s * 0.07, (hx - n) * 2, s * 0.1, s * 0.02, NEON.armourL, lw * 0.8);
    for (const k of [-1, 1]) glowDot(ctx, k * s * 0.24, bot - s * 0.02, s * 0.03, '#fff6d8', s * 0.08);
    glowRect(ctx, -s * 0.12, bot - s * 0.035, s * 0.24, s * 0.025, team, s * 0.07);
  }
  // neon trim along the hull sides
  glowLine(ctx, [-hx + s * 0.03, top + s * 0.1, -hx + s * 0.03, bot - s * 0.1], team, s * 0.016, s * 0.05);
  glowLine(ctx, [hx - s * 0.03, top + s * 0.1, hx - s * 0.03, bot - s * 0.1], team, s * 0.016, s * 0.05);
  // gun barrel (drawn under the turret when it points away, over it when it points at us)
  const ty = -s * 0.45 - dir * kick * 0.3;
  const barrel = () => {
    const yb = ty + dir * s * 0.12;
    const len = s * 0.55 - kick;
    const y0 = front ? yb : yb - len;
    plate(ctx, -s * 0.045, y0, s * 0.09, len, s * 0.025, '#3a4058', lw * 0.8);
    for (let i = 1; i < 4; i++) {
      ctx.fillStyle = NEON.dark;
      ctx.fillRect(-s * 0.05, yb + dir * len * (i / 4.2), s * 0.1, s * 0.012);
    }
    glowLine(ctx, [0, yb + dir * s * 0.04, 0, yb + dir * (len - s * 0.06)], team, s * 0.014, s * 0.04);
    const tipY = yb + dir * len;
    plate(ctx, -s * 0.07, front ? tipY - s * 0.02 : tipY - s * 0.07, s * 0.14, s * 0.09, s * 0.02, NEON.carbon, lw * 0.7);
    if (p.fire === 1) plasmaFlash(ctx, 0, tipY + dir * s * 0.07, s * 0.2, team, dir);
  };
  if (!front) barrel();
  // turret: faceted, with sensor dome and hatch
  poly(ctx, [-s * 0.2, ty - s * 0.2, s * 0.2, ty - s * 0.2, s * 0.28, ty - s * 0.05, s * 0.24, ty + s * 0.17, -s * 0.24, ty + s * 0.17, -s * 0.28, ty - s * 0.05], NEON.armourL, lw, 0.32);
  seam(ctx, -s * 0.22, ty + s * 0.05, s * 0.22, ty + s * 0.05, lw);
  plate(ctx, -s * 0.15, ty - s * 0.12, s * 0.12, s * 0.12, s * 0.06, NEON.armourD, lw * 0.7);
  glowDot(ctx, s * 0.12, ty - s * 0.06, s * 0.035, team, s * 0.08);
  glowRect(ctx, -s * 0.2, ty + s * 0.1, s * 0.4, s * 0.022, team, s * 0.05);
  if (front) barrel();
};

/** Recon quadcopter: carbon X frame, glowing rotor rings, sensor eye. Hovers. */
export const quad: NeonPainter = (ctx, s, lw, team, p, front) => {
  const t = p.walk >= 0 ? p.walk : (p.fire + 1) / 3;
  const y = -s * 0.62;
  const dir = front ? 1 : -1;
  const arms: [number, number][] = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  for (const [ax, ay] of arms) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(ax * s * 0.3, y + ay * s * 0.2);
    ctx.strokeStyle = NEON.dark;
    ctx.lineWidth = s * 0.075;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#3a4058';
    ctx.lineWidth = s * 0.045;
    ctx.stroke();
  }
  // body: hex shell with panel seams and a glowing core
  poly(ctx, [-s * 0.1, y - s * 0.13, s * 0.1, y - s * 0.13, s * 0.17, y, s * 0.1, y + s * 0.13, -s * 0.1, y + s * 0.13, -s * 0.17, y], NEON.armour, lw);
  seam(ctx, -s * 0.15, y, s * 0.15, y, lw);
  glowDot(ctx, 0, y, s * 0.04, team, s * 0.1);
  // sensor eye on the facing side
  const ey = y + dir * s * 0.13;
  plate(ctx, -s * 0.05, ey - s * 0.035, s * 0.1, s * 0.07, s * 0.03, NEON.carbon, lw * 0.6);
  if (front) glowDot(ctx, 0, ey + s * 0.005, s * 0.022, p.fire === 1 ? '#ffffff' : team, s * 0.06);
  if (p.fire === 1) plasmaFlash(ctx, 0, ey + dir * s * 0.04, s * 0.1, team, dir);
  // rotors: neon rings with blurred blades
  for (const [ax, ay] of arms) {
    const rx = ax * s * 0.3;
    const ry = y + ay * s * 0.2;
    ctx.beginPath();
    ctx.ellipse(rx, ry, s * 0.14, s * 0.1, 0, 0, TAU);
    ctx.fillStyle = 'rgba(160,200,255,0.12)';
    ctx.fill();
    const a = t * TAU * 3 + ax + ay * 2;
    for (const off of [0, Math.PI / 2]) {
      ctx.beginPath();
      ctx.moveTo(rx - Math.cos(a + off) * s * 0.13, ry - Math.sin(a + off) * s * 0.09);
      ctx.lineTo(rx + Math.cos(a + off) * s * 0.13, ry + Math.sin(a + off) * s * 0.09);
      ctx.strokeStyle = 'rgba(200,220,255,0.35)';
      ctx.lineWidth = s * 0.025;
      ctx.stroke();
    }
    ctx.save();
    ctx.shadowColor = team;
    ctx.shadowBlur = s * 0.05;
    ctx.beginPath();
    ctx.ellipse(rx, ry, s * 0.14, s * 0.1, 0, 0, TAU);
    ctx.strokeStyle = team;
    ctx.lineWidth = s * 0.016;
    ctx.stroke();
    ctx.restore();
    plate(ctx, rx - s * 0.025, ry - s * 0.025, s * 0.05, s * 0.05, s * 0.025, NEON.chrome, lw * 0.5);
  }
};

// ───────────────────────────── base ─────────────────────────────

export interface BaseArt {
  canvas: HTMLCanvasElement;
  /** Origin (bottom centre) as a fraction of the canvas. */
  ox: number;
  oy: number;
  /** Turret muzzle relative to the origin, world px. */
  muzzle: [number, number];
  /** World px width / height of the base. */
  w: number;
  h: number;
}

/** Command base: armoured platform, stacked tower with neon trim, holo emblem and a rail turret on top. */
export function baseArt(side: 0 | 1, team: string): BaseArt {
  const W = 200;
  const H = 190;
  const R = NRES;
  const c = document.createElement('canvas');
  c.width = W * R;
  c.height = H * R;
  const ctx = c.getContext('2d')!;
  ctx.scale(R, R);
  ctx.translate(W / 2, H - 6);
  const lw = 1.4;
  const front = side === 1;
  const dir = front ? 1 : -1;
  // platform: top face and the face toward the camera
  poly(ctx, [-92, -70, 92, -70, 98, -30, 98, -8, -98, -8, -98, -30], NEON.armourD, lw, 0.2);
  plate(ctx, -98, -30, 196, 26, 4, NEON.armour, lw);
  for (let x = -84; x <= 84; x += 24) seam(ctx, x, -28, x, -6, lw * 2);
  glowRect(ctx, -90, -27, 180, 3, team, 8);
  for (const k of [-1, 1]) {
    for (let i = 0; i < 3; i++) glowRect(ctx, k * 70 - 10 + i * 0 , -20 + i * 5, 20, 2, i === 1 ? NEON.amber : team, 5);
  }
  // corner pylons
  for (const k of [-1, 1]) {
    plate(ctx, k * 82 - 9, -98, 18, 72, 4, NEON.armour, lw);
    seam(ctx, k * 82 - 7, -80, k * 82 + 7, -80, lw * 2);
    glowRect(ctx, k * 82 - 2, -94, 4, 60, team, 8);
    glowDot(ctx, k * 82, -102, 3, team, 10);
  }
  // main tower: three stacked blocks
  plate(ctx, -58, -118, 116, 92, 8, NEON.armour, lw);
  for (let y = -104; y < -30; y += 14) seam(ctx, -54, y, 54, y, lw * 2);
  for (const k of [-1, 1]) glowLine(ctx, [k * 54, -112, k * 54, -32], team, 2, 8);
  plate(ctx, -44, -148, 88, 44, 7, NEON.armourL, lw);
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = NEON.dark;
    ctx.fillRect(-36 + i * 11, -140, 6, 12);
  }
  // window strip and holo emblem
  glowRect(ctx, -38, -122, 76, 4, team, 10);
  ctx.save();
  ctx.shadowColor = team;
  ctx.shadowBlur = 14;
  ctx.strokeStyle = team;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -92);
  ctx.lineTo(17, -62);
  ctx.lineTo(-17, -62);
  ctx.closePath();
  ctx.stroke();
  ctx.stroke();
  ctx.fillStyle = team;
  ctx.globalAlpha = 0.25;
  ctx.fill();
  ctx.restore();
  glowDot(ctx, 0, -72, 4, '#fff', 8);
  // turret on the roof
  const ty = -160;
  const barrelLen = 46;
  const barrel = () => {
    for (const k of [-1, 1]) {
      const y0 = front ? ty : ty - barrelLen;
      plate(ctx, k * 9 - 4, y0, 8, barrelLen, 3, '#3a4058', lw);
      glowLine(ctx, [k * 9, ty + dir * 6, k * 9, ty + dir * (barrelLen - 6)], team, 1.6, 5);
      plate(ctx, k * 9 - 6, front ? ty + barrelLen - 4 : ty - barrelLen - 3, 12, 7, 2, NEON.carbon, lw);
    }
  };
  if (!front) barrel();
  poly(ctx, [-24, ty - 14, 24, ty - 14, 32, ty, 26, ty + 16, -26, ty + 16, -32, ty], NEON.armourL, lw, 0.32);
  seam(ctx, -28, ty + 4, 28, ty + 4, lw * 2);
  glowDot(ctx, 0, ty - 2, 5, team, 12);
  if (front) barrel();
  // antenna mast with a beacon
  ctx.beginPath();
  ctx.moveTo(40, -148);
  ctx.lineTo(48, -182);
  ctx.strokeStyle = NEON.chrome;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  glowDot(ctx, 48, -183, 2.5, team, 8);
  return { canvas: c, ox: 0.5, oy: (H - 6) / H, muzzle: [0, ty + dir * (barrelLen + 2)], w: W, h: H };
}

// ───────────────────────────── ground ─────────────────────────────

export interface GroundGeom {
  /** World rectangle the texture covers. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  left: number;
  right: number;
  wing: number;
  T: number;
  TV: number;
  HG: number;
  lowTop: number;
  lowBot: number;
  /** Plateau [top, bottom] world y for each side, and ramp [top, bottom] world y. */
  plat: [[number, number], [number, number]];
  ramp: [[number, number], [number, number]];
  craters: [number, number, number][];
}

/** Paints the whole static battlefield (world coordinates; ctx already scaled to world px). */
export function paintGround(ctx: Ctx, g: GroundGeom) {
  const { left, right, wing, T, TV } = g;
  const W = right - left;
  // void: deep purple with a fading synthwave floor grid
  ctx.fillStyle = NEON.bg;
  ctx.fillRect(g.x0, g.y0, g.x1 - g.x0, g.y1 - g.y0);
  ctx.strokeStyle = 'rgba(162,75,255,0.14)';
  ctx.lineWidth = 1;
  for (let x = left - wing - T * 8; x < g.x1; x += T) {
    ctx.beginPath();
    ctx.moveTo(x, g.y0);
    ctx.lineTo(x, g.y1);
    ctx.stroke();
  }
  for (let y = g.y0; y < g.y1; y += TV) {
    ctx.beginPath();
    ctx.moveTo(g.x0, y);
    ctx.lineTo(g.x1, y);
    ctx.stroke();
  }
  // low ground: dark asphalt with a violet grid and glowing lane edges
  const lt = g.lowTop;
  const lb = g.lowBot;
  const lg = ctx.createLinearGradient(left, 0, right, 0);
  lg.addColorStop(0, '#120d24');
  lg.addColorStop(0.5, '#19122e');
  lg.addColorStop(1, '#120d24');
  ctx.fillStyle = lg;
  ctx.fillRect(left, lt, W, lb - lt);
  ctx.strokeStyle = 'rgba(162,75,255,0.28)';
  for (let x = left; x <= right + 0.5; x += T) {
    ctx.beginPath();
    ctx.moveTo(x, lt);
    ctx.lineTo(x, lb);
    ctx.stroke();
  }
  for (let y = lb; y > lt; y -= TV) {
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
  }
  // centre line, dashed, magenta-violet
  ctx.save();
  ctx.setLineDash([10, 8]);
  ctx.shadowColor = NEON.violet;
  ctx.shadowBlur = 8;
  ctx.strokeStyle = NEON.violet;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, (lt + lb) / 2);
  ctx.lineTo(right, (lt + lb) / 2);
  ctx.stroke();
  ctx.restore();
  // scorch marks with ember rims
  for (const [cx, cy, r] of g.craters) {
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    rg.addColorStop(0, 'rgba(0,0,0,0.75)');
    rg.addColorStop(0.7, 'rgba(10,6,20,0.55)');
    rg.addColorStop(1, 'rgba(10,6,20,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r, r * 0.6, 0, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.shadowColor = NEON.amber;
    ctx.shadowBlur = 6;
    ctx.strokeStyle = 'rgba(255,140,60,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.55, r * 0.33, 0, 0.3, 2.4);
    ctx.stroke();
    ctx.restore();
  }
  for (const k of [-1, 1]) {
    const x = k < 0 ? left : right;
    glowLine(ctx, [x, lt, x, lb], NEON.violet, 3, 12);
  }
  // plateaus
  for (const side of [0, 1] as const) {
    const team = side === 0 ? NEON.you : NEON.foe;
    const [pa, pb] = g.plat[side];
    const xa = left - wing;
    const xb = right + wing;
    // metal deck plates
    for (let y = pa; y < pb; y += TV) {
      for (let x = xa; x < xb; x += T) {
        const pg = ctx.createLinearGradient(x, y, x, y + TV);
        pg.addColorStop(0, '#20253f');
        pg.addColorStop(1, '#151a2e');
        ctx.fillStyle = pg;
        ctx.fillRect(x, y, Math.min(T, xb - x), Math.min(TV, pb - y));
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, Math.min(T, xb - x) - 1, Math.min(TV, pb - y) - 1);
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(x + 1, y + 1, Math.min(T, xb - x) - 2, 1.5);
      }
    }
    // neon edges along the plateau sides
    glowLine(ctx, [xa + 1, pa, xa + 1, pb], team, 2.5, 12);
    glowLine(ctx, [xb - 1, pa, xb - 1, pb], team, 2.5, 12);
    // ramp: stepped slope down to the low ground, with team chevrons
    const [ra, rb] = g.ramp[side];
    const rg = ctx.createLinearGradient(0, ra, 0, rb);
    rg.addColorStop(0, side === 0 ? '#151a2e' : '#262c48');
    rg.addColorStop(1, side === 0 ? '#262c48' : '#151a2e');
    ctx.fillStyle = rg;
    ctx.fillRect(left, ra, W, rb - ra);
    for (let k = 1; k < 7; k++) {
      const y = ra + ((rb - ra) * k) / 7;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(left, y, W, 1.5);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(left, y + 1.5, W, 1);
    }
    const cdir = side === 0 ? -1 : 1;
    const cy = side === 0 ? rb - (rb - ra) * 0.35 : ra + (rb - ra) * 0.35;
    for (const cx of [-1.5, 0, 1.5]) {
      for (const j of [0, 1]) {
        const yy = cy + cdir * j * 11;
        const x = (left + right) / 2 + cx * T;
        glowLine(ctx, [x - 15, yy - cdir * 9, x, yy, x + 15, yy - cdir * 9], team, 3.5, 10);
      }
    }
    // the side walls of each ramp, and the enemy plateau's cliff face toward us
    if (side === 1) {
      for (const [x0, x1] of [[xa, left], [right, xb]]) {
        const cg = ctx.createLinearGradient(0, pb, 0, pb + g.HG + 6);
        cg.addColorStop(0, '#2b3152');
        cg.addColorStop(1, '#0e1020');
        ctx.fillStyle = cg;
        ctx.fillRect(x0, pb, x1 - x0, g.HG + 6);
        for (let x = x0 + 6; x < x1 - 2; x += 10) {
          ctx.fillStyle = 'rgba(0,0,0,0.5)';
          ctx.fillRect(x, pb + 3, 2, g.HG);
        }
        glowLine(ctx, [x0, pb, x1, pb], team, 2, 8);
      }
    } else {
      for (const [x0, x1] of [[xa, left], [right, xb]]) {
        ctx.fillStyle = '#05040c';
        ctx.fillRect(x0, pa - 6, x1 - x0, 6);
        glowLine(ctx, [x0, pa, x1, pa], team, 2, 8);
      }
    }
    for (const x of [left, right]) glowLine(ctx, [x, ra, x, rb], team, 2, 8);
  }
}
