import Phaser from 'phaser';
import { BASTION_DEPTH, FIELD_H, FIELD_W, GRID_COLS, GRID_ROWS, HERO, SEARCH } from '../data/balance';
import { footprint, spawnCenter } from '../sim/grid';
import { buildTopSheet, hasTop } from './topArt';
import { UNIT_BY_ID } from '../data/units';
import type { Controller } from '../game/controller';
import type { Sim } from '../sim/world';
import type { Unit } from '../sim/unit';
import { settings } from '../ui/settings';
import { buildSheet, FRAMES, hasRig } from './rigs';
import { sfx } from '../ui/audio';
import {
  blobShadow, cloudTexture, powTexture, puffTexture, RES, shotTexture, TEAM_HEX, unitArt,
} from './sideArt';
import { backlineTexture, bunkerTexture, craterTexture, frontlineTexture, skylineTexture, smokeColumnTexture, warSkyTexture } from './warScene';

// Side view: the lane (sim y) runs left → right, side 0's Bastion on the left.
// The field's width (sim x, 8 columns) becomes depth: column 0 at the back, column 7 at the front.
export const LX = 48; // world px per cell along the lane
const DZ = 16; // world px per column of depth
/** Units are drawn bigger than their footprint: chunky and readable, Age-of-War style. */
const UNIT_SCALE = 0.9;
const FLY = 62; // fallback height of flyers' bodies
/** Flyers float this much higher than their art already sits, so they clear the ground army's heads. */
const FLY_LIFT = 34;
const L = FIELD_H * LX;
const GROUND_FRONT = FIELD_W * DZ;
// Overhead tilted view (Phase 3): the lane runs up the screen, your base at the bottom on high ground, the enemy's at
// the top, the battle on the low ground between. T = px per cell across, TV = px per cell along the lane (tilted).
export const T = 46;
export const TV = 28;
/** Height of the raised base platforms in px. */
const HG = 18;
/** Lane positions where the ramps down from each plateau start and end. */
const RAMP0 = [BASTION_DEPTH + 10, BASTION_DEPTH + 12.5];
const RAMP1 = [FIELD_H - BASTION_DEPTH - 12.5, FIELD_H - BASTION_DEPTH - 10];
export function hg(y: number): number {
  if (y <= RAMP0[0] || y >= RAMP1[1]) return HG;
  if (y < RAMP0[1]) return HG * (1 - (y - RAMP0[0]) / (RAMP0[1] - RAMP0[0]));
  if (y > RAMP1[0]) return HG * ((y - RAMP1[0]) / (RAMP1[1] - RAMP1[0]));
  return 0;
}
/** World px from sim coordinates: x across the lane (columns), y along it. */
export const PX = (x: number) => (x - FIELD_W / 2) * T;
export const PY = (y: number) => (FIELD_H - y) * TV - hg(y);
/** On-screen cell size (CSS px) at zoom 1: about 11 cells across a portrait iPhone. */
const BASE_SCALE = 0.45;

interface Proj { img: Phaser.GameObjects.Image; active: boolean; t: number; dur: number; x0: number; y0: number; x1: number; y1: number; arc: number; boom: boolean; spin: boolean }
interface Fx { img: Phaser.GameObjects.Image; active: boolean; t: number; dur: number; vx: number; vy: number; g: number; s0: number; s1: number; a0: number; rot: number; floor?: number; rotMax?: number }
interface Body {
  img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image; key: string; seen: number; flashUntil: number; lungeAt: number;
  tag: Phaser.GameObjects.Text | null; top: number; lift: number; scale: number; side: 0 | 1;
}
interface Art { key: string; ox: number; oy: number; top: number; animated: boolean; flip: boolean }

const MAX_PROJ = 360;
const MAX_FX = 320;
const MAX_CORPSE = 60;

export interface Overlays { ranges: boolean; boxes: boolean; detect: boolean }

export class BattleScene extends Phaser.Scene {
  ctrl!: Controller;
  bodies = new Map<number, Body>();
  projs: Proj[] = [];
  fxs: Fx[] = [];
  corpses: Fx[] = [];
  hpG!: Phaser.GameObjects.Graphics;
  ovG!: Phaser.GameObjects.Graphics;
  beamG!: Phaser.GameObjects.Graphics;
  zoneG!: Phaser.GameObjects.Graphics;
  overlays: Overlays = { ranges: false, boxes: false, detect: false };
  frameNo = 0;
  followUntil = 0;
  userZoom = 1;
  /** Camera focus along the lane, in cells. */
  focusY = FIELD_H / 2;
  private drag: { x: number; sy: number } | null = null;
  private pinch: { d: number; z: number } | null = null;
  private shake = 0;
  private fpsAvg = 60;
  lowFx = false;
  /** CSS px on the right covered by a docked panel (wide screens). */
  rightInset = 0;
  private arts = new Map<string, Art>();
  private clouds: { img: Phaser.GameObjects.Image; v: number }[] = [];
  private pendingDeaths: { x: number; y: number; typeId: string; side: 0 | 1; big: boolean; lift: number; key: string }[] = [];

  constructor() {
    super('battle');
  }

  init(data: { ctrl: Controller }) {
    this.ctrl = data.ctrl;
  }

  setController(ctrl: Controller) {
    this.ctrl = ctrl;
    for (const b of this.bodies.values()) this.releaseBody(b);
    this.bodies.clear();
    for (const p of [...this.projs, ...this.fxs, ...this.corpses]) {
      p.active = false;
      p.img.setVisible(false);
    }
    ctrl.sinks.push(this);
  }

  create() {
    const tex = this.textures;
    tex.addCanvas('crater', craterTexture());
    tex.addCanvas('fort0', bunkerTexture(0));
    tex.addCanvas('fort1', bunkerTexture(1));
    tex.addCanvas('shadow', blobShadow());
    {
      // team-coloured ground marker under every unit (tinted per side), so the two armies read apart in a crowd
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 24;
      const x = c.getContext('2d')!;
      x.beginPath();
      x.ellipse(32, 12, 28, 8.5, 0, 0, Math.PI * 2);
      x.fillStyle = 'rgba(255,255,255,0.16)';
      x.fill();
      x.lineWidth = 2.5;
      x.strokeStyle = 'rgba(255,255,255,0.8)';
      x.stroke();
      tex.addCanvas('tshadow', c);
    }
    tex.addCanvas('pow', powTexture());
    tex.addCanvas('puff', puffTexture());
    tex.addCanvas('bullet', shotTexture('bullet'));
    tex.addCanvas('orb', shotTexture('orb'));
    tex.addCanvas('shell', shotTexture('shell'));

    this.drawScenery();
    this.zoneG = this.add.graphics().setDepth(60);
    this.beamG = this.add.graphics().setDepth(640);
    this.hpG = this.add.graphics().setDepth(700);
    this.ovG = this.add.graphics().setDepth(720);

    for (let i = 0; i < MAX_PROJ; i++) {
      const img = this.add.image(0, 0, 'bullet').setVisible(false).setDepth(620);
      this.projs.push({ img, active: false, t: 0, dur: 0, x0: 0, y0: 0, x1: 0, y1: 0, arc: 0, boom: false, spin: false });
    }
    for (let i = 0; i < MAX_FX; i++) {
      const img = this.add.image(0, 0, 'puff').setVisible(false).setDepth(660);
      this.fxs.push({ img, active: false, t: 0, dur: 0, vx: 0, vy: 0, g: 0, s0: 1, s1: 1, a0: 1, rot: 0 });
    }
    for (let i = 0; i < MAX_CORPSE; i++) {
      const img = this.add.image(0, 0, 'puff').setVisible(false).setDepth(300);
      this.corpses.push({ img, active: false, t: 0, dur: 0, vx: 0, vy: 0, g: 0, s0: 1, s1: 1, a0: 1, rot: 0 });
    }

    const cam = this.cameras.main;
    cam.setBackgroundColor('#26252a');
    this.input.addPointer(1);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    this.input.on('wheel', (_p: unknown, _o: unknown, dx: number, dy: number) => {
      void dx;
      this.view = 'free';
      this.camY = this.clampCamY(this.camY + dy * 0.6);
    });
    this.scale.on('resize', () => this.layoutCamera());
    this.layoutCamera();
    if (this.ctrl) this.ctrl.sinks.push(this);
  }

  private drawScenery() {
    const W = FIELD_W * T;
    const left = PX(0);
    const right = PX(FIELD_W);
    const wing = 1.0 * T; // plateaus are wider than the lane
    const g = this.add.graphics().setDepth(5);
    // the world outside: dark broken ground far below
    g.fillStyle(0x2a292d, 1);
    g.fillRect(left - 3000, PY(FIELD_H) - 3000, W + 6000, PY(0) - PY(FIELD_H) + 6000);
    g.fillStyle(0x333238, 1);
    for (let i = 0; i < 160; i++) {
      const x = left - 600 + ((i * 97) % (W + 1200));
      const y = PY(FIELD_H) - 500 + ((i * 211) % (PY(0) - PY(FIELD_H) + 1000));
      if (x > left - wing && x < right + wing) continue;
      g.fillEllipse(x, y, 20 + (i % 5) * 8, 8 + (i % 3) * 4);
    }
    // low ground battlefield: packed dirt with tyre tracks, edged by rubble
    const lowTop = PY(RAMP1[0]);
    const lowBot = PY(RAMP0[1]);
    g.fillStyle(0x6e6457, 1);
    g.fillRect(left - 10, lowTop, W + 20, lowBot - lowTop);
    g.fillStyle(0x625948, 1);
    for (let k = 0; k < 4; k++) g.fillRect(left + W * (0.18 + k * 0.21), lowTop, 6, lowBot - lowTop);
    g.fillStyle(0x4a4239, 1);
    g.fillRect(left - 16, lowTop, 10, lowBot - lowTop);
    g.fillRect(right + 6, lowTop, 10, lowBot - lowTop);
    // the two raised plateaus with floor plates, their ramps and cliff faces
    const plate = (side: 0 | 1) => {
      const front = side === 0 ? RAMP0[0] : RAMP1[1];
      const yA = side === 0 ? PY(front) : PY(FIELD_H + 7);
      const yB = side === 0 ? PY(-7) : PY(front);
      g.fillStyle(0x8b8e94, 1);
      g.fillRect(left - wing, yA, W + 2 * wing, yB - yA);
      g.lineStyle(2, 0x6f7278, 1);
      for (let x = left - wing; x <= right + wing + 1; x += T) g.lineBetween(x, yA, x, yB);
      for (let y = yA; y <= yB; y += TV) g.lineBetween(left - wing, y, right + wing, y);
      // team trim along the plateau's outer edges
      g.fillStyle(side === 0 ? 0x2d8fd8 : 0xd8324a, 1);
      g.fillRect(left - wing - 8, yA, 8, yB - yA);
      g.fillRect(right + wing, yA, 8, yB - yA);
      // ramp: steps down to the low ground, across the lane
      const r0 = side === 0 ? RAMP0 : RAMP1;
      const ry0 = PY(r0[1]);
      const ry1 = PY(r0[0]);
      const ya = Math.min(ry0, ry1);
      const yb = Math.max(ry0, ry1);
      g.fillStyle(0x7d7f84, 1);
      g.fillRect(left, ya, W, yb - ya);
      g.lineStyle(2, 0x66686d, 1);
      for (let k = 1; k < 6; k++) g.lineBetween(left, ya + ((yb - ya) * k) / 6, right, ya + ((yb - ya) * k) / 6);
      // cliff faces either side of the ramp (the enemy plateau's face looks at us; ours faces away: a dark lip)
      if (side === 1) {
        g.fillStyle(0x55575d, 1);
        g.fillRect(left - wing, yB, wing, HG + 6);
        g.fillRect(right, yB, wing, HG + 6);
        g.fillStyle(0x45474c, 1);
        for (let x = left - wing; x < left; x += 14) g.fillRect(x, yB + 4, 6, HG);
        for (let x = right; x < right + wing; x += 14) g.fillRect(x, yB + 4, 6, HG);
      } else {
        g.fillStyle(0x3a3b40, 1);
        g.fillRect(left - wing, yA - 6, wing, 6);
        g.fillRect(right, yA - 6, wing, 6);
      }
    };
    plate(0);
    plate(1);
    // chevrons on each ramp pointing at the enemy
    const chev = (side: 0 | 1) => {
      const y = side === 0 ? PY(RAMP0[0] + 1.2) : PY(RAMP1[1] - 1.2);
      const dir = side === 0 ? -1 : 1;
      const c = this.add.graphics().setDepth(7);
      c.lineStyle(7, side === 0 ? 0x4fc8ff : 0xff5a70, 0.85);
      for (const cx of [-1.5, 0, 1.5]) {
        for (const k of [0, 1]) {
          const yy = y + dir * k * 12;
          c.beginPath();
          c.moveTo(PX(FIELD_W / 2 + cx) - 18, yy - dir * 10);
          c.lineTo(PX(FIELD_W / 2 + cx), yy);
          c.lineTo(PX(FIELD_W / 2 + cx) + 18, yy - dir * 10);
          c.strokePath();
        }
      }
    };
    chev(0);
    chev(1);
    // craters on the low ground
    for (let i = 0; i < 10; i++) {
      const cy = RAMP0[1] + 1 + ((i * 37) % Math.max(1, Math.floor(RAMP1[0] - RAMP0[1] - 2)));
      this.add.image(PX(0.8 + ((i * 53) % 64) / 10), PY(cy), 'crater').setDepth(6).setScale(0.35 + ((i * 29) % 10) / 40).setAlpha(0.85);
    }
    // the grid tiles (redrawn when cards change) sit on the plateaus
    this.gridG = this.add.graphics().setDepth(8);
    // bases on the back of each plateau
    this.add.image(PX(FIELD_W / 2), PY(-2.2), 'fort0').setOrigin(0.5, 1).setScale(BASE_SCALE / RES).setDepth(100 + PY(-2.2));
    this.add.image(PX(FIELD_W / 2), PY(FIELD_H - 0.2), 'fort1').setOrigin(0.5, 1).setScale(BASE_SCALE / RES).setFlipX(true).setDepth(100 + PY(FIELD_H - 0.2));
  }

  /** Where each base's turret fires from (world px). */
  private turretMuzzle(side: 0 | 1): [number, number] {
    const y = side === 0 ? PY(-2.2) : PY(FIELD_H - 0.2);
    return [PX(FIELD_W / 2) + (side === 0 ? 1 : -1) * 89 * BASE_SCALE, y - 248 * BASE_SCALE];
  }
  /** A point on a base's wall for shots that hit it. */
  private baseHitPoint(side: 0 | 1, id: number): [number, number] {
    const y = side === 0 ? PY(-2.2) : PY(FIELD_H - 0.2);
    return [PX(FIELD_W / 2) + (((id * 37) % 80) - 40) * BASE_SCALE, y - (80 + ((id * 53) % 120)) * BASE_SCALE];
  }

  // ───────────────────────────── grid on the ground ─────────────────────────────

  gridG!: Phaser.GameObjects.Graphics;
  /** Unit type the player is placing (highlights free tiles). */
  placing: string | null = null;
  /** Called with (col, row) when the player taps one of their own tiles. */
  onTileTap: ((col: number, row: number) => void) | null = null;
  private gridSig = '';
  private ghosts = new Map<number, Phaser.GameObjects.Image>();

  /** Lane position (sim y) of the centre of a tile row, for a side. */
  private static rowY(side: 0 | 1, row: number): number {
    const y = BASTION_DEPTH + (GRID_ROWS - row) + 0.5;
    return side === 0 ? y : FIELD_H - y;
  }

  private drawGrid(sim: Sim) {
    const sig = JSON.stringify([this.placing, sim.sides.map((s) => s.cards.map((c) => [c.id, c.col, c.row]))]);
    if (sig === this.gridSig) return;
    this.gridSig = sig;
    const g = this.gridG;
    g.clear();
    for (const side of [0, 1] as const) {
      const cards = sim.sides[side].cards;
      const taken = new Set<string>();
      for (const c of cards) {
        const f = footprint(UNIT_BY_ID[c.typeId]);
        for (let dc = 0; dc < f; dc++) for (let dr = 0; dr < f; dr++) taken.add(`${c.col + dc},${c.row + dr}`);
      }
      for (let row = 1; row <= GRID_ROWS; row++) {
        for (let col = 0; col < GRID_COLS; col++) {
          const cx = side === 0 ? col + 0.5 : FIELD_W - col - 0.5;
          const cy = BattleScene.rowY(side, row);
          const x0 = PX(cx - 0.44);
          const x1 = PX(cx + 0.44);
          const y0 = PY(cy + 0.44);
          const y1 = PY(cy - 0.44);
          const occ = taken.has(`${col},${row}`);
          const hot = side === 0 && this.placing !== null && !occ;
          g.fillStyle(occ ? (side === 0 ? 0x5d6470 : 0x5f5a62) : hot ? 0x4b7aa8 : 0x666a72, 1);
          g.fillRoundedRect(x0, y0, x1 - x0, y1 - y0, 5);
          g.lineStyle(occ ? 3 : 2, occ ? (side === 0 ? 0xffd24a : 0xff6a7a) : hot ? 0x8fd8ff : 0x50535a, 1);
          g.strokeRoundedRect(x0, y0, x1 - x0, y1 - y0, 5);
        }
      }
    }
    // units standing on their tiles (the spawners): one still figure per card
    const live = new Set<number>();
    for (const side of [0, 1] as const) {
      for (const c of sim.sides[side].cards) {
        const key = side * 1e6 + c.id;
        live.add(key);
        const def = UNIT_BY_ID[c.typeId];
        const p = spawnCenter(side, def, c.col, c.row);
        const art = this.art(c.typeId, side, !!c.hero);
        let img = this.ghosts.get(key);
        if (!img) {
          img = this.add.image(0, 0, art.key, art.animated ? 'a0' : undefined);
          this.ghosts.set(key, img);
        }
        img.setTexture(art.key, art.animated ? 'a0' : undefined).setOrigin(art.ox, art.oy).setFlipX(art.flip)
          .setPosition(PX(p.x), PY(p.y) + 4 - (def.flying ? FLY_LIFT * 0.5 : 0)).setScale(UNIT_SCALE / RES).setAlpha(side === 0 ? 0.9 : 0.75)
          .setDepth(99 + PY(p.y));
      }
    }
    for (const [k, img] of this.ghosts) if (!live.has(k)) {
      img.destroy();
      this.ghosts.delete(k);
    }
  }

  /** World point -> own tile (col, row), or null. */
  private tileAt(wx: number, wy: number): { col: number; row: number } | null {
    const x = wx / T + FIELD_W / 2;
    const y = FIELD_H - (wy + HG) / TV;
    const col = Math.floor(x);
    const row = BASTION_DEPTH + GRID_ROWS - Math.floor(y);
    if (col < 0 || col >= GRID_COLS || row < 1 || row > GRID_ROWS) return null;
    return { col, row };
  }

  // ───────────────────────────── camera ─────────────────────────────

  /** World Y of the camera centre. */
  camY = 0;
  view: 'base' | 'battle' | 'free' = 'base';
  /** CSS px covered at the top (HUD) and bottom (build panel). */
  insets = { top: 118, bottom: 150 };

  private baseZoom() {
    const cam = this.cameras.main;
    return Math.min(1.25, cam.width / (FIELD_W * T + 2 * T + 20));
  }

  minZoom() {
    return 0.6;
  }

  layoutCamera() {
    const cam = this.cameras.main;
    cam.setSize(this.scale.width, this.scale.height);
  }

  private zoomNow() {
    return this.baseZoom() * this.userZoom;
  }
  /** Camera centre that puts your base just above the build panel. */
  private baseCamY() {
    const z = this.zoomNow();
    const h = this.cameras.main.height;
    return PY(-1.6) - (h - this.insets.bottom - h / 2) / z;
  }
  private enemyCamY() {
    const z = this.zoomNow();
    const h = this.cameras.main.height;
    return PY(FIELD_H + 1) + (h / 2 - this.insets.top) / z;
  }
  private clampCamY(y: number) {
    return Phaser.Math.Clamp(y, this.enemyCamY(), this.baseCamY());
  }

  private downAt: { x: number; y: number; camY: number; moved: boolean } | null = null;
  private onDown(p: Phaser.Input.Pointer) {
    const pts = this.input.manager.pointers.filter((q) => q.isDown);
    if (pts.length >= 2) {
      const [a, b] = pts;
      this.pinch = { d: Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y), z: this.userZoom };
      this.downAt = null;
    } else this.downAt = { x: p.x, y: p.y, camY: this.camY, moved: false };
  }
  private onMove(p: Phaser.Input.Pointer) {
    const pts = this.input.manager.pointers.filter((q) => q.isDown);
    if (this.pinch && pts.length >= 2) {
      const [a, b] = pts;
      const d = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
      this.userZoom = Phaser.Math.Clamp(this.pinch.z * (d / Math.max(1, this.pinch.d)), 0.6, 1.6);
      return;
    }
    if (this.downAt && p.isDown) {
      const dy = p.y - this.downAt.y;
      if (Math.abs(dy) > 8 || Math.abs(p.x - this.downAt.x) > 8) this.downAt.moved = true;
      if (this.downAt.moved) {
        this.view = 'free';
        this.camY = this.clampCamY(this.downAt.camY - dy / this.zoomNow());
      }
    }
  }
  private onUp(p: Phaser.Input.Pointer) {
    const d = this.downAt;
    this.downAt = null;
    this.pinch = null;
    if (!d || d.moved || !this.onTileTap) return;
    const w = this.cameras.main.getWorldPoint(p.x, p.y);
    const t = this.tileAt(w.x, w.y);
    if (t) this.onTileTap(t.col, t.row);
  }

  recenter() {
    this.userZoom = 1;
    this.view = 'base';
    this.camY = this.baseCamY();
  }
  showBase() {
    this.view = 'base';
  }
  showBattle() {
    this.view = 'battle';
  }

  // ───────────────────────────── art cache ─────────────────────────────

  private art(typeId: string, side: 0 | 1, hero: boolean): Art {
    const key = `s_${typeId}_${side}_${hero ? 1 : 0}`;
    let a = this.arts.get(key);
    if (!a) {
      const def = UNIT_BY_ID[typeId];
      if (hasTop(typeId)) {
        const sh = buildTopSheet(def, side, hero);
        const tex = this.textures.addCanvas(key, sh.canvas)!;
        FRAMES.forEach((f, i) => tex.add(f, 0, i * sh.cellW, 0, sh.cellW, sh.cellH));
        a = { key, ox: sh.ox, oy: sh.oy, top: sh.top, animated: true, flip: false };
      } else if (hasRig(typeId)) {
        const sh = buildSheet(def, side, hero);
        const tex = this.textures.addCanvas(key, sh.canvas)!;
        FRAMES.forEach((f, i) => tex.add(f, 0, i * sh.cellW, 0, sh.cellW, sh.cellH));
        a = { key, ox: sh.ox, oy: sh.oy, top: sh.top, animated: true, flip: side === 1 };
      } else {
        const r = unitArt(def, side, hero);
        this.textures.addCanvas(key, r.canvas);
        a = { key, ox: r.ox, oy: r.oy, top: r.top, animated: false, flip: side === 1 };
      }
      this.arts.set(key, a);
    }
    return a;
  }

  // ───────────────────────────── events from sim ─────────────────────────────

  /** Screen point of a unit's chest, from sim coordinates. */
  private chest(x: number, y: number, id: number, fallbackFlying: boolean): [number, number] {
    const b = this.bodies.get(id);
    if (b) return [PX(x), PY(y) - b.lift - b.top * b.scale * RES * 0.5];
    return [PX(x), PY(y) - (fallbackFlying ? FLY : 22)];
  }

  onSimEvents(sim: Sim): void {
    if (!this.sys || !this.sys.isActive()) return;
    for (let i = 0; i < sim.eventCount; i++) {
      const e = sim.events[i];
      switch (e.kind) {
        case 'shot': {
          const shooter = this.bodies.get(e.id);
          if (shooter) shooter.lungeAt = this.time.now;
          if (e.fast) break; // drawn as beam
          const tb = this.bodies.get(e.value);
          if (tb) tb.flashUntil = this.time.now + 50;
          let from: [number, number];
          if (e.dtype === 'turret') {
            // from the fort's cannon
            from = this.turretMuzzle(e.side as 0 | 1);
          } else from = this.chest(e.x, e.y, e.id, false);
          let to: [number, number];
          if (e.dtype === 'turret') to = [PX(e.x2), PY(e.y2) - 22];
          else if (e.value === 0 && !tb) {
            // shot at a Bastion: aim at the fort wall
            to = this.baseHitPoint(e.side === 0 ? 1 : 0, e.id);
          } else to = tb ? this.chest(e.x2, e.y2, e.value, e.big) : [PX(e.x2), PY(e.y2) - (e.big ? FLY : 0) - 22];
          this.spawnProj(e.dtype, from, to);
          if (e.dtype !== 'turret') sfx.shot(e.dtype);
          break;
        }
        case 'spark': {
          const [x, y] = [PX(e.x), PY(e.y) - 26];
          this.spawnFx('pow', x, y, 0, 0, 0, 0.2, 0.12, 0.3, 1, 0xdde4ff);
          sfx.clink();
          break;
        }
        case 'boom': {
          const col = e.dtype === 'arcane' ? 0x5fe8ff : 0xff9a3c;
          this.explosion(PX(e.x), PY(e.y) - 10, e.radius, col, e.big);
          if (e.dtype === 'blast') sfx.boom(e.big);
          break;
        }
        case 'stomp':
          this.dust(PX(e.x), PY(e.y), e.radius, 10);
          this.addShake(e.big ? 6 : 3);
          sfx.boom(true);
          break;
        case 'death': {
          const def = UNIT_BY_ID[e.typeId];
          if (def) {
            const a = this.art(e.typeId, e.side, false);
            this.pendingDeaths.push({ x: e.x, y: e.y, typeId: e.typeId, side: e.side, big: e.big, lift: def.flying ? FLY_LIFT : 0, key: a.key });
          }
          if (e.big) this.addShake(5);
          sfx.death(e.big);
          break;
        }
        case 'bastionHit':
          if (e.value > 40) this.addShake(2);
          break;
        case 'wave':
          sfx.wave();
          break;
        case 'heal':
          this.spawnFx('puff', PX(e.x), PY(e.y) - 40, 0, -40, 0, 0.6, 0.18, 0.08, 0.9, 0x7dffb0);
          break;
        case 'pounce':
          this.dust(PX(e.x2), PY(e.y2), 0.6, 5);
          break;
        case 'cloud':
          break;
      }
    }
  }

  private addShake(n: number) {
    if (!settings.shake) return;
    this.shake = Math.min(10, this.shake + n);
  }

  private spawnProj(dtype: string, from: [number, number], to: [number, number]) {
    const p = this.projs.find((q) => !q.active);
    if (!p) return;
    const [x0, y0] = from;
    const [x1, y1] = to;
    const d = Math.hypot(x1 - x0, y1 - y0) / T;
    p.active = true;
    p.t = 0;
    p.x0 = x0;
    p.y0 = y0;
    p.x1 = x1;
    p.y1 = y1;
    p.boom = false;
    p.spin = false;
    const img = p.img;
    img.setVisible(true).setAlpha(1).setRotation(0);
    if (dtype === 'pierce' || dtype === 'turret') {
      img.setTexture('bullet').setScale(dtype === 'turret' ? 0.9 : 0.55).setTint(dtype === 'turret' ? 0x9a9aa8 : 0xffe08a);
      p.dur = Math.max(0.06, d / 28);
      p.arc = dtype === 'turret' ? 40 : 0;
      img.setRotation(Math.atan2(y1 - y0, x1 - x0));
      if (dtype === 'turret') {
        img.setTexture('shell').setScale(0.9);
        p.dur = 0.35 + d * 0.03;
        p.spin = true;
      }
    } else if (dtype === 'blast') {
      img.setTexture('shell').setScale(0.7).setTint(0x4a4f63);
      p.dur = 0.3 + d * 0.05;
      p.arc = Math.min(120, 30 + d * 18);
      p.boom = true;
      p.spin = true;
    } else {
      img.setTexture('orb').setScale(0.8).setTint(0x5fe8ff);
      p.dur = Math.max(0.08, d / 12);
      p.arc = 0;
    }
  }

  private spawnFx(key: string, x: number, y: number, vx: number, vy: number, g: number, dur: number, s0: number, s1: number, a0: number, tint = -1, rot = 0) {
    const f = this.fxs.find((q) => !q.active);
    if (!f) return;
    f.active = true;
    f.t = 0;
    f.dur = dur;
    f.vx = vx;
    f.vy = vy;
    f.g = g;
    f.s0 = s0;
    f.s1 = s1;
    f.a0 = a0;
    f.rot = rot;
    f.img.setTexture(key).setPosition(x, y).setVisible(true).setScale(s0).setAlpha(a0).setRotation(0);
    if (tint >= 0) f.img.setTint(tint);
    else f.img.clearTint();
  }

  private explosion(x: number, y: number, r: number, color: number, big: boolean) {
    this.spawnFx('pow', x, y, 0, 0, 0, 0.22, 0.3 * (0.6 + r), 0.7 * (0.6 + r), 1, color);
    const n = this.lowFx ? 2 : big ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + this.frameNo;
      this.spawnFx('puff', x, y, Math.cos(a) * 60 * (0.5 + r), Math.sin(a) * 25 - 30, 0, 0.5, 0.35, 0.7, 0.8, 0x8a8478);
    }
  }

  private dust(x: number, y: number, r: number, n: number) {
    if (this.lowFx) n = Math.min(n, 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.spawnFx('puff', x, y, Math.cos(a) * 90 * r, Math.sin(a) * 30 - 15, 0, 0.45, 0.3, 0.6, 0.8, 0xd9c08a);
    }
  }

  private death(d: { x: number; y: number; typeId: string; side: 0 | 1; big: boolean; lift: number; key: string }) {
    const x = PX(d.x);
    const y = PY(d.y) - d.lift;
    const def = UNIT_BY_ID[d.typeId];
    const vehicle = !!def && def.body === 'heavy';
    const c = this.corpses.find((q) => !q.active);
    if (c && !this.lowFx) {
      const a = this.arts.get(d.key)!;
      const fwd = d.side === 0 ? 1 : -1;
      c.active = true;
      c.t = 0;
      c.s0 = c.s1 = UNIT_SCALE / RES;
      c.a0 = 1;
      if (d.lift > 0) {
        // aircraft: spin down to the road trailing smoke
        c.dur = 1.1; c.vx = fwd * 40; c.vy = 40; c.g = 500; c.rot = fwd * 3; c.floor = y + d.lift; c.rotMax = 1.3;
      } else if (vehicle) {
        // wreck: hops on the blast, stays burnt for a moment, then fades
        c.dur = 1.8; c.vx = 0; c.vy = -90; c.g = 700; c.rot = -fwd * 0.3; c.floor = y; c.rotMax = 0.12;
      } else {
        // soldier: knocked back, falls flat
        c.dur = 1.2; c.vx = -fwd * 50; c.vy = -110; c.g = 700; c.rot = -fwd * 5; c.floor = y; c.rotMax = 1.45;
      }
      c.img.setTexture(d.key, a.animated ? 'a0' : undefined).setOrigin(a.ox, a.oy).setFlipX(a.flip).setPosition(x, y).setScale(UNIT_SCALE / RES).setAlpha(1).setRotation(0).setVisible(true).setDepth(99 + PY(d.y));
      if (vehicle || d.lift > 0) c.img.setTint(0x3a3430);
      else c.img.clearTint();
    }
    if (vehicle || d.lift > 0) {
      // fireball, black smoke column and flying debris
      const s = d.big ? 1.4 : 1;
      this.spawnFx('pow', x, y - 30, 0, 0, 0, 0.3, 0.5 * s, 1.4 * s, 1, 0xffb030);
      this.spawnFx('pow', x, y - 30, 0, 0, 0, 0.18, 0.3 * s, 0.9 * s, 1, 0xfff1a0);
      const n = this.lowFx ? 2 : 7;
      for (let i = 0; i < n; i++) {
        this.spawnFx('puff', x + (i - n / 2) * 6, y - 30 - i * 4, (i - n / 2) * 8, -60 - i * 12, 0, 1.4, 0.3 * s, 0.9 * s, 0.85, 0x2c2a2a);
      }
      if (!this.lowFx) for (let i = 0; i < 6; i++) {
        const ang = -Math.PI / 2 + (i - 2.5) * 0.45;
        this.spawnFx('shell', x, y - 30, Math.cos(ang) * 260, Math.sin(ang) * 300, 900, 0.8, 1.2, 1, 1, 0x3a3430, i * 4);
      }
      this.addShake(d.big ? 7 : 4);
      return;
    }
    this.spawnFx('pow', x, y - 24, 0, 0, 0, 0.16, 0.2, 0.5, 0.9, 0xffffff);
    const n = this.lowFx ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.spawnFx('puff', x, y - 10, Math.cos(a) * 60, Math.sin(a) * 20 - 20, 0, 0.5, 0.25, 0.5, 0.8, 0xd9c08a);
    }
  }

  // ───────────────────────────── per frame ─────────────────────────────

  update(time: number, delta: number) {
    if (!this.ctrl) return;
    this.frameNo++;
    this.ctrl.frame(delta);
    const fps = 1000 / Math.max(1, delta);
    this.fpsAvg = this.fpsAvg * 0.95 + fps * 0.05;
    this.lowFx = this.fpsAvg < 45 || this.unitCount > 320;
    const sim = this.ctrl.sim;
    const a = this.ctrl.alpha;
    const now = this.time.now;
    for (const d of this.pendingDeaths) this.death(d);
    this.pendingDeaths.length = 0;

    if (this.frameNo % 4 === 0) this.drawGrid(sim);
    // units
    const frame = this.frameNo;
    for (const u of sim.units) {
      if (!u.alive) continue;
      const art = this.art(u.def.id, u.side, u.isHero);
      let b = this.bodies.get(u.id);
      if (!b) {
        b = this.acquireBody(u, art);
        this.bodies.set(u.id, b);
      } else if (b.key !== art.key) {
        b.img.setTexture(art.key, art.animated ? 'a0' : undefined).setOrigin(art.ox, art.oy);
        b.key = art.key;
        b.top = art.top;
      }
      b.seen = frame;
      const fwd = u.side === 0 ? 1 : -1;
      const ux = PX(u.px + (u.x - u.px) * a);
      const uz = PY(u.py + (u.y - u.py) * a);
      // walk bob, attack lunge, hover
      let bob = 0;
      let tilt = 0;
      const ph = time / 95 + u.id * 1.7;
      const moving = u.state === 'march' || u.state === 'leash';
      if (u.flying) bob = Math.sin(time / 300 + u.id) * 4;
      else if (art.animated && moving) bob = -Math.abs(Math.sin(ph)) * 1.5;
      else if (moving) {
        bob = -Math.abs(Math.sin(ph)) * 4;
        tilt = Math.sin(ph) * 0.07;
      }
      let lunge = 0;
      const lk = (now - b.lungeAt) / 170;
      if (lk >= 0 && lk < 1) {
        lunge = Math.sin(lk * Math.PI) * (art.animated ? -2 : 7);
        if (!art.animated) tilt += fwd * Math.sin(lk * Math.PI) * 0.12;
      }
      if (art.animated) {
        let fr: string;
        if (lk >= 0 && lk < 0.35) fr = 'a1';
        else if (lk >= 0 && lk < 1) fr = 'a2';
        else if (moving) fr = 'w' + (Math.floor(time / 85 + u.id * 2.3) % 6);
        else fr = 'a0';
        if (b.img.frame.name !== fr) b.img.setFrame(fr, false, false);
      }
      if (u.state === 'stun') tilt = Math.sin(time / 60) * 0.2;
      const scale = (UNIT_SCALE / RES) * (u.isHero ? HERO.drawScale : 1);
      b.scale = scale;
      b.img.setPosition(ux + fwd * lunge, uz - b.lift + bob).setRotation(tilt).setScale(scale);
      b.img.setDepth((u.flying ? 400 : 100) + uz);
      b.shadow.setPosition(ux, uz + 2).setScale(UNIT_SCALE * (u.def.tier === 3 ? 1.4 : u.def.tier === 2 ? 0.9 : 0.62) * (u.flying ? 0.7 : 1) * (u.isHero ? 1.2 : 1));
      // cloak visuals
      let alpha = 1;
      if (u.cloaked) {
        if (u.side === 0) alpha = 0.5;
        else if (!sim.visibleTo(u, 0)) alpha = 0.1 + 0.07 * Math.sin(time / 120 + u.id);
        else alpha = 0.8;
      }
      b.img.setAlpha(alpha);
      b.shadow.setAlpha(alpha * (u.flying ? 0.5 : 1));
      if (b.flashUntil > now) b.img.setTint(0x383838).setTintMode(Phaser.TintModes.ADD);
      else b.img.clearTint();
      if (u.isHero) {
        if (!b.tag) b.tag = this.add.text(0, 0, u.heroName, { fontFamily: 'system-ui, sans-serif', fontSize: '13px', fontStyle: 'bold', color: '#ffd24a', stroke: '#1d1530', strokeThickness: 4 }).setOrigin(0.5, 1).setDepth(710);
        b.tag.setPosition(ux, uz - b.lift - b.top * scale * RES - 14).setVisible(alpha > 0.3).setText(u.heroName);
      }
    }
    for (const [id, b] of this.bodies) {
      if (b.seen !== frame) {
        this.releaseBody(b);
        this.bodies.delete(id);
      }
    }

    // hp bars above heads
    const hp = this.hpG;
    hp.clear();
    // with big armies only show bars that matter (heroes and hurt units), drawn as plain rects
    // units soak a lot of fire in mass battles, so bars only show for the badly hurt, plus heroes and Tier III
    const crowd = this.unitCount > 220;
    for (const u of sim.units) {
      if (!u.alive || u.hp >= u.maxHp - 0.01) continue;
      if (u.hp > u.maxHp * 0.5 && !u.isHero && u.def.tier !== 3) continue;
      if (u.side === 1 && u.cloaked && !sim.visibleTo(u, 0)) continue;
      const b = this.bodies.get(u.id);
      if (!b) continue;
      const w = u.def.tier === 3 ? 70 : u.def.tier === 2 ? 50 : 38;
      const x = b.img.x - w / 2;
      const y = b.img.y - b.top * b.scale * RES - 8;
      hp.fillStyle(0x1d1530, 1);
      if (crowd) hp.fillRect(x - 1, y - 1, w + 2, 6);
      else hp.fillRoundedRect(x - 2, y - 2, w + 4, 8, 3);
      hp.fillStyle(u.side === 0 ? 0x3fb6ff : 0xff4d5e, 1);
      if (crowd) hp.fillRect(x, y, Math.max(2, w * Math.max(0, u.hp / u.maxHp)), 4);
      else hp.fillRoundedRect(x, y, Math.max(2, w * Math.max(0, u.hp / u.maxHp)), 4, 2);
    }
    // fast attackers: tracer beams
    const bg = this.beamG;
    bg.clear();
    for (const u of sim.units) {
      if (!u.alive || u.state !== 'attack' || !u.def.attack) continue;
      if (sim.attackInterval(u) >= 0.12) continue;
      const [x0, y0] = this.chest(u.x, u.y, u.id, u.flying);
      const [x1, y1] = u.target ? this.chest(u.target.x, u.target.y, u.target.id, u.target.flying) : this.baseHitPoint(u.side === 0 ? 1 : 0, u.id);
      const col = u.def.attack.type === 'arcane' ? 0x5fe8ff : u.def.attack.type === 'blast' ? 0xff9a3c : 0xffe08a;
      bg.lineStyle(5, 0x1d1530, 0.6);
      bg.lineBetween(x0, y0, x1, y1);
      bg.lineStyle(3, col, 1);
      bg.lineBetween(x0, y0, x1, y1);
    }
    // ground zones (spore clouds, fire) as ellipses on the road (detector rings: Battle Lab overlay only)
    const zg = this.zoneG;
    zg.clear();
    for (const z of sim.zones) {
      if (!z.active) continue;
      zg.fillStyle(z.dps > 0 ? 0x9aff6a : 0x4ff0d0, z.dps > 0 ? 0.35 : 0.15);
      zg.fillEllipse(PX(z.x), PY(z.y), z.r * 2 * T, z.r * 2 * TV);
    }
    this.drawOverlays(sim);

    // projectiles
    const dt = delta / 1000;
    const spd = Math.min(this.ctrl.speed, 4);
    for (const p of this.projs) {
      if (!p.active) continue;
      p.t += dt * spd;
      const k = Math.min(1, p.t / p.dur);
      const x = p.x0 + (p.x1 - p.x0) * k;
      const y = p.y0 + (p.y1 - p.y0) * k - p.arc * 4 * k * (1 - k);
      p.img.setPosition(x, y);
      if (p.spin) p.img.rotation += dt * 12;
      if (k >= 1) {
        p.active = false;
        p.img.setVisible(false);
        if (p.boom && !this.lowFx) this.spawnFx('pow', p.x1, p.y1, 0, 0, 0, 0.15, 0.2, 0.45, 1, 0xffb347);
      }
    }
    for (const f of [...this.fxs, ...this.corpses]) {
      if (!f.active) continue;
      f.t += dt;
      const k = f.t / f.dur;
      if (k >= 1) {
        f.active = false;
        f.img.setVisible(false);
        continue;
      }
      f.vy += f.g * dt;
      f.img.x += f.vx * dt;
      f.img.y += f.vy * dt;
      if (f.floor !== undefined && f.img.y > f.floor) {
        f.img.y = f.floor;
        f.vy = 0;
        f.vx *= 0.8;
      }
      f.img.rotation += f.rot * dt;
      if (f.rotMax !== undefined && Math.abs(f.img.rotation) > f.rotMax) f.img.rotation = Math.sign(f.img.rotation) * f.rotMax;
      f.img.setScale(f.s0 + (f.s1 - f.s0) * k);
      f.img.setAlpha(f.a0 * (k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4));
    }

    this.updateCamera(sim, dt);
  }

  private drawOverlays(sim: Sim) {
    const g = this.ovG;
    g.clear();
    const o = this.overlays;
    if (!o.ranges && !o.boxes && !o.detect) return;
    for (const u of sim.units) {
      if (!u.alive) continue;
      const col = TEAM_HEX[u.side];
      const a = u.def.attack;
      if (o.ranges && a) {
        g.lineStyle(2, col, 0.7);
        g.strokeEllipse(PX(u.x), PY(u.y), (a.range + u.r) * 2 * T, (a.range + u.r) * 2 * TV);
        if (a.minRange) {
          g.lineStyle(2, 0xffffff, 0.5);
          g.strokeEllipse(PX(u.x), PY(u.y), (a.minRange + u.r) * 2 * T, (a.minRange + u.r) * 2 * TV);
        }
      }
      if (o.boxes && a) {
        const fwd = Math.max(a.range + SEARCH.fwdExtra, SEARCH.fwdMin);
        const back = Math.max(a.range, SEARCH.backMin);
        const yA = u.y + u.dir * fwd;
        const yB = u.y - u.dir * back;
        g.lineStyle(2, col, 0.4);
        g.strokeRect(PX(u.x - SEARCH.side), PY(Math.max(yA, yB)), SEARCH.side * 2 * T, Math.abs(yA - yB) * TV);
      }
      if (o.detect && u.def.detector) {
        g.lineStyle(3, 0xffffff, 0.7);
        g.strokeEllipse(PX(u.x), PY(u.y), u.def.detector * 2 * T, u.def.detector * 2 * TV);
      }
    }
  }

  private updateCamera(sim: Sim, dt: number) {
    const cam = this.cameras.main;
    // zoom out a little as the armies pile up, so the mass stays in view
    let n = 0;
    for (const u of sim.units) if (u.alive) n++;
    const massTarget = 1 - 0.28 * Phaser.Math.Clamp((n - 120) / 280, 0, 1);
    this.massZoom += (massTarget - this.massZoom) * Math.min(1, dt * 0.5);
    this.unitCount = n;
    void massTarget;
    const z = this.zoomNow();
    cam.setZoom(z);
    if (this.view === 'base') this.camY += (this.baseCamY() - this.camY) * Math.min(1, dt * 5);
    else if (this.view === 'battle') {
      // follow the fight: midpoint between the most advanced units of each side
      let f0 = -1;
      let f1 = FIELD_H + 1;
      for (const u of sim.units) {
        if (!u.alive || u.summoned) continue;
        if (u.side === 0) f0 = Math.max(f0, u.y);
        else f1 = Math.min(f1, u.y);
      }
      let target = FIELD_H / 2;
      if (f0 >= 0 && f1 <= FIELD_H) target = f1 < FIELD_H / 2 || f0 > f1 ? f1 + 1.5 : (f0 + f1) / 2;
      else if (f0 >= 0) target = f0;
      else if (f1 <= FIELD_H) target = f1;
      const h = cam.height;
      const want = PY(target) + ((this.insets.top - this.insets.bottom) / 2) / z + 0 * h;
      this.camY += (this.clampCamY(want) - this.camY) * Math.min(1, dt * 1.5);
    }
    this.camY = this.clampCamY(this.camY);
    let jx = 0;
    let jy = 0;
    if (this.shake > 0.05) {
      jx = (Math.random() - 0.5) * this.shake;
      jy = (Math.random() - 0.5) * this.shake;
      this.shake *= Math.pow(0.02, dt);
    }
    cam.centerOn(jx, this.camY + jy);
  }

  private massZoom = 1;
  unitCount = 0;
  private bodyPool: Body[] = [];
  private acquireBody(u: Unit, art: Art): Body {
    let b = this.bodyPool.pop();
    if (!b) {
      b = {
        img: this.add.image(0, 0, art.key, art.animated ? 'a0' : undefined), shadow: this.add.image(0, 0, 'tshadow').setDepth(50),
        key: art.key, seen: 0, flashUntil: 0, lungeAt: -1e9, tag: null, top: art.top, lift: 0, scale: 1, side: u.side,
      };
    } else {
      b.img.setTexture(art.key, art.animated ? 'a0' : undefined).setVisible(true);
      b.shadow.setVisible(true);
      b.key = art.key;
    }
    b.img.setOrigin(art.ox, art.oy).setFlipX(art.flip);
    b.shadow.setTint(u.side === 0 ? 0x3fb6ff : 0xff4d5e);
    b.top = art.top;
    b.lift = u.flying ? FLY_LIFT : 0;
    b.side = u.side;
    b.flashUntil = 0;
    b.lungeAt = -1e9;
    return b;
  }
  private releaseBody(b: Body) {
    b.img.setVisible(false);
    b.shadow.setVisible(false);
    if (b.tag) {
      b.tag.destroy();
      b.tag = null;
    }
    this.bodyPool.push(b);
  }

  sideColor(side: 0 | 1) {
    return TEAM_HEX[side];
  }
}
