import Phaser from 'phaser';
import { BASTION_DEPTH, ECON, FIELD_H, FIELD_W, HERO, SEARCH } from '../data/balance';
import { UNIT_BY_ID } from '../data/units';
import type { Controller } from '../game/controller';
import type { Sim } from '../sim/world';
import type { Unit } from '../sim/unit';
import { settings } from '../ui/settings';
import { sfx } from '../ui/audio';
import {
  bastionTexture, glowDot, PX, ringTexture, shadowTexture, SIDE_HEX, sparkTexture, streakTexture, TEX_RES, unitTexture,
} from './textures';

const W = FIELD_W * PX;
const H = FIELD_H * PX;
const wx = (x: number) => x * PX;
const wy = (y: number) => (FIELD_H - y) * PX;

interface Proj { img: Phaser.GameObjects.Image; active: boolean; t: number; dur: number; x0: number; y0: number; x1: number; y1: number; arc: number; boom: boolean; color: number }
interface Fx { img: Phaser.GameObjects.Image; active: boolean; t: number; dur: number; vx: number; vy: number; s0: number; s1: number; a0: number }
interface Body { img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image | null; key: string; seen: number; flashUntil: number; tag: Phaser.GameObjects.Text | null }

const MAX_PROJ = 360;
const MAX_FX = 300;

export interface Overlays { ranges: boolean; boxes: boolean; detect: boolean }

export class BattleScene extends Phaser.Scene {
  ctrl!: Controller;
  bodies = new Map<number, Body>();
  projs: Proj[] = [];
  fxs: Fx[] = [];
  hpG!: Phaser.GameObjects.Graphics;
  ovG!: Phaser.GameObjects.Graphics;
  beamG!: Phaser.GameObjects.Graphics;
  zoneG!: Phaser.GameObjects.Graphics;
  overlays: Overlays = { ranges: false, boxes: false, detect: false };
  frameNo = 0;
  followUntil = 0;
  userZoom = 1;
  focusY = FIELD_H / 2;
  private drag: { x: number; y: number; sy: number } | null = null;
  private pinch: { d: number; z: number } | null = null;
  private shake = 0;
  private fpsAvg = 60;
  lowFx = false;
  private texCache = new Set<string>();
  private pendingBursts: { x: number; y: number; color: number; big: boolean }[] = [];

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
    for (const p of this.projs) {
      p.active = false;
      p.img.setVisible(false);
    }
    ctrl.sinks.push(this);
  }

  create() {
    const tex = this.textures;
    tex.addCanvas('shadow', shadowTexture());
    tex.addCanvas('dotPierce', glowDot('#ffe9a8', 24));
    tex.addCanvas('dotBlast', glowDot('#ff9a3c', 32, '#fff3c0'));
    tex.addCanvas('dotArcane', glowDot('#c08cff', 32, '#f0e4ff'));
    tex.addCanvas('dotHeal', glowDot('#7dffb0', 24));
    tex.addCanvas('streak', streakTexture('#ffe08a'));
    tex.addCanvas('streakT0', streakTexture('#7fe4ff'));
    tex.addCanvas('streakT1', streakTexture('#ff8fa0'));
    tex.addCanvas('ring', ringTexture('#ffffff', 128, 4));
    tex.addCanvas('spark', sparkTexture());
    tex.addCanvas('bastion0', bastionTexture(0));
    tex.addCanvas('bastion1', bastionTexture(1));

    this.drawField();
    this.add.image(W / 2, H - (BASTION_DEPTH * PX) / 2 - 10 + 10, 'bastion0').setOrigin(0.5, 0.5).setDepth(5).setY(H - PX + 0);
    this.add.image(W / 2, PX, 'bastion1').setOrigin(0.5, 0.5).setDepth(5);
    this.zoneG = this.add.graphics().setDepth(8);
    this.beamG = this.add.graphics().setDepth(30).setBlendMode(Phaser.BlendModes.ADD);
    this.hpG = this.add.graphics().setDepth(40);
    this.ovG = this.add.graphics().setDepth(45);

    for (let i = 0; i < MAX_PROJ; i++) {
      const img = this.add.image(0, 0, 'dotPierce').setVisible(false).setDepth(32).setBlendMode(Phaser.BlendModes.ADD);
      this.projs.push({ img, active: false, t: 0, dur: 0, x0: 0, y0: 0, x1: 0, y1: 0, arc: 0, boom: false, color: 0 });
    }
    for (let i = 0; i < MAX_FX; i++) {
      const img = this.add.image(0, 0, 'dotBlast').setVisible(false).setDepth(34).setBlendMode(Phaser.BlendModes.ADD);
      this.fxs.push({ img, active: false, t: 0, dur: 0, vx: 0, vy: 0, s0: 1, s1: 1, a0: 1 });
    }

    const cam = this.cameras.main;
    cam.setBackgroundColor('#070a14');
    this.input.addPointer(1);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', () => this.onUp());
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      this.userZoom = Phaser.Math.Clamp(this.userZoom * (dy > 0 ? 0.9 : 1.1), this.minZoom(), 1.6);
    });
    this.scale.on('resize', () => this.layoutCamera());
    this.layoutCamera();
    if (this.ctrl) this.ctrl.sinks.push(this);
  }

  private drawField() {
    const g = this.add.graphics().setDepth(0);
    g.fillStyle(0x0b1022, 1);
    g.fillRect(0, 0, W, H);
    // formation zones
    g.fillStyle(0x3fd0ff, 0.05);
    g.fillRect(0, H - (BASTION_DEPTH + 10) * PX, W, 10 * PX);
    g.fillStyle(0xff4d6a, 0.05);
    g.fillRect(0, BASTION_DEPTH * PX, W, 10 * PX);
    g.lineStyle(1, 0x22305a, 0.6);
    for (let x = 0; x <= FIELD_W; x++) g.lineBetween(x * PX, 0, x * PX, H);
    for (let y = 0; y <= FIELD_H; y++) g.lineBetween(0, y * PX, W, y * PX);
    g.lineStyle(2, 0x4a5a9a, 0.7);
    g.lineBetween(0, H / 2, W, H / 2);
    // beacon
    g.lineStyle(3, 0xffd24a, 0.5);
    g.strokeCircle(W / 2, H / 2, ECON.beaconRadius * PX);
    g.fillStyle(0xffd24a, 0.06);
    g.fillCircle(W / 2, H / 2, ECON.beaconRadius * PX);
  }

  minZoom() {
    // whole field height visible
    const cam = this.cameras.main;
    const fit = cam.width / W;
    return Math.min(1, (cam.height / H) / fit);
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
    } else this.drag = { x: p.x, y: p.y, sy: this.focusY };
  }
  private onMove(p: Phaser.Input.Pointer) {
    const pts = this.input.manager.pointers.filter((q) => q.isDown);
    if (this.pinch && pts.length >= 2) {
      const [a, b] = pts;
      const d = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
      this.userZoom = Phaser.Math.Clamp(this.pinch.z * (d / Math.max(1, this.pinch.d)), this.minZoom(), 1.6);
      this.followUntil = this.time.now + 5000;
      return;
    }
    if (this.drag && p.isDown) {
      const z = this.cameras.main.zoom;
      const dy = (p.y - this.drag.y) / z / PX;
      if (Math.abs(p.y - this.drag.y) > 6) this.followUntil = this.time.now + 5000;
      this.focusY = Phaser.Math.Clamp(this.drag.sy + dy, 0, FIELD_H);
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

  // ───────────────────────────── events from sim ─────────────────────────────

  onSimEvents(sim: Sim): void {
    if (!this.sys || !this.sys.isActive()) return;
    for (let i = 0; i < sim.eventCount; i++) {
      const e = sim.events[i];
      switch (e.kind) {
        case 'shot': {
          if (e.fast) break; // drawn as beam
          const b = this.bodies.get(e.value);
          if (b) b.flashUntil = this.time.now + 70;
          this.spawnProj(e.dtype, e.side, e.x, e.y, e.x2, e.y2);
          if (e.dtype !== 'turret') sfx.shot(e.dtype);
          break;
        }
        case 'spark':
          this.spawnFx('spark', e.x, e.y, 0, 0, 0.25, 0.6, 1.0, 1);
          sfx.clink();
          break;
        case 'boom':
          this.spawnRing(e.x, e.y, e.radius, e.dtype === 'arcane' ? 0xc08cff : 0xff9a3c, e.big ? 0.4 : 0.3);
          if (e.dtype === 'blast') sfx.boom(e.big);
          break;
        case 'stomp':
          this.spawnRing(e.x, e.y, e.radius, 0xffcc66, 0.35);
          this.addShake(e.big ? 6 : 3);
          sfx.boom(true);
          break;
        case 'death': {
          const def = UNIT_BY_ID[e.typeId];
          const color = def ? Phaser.Display.Color.HexStringToColor(def.race === 'cog' ? '#ffb347' : def.race === 'bloom' ? '#6dff8a' : '#b48cff').color : 0xffffff;
          this.pendingBursts.push({ x: e.x, y: e.y, color, big: e.big });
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
          this.spawnFx('dotHeal', e.x, e.y, 0, -0.6, 0.6, 0.5, 0.3, 0.9);
          break;
        case 'pounce':
          this.spawnRing(e.x2, e.y2, 0.6, 0x6dff8a, 0.25);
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

  private spawnProj(dtype: string, side: 0 | 1, x0: number, y0: number, x1: number, y1: number) {
    const p = this.projs.find((q) => !q.active);
    if (!p) return;
    const d = Math.hypot(x1 - x0, y1 - y0);
    p.active = true;
    p.t = 0;
    p.x0 = wx(x0);
    p.y0 = wy(y0);
    p.x1 = wx(x1);
    p.y1 = wy(y1);
    p.boom = false;
    const img = p.img;
    img.setVisible(true).setAlpha(1);
    if (dtype === 'pierce' || dtype === 'turret') {
      img.setTexture(dtype === 'turret' ? (side === 0 ? 'streakT0' : 'streakT1') : 'streak');
      img.setScale(0.6, 0.6);
      p.dur = Math.max(0.06, d / 30);
      p.arc = 0;
      img.setRotation(Math.atan2(p.y1 - p.y0, p.x1 - p.x0) + Math.PI / 2);
    } else if (dtype === 'blast') {
      img.setTexture('dotBlast').setScale(0.55).setRotation(0);
      p.dur = 0.25 + d * 0.05;
      p.arc = Math.min(1.5, 0.3 + d * 0.2) * PX;
      p.boom = true;
      p.color = 0xff9a3c;
    } else {
      img.setTexture('dotArcane').setScale(0.6).setRotation(0);
      p.dur = Math.max(0.08, d / 12);
      p.arc = 0;
    }
  }

  private spawnFx(key: string, x: number, y: number, vx: number, vy: number, dur: number, s0: number, s1: number, a0: number, tint = -1) {
    const f = this.fxs.find((q) => !q.active);
    if (!f) return;
    f.active = true;
    f.t = 0;
    f.dur = dur;
    f.vx = vx * PX;
    f.vy = -vy * PX;
    f.s0 = s0;
    f.s1 = s1;
    f.a0 = a0;
    f.img.setTexture(key).setPosition(wx(x), wy(y)).setVisible(true).setScale(s0).setAlpha(a0);
    if (tint >= 0) f.img.setTint(tint);
    else f.img.clearTint();
  }

  private spawnRing(x: number, y: number, r: number, color: number, dur: number) {
    const s = (r * 2 * PX) / 120;
    this.spawnFx('ring', x, y, 0, 0, dur, s * 0.3, s, 0.9, color);
  }

  private burst(x: number, y: number, color: number, big: boolean) {
    const n = this.lowFx ? 3 : big ? 12 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + this.frameNo;
      const sp = (big ? 2.2 : 1.4) * (0.6 + ((i * 37) % 10) / 20);
      this.spawnFx('dotPierce', x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.45, big ? 0.8 : 0.5, 0.1, 1, color);
    }
    this.spawnRing(x, y, big ? 1.2 : 0.5, color, 0.3);
  }

  // ───────────────────────────── per frame ─────────────────────────────

  update(time: number, delta: number) {
    if (!this.ctrl) return;
    this.frameNo++;
    this.ctrl.frame(delta);
    const fps = 1000 / Math.max(1, delta);
    this.fpsAvg = this.fpsAvg * 0.95 + fps * 0.05;
    this.lowFx = this.fpsAvg < 45;
    const sim = this.ctrl.sim;
    const a = this.ctrl.alpha;
    const now = this.time.now;
    for (const b of this.pendingBursts) this.burst(b.x, b.y, b.color, b.big);
    this.pendingBursts.length = 0;

    // units
    const frame = this.frameNo;
    for (const u of sim.units) {
      if (!u.alive) continue;
      let b = this.bodies.get(u.id);
      const key = this.texKey(u);
      if (!b) {
        b = this.acquireBody(u, key);
        this.bodies.set(u.id, b);
      } else if (b.key !== key) {
        b.img.setTexture(key);
        b.key = key;
      }
      b.seen = frame;
      const x = wx(u.px + (u.x - u.px) * a);
      const y = wy(u.py + (u.y - u.py) * a);
      b.img.setPosition(x, y);
      b.img.setRotation(u.side === 0 ? 0 : Math.PI);
      const scale = (1 / TEX_RES) * (u.isHero ? HERO.drawScale : 1);
      b.img.setScale(scale);
      // cloak visuals
      let alpha = 1;
      if (u.cloaked) {
        if (u.side === 0) alpha = 0.5;
        else if (!sim.visibleTo(u, 0)) alpha = 0.1 + 0.07 * Math.sin(time / 120 + u.id);
        else alpha = 0.8;
      }
      b.img.setAlpha(alpha);
      if (b.flashUntil > now) b.img.setTint(0xffffff).setTintMode(Phaser.TintModes.ADD);
      else b.img.clearTint();
      if (b.shadow) b.shadow.setPosition(x + 10, y + 14).setAlpha(alpha * 0.8).setScale((u.r * 2.6 * PX) / 64);
      if (u.isHero) {
        if (!b.tag) b.tag = this.add.text(0, 0, u.heroName, { fontFamily: 'system-ui, sans-serif', fontSize: '11px', color: '#ffd24a', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 1).setDepth(42);
        b.tag.setPosition(x, y - u.r * PX * 1.4 - 6).setVisible(alpha > 0.3).setText(u.heroName);
      }
    }
    for (const [id, b] of this.bodies) {
      if (b.seen !== frame) {
        this.releaseBody(b);
        this.bodies.delete(id);
      }
    }

    // hp bars, beams, zones, overlays
    const hp = this.hpG;
    hp.clear();
    for (const u of sim.units) {
      if (!u.alive || u.hp >= u.maxHp - 0.01) continue;
      if (u.side === 1 && u.cloaked && !sim.visibleTo(u, 0)) continue;
      const b = this.bodies.get(u.id);
      if (!b) continue;
      const w = Math.max(16, u.r * 2 * PX);
      const x = b.img.x - w / 2;
      const y = b.img.y + u.r * PX + 3;
      hp.fillStyle(0x000000, 0.7);
      hp.fillRect(x - 1, y - 1, w + 2, 5);
      hp.fillStyle(u.side === 0 ? 0x3fd0ff : 0xff4d6a, 1);
      hp.fillRect(x, y, w * Math.max(0, u.hp / u.maxHp), 3);
    }
    const bg = this.beamG;
    bg.clear();
    for (const u of sim.units) {
      if (!u.alive || u.state !== 'attack' || !u.def.attack) continue;
      if (sim.attackInterval(u) >= 0.12) continue;
      const tx = u.target ? u.target.x : u.x;
      const ty = u.target ? u.target.y : u.side === 0 ? FIELD_H - BASTION_DEPTH : BASTION_DEPTH;
      const col = u.def.attack.type === 'arcane' ? 0xc08cff : u.def.attack.type === 'blast' ? 0xff9a3c : 0xffe08a;
      bg.lineStyle(4, col, 0.35);
      bg.lineBetween(wx(u.x), wy(u.y), wx(tx), wy(ty));
      bg.lineStyle(1.5, 0xffffff, 0.9);
      bg.lineBetween(wx(u.x), wy(u.y), wx(tx), wy(ty));
    }
    const zg = this.zoneG;
    zg.clear();
    for (const z of sim.zones) {
      if (!z.active) continue;
      zg.fillStyle(z.dps > 0 ? 0x9aff6a : 0x4ff0d0, z.dps > 0 ? 0.18 : 0.08);
      zg.fillCircle(wx(z.x), wy(z.y), z.r * PX);
    }
    // detector radar rings (always faint)
    zg.lineStyle(1, 0xffffff, 0.12);
    for (const u of sim.units) {
      if (!u.alive || !u.def.detector) continue;
      if (u.side === 1 && u.cloaked && !sim.visibleTo(u, 0)) continue;
      zg.lineStyle(1, u.snuffed ? 0x555555 : u.side === 0 ? 0x3fd0ff : 0xff4d6a, u.snuffed ? 0.15 : 0.22);
      zg.strokeCircle(wx(u.x), wy(u.y), u.def.detector * PX);
    }
    this.drawOverlays(sim);

    // projectiles
    const dt = delta / 1000;
    for (const p of this.projs) {
      if (!p.active) continue;
      p.t += dt * Math.min(this.ctrl.speed, 4);
      const k = Math.min(1, p.t / p.dur);
      const x = p.x0 + (p.x1 - p.x0) * k;
      const y = p.y0 + (p.y1 - p.y0) * k - p.arc * 4 * k * (1 - k);
      p.img.setPosition(x, y);
      if (k >= 1) {
        p.active = false;
        p.img.setVisible(false);
        if (p.boom && !this.lowFx) this.spawnFx('dotBlast', p.x1 / PX, FIELD_H - p.y1 / PX, 0, 0, 0.2, 0.4, 1.0, 0.9);
      }
    }
    for (const f of this.fxs) {
      if (!f.active) continue;
      f.t += dt;
      const k = f.t / f.dur;
      if (k >= 1) {
        f.active = false;
        f.img.setVisible(false);
        continue;
      }
      f.img.x += f.vx * dt;
      f.img.y += f.vy * dt;
      f.img.setScale(f.s0 + (f.s1 - f.s0) * k);
      f.img.setAlpha(f.a0 * (1 - k));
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
      const col = u.side === 0 ? 0x3fd0ff : 0xff4d6a;
      const a = u.def.attack;
      if (o.ranges && a) {
        g.lineStyle(1, col, 0.5);
        g.strokeCircle(wx(u.x), wy(u.y), (a.range + u.r) * PX);
        if (a.minRange) {
          g.lineStyle(1, 0xffffff, 0.3);
          g.strokeCircle(wx(u.x), wy(u.y), (a.minRange + u.r) * PX);
        }
      }
      if (o.boxes && a) {
        const fwd = Math.max(a.range + SEARCH.fwdExtra, SEARCH.fwdMin);
        const back = Math.max(a.range, SEARCH.backMin);
        const yA = u.y + u.dir * fwd;
        const yB = u.y - u.dir * back;
        g.lineStyle(1, col, 0.25);
        g.strokeRect(wx(u.x - SEARCH.side), wy(Math.max(yA, yB)), SEARCH.side * 2 * PX, Math.abs(yA - yB) * PX);
      }
      if (o.detect && u.def.detector) {
        g.lineStyle(2, 0xffffff, 0.5);
        g.strokeCircle(wx(u.x), wy(u.y), u.def.detector * PX);
      }
    }
  }

  private updateCamera(sim: Sim, dt: number) {
    const cam = this.cameras.main;
    const fit = cam.width / W;
    const z = fit * this.userZoom;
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
      if (f0 >= 0 && f1 <= FIELD_H) target = (f0 + f1) / 2;
      else if (f0 >= 0) target = f0;
      else if (f1 <= FIELD_H) target = f1;
      // bias slightly toward own side so your formation stays visible
      target -= 1.5;
      this.focusY += (target - this.focusY) * Math.min(1, dt * 1.5);
    }
    const viewH = cam.height / z / PX;
    const half = viewH / 2;
    // the HUD covers ~12% top and ~13% bottom of the screen: keep the focus in the visible band
    let fy = this.focusY;
    if (viewH >= FIELD_H) fy = FIELD_H / 2;
    else fy = Phaser.Math.Clamp(fy, half - 1.2, FIELD_H - half + 1.2);
    let sx = 0;
    let sy = 0;
    if (this.shake > 0.05) {
      sx = (Math.random() - 0.5) * this.shake;
      sy = (Math.random() - 0.5) * this.shake;
      this.shake *= Math.pow(0.02, dt);
    }
    cam.centerOn(W / 2 + sx, wy(fy) + sy);
  }

  private texKey(u: Unit): string {
    const key = `u_${u.def.id}_${u.side}_${u.isHero ? 1 : 0}`;
    if (!this.texCache.has(key)) {
      this.textures.addCanvas(key, unitTexture(u.def, u.side, u.isHero));
      this.texCache.add(key);
    }
    return key;
  }

  private bodyPool: Body[] = [];
  private acquireBody(u: Unit, key: string): Body {
    let b = this.bodyPool.pop();
    if (!b) {
      b = { img: this.add.image(0, 0, key).setDepth(20), shadow: null, key, seen: 0, flashUntil: 0, tag: null };
    } else {
      b.img.setTexture(key).setVisible(true);
      b.key = key;
    }
    b.img.setDepth(u.flying ? 26 : u.def.tier === 3 ? 18 : 20);
    if (u.flying) {
      if (!b.shadow) b.shadow = this.add.image(0, 0, 'shadow').setDepth(12);
      b.shadow.setVisible(true);
    } else if (b.shadow) b.shadow.setVisible(false);
    b.flashUntil = 0;
    return b;
  }
  private releaseBody(b: Body) {
    b.img.setVisible(false);
    b.shadow?.setVisible(false);
    if (b.tag) {
      b.tag.destroy();
      b.tag = null;
    }
    this.bodyPool.push(b);
  }

  sideColor(side: 0 | 1) {
    return SIDE_HEX[side];
  }
}
