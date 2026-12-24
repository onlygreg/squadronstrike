import Phaser from 'phaser';
import { autoSpot, type Difficulty } from '../ai/bot';
import { BASTION, BODY_NAME, DMG_NAME, DAMAGE_TABLE, BASE_ARMOUR, T3_ARMOUR_BONUS, RACE_NUMBERS, UPGRADE, HERO, AUTO_TECH, RANK } from '../data/balance';
import { RACES, RACE_IDS } from '../data/races';
import { PHASE1_UNITS, TAG_LABEL, UNIT_BY_ID, unitTags } from '../data/units';
import type { Body, RaceId } from '../data/types';
import { Controller } from '../game/controller';
import { BattleScene } from '../render/BattleScene';
import { fmt, gold, investCost, promoteCost, sellRefund, type Track, TRACKS } from '../sim/economy';
import type { CmdResult } from '../sim/world';
import { sfx } from './audio';
import { clear, h, longPress, patch, toast } from './dom';
import { iconUrl } from './icons';
import { cellAt, footprint } from '../sim/grid';
import { LabTools } from './lab';
import { deleteSave, listSaves, saveFormation } from './saves';
import { setFpsCounter } from './fps';
import { saveSettings, settings } from './settings';
import { Sheet } from './sheet';
import { Tips } from './tips';

const TRACK_LABEL: Record<Track, string> = { atk: 'Attack', arm: 'Armour', spd: 'Speed', hp: 'HP' };

/** Line icons for the HUD, drawn as inline SVG so they match the neon style (no emoji). */
const svg = (d: string) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter">${d}</svg>`;
const ICON = {
  sound: svg('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>'),
  muted: svg('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9l5 6M21 9l-5 6"/>'),
  menu: svg('<path d="M4 6h16M4 12h16M4 18h10"/>'),
  pause: svg('<path d="M8 5v14M16 5v14"/>'),
  play: svg('<path d="M7 5l12 7-12 7z"/>'),
};

export class App {
  ui: HTMLElement;
  game!: Phaser.Game;
  scene!: BattleScene;
  ctrl: Controller | null = null;
  sheet: Sheet;
  tips: Tips;
  lab: LabTools | null = null;
  private hud!: HTMLDivElement;
  private bottom!: HTMLDivElement;
  private modal: HTMLDivElement | null = null;
  private modalRefresh: (() => void) | null = null;
  private ended = false;
  private lastDifficulty: Difficulty = 'Normal';

  constructor() {
    setFpsCounter(settings.fps);
    this.ui = document.getElementById('ui')!;
    this.sheet = new Sheet(this);
    this.tips = new Tips(this);
    this.scene = new BattleScene();
    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'game',
      backgroundColor: '#070a14',
      // render at the phone's real pixel density so art stays sharp
      scale: { mode: Phaser.Scale.NONE, width: window.innerWidth * this.scene.dpr, height: window.innerHeight * this.scene.dpr, zoom: 1 / this.scene.dpr },
      render: { antialias: true, pixelArt: false },
      input: { activePointers: 3 },
      scene: [this.scene],
      fps: { target: 60 },
    });
    window.addEventListener('resize', () => {
      const d = this.scene.dpr;
      this.game.scale.resize(window.innerWidth * d, window.innerHeight * d);
      this.game.scale.setZoom(1 / d);
    });
    window.setInterval(() => this.tick(), 200);
    document.addEventListener('pointerdown', () => sfx.unlock(), { capture: true });
    this.showMenu();
  }

  /** Run a command; refreshes UI. */
  cmd(fn: () => CmdResult): CmdResult {
    const r = fn();
    this.refresh();
    return r;
  }

  refresh() {
    this.renderHud();
    this.sheet.render();
    this.modalRefresh?.();
  }

  private tick() {
    if (!this.ctrl) return;
    this.renderHud();
    this.sheet.render();
    this.lab?.tick();
    if (this.ctrl.sim.winner !== -1 && !this.ended) this.showEnd();
    if (this.ctrl.mode === 'match') this.tips.check(this.ctrl.sim);
  }

  // ───────────────────────────── menu ─────────────────────────────

  private army: RaceId = (localStorage.getItem('rf.army') as RaceId) || 'cog';

  showMenu() {
    this.teardown();
    const armies = h('div', { class: 'armies' });
    const drawArmies = () => {
      clear(armies);
      for (const r of RACE_IDS) {
        const race = RACES[r];
        const pick = ARMY_ICON[r];
        armies.append(h('button', { class: 'army' + (r === this.army ? ' on' : ''), onclick: () => { this.army = r; localStorage.setItem('rf.army', r); drawArmies(); } },
          h('img', { src: iconUrl(pick, 0) }),
          h('div', {}, h('b', {}, race.name), h('small', {}, ARMY_BLURB[r]))));
      }
    };
    drawArmies();
    const menu = h('div', { id: 'menu' },
      h('h1', {}, 'SQUADRON STRIKE'),
      h('div', { class: 'tag' }, 'Send troops. Grow your army. Destroy the enemy base.'),
      h('h3', { class: 'mh' }, '1. Choose your army'),
      armies,
      h('h3', { class: 'mh' }, '2. Choose difficulty and play'),
      h('div', { class: 'group' }, ...(['Easy', 'Normal', 'Hard'] as Difficulty[]).map((d) => h('button', { class: d === 'Normal' ? 'primary' : '', onclick: () => this.startMatch(d) }, d))),
      h('div', { class: 'howto', html: '<b>How to play.</b> Pick a unit at the bottom, then tap a tile on your grid to place it. Every 20 seconds your whole army sends a fresh copy of each unit, and survivors keep fighting, so your army keeps growing. Stronger units unlock at waves 5 and 10. Watch the strength bar at the top to see who is winning.' }),
      h('div', { class: 'group small' },
        h('button', { class: settings.muted ? '' : 'on', onclick: (e: Event) => { settings.muted = !settings.muted; saveSettings(); (e.target as HTMLElement).classList.toggle('on', !settings.muted); (e.target as HTMLElement).textContent = settings.muted ? 'Sound off' : 'Sound on'; } }, settings.muted ? 'Sound off' : 'Sound on'),
        h('button', { class: settings.fps ? 'on' : '', onclick: (e: Event) => { settings.fps = !settings.fps; saveSettings(); setFpsCounter(settings.fps); (e.target as HTMLElement).classList.toggle('on', settings.fps); } }, 'FPS'),
        h('button', { onclick: () => this.startLab() }, 'Lab')),
    );
    this.ui.append(menu);
  }

  private teardown() {
    this.closeModal();
    this.sheet.toggle(false);
    this.ui.querySelectorAll('#menu, #hud, #bottombar, #labbar, .tip').forEach((e) => e.remove());
    this.tips.stop();
    this.lab?.destroy();
    this.lab = null;
    this.ended = false;
  }

  startMatch(d: Difficulty) {
    this.teardown();
    sfx.unlock();
    this.lastDifficulty = d;
    this.ctrl = new Controller('match', { difficulty: d, army: this.army });
    const ctrl = this.ctrl;
    ctrl.paused = true;
    const loading = setTimeout(() => toast('Loading armies…', 4000), 250);
    this.scene.useArmies(ctrl.armies, () => { clearTimeout(loading); if (this.ctrl === ctrl) ctrl.paused = false; });
    this.scene.setController(this.ctrl);
    this.scene.recenter();
    this.selected = null;
    this.scene.placing = null;
    this.scene.onTileTap = (c, r) => this.tileTap(c, r);
    this.buildHud();
    this.buildBottom();
    this.tips.start();
    toast(`${RACES[this.ctrl.armies[0]].name} vs ${RACES[this.ctrl.armies[1]].name}`, 2500);
  }

  startLab() {
    this.teardown();
    sfx.unlock();
    this.ctrl = new Controller('lab', { seed: 1 });
    this.scene.useArmies(null, () => {});
    this.scene.setController(this.ctrl);
    this.scene.recenter();
    this.buildHud();
    this.ui.append(this.sheet.el);
    this.sheet.editSide = 0;
    this.sheet.tab = 'mine';
    this.lab = new LabTools(this);
    this.sheet.toggle(true);
  }

  // ───────────────────────────── HUD ─────────────────────────────

  private buildHud() {
    this.hud = h('div', { id: 'hud' });
    this.ui.append(this.hud);
    this.renderHud();
  }

  private renderHud() {
    if (!this.ctrl || !this.hud) return;
    const sim = this.ctrl.sim;
    const me = sim.sides[0];
    const foe = sim.sides[1];
    const lab = this.ctrl.mode === 'lab';
    const kids: (Node | null)[] = [];
    const bar = (cls: string, hp: number, label: string) => {
      const pct = Math.max(0, hp / BASTION.hp);
      return h('div', { class: `bar ${cls}` }, h('i', { style: { transform: `scaleX(${pct})` } }), h('span', {}, `${label} ${fmt(Math.max(0, hp))}`));
    };
    const income = (100 + 8 * (sim.wave + 1) + 15 * me.investCount + (sim.beaconHolder === 0 ? 20 : 0)) * me.incomeMult;
    kids.push(
      h('div', { class: 'row' },
        bar('red', foe.bastionHp, lab ? 'Red' : 'Enemy'),
        h('button', { class: 'iconbtn', onclick: () => { settings.muted = !settings.muted; saveSettings(); this.renderHud(); }, 'aria-label': 'Mute', html: settings.muted ? ICON.muted : ICON.sound }),
        h('button', { class: 'iconbtn', onclick: () => this.confirmMenu(), 'aria-label': 'Menu', html: ICON.menu })),
      h('div', { class: 'row', style: { marginTop: '4px' } },
        bar('blue', me.bastionHp, lab ? 'Blue' : 'You'),
        h('span', { class: 'stat gold' }, lab ? '∞' : gold(me.gold)),
        lab ? null : h('span', { class: 'stat', style: { color: '#9fe' } }, `+${Math.round(income)}`),
        h('span', { class: 'stat wave' }, `W${sim.wave + 1} ${Math.ceil(sim.timeToWave)}s`),
        lab ? null : h('button', { class: 'iconbtn sm', onclick: () => { this.ctrl!.paused = !this.ctrl!.paused; this.renderHud(); }, 'aria-label': 'Pause', html: this.ctrl.paused ? ICON.play : ICON.pause }),
        lab ? null : h('button', { class: 'iconbtn sm', onclick: () => { const c = this.ctrl!; c.speed = c.speed === 1 ? 2 : c.speed === 2 ? 4 : 1; this.renderHud(); }, 'aria-label': 'Speed' }, `${this.ctrl.speed}×`)),
    );
    if (!lab) {
      // who is winning: total value of the living armies, as one tug-of-war bar
      const a = sim.armyValue(0);
      const b = sim.armyValue(1);
      const share = a + b > 0 ? a / (a + b) : 0.5;
      const lead = share > 0.58 ? 'You are winning' : share < 0.42 ? 'Enemy is stronger' : 'Even fight';
      kids.push(h('div', { class: 'strength' },
        h('span', { class: 'sn' }, `${sim.livingCount(0)}`),
        h('div', { class: 'sbar' }, h('i', { style: { width: `${Math.round(share * 100)}%` } }), h('em', {}, lead)),
        h('span', { class: 'sn red' }, `${sim.livingCount(1)}`)));
    }
    const heroes = me.cards.filter((c) => c.hero);
    if (heroes.length) {
      const row = h('div', { class: 'heroes' });
      for (const c of heroes) {
        const u = sim.heroUnit(0, c.id);
        row.append(h('div', { class: 'hero-pip' + (u ? '' : ' dead'), title: c.hero!.name, style: { backgroundImage: `url(${iconUrl(c.typeId, 0, true)})` },
          onclick: () => this.openInfo(c.typeId, c.id, 0) }, u ? null : h('b', {}, '↻')));
      }
      kids.push(row);
    }
    if (me.skipped.length) kids.push(h('div', { class: 'skipnote' }, `Army full: ${me.skipped.length} unit(s) could not join this wave`));
    patch(this.hud, ...kids);
    if (this.bottom && !lab) this.renderBottom();
  }

  private confirmMenu() {
    this.openModal((m) => {
      m.append(h('h2', {}, 'Paused'),
        h('div', { class: 'btnrow' },
          h('button', { class: 'primary', onclick: () => this.closeModal() }, 'Resume'),
          h('button', { onclick: () => { this.closeModal(); this.showMenu(); } }, 'Quit to menu')));
    }, true, true);
  }

  private buildBottom() {
    this.bottom = h('div', { id: 'bottombar' });
    this.ui.append(this.bottom);
    this.renderBottom();
  }

  private bottomSig = '';
  /** Unit type picked in the build panel; tapping a free tile places it. */
  selected: string | null = null;

  private renderBottom() {
    const ctrl = this.ctrl!;
    const sim = ctrl.sim;
    const s = sim.sides[0];
    const units = PHASE1_UNITS.filter((d) => d.race === ctrl.armies[0]).sort((a, b) => a.tier - b.tier || a.cost - b.cost);
    const counts = new Map<string, number>();
    for (const c of s.cards) counts.set(c.typeId, (counts.get(c.typeId) ?? 0) + 1);
    const sig = JSON.stringify([s.tech, this.selected, Math.floor(s.gold), units.map((d) => [counts.get(d.id) ?? 0, sim.rankOf(0, d.id)])]);
    if (sig === this.bottomSig) return;
    this.bottomSig = sig;
    const sel = this.selected ? UNIT_BY_ID[this.selected] : null;
    const info = h('div', { class: 'bp-info' },
      h('div', { class: 'bp-gold' }, gold(s.gold)),
      sel ? h('div', { class: 'bp-sel' }, h('b', {}, sel.name), h('small', {}, `${sel.cost}g · tap a tile`)) : h('div', { class: 'bp-sel dim' }, 'Pick a unit, then tap a tile'),
      sel && counts.get(sel.id) ? this.levelButton(sel.id) : null,
      h('div', { class: 'bp-view' },
        h('button', { class: this.scene.view === 'base' ? 'on' : '', onclick: () => { this.scene.showBase(); this.bottomSig = ''; this.renderBottom(); } }, 'Base'),
        h('button', { class: this.scene.view === 'battle' ? 'on' : '', onclick: () => { this.scene.showBattle(); this.bottomSig = ''; this.renderBottom(); } }, 'Battle')));
    const grid = h('div', { class: 'bp-units' }, ...units.map((d) => {
      const locked = d.tier > s.tech;
      const n = counts.get(d.id) ?? 0;
      const btn = h('button', { class: 'unit' + (locked ? ' locked' : '') + (!locked && d.cost > s.gold ? ' poor' : '') + (this.selected === d.id ? ' sel' : ''), 'aria-label': d.name,
        onclick: () => this.pickUnit(d.id) },
        h('img', { src: iconUrl(d.id, 0) }),
        n ? h('b', { class: 'count' }, `×${n}`) : null,
        sim.rankOf(0, d.id) > 1 ? h('b', { class: 'lvl' }, `L${sim.rankOf(0, d.id)}`) : null,
        h('small', {}, locked ? `W${d.tier === 2 ? AUTO_TECH.t2 : AUTO_TECH.t3}` : `${d.cost}g`));
      longPress(btn, () => this.openInfo(d.id, null, 0));
      return btn;
    }));
    patch(this.bottom, info, grid);
  }

  /** Level-up button for the picked unit type (the same upgrade as in its info card). */
  private levelButton(typeId: string) {
    const sim = this.ctrl!.sim;
    const price = sim.rankPrice(0, typeId);
    const rank = sim.rankOf(0, typeId);
    if (price === null) return h('div', { class: 'bp-lvl max' }, `Level ${rank} (top)`);
    return h('button', { class: 'bp-lvl', disabled: sim.sides[0].gold < price, onclick: () => {
      const r = this.cmd(() => sim.buyRank(0, typeId));
      if (r.ok) { sfx.buy(); toast(`${UNIT_BY_ID[typeId].name} level ${rank + 1}: +30% damage and health`); this.bottomSig = ''; this.renderBottom(); }
      else { sfx.error(); toast(r.reason ?? ''); }
    } }, `Level ${rank + 1}`, h('small', {}, `${fmt(price)}g`));
  }

  pickUnit(typeId: string) {
    const s = this.ctrl!.sim.sides[0];
    const d = UNIT_BY_ID[typeId];
    if (d.tier > s.tech) {
      sfx.error();
      toast(`${d.name} unlocks at wave ${d.tier === 2 ? AUTO_TECH.t2 : AUTO_TECH.t3}`);
      return;
    }
    this.selected = this.selected === typeId ? null : typeId;
    this.scene.placing = this.selected;
    if (this.selected) {
      this.scene.showBase();
      this.tips.picked();
    }
    this.bottomSig = '';
    this.renderBottom();
  }

  /** Tap on one of your tiles: place the picked unit there, or show the unit already standing on it. */
  tileTap(col: number, row: number) {
    const sim = this.ctrl!.sim;
    const s = sim.sides[0];
    const here = cellAt(s.cards, (id) => UNIT_BY_ID[id], col, row);
    if (!this.selected) {
      if (here) this.openInfo(here.typeId, here.id, 0);
      return;
    }
    if (here) {
      this.openInfo(here.typeId, here.id, 0);
      return;
    }
    const d = UNIT_BY_ID[this.selected];
    if (s.gold < d.cost) {
      sfx.error();
      toast(`Need ${d.cost - Math.floor(s.gold)} more gold`);
      return;
    }
    // big units cover 2×2 tiles: try the spots that include the tapped tile
    const tries = footprint(d) === 2 ? [[col, row], [col - 1, row], [col, row - 1], [col - 1, row - 1]] : [[col, row]];
    for (const [c, r] of tries) {
      if (sim.canPlace(0, d.id, c, r)) continue;
      const res = this.cmd(() => sim.placeCard(0, d.id, c, r));
      if (res.ok) {
        sfx.buy();
        this.tips.bought();
        if (s.gold < d.cost) {
          this.selected = null;
          this.scene.placing = null;
        }
        this.bottomSig = '';
        this.renderBottom();
        return;
      }
    }
    sfx.error();
    toast('No room there');
  }

  // ───────────────────────────── modals ─────────────────────────────

  openModal(build: (m: HTMLDivElement) => void, center = false, pause = false) {
    this.closeModal();
    const m = h('div', { class: 'modal' + (center ? ' center' : '') });
    const bg = h('div', { class: 'modal-bg', onclick: (e: Event) => { if (e.target === bg) this.closeModal(); } }, m);
    const wasPaused = this.ctrl?.paused ?? false;
    const doPause = (pause || this.ctrl?.mode === 'match') && !!this.ctrl && this.ctrl.sim.winner === -1;
    if (doPause) this.ctrl!.paused = true;
    (bg as any)._unpause = doPause && !wasPaused;
    this.modal = bg;
    const rerender = () => {
      const st = m.scrollTop;
      clear(m);
      build(m);
      m.scrollTop = st;
    };
    rerender();
    this.modalRefresh = rerender;
    this.ui.append(bg);
  }

  modalRefreshPublic() {
    this.modalRefresh?.();
  }

  closeModal() {
    if (this.modal) {
      if ((this.modal as any)._unpause && this.ctrl) this.ctrl.paused = false;
      this.modal.remove();
    }
    this.modal = null;
    this.modalRefresh = null;
  }

  openInfo(typeId: string, cardId: number | null, side: 0 | 1) {
    this.openModal((m) => this.buildInfo(m, typeId, cardId, side));
  }

  private buildInfo(m: HTMLDivElement, typeId: string, cardId: number | null, side: 0 | 1) {
    const ctrl = this.ctrl!;
    const sim = ctrl.sim;
    const lab = ctrl.mode === 'lab';
    const d = UNIT_BY_ID[typeId];
    const race = RACES[d.race];
    const s = sim.sides[side];
    const card = cardId !== null ? s.cards.find((c) => c.id === cardId) ?? null : null;
    const hero = card?.hero ?? null;
    const own = lab || side === 0;
    const lv = hero ? hero.levels : sim.levelsOf(side, typeId);
    const res = s.resonance[d.race];
    let armour = BASE_ARMOUR[d.body] + (d.tier === 3 ? T3_ARMOUR_BONUS : 0) + lv.arm + (hero ? HERO.armour : 0);
    if (d.race === 'cog') armour += RACE_NUMBERS.cog.traitArmour + (res >= 3 ? RACE_NUMBERS.cog.bulwark : 0);
    const pm = hero ? d.pack : 1;
    const hp = d.hp * pm * (1 + UPGRADE.pct * lv.hp) * (hero ? HERO.hpMult : 1) * (s.triad ? 1.08 : 1);
    const dmgMult = pm * (1 + UPGRADE.pct * lv.atk) * (hero ? HERO.dmgMult : 1) * (s.triad ? 1.08 : 1);
    const a = d.attack;
    const spd = UPGRADE.pct * lv.spd + (d.race === 'cog' && res >= 2 ? 0.15 : 0);

    m.append(
      h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } },
        h('img', { src: iconUrl(typeId, side, !!hero), style: { width: '64px', height: '64px' } }),
        h('div', {},
          h('h2', {}, hero ? hero.name : d.name),
          h('div', { class: 'sub' }, `${hero ? d.name + ' · ' : ''}${race.name} · Tier ${d.tier} · ${d.cost}g${d.pack > 1 ? ` (pack of ${d.pack})` : ''}`))),
      h('div', { class: 'statgrid', style: { marginTop: '8px' } },
        h('div', {}, h('b', {}, 'HP'), fmt(hp) + (d.pack > 1 && !hero ? ` ×${d.pack}` : '')),
        h('div', {}, h('b', {}, 'Armour'), String(armour)),
        h('div', {}, h('b', {}, 'Body'), BODY_NAME[d.body] + (d.flying ? ', aircraft' : '')),
        a ? h('div', {}, h('b', {}, 'Damage'), `${fmt(a.damage * dmgMult)} ${DMG_NAME[a.type]}`) : h('div', {}, h('b', {}, 'Attack'), 'none'),
        a ? h('div', {}, h('b', {}, 'Every'), `${(a.interval / (1 + spd)).toFixed(2)} s`) : null,
        a ? h('div', {}, h('b', {}, 'Range'), `${a.range <= 0.3 ? 'melee' : a.range}${a.minRange ? ` (min ${a.minRange})` : ''} · ${a.hits === 'GA' ? 'G+A' : a.hits}`) : null,
      ),
      h('div', { class: 'tags' }, ...unitTags(d).map((t) => h('span', { class: 'chip' }, TAG_LABEL[t] ?? t)), d.detector ? h('span', { class: 'chip' }, `spots ${d.detector}`) : null),
      h('div', { class: 'ability' }, d.abilityText || 'No special ability.', h('div', { class: 'sub', style: { marginTop: '4px' } }, `Trait: ${race.trait}`)),
    );
    if (!lab && side === 0 && s.cards.some((c) => c.typeId === typeId)) {
      // [Phase 3c] unit levels: one button, applies to every unit of this type
      const rank = sim.rankOf(0, typeId);
      const price = sim.rankPrice(0, typeId);
      const pips = h('span', { class: 'pips' }, ...Array.from({ length: RANK.max }, (_, i) => h('i', { class: i < rank ? 'on' : '' })));
      const box = h('div', { class: 'rankbox' }, h('div', { class: 'rk' }, h('b', {}, `Level ${rank}`), pips));
      if (price === null) box.append(h('div', { class: 'sub' }, `Top level. All your ${d.name} units deal +${(rank - 1) * 30}% damage and have +${(rank - 1) * 30}% health.`));
      else {
        box.append(h('div', { class: 'sub' }, `Level ${rank + 1}: every ${d.name} you have, now and later, gets +30% damage and +30% health.`));
        box.append(h('button', { class: 'primary up', disabled: s.gold < price, onclick: () => {
          const r = this.cmd(() => sim.buyRank(0, typeId));
          if (r.ok) { sfx.buy(); toast(`${d.name} level ${rank + 1}`); this.bottomSig = ''; this.renderBottom(); } else { sfx.error(); toast(r.reason ?? ''); }
        } }, `Upgrade to level ${rank + 1}`, h('small', {}, `${fmt(price)}g`)));
      }
      m.append(box);
    }
    if (!lab) {
      const row = h('div', { class: 'btnrow' });
      if (card && side === 0) row.append(h('button', { onclick: () => { this.cmd(() => sim.sellCard(0, card.id)); this.closeModal(); sfx.buy(); toast('Removed'); } }, `Remove (+${sellRefund(d, false)}g)`));
      row.append(h('button', { class: 'primary', onclick: () => this.closeModal() }, 'Close'));
      m.append(row);
      return;
    }
    if (a) {
      m.append(h('h3', {}, 'Damage per hit (after base armour)'));
      const chart = h('div', { class: 'chart' });
      const bodies: Body[] = ['light', 'heavy', 'ethereal'];
      const vals = bodies.map((b) => Math.max(0, a.damage * dmgMult * DAMAGE_TABLE[a.type][b] - BASE_ARMOUR[b]));
      const mx = Math.max(...vals, 1);
      bodies.forEach((b, i) => chart.append(h('span', {}, BODY_NAME[b]), h('i', { style: { width: `${(vals[i] / mx) * 100}%` } }), h('span', {}, fmt(vals[i]))));
      m.append(chart);
    }

    if (own && (card || s.cards.some((c) => c.typeId === typeId) || lab)) {
      m.append(h('h3', {}, hero ? 'Hero upgrades (own tracks)' : 'Type upgrades (all copies)'));
      const tr = h('div', { class: 'tracks' });
      for (const t of TRACKS) {
        const price = hero ? sim.heroPrice(side, card!.id, t) : sim.upgradePrice(side, typeId, t);
        const btn = h('button', { disabled: !lab && price > s.gold, onclick: () => {
          const r = this.cmd(() => (hero ? sim.buyHeroUpgrade(side, card!.id, t) : sim.buyUpgrade(side, typeId, t)));
          r.ok ? sfx.buy() : (sfx.error(), toast(r.reason ?? ''));
        } }, `${TRACK_LABEL[t]} ${lv[t]} → ${lv[t] + 1}`, h('small', {}, lab ? 'free' : `${fmt(price)}g`));
        tr.append(btn);
      }
      m.append(tr);
      if (lab) {
        const r = h('div', { class: 'btnrow' });
        for (const n of [10, 50]) r.append(h('button', { onclick: () => { for (const t of TRACKS) hero ? sim.buyHeroUpgrade(side, card!.id, t, n) : sim.buyUpgrade(side, typeId, t, n); this.refresh(); } }, `All +${n}`));
        m.append(r);
      }
    }
    const btns = h('div', { class: 'btnrow' });
    if (own && card) {
      if (!hero) {
        const pc = promoteCost(d);
        btns.append(h('button', { class: 'gold', disabled: !lab && s.gold < pc, onclick: () => {
          const r = this.cmd(() => sim.promote(side, card.id));
          if (r.ok) {
            sfx.buy();
            toast(`${card.hero!.name} joins your ranks`);
            this.tips.show('heroes');
          }
        } }, `★ Promote to Hero · ${lab ? 'free' : pc + 'g'}`));
      }
      btns.append(h('button', { onclick: () => { this.cmd(() => sim.sellCard(side, card.id)); this.closeModal(); toast('Sold'); } }, `Sell +${lab ? 0 : sellRefund(d, !!hero)}g`));
    }
    btns.append(h('button', { onclick: () => this.closeModal() }, 'Close'));
    m.append(btns);
  }

  openUpgrades() {
    this.openModal((m) => {
      const sim = this.ctrl!.sim;
      const s = sim.sides[0];
      m.append(h('h2', {}, 'Upgrades'), h('div', { class: 'sub' }, `Gold: ${gold(s.gold)} · no caps · applies at once to living and future units`));
      const heroes = s.cards.filter((c) => c.hero);
      if (heroes.length) {
        m.append(h('h3', {}, 'Heroes'));
        m.append(h('div', { class: 'heroes-row' }, ...heroes.map((c) => h('button', { onclick: () => this.openInfo(c.typeId, c.id, 0) },
          h('img', { src: iconUrl(c.typeId, 0, true) }), c.hero!.name.split(' ')[0]))));
      }
      const types = [...new Set(s.cards.map((c) => c.typeId))];
      m.append(h('h3', {}, 'Unit types'));
      if (!types.length) m.append(h('div', { class: 'sub' }, 'Place some cards first.'));
      for (const id of types) {
        const lv = sim.levelsOf(0, id);
        const row = h('div', { class: 'tracks' });
        for (const t of TRACKS) {
          const p = sim.upgradePrice(0, id, t);
          row.append(h('button', { disabled: p > s.gold, onclick: () => { const r = this.cmd(() => sim.buyUpgrade(0, id, t)); r.ok ? sfx.buy() : sfx.error(); } },
            `${TRACK_LABEL[t].slice(0, 3)} ${lv[t]}`, h('small', {}, `${fmt(p)}g`)));
        }
        m.append(h('div', { class: 'uprow' }, h('img', { src: iconUrl(id, 0), onclick: () => this.openInfo(id, null, 0) }), row));
      }
      m.append(h('div', { class: 'btnrow' }, h('button', { onclick: () => this.closeModal() }, 'Close')));
    });
  }

  openTech() {
    this.openModal((m) => {
      const sim = this.ctrl!.sim;
      const s = sim.sides[0];
      const t = sim.techAvailable(0);
      m.append(h('h2', {}, 'Tech'), h('div', { class: 'sub' }, `Current: Tier ${['I', 'II', 'III'][s.tech - 1]}. Tier II costs 350 (from wave 3). Tier III costs 750 (from wave 7).`));
      if (t) {
        m.append(h('div', { class: 'btnrow' }, h('button', { class: 'primary', disabled: !t.ready || s.gold < t.cost, onclick: () => {
          const r = this.cmd(() => sim.buyTech(0));
          r.ok ? (sfx.buy(), toast(`Tier ${t.tier === 2 ? 'II' : 'III'} unlocked`)) : (sfx.error(), toast(r.reason ?? ''));
        } }, `Unlock Tier ${t.tier === 2 ? 'II' : 'III'} · ${t.cost}g${t.ready ? '' : ` (${t.reason})`}`)));
      } else m.append(h('div', {}, 'All tiers unlocked.'));
      m.append(h('h3', {}, 'Economy'), h('div', { class: 'sub' }, `Invested ${s.investCount}× (+${s.investCount * 15}/wave).`));
      m.append(h('div', { class: 'btnrow' }, h('button', { onclick: () => this.closeModal() }, 'Close')));
    });
  }

  openSaves(side: 0 | 1) {
    this.openModal((m) => {
      const sim = this.ctrl!.sim;
      const lab = this.ctrl!.mode === 'lab';
      m.append(h('h2', {}, 'Saved formations'));
      const name = h('input', { type: 'text', placeholder: 'Name', value: `Formation ${listSaves().length + 1}`,
        style: { flex: '2', minHeight: '44px', borderRadius: '10px', border: '1px solid #3a4c8a', background: '#0c1430', color: '#fff', padding: '0 10px', fontSize: '16px' } }) as HTMLInputElement;
      m.append(h('div', { class: 'btnrow' }, name, h('button', { class: 'primary', onclick: () => {
        saveFormation({ name: name.value || 'Formation', savedAt: Date.now(), cards: sim.sides[side].cards.map((c) => ({ typeId: c.typeId, col: c.col, row: c.row, hero: !!c.hero })) });
        toast('Saved');
        this.modalRefresh?.();
      } }, 'Save current')));
      const saves = listSaves();
      if (!saves.length) m.append(h('div', { class: 'sub', style: { marginTop: '8px' } }, 'No saved formations yet.'));
      for (const f of saves) {
        const cost = f.cards.reduce((a, c) => a + UNIT_BY_ID[c.typeId].cost, 0);
        m.append(h('div', { class: 'btnrow' },
          h('button', { style: { flex: '3', textAlign: 'left' }, onclick: () => {
            const placed = this.loadFormation(side, f.cards);
            toast(lab ? `Loaded ${f.name}` : `Placed ${placed}/${f.cards.length} cards you could afford`);
            this.closeModal();
          } }, `${f.name}`, h('small', { style: { display: 'block', color: '#8d97c4' } }, `${f.cards.length} cards · ${cost}g`)),
          h('button', { onclick: () => { deleteSave(f.name); this.modalRefresh?.(); } }, '🗑')));
      }
      m.append(h('div', { class: 'sub', style: { marginTop: '8px' } }, lab ? 'Loading replaces this side’s grid (heroes included).' : 'In a match, loading places cards into empty spots and pays for them, front rows first, until gold runs out.'));
      m.append(h('div', { class: 'btnrow' }, h('button', { onclick: () => this.closeModal() }, 'Close')));
    });
  }

  loadFormation(side: 0 | 1, cards: { typeId: string; col: number; row: number; hero?: boolean }[]): number {
    const sim = this.ctrl!.sim;
    const lab = this.ctrl!.mode === 'lab';
    if (lab) for (const c of [...sim.sides[side].cards]) sim.sellCard(side, c.id);
    let n = 0;
    for (const c of [...cards].sort((a, b) => a.row - b.row || a.col - b.col)) {
      const r = sim.placeCard(side, c.typeId, c.col, c.row);
      if (r.ok) {
        n++;
        if (lab && c.hero && r.card) sim.promote(side, r.card.id);
      }
    }
    this.refresh();
    return n;
  }

  private showEnd() {
    this.ended = true;
    const sim = this.ctrl!.sim;
    const lab = this.ctrl!.mode === 'lab';
    const won = sim.winner === 0;
    if (!lab) won ? sfx.win() : sfx.lose();
    this.sheet.toggle(false);
    this.openModal((m) => {
      m.append(h('h2', { style: { color: won ? '#3fd0ff' : '#ff4d6a' } }, lab ? (won ? 'Blue wins' : sim.winner === 2 ? 'Draw' : 'Red wins') : won ? 'Victory' : sim.winner === 2 ? 'Draw' : 'Defeat'),
        h('div', { class: 'sub' }, `${(sim.time / 60).toFixed(1)} min · ${sim.wave} waves${this.ctrl!.personality ? ` · vs ${this.ctrl!.personality} bot (${this.ctrl!.difficulty})` : ''}`));
      m.append(h('h3', {}, 'Your top damage'), this.meter(0, 6));
      const btns = h('div', { class: 'btnrow' });
      if (!lab) btns.append(h('button', { class: 'primary', onclick: () => this.startMatch(this.lastDifficulty) }, 'Rematch'));
      btns.append(h('button', { onclick: () => this.showMenu() }, 'Menu'));
      m.append(btns);
    }, true);
  }

  meter(side: 0 | 1, max = 12): HTMLElement {
    const sim = this.ctrl!.sim;
    const dmg = sim.sides[side].stats.damage;
    const rows = Object.entries(dmg).filter(([id]) => UNIT_BY_ID[id]).sort((a, b) => b[1] - a[1]).slice(0, max);
    const top = rows[0]?.[1] ?? 1;
    const el = h('div', { class: 'meter' });
    for (const [id, v] of rows) {
      el.append(h('div', { class: 'mrow' }, h('img', { src: iconUrl(id, side) }),
        h('div', {}, h('div', { style: { fontSize: '11px' } }, UNIT_BY_ID[id].name),
          h('div', { class: 'mbar', style: { width: `${(v / top) * 100}%`, background: side === 0 ? '#3fd0ff' : '#ff4d6a' } })),
        h('span', {}, fmt(v))));
    }
    if (!rows.length) el.append(h('div', { class: 'sub' }, 'No damage yet.'));
    return el;
  }
}

const ARMY_ICON: Record<RaceId, string> = { cog: 'anvil', bloom: 'canopyWhale', gloam: 'mourningGiant' };
const ARMY_BLURB: Record<RaceId, string> = {
  cog: 'Tanks and tough infantry. Slow, heavily armoured.',
  bloom: 'Fast light troops, medics and a helicopter. Heals itself.',
  gloam: 'Robots and drones. Strikes from camouflage.',
};

function cap(s: string) {
  return s[0].toUpperCase() + s.slice(1);
}
