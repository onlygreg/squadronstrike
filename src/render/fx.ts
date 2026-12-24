/**
 * [Phase 3c] Combat effect textures, drawn once at start-up. Greg found the old shots and deaths
 * cartoonish (outlined balls, star bursts, puff circles), so these are soft, photographic-style
 * sprites: glows and flashes are white and drawn with additive blending, smoke uses fractal noise.
 * All white or grey, tinted per use.
 */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** Small seeded value noise, summed over octaves (deterministic, so the textures never change). */
function fractal(w: number, h: number, seed: number, scale: number): Float32Array {
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const G = 64;
  const grid = new Float32Array(G * G).map(() => rnd());
  const at = (x: number, y: number) => grid[((y % G) + G) % G * G + (((x % G) + G) % G)];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = 0;
      let amp = 0.5;
      let f = scale;
      for (let o = 0; o < 4; o++) {
        const fx = (x / w) * f;
        const fy = (y / h) * f;
        const ix = Math.floor(fx);
        const iy = Math.floor(fy);
        const tx = smooth(fx - ix);
        const ty = smooth(fy - iy);
        const a = at(ix + o * 7, iy) * (1 - tx) + at(ix + 1 + o * 7, iy) * tx;
        const b = at(ix + o * 7, iy + 1) * (1 - tx) + at(ix + 1 + o * 7, iy + 1) * tx;
        v += amp * (a * (1 - ty) + b * ty);
        amp *= 0.5;
        f *= 2;
      }
      out[y * w + x] = v;
    }
  }
  return out;
}

/** Soft round light: a bright core falling off smoothly. For muzzle light on the ground and fire cores. */
export function glowTexture(): HTMLCanvasElement {
  const [c, x] = canvas(64, 64);
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return c;
}

/** Muzzle flash pointing along +x: a hot core with a short forward cone and two faint side jets. */
export function flashTexture(): HTMLCanvasElement {
  const [c, x] = canvas(64, 32);
  x.globalCompositeOperation = 'lighter';
  const cone = (len: number, wid: number, ang: number, a: number) => {
    x.save();
    x.translate(10, 16);
    x.rotate(ang);
    const g = x.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(0, -wid);
    x.quadraticCurveTo(len * 0.5, -wid * 0.6, len, 0);
    x.quadraticCurveTo(len * 0.5, wid * 0.6, 0, wid);
    x.closePath();
    x.fill();
    x.restore();
  };
  cone(52, 6, 0, 0.95);
  cone(22, 3, -0.9, 0.5);
  cone(22, 3, 0.9, 0.5);
  const g = x.createRadialGradient(10, 16, 0, 10, 16, 12);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 30, 32);
  return c;
}

/** Tracer streak along +x: bright head on the right, tail fading to the left. */
export function tracerTexture(): HTMLCanvasElement {
  const [c, x] = canvas(96, 8);
  const g = x.createLinearGradient(0, 0, 96, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,1)');
  x.fillStyle = g;
  x.beginPath();
  x.moveTo(0, 4);
  x.lineTo(92, 1.5);
  x.quadraticCurveTo(96, 4, 92, 6.5);
  x.closePath();
  x.fill();
  return c;
}

/** Energy bolt: an elongated glowing capsule. */
export function boltTexture(): HTMLCanvasElement {
  const [c, x] = canvas(48, 16);
  for (let i = 0; i < 6; i++) {
    const w = 22 - i * 3;
    const h = 7 - i;
    x.fillStyle = `rgba(255,255,255,${0.12 + i * 0.14})`;
    x.beginPath();
    x.ellipse(28, 8, w, Math.max(1, h), 0, 0, Math.PI * 2);
    x.fill();
  }
  return c;
}

/** Spark: a thin hot streak along +x. */
export function sparkTexture(): HTMLCanvasElement {
  const [c, x] = canvas(24, 4);
  const g = x.createLinearGradient(0, 0, 24, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(255,255,255,1)');
  x.fillStyle = g;
  x.fillRect(0, 1, 24, 2);
  return c;
}

/** Smoke: an irregular soft cloud from fractal noise. Grey-white, tint darker for burning wrecks. */
export function smokeTexture(seed: number): HTMLCanvasElement {
  const S = 96;
  const [c, x] = canvas(S, S);
  const img = x.createImageData(S, S);
  const n = fractal(S, S, seed, 3);
  for (let y = 0; y < S; y++) {
    for (let i = 0; i < S; i++) {
      const dx = (i - S / 2) / (S / 2);
      const dy = (y - S / 2) / (S / 2);
      const r = Math.sqrt(dx * dx + dy * dy);
      const v = n[y * S + i];
      let a = Math.max(0, 1 - r * (1.15 - (v - 0.5) * 0.9));
      a = Math.pow(a, 0.8) * Math.min(1, Math.max(0, (v - 0.25) * 2.2));
      const shade = 170 + v * 85 - dy * 30; // lit from above
      const o = (y * S + i) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = Math.min(255, shade);
      img.data[o + 3] = Math.round(a * 235);
    }
  }
  x.putImageData(img, 0, 0);
  return c;
}

/** Fire: a ragged hot blob, white core to transparent edge. Tint orange; draw additive. */
export function fireTexture(seed: number): HTMLCanvasElement {
  const S = 64;
  const [c, x] = canvas(S, S);
  const img = x.createImageData(S, S);
  const n = fractal(S, S, seed, 4);
  for (let y = 0; y < S; y++) {
    for (let i = 0; i < S; i++) {
      const dx = (i - S / 2) / (S / 2);
      const dy = (y - S * 0.6) / (S * 0.5);
      const r = Math.sqrt(dx * dx * 1.4 + dy * dy * (dy < 0 ? 0.55 : 1.6));
      const v = n[y * S + i];
      const a = Math.max(0, 1 - r - (0.5 - v) * 0.8);
      const o = (y * S + i) * 4;
      img.data[o] = 255;
      img.data[o + 1] = Math.min(255, 150 + a * 200);
      img.data[o + 2] = Math.min(255, 60 + a * a * 300);
      img.data[o + 3] = Math.round(Math.min(1, a * 1.6) * 255);
    }
  }
  x.putImageData(img, 0, 0);
  return c;
}

/** Scorch mark left on the road: a dark soft ellipse with a ragged edge. */
export function scorchTexture(): HTMLCanvasElement {
  const S = 96;
  const [c, x] = canvas(S, S / 2);
  const img = x.createImageData(S, S / 2);
  const n = fractal(S, S / 2, 77, 4);
  for (let y = 0; y < S / 2; y++) {
    for (let i = 0; i < S; i++) {
      const dx = (i - S / 2) / (S / 2);
      const dy = (y - S / 4) / (S / 4);
      const r = Math.sqrt(dx * dx + dy * dy);
      const v = n[y * S + i];
      const a = Math.max(0, Math.min(1, (1 - r) * 2.2 - (0.5 - v) * 1.4));
      const o = (y * S + i) * 4;
      img.data[o] = 14;
      img.data[o + 1] = 11;
      img.data[o + 2] = 12;
      img.data[o + 3] = Math.round(a * 200);
    }
  }
  x.putImageData(img, 0, 0);
  return c;
}

/** Debris chunk: a small dark irregular shard with a lit edge. */
export function debrisTexture(): HTMLCanvasElement {
  const [c, x] = canvas(16, 16);
  x.fillStyle = '#2a2a30';
  x.beginPath();
  x.moveTo(2, 9);
  x.lineTo(7, 2);
  x.lineTo(14, 5);
  x.lineTo(12, 13);
  x.lineTo(5, 14);
  x.closePath();
  x.fill();
  x.strokeStyle = 'rgba(200,200,215,0.6)';
  x.lineWidth = 1;
  x.beginPath();
  x.moveTo(7, 2);
  x.lineTo(14, 5);
  x.stroke();
  return c;
}

/** Shell for lobbed mortar rounds: a small dark elongated body along +x. */
export function shellTexture(): HTMLCanvasElement {
  const [c, x] = canvas(16, 8);
  x.fillStyle = '#3c3f48';
  x.beginPath();
  x.ellipse(8, 4, 6.5, 2.6, 0, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = 'rgba(255,255,255,0.35)';
  x.fillRect(5, 2, 6, 1);
  return c;
}
