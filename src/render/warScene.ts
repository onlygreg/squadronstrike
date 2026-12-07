// Modern-war battlefield scenery: hazy dusk sky, ruined city skyline, smoke columns, asphalt road with craters,
// sandbags, barbed wire, tank traps and concrete command bunkers. All procedural canvas art in the cartoon style.
import { canvas, ellipse, INK, ink, RES, rrect, shade, TEAM } from './sideArt';

type Ctx = CanvasRenderingContext2D;

/** Small deterministic pseudo-random sequence so the scenery is the same every match. */
function rnd(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

export function warSkyTexture(): HTMLCanvasElement {
  const [c, ctx] = canvas(4, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#4d6280');
  g.addColorStop(0.5, '#a3a3a8');
  g.addColorStop(0.8, '#e0b98e');
  g.addColorStop(1, '#f1d2a4');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 512);
  return c;
}

/** Tileable ruined skyline, 1024 wide. Broken roofs, empty windows, a crane and a radio mast. */
export function skylineTexture(base: string, top: number, seed: number, windows: boolean): HTMLCanvasElement {
  const w = 1024;
  const h = 420;
  const [c, ctx] = canvas(w, h);
  const r = rnd(seed);
  let x = -20;
  ctx.lineWidth = 4;
  ctx.strokeStyle = shade(base, -0.3);
  const win = shade(base, -0.22);
  while (x < w) {
    const bw = 60 + r() * 90;
    const bh = (h - top) * (0.35 + r() * 0.65);
    const y0 = h - bh;
    // building body with a jagged, blasted roof line
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x, y0 + r() * 20);
    const steps = 3 + Math.floor(r() * 4);
    for (let i = 1; i <= steps; i++) ctx.lineTo(x + (bw * i) / steps, y0 + (r() < 0.45 ? r() * 55 : r() * 10));
    ctx.lineTo(x + bw, h);
    ctx.closePath();
    ctx.fillStyle = base;
    ctx.fill();
    ctx.stroke();
    if (windows) {
      ctx.fillStyle = win;
      for (let wy = y0 + 40; wy < h - 20; wy += 34)
        for (let wx = x + 12; wx < x + bw - 16; wx += 22) if (r() < 0.7) ctx.fillRect(wx, wy, 10, 16);
    }
    x += bw + (r() < 0.3 ? 20 + r() * 40 : 0);
  }
  const cx = 200 + ((seed * 37) % 500);
  const mx = (cx + 520) % w;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(mx - 18, h);
  ctx.lineTo(mx, top - 70);
  ctx.lineTo(mx + 18, h);
  ctx.stroke();
  return c;
}

/** A tall column of smoke (white, tint it). Origin bottom centre. */
export function smokeColumnTexture(): HTMLCanvasElement {
  const [c, ctx] = canvas(260, 520);
  const r = rnd(7);
  for (let i = 0; i < 60; i++) {
    const k = i / 60;
    const y = 505 - k * 440;
    const x = 130 + Math.sin(k * 4) * 40 * k + (r() - 0.5) * 30 * (0.4 + k);
    const rad = 14 + k * 44 + r() * 10;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${0.22 - k * 0.14})`;
    ctx.fill();
  }
  return c;
}

/** Foreground strip in front of the road: sandbags, barbed wire, tank traps. 1024 wide, tileable. */
export function frontlineTexture(): HTMLCanvasElement {
  const w = 1024;
  const h = 120;
  const [c, ctx] = canvas(w, h);
  const r = rnd(3);
  const sand = '#b59b6a';
  // sandbag walls in runs, with gaps
  let x = 0;
  while (x < w) {
    const run = 140 + r() * 120;
    for (let row = 0; row < 2; row++) {
      for (let bx = x + (row ? 18 : 0); bx < x + run - 30; bx += 36) {
        rrect(ctx, bx, 66 - row * 22, 40, 24, 11);
        ink(ctx, row ? shade(sand, 0.08) : sand, 4);
      }
    }
    x += run;
    // barbed wire coil in the gap
    const gw = 120 + r() * 80;
    ctx.strokeStyle = '#4b4f57';
    ctx.lineWidth = 3;
    for (let k = 0; k < gw; k += 14) {
      ctx.beginPath();
      ctx.ellipse(x + k, 70, 12, 22, 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
    // a tank trap (three crossed beams)
    const tx = x + gw * 0.5;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    for (const a of [-0.8, 0.8, 0]) {
      ctx.beginPath();
      ctx.moveTo(tx - Math.sin(a) * 34, 96);
      ctx.lineTo(tx + Math.sin(a) * 34, a === 0 ? 44 : 40);
      ctx.stroke();
    }
    ctx.strokeStyle = '#6b6f78';
    ctx.lineWidth = 7;
    for (const a of [-0.8, 0.8, 0]) {
      ctx.beginPath();
      ctx.moveTo(tx - Math.sin(a) * 34, 96);
      ctx.lineTo(tx + Math.sin(a) * 34, a === 0 ? 44 : 40);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    x += gw;
  }
  return c;
}

/** Back edge of the road: jersey barriers and the odd burnt-out car. 1024 wide, tileable. */
export function backlineTexture(): HTMLCanvasElement {
  const w = 1024;
  const h = 90;
  const [c, ctx] = canvas(w, h);
  const r = rnd(11);
  let x = 0;
  while (x < w - 60) {
    if (r() < 0.22) {
      // burnt car wreck
      ctx.beginPath();
      ctx.moveTo(x, 80);
      ctx.lineTo(x + 6, 52);
      ctx.lineTo(x + 34, 48);
      ctx.lineTo(x + 50, 28);
      ctx.lineTo(x + 100, 28);
      ctx.lineTo(x + 118, 50);
      ctx.lineTo(x + 140, 54);
      ctx.lineTo(x + 142, 80);
      ctx.closePath();
      ink(ctx, '#4a403a', 4);
      ctx.fillStyle = '#2a2422';
      ctx.fillRect(x + 56, 34, 20, 14);
      ctx.fillRect(x + 82, 34, 20, 14);
      for (const wx of [30, 112]) {
        ellipse(ctx, x + wx, 80, 14, 14);
        ink(ctx, '#1e1c1c', 4);
      }
      x += 170;
    } else {
      // concrete jersey barrier
      ctx.beginPath();
      ctx.moveTo(x, 84);
      ctx.lineTo(x + 8, 60);
      ctx.lineTo(x + 18, 40);
      ctx.lineTo(x + 70, 40);
      ctx.lineTo(x + 80, 60);
      ctx.lineTo(x + 88, 84);
      ctx.closePath();
      ink(ctx, '#b7b2a8', 4);
      ctx.fillStyle = '#d0a12a';
      ctx.fillRect(x + 22, 48, 44, 6);
      x += 96 + r() * 40;
    }
  }
  return c;
}

/** Shell crater on the road (top-down-ish ellipse with a raised rim). */
export function craterTexture(): HTMLCanvasElement {
  const [c, ctx] = canvas(120, 50);
  ellipse(ctx, 60, 25, 56, 22);
  ctx.fillStyle = '#5c5650';
  ctx.fill();
  ellipse(ctx, 60, 28, 44, 15);
  ctx.fillStyle = '#3a3532';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 3;
  ellipse(ctx, 60, 25, 56, 22);
  ctx.stroke();
  return c;
}

/**
 * Command bunker, drawn facing right (the scene flips side 1). Same footprint as the old fort (230×330, origin bottom
 * centre) so the defence turret sits where its shots come from: twin autocannon at about y = 75.
 */
export function bunkerTexture(side: 0 | 1): HTMLCanvasElement {
  const s = RES;
  const w = 230 * s;
  const h = 330 * s;
  const [c, ctx] = canvas(w, h);
  const lw = 5 * s;
  const concrete = '#a9a49a';
  const team = TEAM[side];
  // tower block
  rrect(ctx, 50 * s, 110 * s, 130 * s, 215 * s, 8 * s);
  ink(ctx, concrete, lw);
  // concrete panel lines + firing slits
  ctx.strokeStyle = shade(concrete, -0.22);
  ctx.lineWidth = 3 * s;
  for (const y of [170, 230, 290]) {
    ctx.beginPath();
    ctx.moveTo(54 * s, y * s);
    ctx.lineTo(176 * s, y * s);
    ctx.stroke();
  }
  ctx.fillStyle = '#26282d';
  for (const y of [140, 200, 258]) {
    rrect(ctx, 120 * s, y * s, 46 * s, 10 * s, 4 * s);
    ctx.fill();
  }
  // team stripe band + emblem
  ctx.fillStyle = team;
  ctx.fillRect(54 * s, 118 * s, 122 * s, 12 * s);
  ellipse(ctx, 86 * s, 200 * s, 18 * s, 18 * s);
  ink(ctx, team, lw * 0.6);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k / 10) * Math.PI * 2;
    const rr = (k % 2 ? 5 : 12) * s;
    ctx.lineTo(86 * s + Math.cos(a) * rr, 200 * s + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  // blast door
  rrect(ctx, 66 * s, 262 * s, 44 * s, 63 * s, 4 * s);
  ink(ctx, '#5d6168', lw * 0.8);
  ctx.fillStyle = '#d0a12a';
  for (let y = 270; y < 320; y += 14) ctx.fillRect(68 * s, y * s, 40 * s, 5 * s);
  // sandbag skirt
  for (let row = 0; row < 2; row++)
    for (let bx = 10 + row * 16; bx < 220; bx += 34) {
      if (bx > 60 && bx < 110 && row === 0) continue;
      rrect(ctx, bx * s, (300 - row * 20) * s, 38 * s, 22 * s, 10 * s);
      ink(ctx, row ? '#c4ab79' : '#b59b6a', lw * 0.7);
    }
  // radar dish + antenna mast on the roof
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.8;
  ctx.beginPath();
  ctx.moveTo(70 * s, 110 * s);
  ctx.lineTo(70 * s, 20 * s);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(70 * s, 24 * s);
  ctx.lineTo(108 * s, 36 * s);
  ctx.lineTo(70 * s, 48 * s);
  ctx.closePath();
  ink(ctx, team, lw * 0.6);
  ctx.beginPath();
  ctx.ellipse(160 * s, 96 * s, 8 * s, 24 * s, -0.5, 0, Math.PI * 2);
  ink(ctx, '#cfd3da', lw * 0.6);
  // twin-barrel defence turret (shots come from here)
  rrect(ctx, 90 * s, 70 * s, 54 * s, 40 * s, 10 * s);
  ink(ctx, '#5d6370', lw * 0.8);
  for (const y of [74, 90]) {
    rrect(ctx, 138 * s, y * s, 66 * s, 9 * s, 3 * s);
    ink(ctx, '#3b3f48', lw * 0.6);
  }
  ctx.fillStyle = team;
  ctx.fillRect(96 * s, 96 * s, 30 * s, 7 * s);
  return c;
}
