import Phaser from 'phaser';
import { BASTION_DEPTH, FIELD_H, FIELD_W, HERO, SEARCH } from '../data/balance';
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
const UNIT_SCALE = 1.5;
const FLY = 62; // fallback height of flyers' bodies
/** Flyers float this much higher than their art already sits, so they clear the ground army's heads. */
const FLY_LIFT = 34;
const L = FIELD_H * LX;
const GROUND_FRONT = FIELD_W * DZ;
const sx = (y: number) => y * LX;
const sz = (x: number) => x * DZ;
/** On-screen cell size (CSS px) at zoom 1: about 11 cells across a portrait iPhone. */
const CELL_SCREEN = 42;

interface Proj { img: Phaser.GameObjects.Image; active: boolean; t: number; dur: number; x0: number; y0: number; x1: number; y1: number; arc: number; boom: boolean; spin: boolean }
interface Fx { img: Phaser.GameObjects.Image; active: boolean; t: number; dur: number; vx: number; vy: number; g: number; s0: number; s1: number; a0: number; rot: number; floor?: number; rotMax?: number }
interface Body {
  img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image; key: string; seen: number; flashUntil: number; lungeAt: number;
  tag: Phaser.GameObjects.Text | null; top: number; lift: number; scale: number; side: 0 | 1;
}
interface Art { key: string; ox: number; oy: number; top: number; animated: boolean }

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
    tex.addCanvas('sky', warSkyTexture());
    tex.addCanvas('hillsFar', skylineTexture('#8c93a3', 120, 5, false));
    tex.addCanvas('hillsMid', skylineTexture('#76706a', 200, 9, true));
    tex.addCanvas('smoke', smokeColumnTexture());
    tex.addCanvas('frontline', frontlineTexture());
    tex.addCanvas('backline', backlineTexture());
    tex.addCanvas('crater', craterTexture());
    tex.addCanvas('cloud', cloudTexture());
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
    cam.setBackgroundColor('#a3a3a8');
    this.input.addPointer(1);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', () => this.onUp());
    this.input.on('wheel', (_p: unknown, _o: unknown, dx: number, dy: number) => {
      if (Math.abs(dx) > Math.abs(dy)) {
        this.focusY = Phaser.Math.Clamp(this.focusY + dx / 40, 0, FIELD_H);
        this.followUntil = this.time.now + 5000;
      } else this.userZoom = Phaser.Math.Clamp(this.userZoom * (dy > 0 ? 0.9 : 1.1), this.minZoom(), 1.8);
    });
    this.scale.on('resize', () => this.layoutCamera());
    this.layoutCamera();
    if (this.ctrl) this.ctrl.sinks.push(this);
  }

  private drawScenery() {
    const span = L + 6000;
    this.add.image(-3000, -3200, 'sky').setOrigin(0, 0).setDisplaySize(span, 3200 + 120).setDepth(0);
    for (let i = 0; i < 9; i++) {
      const img = this.add.image(-600 + i * 380, -360 - ((i * 71) % 5) * 45, 'cloud').setDepth(1).setScrollFactor(0.2, 1).setAlpha(0.55).setTint(0x9a948e);
      img.setScale(0.9 + ((i * 37) % 10) / 15, 0.6 + ((i * 37) % 10) / 30);
      this.clouds.push({ img, v: 4 + ((i * 13) % 7) });
    }
    for (let x = -3000; x < L + 3000; x += 1022) {
      this.add.image(x, -420, 'hillsFar').setOrigin(0, 0).setDepth(2).setScrollFactor(0.35, 1);
      this.add.image(x, -350, 'hillsMid').setOrigin(0, 0).setDepth(3).setScrollFactor(0.65, 1);
    }
    // smoke columns rising behind the lines
    for (let i = 0; i < 7; i++) {
      const sm = this.add.image(-400 + i * 520 + ((i * 131) % 200), -40, 'smoke').setOrigin(0.5, 1).setDepth(2.5).setScrollFactor(0.5, 1);
      sm.setTint(i % 3 ? 0x3e3a38 : 0x5e5a56).setAlpha(0.9).setScale(0.55 + ((i * 53) % 10) / 30);
    }

    const g = this.add.graphics().setDepth(10);
    // scorched field
    g.fillStyle(0x8a8455, 1);
    g.fillRect(-3000, -60, span, GROUND_FRONT + 120);
    g.lineStyle(6, 0x5e5a3a, 1);
    g.lineBetween(-3000, -60, span, -60);
    // asphalt road the armies fight on
    g.fillStyle(0x6f6c68, 1);
    g.fillRect(-3000, -18, span, GROUND_FRONT + 30);
    g.fillStyle(0x64615d, 1);
    for (let x = -3000; x < span; x += 70) g.fillRect(x + ((x * 7) % 40), GROUND_FRONT * 0.5 + ((x * 13) % 70) - 35, 26, 3);
    // faded centre line
    g.fillStyle(0xcfc49a, 0.7);
    for (let x = -3000; x < span; x += 90) g.fillRect(x, GROUND_FRONT * 0.5 - 2, 46, 5);
    g.lineStyle(4, 0x4c4a47, 1);
    g.lineBetween(-3000, -18, span, -18);
    g.lineBetween(-3000, GROUND_FRONT + 12, span, GROUND_FRONT + 12);
    // front edge: churned earth
    g.fillStyle(0x7d7650, 1);
    g.fillRect(-3000, GROUND_FRONT + 12, span, 48);
    g.fillStyle(0x5b4a3a, 1);
    g.fillRect(-3000, GROUND_FRONT + 60, span, 3000);
    g.lineStyle(6, 0x1d1530, 0.8);
    g.lineBetween(-3000, GROUND_FRONT + 60, span, GROUND_FRONT + 60);
    g.fillStyle(0x4a3c30, 1);
    for (let x = -3000; x < span; x += 90) g.fillRoundedRect(x + ((x * 11) % 50), GROUND_FRONT + 150 + ((x * 7) % 80), 46, 20, 8);
    // craters on the road
    for (let i = 0; i < 14; i++) {
      const cx = sx(4 + ((i * 37) % (FIELD_H - 8)));
      this.add.image(cx, 10 + ((i * 53) % Math.max(1, GROUND_FRONT - 20)), 'crater').setDepth(11).setScale(0.35 + ((i * 29) % 10) / 40).setAlpha(0.8);
    }
    // barriers behind the road, sandbags and wire in front of it
    for (let x = -3000; x < L + 3000; x += 1024) {
      this.add.image(x, -10, 'backline').setOrigin(0, 1).setDepth(9);
      this.add.image(x, GROUND_FRONT + 92, 'frontline').setOrigin(0, 1).setDepth(900);
    }

    // formation zones: faint team tint on the road
    g.fillStyle(TEAM_HEX[0], 0.1);
    g.fillRect(sx(BASTION_DEPTH), -18, 10 * LX, GROUND_FRONT + 30);
    g.fillStyle(TEAM_HEX[1], 0.1);
    g.fillRect(sx(FIELD_H - BASTION_DEPTH - 10), -18, 10 * LX, GROUND_FRONT + 30);
    // forts
    this.add.image(sx(1) - 40, GROUND_FRONT * 0.55, 'fort0').setOrigin(0.5, 1).setScale(1 / RES).setDepth(95);
    this.add.image(sx(FIELD_H - 1) + 40, GROUND_FRONT * 0.55, 'fort1').setOrigin(0.5, 1).setScale(1 / RES).setFlipX(true).setDepth(95);
  }

  private baseZoom() {
    return CELL_SCREEN / LX;
  }

  minZoom() {
    // whole lane fits the screen width
    const cam = this.cameras.main;
    return Math.min(1, cam.width / (L + 200) / this.baseZoom());
  }

  layoutCamera() {
    const cam = this.cameras.main;
    cam.setSize(this.scale.width, this.scale.height);
  }

  private onDown(p: Phaser.Input.Pointer) {
    const pts = this.input.manager.pointers.filter((q) => q.isDown);
    if (pts.length >= 2) {
      const [a, b] = pts;
      this.pinch = { d: Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y), z: this.userZoom };
      this.drag = null;
    } else this.drag = { x: p.x, sy: this.focusY };
  }
  private onMove(p: Phaser.Input.Pointer) {
    const pts = this.input.manager.pointers.filter((q) => q.isDown);
    if (this.pinch && pts.length >= 2) {
      const [a, b] = pts;
      const d = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
      this.userZoom = Phaser.Math.Clamp(this.pinch.z * (d / Math.max(1, this.pinch.d)), this.minZoom(), 1.8);
      this.followUntil = this.time.now + 5000;
      return;
    }
    if (this.drag && p.isDown) {
      const z = this.cameras.main.zoom;
      const dx = (p.x - this.drag.x) / z / LX;
      if (Math.abs(p.x - this.drag.x) > 6) this.followUntil = this.time.now + 5000;
      this.focusY = Phaser.Math.Clamp(this.drag.sy - dx, 0, FIELD_H);
    }
  }
  private onUp() {
    this.drag = null;
    this.pinch = null;
  }

  recenter() {
    this.followUntil = 0;
    this.userZoom = 1;
  }

  // ───────────────────────────── art cache ─────────────────────────────

  private art(typeId: string, side: 0 | 1, hero: boolean): Art {
    const key = `s_${typeId}_${side}_${hero ? 1 : 0}`;
    let a = this.arts.get(key);
    if (!a) {
      const def = UNIT_BY_ID[typeId];
      if (hasRig(typeId)) {
        const sh = buildSheet(def, side, hero);
        const tex = this.textures.addCanvas(key, sh.canvas)!;
        FRAMES.forEach((f, i) => tex.add(f, 0, i * sh.cellW, 0, sh.cellW, sh.cellH));
        a = { key, ox: sh.ox, oy: sh.oy, top: sh.top, animated: true };
      } else {
        const r = unitArt(def, side, hero);
        this.textures.addCanvas(key, r.canvas);
        a = { key, ox: r.ox, oy: r.oy, top: r.top, animated: false };
      }
      this.arts.set(key, a);
    }
    return a;
  }

  // ───────────────────────────── events from sim ─────────────────────────────

  /** Screen point of a unit's chest, from sim coordinates. */
  private chest(x: number, y: number, id: number, fallbackFlying: boolean): [number, number] {
    const b = this.bodies.get(id);
    if (b) return [sx(y), sz(x) - b.lift - b.top * b.scale * RES * 0.5];
    return [sx(y), sz(x) - (fallbackFlying ? FLY : 22)];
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
            from = [e.side === 0 ? sx(1) + 10 : sx(FIELD_H - 1) - 10, GROUND_FRONT * 0.55 - 255];
          } else from = this.chest(e.x, e.y, e.id, false);
          let to: [number, number];
          if (e.dtype === 'turret') to = [sx(e.y2), sz(e.x2) - 22];
          else if (e.value === 0 && !tb) {
            // shot at a Bastion: aim at the fort wall
            to = [sx(e.y2), GROUND_FRONT * 0.55 - 110 - ((e.id * 37) % 60)];
          } else to = tb ? this.chest(e.x2, e.y2, e.value, e.big) : [sx(e.y2), sz(e.x2) - (e.big ? FLY : 0) - 22];
          this.spawnProj(e.dtype, from, to);
          if (e.dtype !== 'turret') sfx.shot(e.dtype);
          break;
        }
        case 'spark': {
          const [x, y] = [sx(e.y), sz(e.x) - 26];
          this.spawnFx('pow', x, y, 0, 0, 0, 0.2, 0.12, 0.3, 1, 0xdde4ff);
          sfx.clink();
          break;
        }
        case 'boom': {
          const col = e.dtype === 'arcane' ? 0x5fe8ff : 0xff9a3c;
          this.explosion(sx(e.y), sz(e.x) - 10, e.radius, col, e.big);
          if (e.dtype === 'blast') sfx.boom(e.big);
          break;
        }
        case 'stomp':
          this.dust(sx(e.y), sz(e.x), e.radius, 10);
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
          this.spawnFx('puff', sx(e.y), sz(e.x) - 40, 0, -40, 0, 0.6, 0.18, 0.08, 0.9, 0x7dffb0);
          break;
        case 'pounce':
          this.dust(sx(e.y2), sz(e.x2), 0.6, 5);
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
    const d = Math.hypot(x1 - x0, y1 - y0) / LX;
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
    const x = sx(d.y);
    const y = sz(d.x) - d.lift;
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
      c.img.setTexture(d.key, a.animated ? 'a0' : undefined).setOrigin(a.ox, a.oy).setFlipX(d.side === 1).setPosition(x, y).setScale(UNIT_SCALE / RES).setAlpha(1).setRotation(0).setVisible(true).setDepth(99 + sz(d.x));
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
      const ux = sx(u.py + (u.y - u.py) * a);
      const uz = sz(u.px + (u.x - u.px) * a);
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
      const [x1, y1] = u.target ? this.chest(u.target.x, u.target.y, u.target.id, u.target.flying) : [sx(u.side === 0 ? FIELD_H - BASTION_DEPTH : BASTION_DEPTH), GROUND_FRONT * 0.55 - 120];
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
      zg.fillEllipse(sx(z.y), sz(z.x), z.r * 2 * LX, z.r * 2 * DZ * 1.6);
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
    for (const c of this.clouds) {
      c.img.x += c.v * dt;
      if (c.img.x > L + 2000) c.img.x = -1500;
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
        g.strokeEllipse(sx(u.y), sz(u.x), (a.range + u.r) * 2 * LX, (a.range + u.r) * 2 * DZ);
        if (a.minRange) {
          g.lineStyle(2, 0xffffff, 0.5);
          g.strokeEllipse(sx(u.y), sz(u.x), (a.minRange + u.r) * 2 * LX, (a.minRange + u.r) * 2 * DZ);
        }
      }
      if (o.boxes && a) {
        const fwd = Math.max(a.range + SEARCH.fwdExtra, SEARCH.fwdMin);
        const back = Math.max(a.range, SEARCH.backMin);
        const yA = u.y + u.dir * fwd;
        const yB = u.y - u.dir * back;
        g.lineStyle(2, col, 0.4);
        g.strokeRect(sx(Math.min(yA, yB)), sz(u.x - SEARCH.side), Math.abs(yA - yB) * LX, SEARCH.side * 2 * DZ);
      }
      if (o.detect && u.def.detector) {
        g.lineStyle(3, 0xffffff, 0.7);
        g.strokeEllipse(sx(u.y), sz(u.x), u.def.detector * 2 * LX, u.def.detector * 2 * DZ);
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
    const z = this.baseZoom() * this.userZoom * this.massZoom;
    cam.setZoom(z);
    if (this.time.now > this.followUntil) {
      // follow the fight: midpoint between the most advanced units of each side
      let f0 = -1;
      let f1 = FIELD_H + 1;
      for (const u of sim.units) {
        if (!u.alive || u.summoned) continue;
        if (u.side === 0) f0 = Math.max(f0, u.y);
        else f1 = Math.min(f1, u.y);
      }
      let target = FIELD_H / 2;
      if (f0 >= 0 && f1 <= FIELD_H) target = f1 < FIELD_H / 2 || f0 > f1 ? f1 + 1.5 : (f0 + f1) / 2; // enemies near your base: watch them
      else if (f0 >= 0) target = f0;
      else if (f1 <= FIELD_H) target = f1;
      target -= 1; // keep a little more of your own side in view
      this.focusY += (target - this.focusY) * Math.min(1, dt * 1.5);
    }
    const viewW = (cam.width - this.rightInset) / z / LX;
    const half = viewW / 2;
    let fy = this.focusY;
    if (viewW >= FIELD_H + 4) fy = FIELD_H / 2;
    else fy = Phaser.Math.Clamp(fy, half - 3, FIELD_H - half + 3);
    let jx = 0;
    let jy = 0;
    if (this.shake > 0.05) {
      jx = (Math.random() - 0.5) * this.shake;
      jy = (Math.random() - 0.5) * this.shake;
      this.shake *= Math.pow(0.02, dt);
    }
    // put the middle of the road at 64% of the screen height (the HUD sits on top, the bar at the bottom)
    const cy = GROUND_FRONT / 2 - 0.14 * (cam.height / z);
    cam.centerOn(sx(fy) + this.rightInset / 2 / z + jx, cy + jy);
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
    b.img.setOrigin(art.ox, art.oy).setFlipX(u.side === 1);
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
