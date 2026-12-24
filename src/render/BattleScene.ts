import Phaser from 'phaser';
import { BASTION_DEPTH, FIELD_H, FIELD_W, GRID_COLS, GRID_ROWS, HERO, SEARCH } from '../data/balance';
import { footprint, spawnCenter } from '../sim/grid';
import { buildTopSheet, hasTop } from './topArt';
import { baseArt, NEON, NRES, paintGround } from './neon';
import UNITS3D from './units3d.json';
import FIELD3D from './field3d.json';

interface Meta3D { cellW: number; cellH: number; ox: number; oy: number; topPx: number; res: number; die?: number }
import { boltTexture, debrisTexture, fireTexture, flashTexture, glowTexture, scorchTexture, shellTexture, smokeTexture, sparkTexture, tracerTexture } from './fx';
import { UNIT_BY_ID } from '../data/units';
import type { Controller } from '../game/controller';
import type { Sim } from '../sim/world';
import type { Unit } from '../sim/unit';
import { settings } from '../ui/settings';
import { buildSheet, FRAMES, hasRig } from './rigs';
import { sfx } from '../ui/audio';
import {
  blobShadow, cloudTexture, RES, TEAM_HEX, unitArt,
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
const HG = FIELD3D.hg;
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
const BASE_SCALE = 0.66;

interface Proj { img: Phaser.GameObjects.Image; active: boolean; t: number; dur: number; x0: number; y0: number; x1: number; y1: number; arc: number; boom: boolean; spin: boolean; impact: 'spark' | 'dust' | 'zap' | 'none'; trail: boolean; tint: number }
interface Fx {
  img: Phaser.GameObjects.Image; active: boolean; t: number; dur: number; vx: number; vy: number; g: number; s0: number; s1: number; a0: number; rot: number; floor?: number; rotMax?: number;
  /** turn the sprite to face its velocity (sparks, debris) */ align?: boolean;
  /** play these frames once over the first part of its life */ frames?: string[]; fps?: number;
  /** vertical squash (ground glows and decals lie flat) */ sy?: number;
  /** share of life before fading out (default 0.6) */ hold?: number;
  /** horizontal drag per second (smoke slows down) */ drag?: number;
}
interface FxOpt { add?: boolean; align?: boolean; depth?: number; delay?: number; sy?: number; hold?: number; drag?: number }
interface Body {
  img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image; key: string; seen: number; flashUntil: number; lungeAt: number;
  tag: Phaser.GameObjects.Text | null; top: number; lift: number; scale: number; side: 0 | 1;
}
interface Art { key: string; ox: number; oy: number; top: number; animated: boolean; flip: boolean; /** extra scale for art baked at another resolution */ k: number }

const MAX_PROJ = 360;
const MAX_FX = 700;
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
  private pendingDeaths: { x: number; y: number; typeId: string; side: 0 | 1; big: boolean; lift: number; key: string; art: Art }[] = [];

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

  /** Pre-rendered 3D unit sprite strips (tools/render3d), served from public/units. */
  preload() {
    this.load.image('field3d', 'field.jpg');
  }

  /**
   * Load the 3D strips for the armies in this match and free the rest. All 18 units at full
   * resolution are about 78 MB of GPU memory, too much to keep on older iPhones; two armies
   * are about a third of that. Calls done() once the textures are ready.
   */
  useArmies(races: readonly string[] | null, done: () => void) {
    const want = new Set(Object.keys(UNITS3D).filter((id) => !races || races.includes(UNIT_BY_ID[id]?.race)));
    for (const id of Object.keys(UNITS3D)) {
      if (want.has(id)) continue;
      for (const side of [0, 1]) {
        const k = `u3_${id}_${side}`;
        if (this.textures.exists(k)) this.textures.remove(k);
        if (this.textures.exists(`u3d_${id}_${side}`)) this.textures.remove(`u3d_${id}_${side}`);
        for (const [ak, a] of this.arts) if (a.key === k) this.arts.delete(ak);
      }
    }
    let queued = 0;
    for (const id of want) for (const side of [0, 1]) {
      const k = `u3_${id}_${side}`;
      if (!this.textures.exists(k)) { this.load.image(k, `units/${id}_${side}.png`); queued++; }
      const m = (UNITS3D as Record<string, Meta3D>)[id];
      if (m.die && !this.textures.exists(`u3d_${id}_${side}`)) { this.load.spritesheet(`u3d_${id}_${side}`, `units/${id}_${side}_die.png`, { frameWidth: m.cellW, frameHeight: m.cellH }); queued++; }
    }
    if (!queued) { done(); return; }
    this.load.once('complete', () => done());
    this.load.start();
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
    tex.addCanvas('glow', glowTexture());
    tex.addCanvas('flash', flashTexture());
    tex.addCanvas('tracer', tracerTexture());
    tex.addCanvas('bolt', boltTexture());
    tex.addCanvas('spark', sparkTexture());
    tex.addCanvas('scorch', scorchTexture());
    tex.addCanvas('debris', debrisTexture());
    tex.addCanvas('shell', shellTexture());
    for (let i = 0; i < 4; i++) tex.addCanvas(`smoke${i}`, smokeTexture(11 + i * 17));
    for (let i = 0; i < 3; i++) tex.addCanvas(`fire${i}`, fireTexture(5 + i * 23));

    this.drawScenery();
    this.zoneG = this.add.graphics().setDepth(60);
    this.beamG = this.add.graphics().setDepth(640).setBlendMode(Phaser.BlendModes.ADD);
    this.hpG = this.add.graphics().setDepth(700);
    this.ovG = this.add.graphics().setDepth(720);

    for (let i = 0; i < MAX_PROJ; i++) {
      const img = this.add.image(0, 0, 'tracer').setVisible(false).setDepth(620);
      this.projs.push({ img, active: false, t: 0, dur: 0, x0: 0, y0: 0, x1: 0, y1: 0, arc: 0, boom: false, spin: false, impact: 'none', trail: false, tint: 0xffffff });
    }
    for (let i = 0; i < MAX_FX; i++) {
      const img = this.add.image(0, 0, 'glow').setVisible(false).setDepth(660);
      this.fxs.push({ img, active: false, t: 0, dur: 0, vx: 0, vy: 0, g: 0, s0: 1, s1: 1, a0: 1, rot: 0 });
    }
    for (let i = 0; i < MAX_CORPSE; i++) {
      const img = this.add.image(0, 0, 'glow').setVisible(false).setDepth(300);
      this.corpses.push({ img, active: false, t: 0, dur: 0, vx: 0, vy: 0, g: 0, s0: 1, s1: 1, a0: 1, rot: 0 });
    }

    const cam = this.cameras.main;
    cam.setBackgroundColor(NEON.bg);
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
    const x0 = left - wing - 3 * T;
    const x1 = right + wing + 3 * T;
    const y0 = PY(FIELD_H + 9);
    const y1 = PY(-9);
    const G = 2; // texture px per world px
    const craters: [number, number, number][] = [];
    for (let i = 0; i < 12; i++) {
      const cy = RAMP0[1] + 1 + ((i * 37) % Math.max(1, Math.floor(RAMP1[0] - RAMP0[1] - 2)));
      craters.push([PX(0.8 + ((i * 53) % 64) / 10), PY(cy), 14 + ((i * 29) % 10) * 2.2]);
    }
    // the 3D-rendered battlefield (tools/render3d/field.py) replaces the painted ground and bases
    if (this.textures.exists('field3d')) {
      const f = FIELD3D;
      this.add.image(f.x0, f.y0, 'field3d').setOrigin(0, 0).setScale(1 / f.g).setDepth(5);
      this.gridG = this.add.graphics().setDepth(8);
      for (const side of [0, 1] as const) {
        this.baseMuzzle[side] = [f.muzzle[side][0] - PX(FIELD_W / 2), f.muzzle[side][1] - (side === 0 ? PY(-3.1) : PY(FIELD_H - 0.2))];
      }
      this.baseSize = [150, 110];
      void craters;
      return;
    }
    const key = 'ground';
    if (this.textures.exists(key)) this.textures.remove(key);
    const ct = this.textures.createCanvas(key, Math.ceil((x1 - x0) * G), Math.ceil((y1 - y0) * G))!;
    const ctx = ct.getContext();
    ctx.setTransform(G, 0, 0, G, -x0 * G, -y0 * G);
    paintGround(ctx, {
      x0, y0, x1, y1, left, right, wing, T, TV, HG,
      lowTop: PY(RAMP1[0]), lowBot: PY(RAMP0[1]),
      plat: [[PY(RAMP0[0]), PY(-9)], [PY(FIELD_H + 9), PY(RAMP1[1])]],
      ramp: [[PY(RAMP0[1]), PY(RAMP0[0])], [PY(RAMP1[1]), PY(RAMP1[0])]],
      craters,
    });
    ct.refresh();
    this.add.image(x0, y0, key).setOrigin(0, 0).setScale(1 / G).setDepth(5);
    void W;
    // the grid tiles (redrawn when cards change) sit on the plateaus
    this.gridG = this.add.graphics().setDepth(8);
    // bases on the back of each plateau
    for (const side of [0, 1] as const) {
      const b = baseArt(side, side === 0 ? NEON.you : NEON.foe);
      const bk = 'nbase' + side;
      if (this.textures.exists(bk)) this.textures.remove(bk);
      this.textures.addCanvas(bk, b.canvas);
      const by = side === 0 ? PY(-3.1) : PY(FIELD_H - 0.2);
      this.add.image(PX(FIELD_W / 2), by, bk).setOrigin(b.ox, b.oy).setScale(BASE_SCALE / NRES).setDepth(100 + by);
      this.baseMuzzle[side] = [b.muzzle[0] * BASE_SCALE, b.muzzle[1] * BASE_SCALE];
      this.baseSize = [b.w * BASE_SCALE, b.h * BASE_SCALE];
    }
  }
  private baseMuzzle: [[number, number], [number, number]] = [[0, 0], [0, 0]];
  private baseSize: [number, number] = [100, 100];

  /** Where each base's turret fires from (world px). */
  private turretMuzzle(side: 0 | 1): [number, number] {
    const y = side === 0 ? PY(-3.1) : PY(FIELD_H - 0.2);
    return [PX(FIELD_W / 2) + this.baseMuzzle[side][0], y + this.baseMuzzle[side][1]];
  }
  /** A point on a base's wall for shots that hit it. */
  private baseHitPoint(side: 0 | 1, id: number): [number, number] {
    if (this.textures.exists('field3d')) {
      const [bx, by] = FIELD3D.body[side];
      return [bx + (((id * 37) % 100) / 100 - 0.5) * 90, by + (((id * 53) % 100) / 100 - 0.5) * 40];
    }
    const y = side === 0 ? PY(-3.1) : PY(FIELD_H - 0.2);
    const [w, h] = this.baseSize;
    return [PX(FIELD_W / 2) + (((id * 37) % 100) / 100 - 0.5) * w * 0.6, y - (0.2 + ((id * 53) % 50) / 100) * h];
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
    const sig = JSON.stringify([this.placing, sim.sides.map((s) => s.cards.map((c) => [c.id, c.col, c.row])), sim.sides.map((s) => s.ranks)]);
    if (sig === this.gridSig) return;
    this.gridSig = sig;
    const g = this.gridG;
    g.clear();
    for (const side of [0, 1] as const) {
      const cards = sim.sides[side].cards;
      const taken = new Set<string>();
      const rankAt = new Map<string, number>();
      for (const c of cards) {
        const f = footprint(UNIT_BY_ID[c.typeId]);
        for (let dc = 0; dc < f; dc++) for (let dr = 0; dr < f; dr++) taken.add(`${c.col + dc},${c.row + dr}`);
        const rk = sim.rankOf(side, c.typeId);
        if (rk > 1) rankAt.set(`${c.col},${c.row}`, rk);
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
          const tc = TEAM_HEX[side];
          g.fillStyle(hot ? tc : 0x0c1024, hot ? 0.28 : occ ? 0.85 : 0.6);
          g.fillRoundedRect(x0, y0, x1 - x0, y1 - y0, 4);
          if (occ || hot) {
            g.lineStyle(5, tc, 0.18);
            g.strokeRoundedRect(x0, y0, x1 - x0, y1 - y0, 4);
          }
          g.lineStyle(occ ? 1.8 : 1.2, tc, occ ? 1 : hot ? 0.9 : 0.35);
          g.strokeRoundedRect(x0, y0, x1 - x0, y1 - y0, 4);
          // unit level: gold chevrons in the tile's near corner
          const rk = rankAt.get(`${col},${row}`) ?? 0;
          for (let i = 0; i < rk - 1; i++) {
            const bx = side === 0 ? x0 + 5 : x1 - 17;
            const by = (side === 0 ? y1 - 6 : y0 + 12) - i * 5;
            g.lineStyle(2.4, 0xffc23d, 1);
            g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + 6, by - 4); g.lineTo(bx + 12, by); g.strokePath();
          }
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
          .setPosition(PX(p.x), PY(p.y) + 4 - (def.flying ? FLY_LIFT * 0.5 : 0)).setScale((UNIT_SCALE / RES) * art.k).setAlpha(side === 0 ? 0.95 : 0.85)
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
  /** Device pixels per CSS pixel: the canvas renders at full phone resolution. */
  readonly dpr = Math.min(window.devicePixelRatio || 1, 3);

  private baseZoom() {
    const cam = this.cameras.main;
    return Math.min(1.25, cam.width / this.dpr / (FIELD_W * T + 2 * T + 20));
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
    const h = this.cameras.main.height / this.dpr;
    return PY(-2.7) - (h - this.insets.bottom - h / 2) / z;
  }
  private enemyCamY() {
    const z = this.zoomNow();
    const h = this.cameras.main.height / this.dpr;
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
      if (Math.abs(dy) > 8 * this.dpr || Math.abs(p.x - this.downAt.x) > 8 * this.dpr) this.downAt.moved = true;
      if (this.downAt.moved) {
        this.view = 'free';
        this.camY = this.clampCamY(this.downAt.camY - dy / (this.zoomNow() * this.dpr));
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
      const m3 = (UNITS3D as Record<string, Meta3D>)[typeId];
      if (m3 && this.textures.exists(`u3_${typeId}_${side}`)) {
        const k3 = `u3_${typeId}_${side}`;
        const tex = this.textures.get(k3);
        if (!tex.has('a0')) FRAMES.forEach((f, i) => tex.add(f, 0, i * m3.cellW, 0, m3.cellW, m3.cellH));
        a = { key: k3, ox: m3.ox, oy: m3.oy, top: m3.topPx / RES, animated: true, flip: false, k: RES / m3.res / UNIT_SCALE * 1.0 };
      } else if (hasTop(typeId)) {
        const sh = buildTopSheet(def, side, hero);
        if (this.textures.exists(key)) this.textures.remove(key);
        const tex = this.textures.addCanvas(key, sh.canvas)!;
        FRAMES.forEach((f, i) => tex.add(f, 0, i * sh.cellW, 0, sh.cellW, sh.cellH));
        a = { key, ox: sh.ox, oy: sh.oy, top: sh.top, animated: true, flip: false, k: RES / NRES };
      } else if (hasRig(typeId)) {
        const sh = buildSheet(def, side, hero);
        if (this.textures.exists(key)) this.textures.remove(key);
        const tex = this.textures.addCanvas(key, sh.canvas)!;
        FRAMES.forEach((f, i) => tex.add(f, 0, i * sh.cellW, 0, sh.cellW, sh.cellH));
        a = { key, ox: sh.ox, oy: sh.oy, top: sh.top, animated: true, flip: side === 1, k: 1 };
      } else {
        const r = unitArt(def, side, hero);
        if (this.textures.exists(key)) this.textures.remove(key);
        this.textures.addCanvas(key, r.canvas);
        a = { key, ox: r.ox, oy: r.oy, top: r.top, animated: false, flip: side === 1, k: 1 };
      }
      // a 3D unit whose strip is still loading gets the vector art for now, not cached
      if (!m3 || a.key.startsWith('u3_')) this.arts.set(key, a);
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
          const su = this.ctrl?.sim.byId.get(e.id);
          const tu = tb ? this.ctrl?.sim.byId.get(e.value) : undefined;
          const sa = su?.def.attack;
          this.spawnProj(e.dtype, from, to, !!sa && (!!sa.minRange || sa.range >= 6) && e.dtype === 'blast', tu ? tu.def.body : 'none', !!su && su.def.tier === 3, e.side as 0 | 1);
          if (e.dtype !== 'turret') sfx.shot(e.dtype);
          break;
        }
        case 'spark': {
          const [x, y] = [PX(e.x), PY(e.y) - 26];
          this.sparks(x, y, 3, 0xffe2a8);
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
            this.pendingDeaths.push({ x: e.x, y: e.y, typeId: e.typeId, side: e.side, big: e.big, lift: def.flying ? FLY_LIFT : 0, key: a.key, art: a });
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
          if (!this.lowFx) this.spawnFx('glow', PX(e.x), PY(e.y) - 30, 0, -30, 0, 0.6, 0.35, 0.15, 0.7, 0x7dffb0, 0, { add: true });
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

  /**
   * One shot. Rifles and cannons fire fast tracers with a muzzle flash that briefly lights the ground;
   * mortars lob a shell trailing smoke; energy weapons fire a glowing bolt. Hits spark on armour.
   */
  private spawnProj(dtype: string, from: [number, number], to: [number, number], lob: boolean, body: string, heavyGun: boolean, side: 0 | 1) {
    const p = this.projs.find((q) => !q.active);
    if (!p) return;
    const [x0, y0] = from;
    const [x1, y1] = to;
    const d = Math.hypot(x1 - x0, y1 - y0) / T;
    const ang = Math.atan2(y1 - y0, x1 - x0);
    p.active = true;
    p.t = 0;
    p.x0 = x0;
    p.y0 = y0;
    p.x1 = x1;
    p.y1 = y1;
    p.boom = false;
    p.spin = false;
    p.trail = false;
    p.arc = 0;
    p.impact = body === 'heavy' ? 'spark' : body === 'none' ? 'none' : 'dust';
    const img = p.img;
    img.setVisible(true).setAlpha(1).setRotation(ang).setBlendMode(Phaser.BlendModes.ADD).setOrigin(1, 0.5);
    let flashTint = 0xffc070;
    let flashSize = 0.45;
    if (dtype === 'turret' || (dtype === 'blast' && !lob)) {
      // cannon: heavy orange tracer, big flash
      img.setTexture('tracer').setScale(1.1, 1.6).setTint(0xffa040);
      p.tint = 0xffa040;
      p.dur = Math.max(0.08, d / 26);
      p.impact = 'spark';
      flashSize = dtype === 'turret' || heavyGun ? 1.1 : 0.8;
      if (dtype === 'turret') p.boom = true;
    } else if (dtype === 'blast') {
      // mortar / artillery: dark shell on a high arc with a smoke trail
      img.setTexture('shell').setScale(1.1).setTint(0xffffff).setBlendMode(Phaser.BlendModes.NORMAL).setOrigin(0.5);
      p.dur = 0.45 + d * 0.06;
      p.arc = Math.min(150, 40 + d * 20);
      p.boom = true;
      p.trail = true;
      p.impact = 'none';
      flashSize = 0.7;
    } else if (dtype === 'arcane') {
      // energy weapon: a glowing bolt in a colder colour
      const c = side === 0 ? 0x7ef6ff : 0xff7ad0;
      img.setTexture('bolt').setScale(0.9, 0.8).setTint(c);
      p.tint = c;
      p.dur = Math.max(0.1, d / 14);
      p.impact = 'zap';
      flashTint = c;
      flashSize = 0.5;
    } else {
      // rifles: thin pale-gold tracer
      img.setTexture('tracer').setScale(0.9, 1.0).setTint(0xffe0a0);
      p.tint = 0xffe0a0;
      p.dur = Math.max(0.07, d / 30);
    }
    if (!this.lowFx || flashSize >= 0.8 || Math.random() < 0.35) {
      this.spawnFx('flash', x0, y0, 0, 0, 0, 0.08, flashSize, flashSize * 1.1, 1, flashTint, 0, { add: true, depth: 650 });
      (this.fxs.find((f) => f.active && f.img.texture.key === 'flash' && f.t === 0) ?? { img: null })?.img?.setRotation(ang).setOrigin(0.15, 0.5);
      // the flash lights the ground around the shooter for a moment
      if (!this.lowFx) this.spawnFx('glow', x0, y0 + 22, 0, 0, 0, 0.08, flashSize * 2.2, flashSize * 2.4, 0.55, flashTint, 0, { add: true, depth: 58, sy: 0.45 });
    }
  }

  /** Hot sparks thrown off a hit on armour. */
  private sparks(x: number, y: number, n: number, tint: number) {
    if (this.lowFx) n = Math.min(n, 1);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const v = 140 + Math.random() * 160;
      this.spawnFx('spark', x, y, Math.cos(a) * v, Math.sin(a) * v, 600, 0.22 + Math.random() * 0.12, 0.7, 0.4, 1, tint, 0, { add: true, align: true, depth: 655 });
    }
    if (!this.lowFx) this.spawnFx('glow', x, y, 0, 0, 0, 0.07, 0.25, 0.4, 0.9, tint, 0, { add: true, depth: 655 });
  }

  /** Soft smoke puff. */
  private smoke(x: number, y: number, vx: number, vy: number, dur: number, s0: number, s1: number, a0: number, tint: number, delay = 0, depth = 662) {
    const k = `smoke${(this.frameNo + Math.floor(x + y)) & 3}`;
    this.spawnFx(k, x, y, vx, vy, -8, dur, s0, s1, a0, tint, (Math.random() - 0.5) * 0.6, { depth, delay, hold: 0.25, drag: 0.6 });
  }

  private spawnFx(key: string, x: number, y: number, vx: number, vy: number, g: number, dur: number, s0: number, s1: number, a0: number, tint = -1, rot = 0, o: FxOpt = {}) {
    const f = this.fxs.find((q) => !q.active);
    if (!f) return;
    f.active = true;
    f.t = -(o.delay ?? 0);
    f.align = o.align;
    f.sy = o.sy;
    f.hold = o.hold;
    f.drag = o.drag;
    f.frames = undefined;
    f.floor = undefined;
    f.rotMax = undefined;
    f.img.setBlendMode(o.add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL).setDepth(o.depth ?? 660).setOrigin(0.5);
    f.dur = dur;
    f.vx = vx;
    f.vy = vy;
    f.g = g;
    f.s0 = s0;
    f.s1 = s1;
    f.a0 = a0;
    f.rot = rot;
    f.img.setTexture(key).setPosition(x, y).setVisible(f.t >= 0).setScale(s0, s0 * (o.sy ?? 1)).setAlpha(a0).setRotation(0);
    if (tint >= 0) f.img.setTint(tint);
    else f.img.clearTint();
  }

  /** Shell or grenade burst: a flash, a short fireball, sparks and a slow column of smoke. */
  private explosion(x: number, y: number, r: number, color: number, big: boolean) {
    const s = 0.6 + r;
    const energy = color === 0x5fe8ff;
    this.spawnFx('glow', x, y + 8, 0, 0, 0, 0.18, 1.2 * s, 2 * s, 0.7, energy ? color : 0xffa040, 0, { add: true, depth: 58, sy: 0.45 });
    this.spawnFx('glow', x, y - 6, 0, 0, 0, 0.12, 0.6 * s, 1.1 * s, 0.75, energy ? 0xd8ffff : 0xffd8a0, 0, { add: true });
    if (energy) {
      this.sparks(x, y - 6, big ? 6 : 3, color);
      return;
    }
    const nf = this.lowFx ? 1 : big ? 4 : 2;
    for (let i = 0; i < nf; i++) {
      this.spawnFx(`fire${i % 3}`, x + (i - nf / 2) * 6 * s, y - 8, (i - nf / 2) * 20, -40, 0, 0.32 + i * 0.04, 0.45 * s, 0.9 * s, 0.7, 0xff6a20, 0, { add: true, hold: 0.3 });
    }
    this.sparks(x, y - 6, big ? 5 : 2, 0xffc070);
    const ns = this.lowFx ? 1 : big ? 4 : 2;
    for (let i = 0; i < ns; i++) this.smoke(x + (i - ns / 2) * 8, y - 12, (i - ns / 2) * 10, -26 - i * 6, 1.6 + i * 0.2, 0.35 * s, 1.0 * s, 0.75, 0x6a6460, 0.05 + i * 0.05);
    if (big && !this.lowFx) this.spawnFx('scorch', x, y + 4, 0, 0, 0, 5, 0.8 * s, 0.8 * s, 0.85, -1, 0, { depth: 57, hold: 0.8 });
  }

  /** Dust kicked up by a stomp or a pounce: sand-coloured smoke hugging the ground. */
  private dust(x: number, y: number, r: number, n: number) {
    if (this.lowFx) n = Math.min(n, 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.smoke(x + Math.cos(a) * 10, y - 4, Math.cos(a) * 70 * r, Math.sin(a) * 18 - 8, 0.9, 0.25, 0.7, 0.6, 0xb8a888);
    }
  }

  /**
   * Deaths, no gore and nothing cartoonish. People fall over (a rendered 4-frame fall) and lie for a moment;
   * vehicles burst into fire and smoke and leave a burnt wreck on a scorch mark; aircraft trail smoke,
   * spin down and crash.
   */
  private death(d: { x: number; y: number; typeId: string; side: 0 | 1; big: boolean; lift: number; key: string; art: Art }) {
    const x = PX(d.x);
    const y = PY(d.y) - d.lift;
    const gy = PY(d.y);
    const def = UNIT_BY_ID[d.typeId];
    const vehicle = !!def && def.body === 'heavy' && !this.textures.exists(`u3d_${d.typeId}_${d.side}`);
    const dieKey = `u3d_${d.typeId}_${d.side}`;
    const c = this.corpses.find((q) => !q.active);
    const a = d.art;
    const sc = (UNIT_SCALE / RES) * a.k;
    const s = d.big ? 1.5 : def && def.tier >= 2 ? 1.15 : 0.85;
    if (d.lift > 0) {
      // aircraft: smoke trail, spin down, crash and burn
      if (c) {
        this.startCorpse(c, d, x, y, sc);
        const fwd = d.side === 0 ? 1 : -1;
        c.dur = 0.9; c.vx = fwd * 50; c.vy = 30; c.g = 520; c.rot = fwd * 6; c.floor = gy; c.hold = 0.85;
        c.img.setTint(0x5a5050);
      }
      this.spawnFx('glow', x, y, 0, 0, 0, 0.12, 0.6 * s, 1 * s, 1, 0xffb060, 0, { add: true });
      this.sparks(x, y, 4, 0xffc070);
      const n = this.lowFx ? 2 : 5;
      for (let i = 0; i < n; i++) this.smoke(x + i * 5 * (d.side === 0 ? 1 : -1), y + i * (d.lift / n), 0, -10, 1.2, 0.2, 0.55, 0.7, 0x3a3634, i * 0.12);
      // impact on the road
      this.spawnFx('fire0', x, gy - 8, 0, -30, 0, 0.45, 0.5 * s, 0.9 * s, 1, 0xff8a30, 0, { add: true, delay: 0.55, hold: 0.3 });
      this.spawnFx('glow', x, gy + 6, 0, 0, 0, 0.25, 1.2 * s, 1.8 * s, 0.6, 0xffa040, 0, { add: true, depth: 58, sy: 0.45, delay: 0.55 });
      this.smoke(x, gy - 14, 0, -22, 1.8, 0.4 * s, 1.1 * s, 0.75, 0x3a3634, 0.6);
      return;
    }
    if (vehicle) {
      // burnt wreck: stays dark on a scorch mark while it burns, then fades
      if (c) {
        this.startCorpse(c, d, x, y, sc);
        c.dur = 4.5; c.vx = 0; c.vy = 0; c.g = 0; c.rot = 0; c.hold = 0.75;
        c.img.setTint(0x2e2a28);
      }
      this.spawnFx('scorch', x, gy + 2, 0, 0, 0, 6, 1.1 * s, 1.2 * s, 0.9, -1, 0, { depth: 57, hold: 0.8 });
      this.spawnFx('glow', x, gy, 0, 0, 0, 0.3, 1.6 * s, 2.6 * s, 0.8, 0xff9a40, 0, { add: true, depth: 58, sy: 0.45 });
      this.spawnFx('glow', x, y - 20, 0, 0, 0, 0.16, 0.8 * s, 1.6 * s, 1, 0xfff0c0, 0, { add: true });
      const nf = this.lowFx ? 2 : 5;
      for (let i = 0; i < nf; i++) {
        this.spawnFx(`fire${i % 3}`, x + (i - nf / 2) * 8 * s, y - 18, (i - nf / 2) * 25, -60 - i * 10, 0, 0.45, 0.6 * s, 1.2 * s, 0.75, 0xff6a20, 0, { add: true, hold: 0.3 });
      }
      // the wreck keeps burning
      if (!this.lowFx) for (let i = 0; i < 4; i++) this.spawnFx(`fire${i % 3}`, x + (i - 1.5) * 7, y - 12, 0, -20, 0, 0.7, 0.35 * s, 0.5 * s, 0.9, 0xff6a10, 0, { add: true, delay: 0.4 + i * 0.6, hold: 0.4 });
      const ns = this.lowFx ? 2 : 6;
      for (let i = 0; i < ns; i++) this.smoke(x + (i % 3 - 1) * 8, y - 24, 6, -34 - (i % 3) * 8, 2.4, 0.4 * s, 1.4 * s, 0.8, 0x2c2a2a, i * 0.35);
      if (!this.lowFx) for (let i = 0; i < 6; i++) {
        const ang = -Math.PI / 2 + (i - 2.5) * 0.5;
        this.spawnFx('debris', x, y - 20, Math.cos(ang) * 200, Math.sin(ang) * 260, 900, 0.7, 1.1, 0.9, 1, -1, 8, { align: false, depth: 300 });
      }
      this.sparks(x, y - 20, 6, 0xffc070);
      this.addShake(d.big ? 7 : 4);
      return;
    }
    // people, dogs and walking robots fall over and lie still for a moment
    if (c && (!this.lowFx || this.textures.exists(dieKey))) {
      this.startCorpse(c, d, x, y, sc);
      c.dur = 3; c.vx = 0; c.vy = 0; c.g = 0; c.rot = 0; c.hold = 0.75;
      if (this.textures.exists(dieKey)) {
        c.img.setTexture(dieKey, 0);
        c.frames = ['0', '1', '2', '3'];
        c.fps = 11;
      }
    }
    if (!this.lowFx) this.smoke(x, gy - 4, 0, -6, 0.8, 0.15, 0.4, 0.45, 0xb8a888, 0.25);
  }

  private startCorpse(c: Fx, d: { key: string; y: number; art: Art }, x: number, y: number, sc: number) {
    const a = d.art;
    c.active = true;
    c.t = 0;
    c.s0 = c.s1 = sc;
    c.a0 = 1;
    c.frames = undefined;
    c.floor = undefined;
    c.rotMax = undefined;
    c.align = false;
    c.sy = undefined;
    c.drag = undefined;
    c.img.setTexture(d.key, a.animated ? 'a0' : undefined).setOrigin(a.ox, a.oy).setFlipX(a.flip).setPosition(x, y).setScale(sc).setAlpha(1).setRotation(0)
      .setVisible(true).setDepth(99 + PY(d.y)).setBlendMode(Phaser.BlendModes.NORMAL).clearTint();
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
      // higher unit levels stand a little bigger with a wider team ring
      const rk = u.isHero || u.summoned ? 1 : sim.rankOf(u.side, u.def.id);
      const scale = (UNIT_SCALE / RES) * art.k * (u.isHero ? HERO.drawScale : 1) * (1 + 0.07 * (rk - 1));
      b.scale = scale;
      b.img.setPosition(ux + fwd * lunge, uz - b.lift + bob).setRotation(tilt).setScale(scale);
      b.img.setDepth((u.flying ? 400 : 100) + uz);
      b.shadow.setPosition(ux, uz + 2).setScale(UNIT_SCALE * (u.def.tier === 3 ? 1.4 : u.def.tier === 2 ? 0.9 : 0.62) * (u.flying ? 0.7 : 1) * (u.isHero ? 1.2 : 1) * (1 + 0.2 * (rk - 1)));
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
      hp.fillStyle(TEAM_HEX[u.side], 1);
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
      // rapid fire: short flickering tracer bursts rather than a solid line
      if ((this.frameNo + u.id) % 3 === 0) continue;
      const col = u.def.attack.type === 'arcane' ? (u.side === 0 ? 0x7ef6ff : 0xff7ad0) : u.def.attack.type === 'blast' ? 0xffa040 : 0xffd890;
      const k0 = ((this.frameNo * 0.37 + u.id * 0.61) % 1) * 0.6;
      const sx = x0 + (x1 - x0) * k0;
      const sy = y0 + (y1 - y0) * k0;
      const ex = x0 + (x1 - x0) * Math.min(1, k0 + 0.4);
      const ey = y0 + (y1 - y0) * Math.min(1, k0 + 0.4);
      bg.lineStyle(3, col, 0.25);
      bg.lineBetween(sx, sy, ex, ey);
      bg.lineStyle(1.2, 0xffffff, 0.85);
      bg.lineBetween(sx, sy, ex, ey);
      bg.fillStyle(col, 0.5);
      bg.fillCircle(x0, y0, 3 + (this.frameNo & 1) * 2);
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
      if (p.arc) p.img.setRotation(Math.atan2(y - p.img.y, x - p.img.x));
      p.img.setPosition(x, y);
      if (p.trail && !this.lowFx && (this.frameNo & 1) === 0) this.smoke(x, y, 0, -6, 0.6, 0.08, 0.22, 0.45, 0x9a948c);
      if (k >= 1) {
        p.active = false;
        p.img.setVisible(false);
        if (p.boom && !this.lowFx) this.spawnFx('glow', p.x1, p.y1, 0, 0, 0, 0.1, 0.3, 0.6, 1, 0xffc070, 0, { add: true });
        else if (p.impact === 'spark') this.sparks(p.x1, p.y1, 2, 0xffd890);
        else if (p.impact === 'zap' && !this.lowFx) this.spawnFx('glow', p.x1, p.y1, 0, 0, 0, 0.1, 0.25, 0.5, 1, p.tint, 0, { add: true });
        else if (p.impact === 'dust' && !this.lowFx && (this.frameNo & 3) === 0) this.smoke(p.x1, p.y1 + 6, 0, -10, 0.4, 0.06, 0.18, 0.4, 0xb8a888);
      }
    }
    for (const f of [...this.fxs, ...this.corpses]) {
      if (!f.active) continue;
      if (f.t < 0) {
        f.t += dt;
        if (f.t >= 0) f.img.setVisible(true);
        else continue;
      } else f.t += dt;
      const k = f.t / f.dur;
      if (k >= 1) {
        f.active = false;
        f.img.setVisible(false);
        continue;
      }
      if (f.frames) {
        const fi = Math.min(f.frames.length - 1, Math.floor(f.t * (f.fps ?? 10)));
        if (String(f.img.frame.name) !== f.frames[fi]) f.img.setFrame(Number.isNaN(+f.frames[fi]) ? f.frames[fi] : +f.frames[fi], false, false);
      }
      if (f.drag) f.vx *= 1 - Math.min(1, f.drag * dt);
      f.vy += f.g * dt;
      f.img.x += f.vx * dt;
      f.img.y += f.vy * dt;
      if (f.floor !== undefined && f.img.y > f.floor) {
        f.img.y = f.floor;
        f.vy = 0;
        f.vx *= 0.8;
      }
      if (f.align) f.img.rotation = Math.atan2(f.vy, f.vx);
      else f.img.rotation += f.rot * dt;
      if (f.rotMax !== undefined && Math.abs(f.img.rotation) > f.rotMax) f.img.rotation = Math.sign(f.img.rotation) * f.rotMax;
      const sc = f.s0 + (f.s1 - f.s0) * k;
      f.img.setScale(sc, sc * (f.sy ?? 1));
      const hold = f.hold ?? 0.6;
      f.img.setAlpha(f.a0 * (k < hold ? 1 : 1 - (k - hold) / (1 - hold)));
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
    cam.setZoom(z * this.dpr);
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
    b.shadow.setTint(TEAM_HEX[u.side]);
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
