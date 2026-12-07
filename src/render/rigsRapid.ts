// Rapid Response: light desert infantry, a dog team, a mortar crew and a medevac gunship.
import { ellipse, INK, ink, rrect, shade } from './sideArt';
import { BOOT, type Ctx, GUN, limb, muzzle, type Painter, type Pose, rifle, soldier, STEEL, TAU } from './rigKit';

const TAN = '#c9a467';
const TAN_D = '#9c7d45';
const SAND = '#e3cf9a';
const COYOTE = '#8a6d42';
const DOG = '#8b5a2b';

const kit = (head: 'helmet' | 'boonie' | 'cap', extra: Partial<Parameters<typeof soldier>[5]> = {}) => ({ helmet: head === 'helmet' ? TAN_D : COYOTE, uniform: TAN, vest: COYOTE, head, ...extra });

function redCross(ctx: Ctx, x: number, y: number, r: number) {
  ctx.fillStyle = '#fff';
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.fillStyle = '#e02b2b';
  ctx.fillRect(x - r * 0.25, y - r * 0.8, r * 0.5, r * 1.6);
  ctx.fillRect(x - r * 0.8, y - r * 0.25, r * 1.6, r * 0.5);
}

/** Running dog seen from the side, nose to the right. */
function dog(ctx: Ctx, s: number, lw: number, team: string, p: Pose, x: number) {
  const run = p.walk >= 0 ? p.walk : -1;
  const leap = p.fire === 1 ? 1 : p.fire === 2 ? 0.5 : 0;
  ctx.save();
  ctx.translate(x + leap * s * 0.22, -leap * s * 0.12);
  ctx.rotate(-leap * 0.25);
  const g = run >= 0 ? Math.sin(run * TAU) * 0.6 : leap ? 0.9 : 0.1;
  // legs (back pair, front pair)
  limb(ctx, -s * 0.16, -s * 0.2, g, s * 0.17, s * 0.06, shade(DOG, -0.2), lw * 0.7);
  limb(ctx, s * 0.14, -s * 0.2, -g, s * 0.17, s * 0.06, shade(DOG, -0.2), lw * 0.7);
  limb(ctx, -s * 0.1, -s * 0.2, -g * 0.8, s * 0.17, s * 0.06, DOG, lw * 0.7);
  limb(ctx, s * 0.2, -s * 0.2, g * 0.8, s * 0.17, s * 0.06, DOG, lw * 0.7);
  // tail
  ctx.beginPath();
  ctx.moveTo(-s * 0.22, -s * 0.28);
  ctx.quadraticCurveTo(-s * 0.34, -s * (0.4 + (run >= 0 ? Math.sin(run * TAU * 2) * 0.05 : 0)), -s * 0.36, -s * 0.44);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 1.6;
  ctx.stroke();
  ctx.strokeStyle = DOG;
  ctx.lineWidth = lw * 0.7;
  ctx.stroke();
  // body with vest
  ellipse(ctx, 0, -s * 0.28, s * 0.25, s * 0.1);
  ink(ctx, DOG, lw);
  rrect(ctx, -s * 0.1, -s * 0.37, s * 0.2, s * 0.13, s * 0.04);
  ink(ctx, COYOTE, lw * 0.6);
  ctx.fillStyle = team;
  ctx.fillRect(-s * 0.06, -s * 0.34, s * 0.1, s * 0.04);
  // head, ear, snout, open mouth on attack
  ellipse(ctx, s * 0.25, -s * 0.4, s * 0.09, s * 0.08);
  ink(ctx, DOG, lw);
  ctx.beginPath();
  ctx.moveTo(s * 0.2, -s * 0.46);
  ctx.lineTo(s * 0.19, -s * 0.56);
  ctx.lineTo(s * 0.26, -s * 0.47);
  ctx.closePath();
  ink(ctx, shade(DOG, -0.3), lw * 0.6);
  rrect(ctx, s * 0.27, -s * 0.42, s * 0.11, s * 0.06, s * 0.025);
  ink(ctx, shade(DOG, 0.15), lw * 0.6);
  ellipse(ctx, s * 0.38, -s * 0.41, s * 0.02, s * 0.02);
  ctx.fillStyle = INK;
  ctx.fill();
  ellipse(ctx, s * 0.27, -s * 0.43, s * 0.015, s * 0.018);
  ctx.fill();
  if (leap) {
    rrect(ctx, s * 0.29, -s * 0.36, s * 0.08, s * 0.03, s * 0.012);
    ink(ctx, '#e86a7a', lw * 0.4);
  }
  ctx.restore();
}

export const RAPID: Record<string, Painter> = {
  // Breacher Squad: close-range shotgun, ball cap, goggles off
  mossling(ctx, s, lw, team, p) {
    const at = soldier(ctx, s, lw, team, p, kit('helmet'));
    rifle(ctx, s, lw, at, p, 0.38, true, TAN, { flash: '#ffd36a' });
  },
  // Ranger: boonie hat, scoped rifle, incendiary (orange) muzzle flash
  thornspitter(ctx, s, lw, team, p) {
    const at = soldier(ctx, s, lw, team, p, kit('boonie', { pack: false }));
    rifle(ctx, s, lw, at, p, 0.56, false, TAN, { scope: true, flash: '#ff9a3c' });
  },
  // Combat Medic: white-cross armband, medkit; raises the kit to heal
  sapTender(ctx, s, lw, team, p) {
    const at = soldier(ctx, s, lw, team, p, kit('helmet', { pack: true }));
    // red cross on the helmet side
    redCross(ctx, at.hx - at.r * 0.45, at.hy - at.r * 0.55, at.r * 0.26);
    // the kit: swings while walking, held forward when standing
    const lift = p.walk >= 0 ? Math.sin(p.walk * TAU) * 0.25 : -0.9;
    ctx.save();
    ctx.translate(at.sx, at.sy);
    ctx.rotate(lift);
    limb(ctx, 0, 0, -0.3, s * 0.2, s * 0.08, TAN, lw * 0.8);
    rrect(ctx, -s * 0.02, s * 0.17, s * 0.2, s * 0.14, s * 0.03);
    ink(ctx, '#f4f4f4', lw * 0.8);
    redCross(ctx, s * 0.08, s * 0.24, s * 0.04);
    ctx.restore();
    if (p.walk < 0) {
      // small green "+" sparkles while treating
      ctx.fillStyle = '#5fe08a';
      ctx.fillRect(s * 0.38, -s * 0.72, s * 0.03, s * 0.09);
      ctx.fillRect(s * 0.345, -s * 0.69, s * 0.1, s * 0.03);
    }
  },
  // Mortar Team: carries the tube while walking, sets it up and fires in a high arc
  sporelobber(ctx, s, lw, team, p) {
    if (p.walk >= 0) {
      const at = soldier(ctx, s, lw, team, p, kit('helmet', { pack: true }));
      ctx.save();
      ctx.translate(at.sx - s * 0.02, at.sy - s * 0.06);
      ctx.rotate(-0.5);
      rrect(ctx, -s * 0.25, -s * 0.04, s * 0.55, s * 0.08, s * 0.03);
      ink(ctx, GUN, lw * 0.8);
      ctx.restore();
      limb(ctx, at.sx, at.sy, -2.4, s * 0.18, s * 0.08, TAN, lw * 0.8);
      return;
    }
    // crouching loader beside the tube
    const at = soldier(ctx, s, lw, team, p, kit('helmet', { crouch: 1 }));
    // base plate + bipod + tube angled up-forward
    rrect(ctx, s * 0.22, -s * 0.05, s * 0.28, s * 0.05, s * 0.02);
    ink(ctx, STEEL, lw * 0.7);
    ctx.beginPath();
    ctx.moveTo(s * 0.48, -s * 0.03);
    ctx.lineTo(s * 0.56, -s * 0.32);
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw * 0.6;
    ctx.stroke();
    const kick = p.fire === 2 ? s * 0.03 : 0;
    ctx.save();
    ctx.translate(s * 0.3, -s * 0.06 + kick);
    ctx.rotate(-1.05);
    rrect(ctx, 0, -s * 0.05, s * 0.5, s * 0.1, s * 0.03);
    ink(ctx, GUN, lw * 0.8);
    rrect(ctx, s * 0.44, -s * 0.06, s * 0.07, s * 0.12, s * 0.02);
    ink(ctx, shade(GUN, 0.2), lw * 0.6);
    ctx.fillStyle = team;
    ctx.fillRect(s * 0.12, -s * 0.05, s * 0.06, s * 0.1);
    if (p.fire === 1) muzzle(ctx, s * 0.55, 0, s * 0.16, '#ffd36a');
    ctx.restore();
    // arm: holding a shell above the tube (aim), dropped (fire), covering ears (recoil)
    const ang = p.fire === 0 ? -2.3 : p.fire === 1 ? -1.6 : -2.9;
    ctx.save();
    ctx.translate(at.sx, at.sy);
    ctx.rotate(ang);
    limb(ctx, 0, 0, 0, s * 0.2, s * 0.08, TAN, lw * 0.8);
    if (p.fire === 0) {
      rrect(ctx, -s * 0.035, s * 0.18, s * 0.07, s * 0.14, s * 0.03);
      ink(ctx, '#7a7f5a', lw * 0.6);
    }
    ctx.restore();
    if (p.fire === 2) {
      for (const [dx, dy, r] of [[0.66, -0.66, 0.08], [0.74, -0.78, 0.1], [0.62, -0.86, 0.07]]) {
        ellipse(ctx, s * dx, s * dy, s * r, s * r);
        ctx.fillStyle = 'rgba(230,230,225,0.85)';
        ctx.fill();
      }
    }
  },
  // K9 Handler: soldier with a pistol and a dog on a leash that lunges on attack
  truffleHound(ctx, s, lw, team, p) {
    const at = soldier(ctx, s * 0.95, lw, team, p, kit('cap'));
    // leash
    const leap = p.fire === 1 ? 1 : p.fire === 2 ? 0.5 : 0;
    ctx.beginPath();
    ctx.moveTo(at.sx + s * 0.15, at.sy + s * 0.04);
    ctx.quadraticCurveTo(s * 0.3, -s * 0.1, s * 0.4 + leap * s * 0.2, -s * 0.32 - leap * s * 0.12);
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = lw * 0.5;
    ctx.stroke();
    limb(ctx, at.sx, at.sy, -1.3, s * 0.18, s * 0.08, TAN, lw * 0.8);
    dog(ctx, s, lw, team, p, s * 0.48);
  },
  // Medevac Gunship: helicopter with main + tail rotor blur, red-cross door, door gun
  canopyWhale(ctx, s, lw, team, p) {
    const t = p.walk >= 0 ? p.walk : (p.fire + 1) / 3;
    const y = -s * 0.58 + Math.sin(t * TAU) * s * 0.01;
    const tilt = p.walk >= 0 ? 0.06 : 0;
    ctx.save();
    ctx.translate(0, y);
    ctx.rotate(tilt);
    // tail boom + fin + tail rotor
    ctx.beginPath();
    ctx.moveTo(-s * 0.2, -s * 0.08);
    ctx.lineTo(-s * 0.82, -s * 0.06);
    ctx.lineTo(-s * 0.82, s * 0.0);
    ctx.lineTo(-s * 0.2, s * 0.06);
    ctx.closePath();
    ink(ctx, TAN_D, lw);
    ctx.beginPath();
    ctx.moveTo(-s * 0.74, -s * 0.05);
    ctx.lineTo(-s * 0.86, -s * 0.22);
    ctx.lineTo(-s * 0.8, -s * 0.04);
    ctx.closePath();
    ink(ctx, TAN_D, lw * 0.8);
    const tr = s * (0.05 + 0.06 * Math.abs(Math.sin(t * TAU * 3)));
    ellipse(ctx, -s * 0.84, -s * 0.03, tr, s * 0.1);
    ctx.fillStyle = 'rgba(40,45,55,0.45)';
    ctx.fill();
    // fuselage
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, -s * 0.16);
    ctx.quadraticCurveTo(s * 0.1, -s * 0.24, s * 0.4, -s * 0.12);
    ctx.quadraticCurveTo(s * 0.56, -s * 0.02, s * 0.46, s * 0.1);
    ctx.lineTo(-s * 0.26, s * 0.12);
    ctx.quadraticCurveTo(-s * 0.36, 0, -s * 0.3, -s * 0.16);
    ctx.closePath();
    ink(ctx, TAN, lw);
    // cockpit glass
    ctx.beginPath();
    ctx.moveTo(s * 0.24, -s * 0.13);
    ctx.quadraticCurveTo(s * 0.48, -s * 0.08, s * 0.47, s * 0.02);
    ctx.lineTo(s * 0.26, s * 0.0);
    ctx.closePath();
    ink(ctx, '#9fe8ff', lw * 0.7);
    // open side door with a red cross and the door gunner
    rrect(ctx, -s * 0.14, -s * 0.12, s * 0.28, s * 0.18, s * 0.03);
    ink(ctx, '#3a3226', lw * 0.7);
    redCross(ctx, -s * 0.22, -s * 0.02, s * 0.05);
    ctx.fillStyle = team;
    ctx.fillRect(s * 0.18, s * 0.04, s * 0.18, s * 0.04);
    // skids
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw * 0.6;
    for (const x of [-0.12, 0.26]) {
      ctx.beginPath();
      ctx.moveTo(s * x, s * 0.11);
      ctx.lineTo(s * x, s * 0.2);
      ctx.stroke();
    }
    rrect(ctx, -s * 0.26, s * 0.18, s * 0.66, s * 0.03, s * 0.015);
    ink(ctx, GUN, lw * 0.5);
    // gunner + gun pointing down-forward
    ellipse(ctx, s * 0.0, -s * 0.05, s * 0.05, s * 0.05);
    ink(ctx, TAN_D, lw * 0.6);
    ctx.save();
    ctx.translate(s * 0.04, s * 0.0);
    ctx.rotate(0.45);
    rrect(ctx, 0, -s * 0.015, s * 0.2, s * 0.035, s * 0.01);
    ink(ctx, GUN, lw * 0.6);
    if (p.fire === 1) muzzle(ctx, s * 0.22, 0, s * 0.09);
    ctx.restore();
    // rotor mast + main rotor blur
    rrect(ctx, -s * 0.03, -s * 0.28, s * 0.06, s * 0.08, s * 0.02);
    ink(ctx, GUN, lw * 0.6);
    const w = s * (0.45 + 0.25 * Math.abs(Math.cos(t * TAU * 3)));
    ellipse(ctx, 0, -s * 0.29, w, s * 0.03);
    ctx.fillStyle = 'rgba(40,45,55,0.5)';
    ctx.fill();
    ctx.restore();
    void BOOT;
    void SAND;
  },
};
