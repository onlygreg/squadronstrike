// Spectre Systems: near-future robotics. Dark graphite armour with cyan lights.
import { ellipse, INK, ink, rrect, shade } from './sideArt';
import { type Ctx, GUN, limb, muzzle, type Painter, rifle, soldier, TAU } from './rigKit';

const GRAPH = '#3d4654';
const GRAPH_L = '#58637a';
const GRAPH_D = '#272d38';
const CYAN = '#35e0ff';
const LASER = '#7af2ff';

function glow(ctx: Ctx, x: number, y: number, r: number, col = CYAN) {
  ellipse(ctx, x, y, r * 1.9, r * 1.9);
  ctx.fillStyle = 'rgba(53,224,255,0.25)';
  ctx.fill();
  ellipse(ctx, x, y, r, r);
  ctx.fillStyle = col;
  ctx.fill();
}

/** Short laser bolt drawn from the muzzle, used for energy weapons. */
function laser(ctx: Ctx, x: number, y: number, len: number, w: number) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(53,224,255,0.45)';
  ctx.lineWidth = w * 2.4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + len, y);
  ctx.stroke();
  ctx.strokeStyle = '#eaffff';
  ctx.lineWidth = w;
  ctx.stroke();
  ctx.restore();
  glow(ctx, x, y, w * 1.3, '#eaffff');
}

/** Small quadcopter (shared by the Quadcopter Pair). */
function quad(ctx: Ctx, s: number, lw: number, team: string, t: number, fire: number) {
  const y = -s * 1.0;
  for (const x of [-0.3, 0.3]) {
    rrect(ctx, s * x - s * 0.02, y - s * 0.15, s * 0.04, s * 0.1, s * 0.02);
    ink(ctx, GRAPH_D, lw * 0.6);
    const w = s * (0.12 + 0.1 * Math.abs(Math.cos(t * TAU * 3 + x)));
    ellipse(ctx, s * x, y - s * 0.16, w, s * 0.025);
    ctx.fillStyle = 'rgba(30,35,45,0.55)';
    ctx.fill();
  }
  rrect(ctx, -s * 0.36, y - s * 0.07, s * 0.72, s * 0.05, s * 0.025);
  ink(ctx, GRAPH_L, lw * 0.7);
  ctx.beginPath();
  ctx.moveTo(-s * 0.2, y - s * 0.08);
  ctx.lineTo(s * 0.18, y - s * 0.08);
  ctx.lineTo(s * 0.24, y + s * 0.02);
  ctx.lineTo(s * 0.12, y + s * 0.1);
  ctx.lineTo(-s * 0.16, y + s * 0.08);
  ctx.closePath();
  ink(ctx, GRAPH, lw);
  ctx.fillStyle = team;
  ctx.fillRect(-s * 0.14, y - s * 0.05, s * 0.1, s * 0.04);
  glow(ctx, s * 0.16, y + s * 0.02, s * 0.03, fire === 1 ? '#fff' : CYAN);
  // underslung gun
  rrect(ctx, s * 0.0, y + s * 0.08, s * 0.22, s * 0.035, s * 0.015);
  ink(ctx, GUN, lw * 0.5);
  if (fire === 1) laser(ctx, s * 0.24, y + s * 0.097, s * 0.3, s * 0.03);
}

export const SPECTRE: Record<string, Painter> = {
  // Scanner Bot: small tracked robot with a rotating scanner dish and a laser blaster
  lantern(ctx, s, lw, team, p) {
    const roll = p.walk >= 0 ? p.walk : 0;
    // tracks
    rrect(ctx, -s * 0.3, -s * 0.16, s * 0.6, s * 0.16, s * 0.08);
    ink(ctx, GRAPH_D, lw);
    for (const x of [-0.18, 0, 0.18]) {
      ellipse(ctx, s * x, -s * 0.08, s * 0.05, s * 0.05);
      ink(ctx, GRAPH_L, lw * 0.5);
      ctx.save();
      ctx.translate(s * x, -s * 0.08);
      ctx.rotate(roll * TAU);
      ctx.fillStyle = INK;
      ctx.fillRect(-s * 0.008, -s * 0.045, s * 0.016, s * 0.09);
      ctx.restore();
    }
    // body
    rrect(ctx, -s * 0.24, -s * 0.44, s * 0.46, s * 0.3, s * 0.1);
    ink(ctx, GRAPH, lw);
    ctx.fillStyle = team;
    ctx.fillRect(-s * 0.2, -s * 0.3, s * 0.12, s * 0.05);
    // face screen
    rrect(ctx, s * 0.02, -s * 0.4, s * 0.16, s * 0.12, s * 0.04);
    ink(ctx, '#0d1118', lw * 0.6);
    ctx.fillStyle = CYAN;
    ctx.fillRect(s * 0.06, -s * 0.36, s * 0.03, s * 0.04);
    ctx.fillRect(s * 0.12, -s * 0.36, s * 0.03, s * 0.04);
    // mast + scanner dish that sweeps
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw * 0.6;
    ctx.beginPath();
    ctx.moveTo(-s * 0.06, -s * 0.44);
    ctx.lineTo(-s * 0.06, -s * 0.62);
    ctx.stroke();
    const sw = p.walk >= 0 ? Math.sin(p.walk * TAU) : 1;
    ellipse(ctx, -s * 0.06, -s * 0.66, s * (0.04 + 0.08 * Math.abs(sw)), s * 0.07);
    ink(ctx, GRAPH_L, lw * 0.7);
    glow(ctx, -s * 0.06 + s * 0.05 * sw, -s * 0.66, s * 0.025);
    // blaster arm
    const kick = p.fire === 2 ? -s * 0.03 : 0;
    rrect(ctx, s * 0.12 + kick, -s * 0.24, s * 0.26, s * 0.06, s * 0.03);
    ink(ctx, GRAPH_L, lw * 0.7);
    if (p.fire === 1) laser(ctx, s * 0.38, -s * 0.21, s * 0.34, s * 0.035);
    else glow(ctx, s * 0.37 + kick, -s * 0.21, s * 0.02);
  },
  // Quadcopter Pair (each pack member is one quadcopter)
  ashmoth(ctx, s, lw, team, p) {
    const t = p.walk >= 0 ? p.walk : (p.fire + 1) / 3;
    quad(ctx, s, lw, team, t, p.fire);
  },
  // Stealth Operative: masked, cyan visor, carbon blade that stabs on attack
  hushblade(ctx, s, lw, team, p) {
    const at = soldier(ctx, s, lw, team, p, { helmet: GRAPH_D, uniform: GRAPH, vest: GRAPH_D, head: 'mask', crouch: p.walk >= 0 ? 0.4 : 0.7 });
    const ang = p.fire === 0 ? -2.4 : p.fire === 1 ? -1.45 : p.fire === 2 ? -1.7 : -0.4;
    const reach = p.fire === 1 ? s * 0.05 : 0;
    ctx.save();
    ctx.translate(at.sx + reach, at.sy);
    ctx.rotate(ang);
    limb(ctx, 0, 0, 0, s * 0.2, s * 0.08, GRAPH, lw * 0.8);
    // blade along the forearm direction
    ctx.beginPath();
    ctx.moveTo(-s * 0.02, s * 0.2);
    ctx.lineTo(s * 0.02, s * 0.2);
    ctx.lineTo(0, s * 0.46);
    ctx.closePath();
    ink(ctx, '#cfefff', lw * 0.6);
    if (p.fire === 1) {
      ctx.strokeStyle = 'rgba(122,242,255,0.8)';
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.42, -0.4, 0.4);
      ctx.stroke();
    }
    ctx.restore();
  },
  // Strike Drone: fixed-wing UAV, pusher prop at the back, laser designator
  duskwing(ctx, s, lw, team, p) {
    const t = p.walk >= 0 ? p.walk : (p.fire + 1) / 3;
    const y = -s * 0.85 + Math.sin(t * TAU) * s * 0.015;
    ctx.save();
    ctx.translate(0, y);
    ctx.rotate(p.fire === 1 ? 0.06 : 0);
    // V tail
    ctx.beginPath();
    ctx.moveTo(-s * 0.4, -s * 0.02);
    ctx.lineTo(-s * 0.56, -s * 0.2);
    ctx.lineTo(-s * 0.48, -s * 0.02);
    ctx.closePath();
    ink(ctx, GRAPH_L, lw * 0.8);
    // fuselage
    ctx.beginPath();
    ctx.moveTo(-s * 0.5, 0);
    ctx.quadraticCurveTo(-s * 0.1, -s * 0.12, s * 0.38, -s * 0.06);
    ctx.quadraticCurveTo(s * 0.52, 0, s * 0.38, s * 0.06);
    ctx.quadraticCurveTo(-s * 0.1, s * 0.08, -s * 0.5, 0.02 * s);
    ctx.closePath();
    ink(ctx, GRAPH, lw);
    // wing (seen edge-on, slightly from above)
    ctx.beginPath();
    ctx.moveTo(-s * 0.12, -s * 0.02);
    ctx.lineTo(s * 0.12, -s * 0.03);
    ctx.lineTo(-s * 0.02, s * 0.12);
    ctx.lineTo(-s * 0.24, s * 0.12);
    ctx.closePath();
    ink(ctx, GRAPH_L, lw * 0.8);
    ctx.fillStyle = team;
    ctx.fillRect(-s * 0.2, s * 0.06, s * 0.14, s * 0.035);
    // sensor ball + designator
    ellipse(ctx, s * 0.3, s * 0.07, s * 0.05, s * 0.05);
    ink(ctx, GRAPH_D, lw * 0.6);
    glow(ctx, s * 0.32, s * 0.08, s * 0.02, p.fire >= 0 ? '#ff4050' : CYAN);
    // hardpoint missile
    if (p.fire !== 2) {
      rrect(ctx, -s * 0.12, s * 0.14, s * 0.2, s * 0.035, s * 0.015);
      ink(ctx, '#cfd5df', lw * 0.5);
    }
    if (p.fire === 1) muzzle(ctx, s * 0.12, s * 0.16, s * 0.08, '#ffd36a');
    // pusher prop
    const pw = s * (0.03 + 0.12 * Math.abs(Math.sin(t * TAU * 4)));
    ellipse(ctx, -s * 0.52, 0, s * 0.02, pw);
    ctx.fillStyle = 'rgba(30,35,45,0.55)';
    ctx.fill();
    ctx.restore();
  },
  // EW Jammer: six-wheel robot truck with an antenna array; pulses jamming rings
  lampSnuffer(ctx, s, lw, team, p) {
    const roll = p.walk >= 0 ? p.walk : 0;
    const ph = p.walk >= 0 ? p.walk : (p.fire + 1) / 3;
    // body
    rrect(ctx, -s * 0.46, -s * 0.42, s * 0.92, s * 0.26, s * 0.06);
    ink(ctx, GRAPH, lw);
    rrect(ctx, s * 0.2, -s * 0.54, s * 0.26, s * 0.16, s * 0.05);
    ink(ctx, GRAPH_L, lw * 0.8);
    ctx.fillStyle = CYAN;
    ctx.fillRect(s * 0.3, -s * 0.5, s * 0.12, s * 0.05);
    ctx.fillStyle = team;
    ctx.fillRect(-s * 0.4, -s * 0.36, s * 0.16, s * 0.05);
    // antenna array
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw * 0.6;
    for (const [x, h] of [[-0.32, 0.36], [-0.18, 0.5], [-0.04, 0.3]]) {
      ctx.beginPath();
      ctx.moveTo(s * x, -s * 0.42);
      ctx.lineTo(s * x, -s * (0.42 + h));
      ctx.stroke();
      glow(ctx, s * x, -s * (0.42 + h), s * 0.022);
    }
    // jamming rings from the tallest mast
    for (let i = 0; i < 2; i++) {
      const k = (ph + i * 0.5) % 1;
      ctx.strokeStyle = `rgba(53,224,255,${0.75 * (1 - k)})`;
      ctx.lineWidth = lw * 0.7;
      ctx.beginPath();
      ctx.arc(-s * 0.18, -s * 0.92, s * (0.08 + k * 0.32), Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
    // wheels
    for (const x of [-0.32, 0, 0.32]) {
      ellipse(ctx, s * x, -s * 0.12, s * 0.12, s * 0.12);
      ink(ctx, '#1d2028', lw);
      ellipse(ctx, s * x, -s * 0.12, s * 0.05, s * 0.05);
      ink(ctx, GRAPH_L, lw * 0.5);
      ctx.save();
      ctx.translate(s * x, -s * 0.12);
      ctx.rotate(roll * TAU);
      ctx.fillStyle = INK;
      ctx.fillRect(-s * 0.01, -s * 0.1, s * 0.02, s * 0.2);
      ctx.restore();
    }
  },
  // Combat Mech: two-legged walker with a cockpit, shoulder lights and a power fist
  mourningGiant(ctx, s, lw, team, p) {
    const w = p.walk >= 0 ? p.walk : -1;
    const stride = w >= 0 ? Math.sin(w * TAU) * 0.45 : 0;
    const bob = w >= 0 ? -Math.abs(Math.cos(w * TAU)) * s * 0.025 : p.fire === 1 ? s * 0.02 : 0;
    const hipY = -s * 0.42 + bob;
    // legs: thigh + shin with a backward knee, big feet
    const leg = (x: number, a: number, col: string) => {
      ctx.save();
      ctx.translate(x, hipY);
      ctx.rotate(a);
      rrect(ctx, -s * 0.07, 0, s * 0.14, s * 0.22, s * 0.05);
      ink(ctx, col, lw);
      ctx.translate(0, s * 0.2);
      ctx.rotate(-a * 1.4 + 0.15);
      rrect(ctx, -s * 0.06, 0, s * 0.12, s * 0.2, s * 0.04);
      ink(ctx, shade(col, -0.1), lw);
      ctx.rotate(a * 0.4 - 0.15);
      rrect(ctx, -s * 0.1, s * 0.18, s * 0.24, s * 0.06, s * 0.03);
      ink(ctx, GRAPH_D, lw);
      ctx.restore();
    };
    leg(-s * 0.06, stride, GRAPH_D);
    // torso
    rrect(ctx, -s * 0.28, hipY - s * 0.4, s * 0.5, s * 0.44, s * 0.1);
    ink(ctx, GRAPH, lw);
    rrect(ctx, -s * 0.22, hipY - s * 0.3, s * 0.18, s * 0.08, s * 0.03);
    ink(ctx, team, lw * 0.6);
    // cockpit visor
    rrect(ctx, s * 0.02, hipY - s * 0.36, s * 0.2, s * 0.12, s * 0.05);
    ink(ctx, '#0d1118', lw * 0.8);
    ctx.fillStyle = CYAN;
    ctx.fillRect(s * 0.06, hipY - s * 0.32, s * 0.13, s * 0.035);
    // back pack with vents + shoulder light
    rrect(ctx, -s * 0.38, hipY - s * 0.36, s * 0.12, s * 0.28, s * 0.04);
    ink(ctx, GRAPH_D, lw * 0.8);
    glow(ctx, -s * 0.18, hipY - s * 0.42, s * 0.03);
    // shoulder rocket pod
    rrect(ctx, -s * 0.3, hipY - s * 0.54, s * 0.26, s * 0.14, s * 0.04);
    ink(ctx, GRAPH_L, lw * 0.8);
    for (const xx of [-0.25, -0.18, -0.11]) {
      ellipse(ctx, s * xx, hipY - s * 0.47, s * 0.022, s * 0.022);
      ctx.fillStyle = '#0d1118';
      ctx.fill();
    }
    leg(s * 0.08, -stride, GRAPH_L);
    // arm with the power fist: wind up, punch, return
    const punch = p.fire === 0 ? -0.5 : p.fire === 1 ? 1 : p.fire === 2 ? 0.5 : w >= 0 ? Math.sin(w * TAU) * 0.15 : 0;
    ctx.save();
    ctx.translate(s * 0.02, hipY - s * 0.28);
    rrect(ctx, -s * 0.08, -s * 0.08, s * 0.16, s * 0.16, s * 0.06);
    ink(ctx, GRAPH_L, lw);
    const reach = s * (0.18 + punch * 0.18);
    rrect(ctx, 0, -s * 0.04, reach, s * 0.08, s * 0.03);
    ink(ctx, GRAPH, lw * 0.8);
    rrect(ctx, reach - s * 0.02, -s * 0.09, s * 0.16, s * 0.18, s * 0.05);
    ink(ctx, GRAPH_L, lw);
    for (const yy of [-0.05, 0.0, 0.05]) {
      ctx.fillStyle = INK;
      ctx.fillRect(reach + s * 0.11, s * yy - s * 0.01, s * 0.03, s * 0.02);
    }
    glow(ctx, reach + s * 0.05, 0, s * 0.025, p.fire === 1 ? '#fff' : CYAN);
    if (p.fire === 1) {
      ctx.strokeStyle = LASER;
      ctx.lineWidth = lw;
      for (let i = 0; i < 5; i++) {
        const a = -0.9 + i * 0.45;
        ctx.beginPath();
        ctx.moveTo(reach + s * 0.2 + Math.cos(a) * s * 0.05, Math.sin(a) * s * 0.05);
        ctx.lineTo(reach + s * 0.2 + Math.cos(a) * s * 0.16, Math.sin(a) * s * 0.16);
        ctx.stroke();
      }
    }
    ctx.restore();
    void rifle;
  },
};
