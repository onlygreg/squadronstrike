import Phaser from 'phaser';
import { DIFFICULTIES, type Difficulty } from '../ai/bot';
import { BASTION, DAMAGE_TABLE, BASE_ARMOUR, T3_ARMOUR_BONUS, RACE_NUMBERS, UPGRADE, HERO } from '../data/balance';
import { RACES } from '../data/races';
import { UNIT_BY_ID, unitTags } from '../data/units';
import type { Body } from '../data/types';
import { Controller } from '../game/controller';
import { BattleScene } from '../render/BattleScene';
import { fmt, gold, investCost, promoteCost, sellRefund, type Track, TRACKS } from '../sim/economy';
import type { CmdResult } from '../sim/world';
import { sfx } from './audio';
import { clear, h, patch, toast } from './dom';
import { iconUrl } from './icons';
import { LabTools } from './lab';
import { deleteSave, listSaves, saveFormation } from './saves';
import { setFpsCounter } from './fps';
import { saveSettings, settings } from './settings';
import { Sheet } from './sheet';
import { Tips } from './tips';

const TRACK_LABEL: Record<Track, string> = { atk: 'Attack', arm: 'Armour', spd: 'Speed', hp: 'HP' };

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
      scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
      render: { antialias: true, pixelArt: false },
      input: { activePointers: 3 },
      scene: [this.scene],
      fps: { target: 60 },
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

  showMenu() {
    this.teardown();
    const menu = h('div', { id: 'menu' },
      h('h1', {}, 'SQUADRON STRIKE'),
      h('div', { class: 'tag' }, 'Rows are ranks, columns are files. Build the formation; the army does the rest.'),
      h('h3', { style: { margin: '6px 0 0', color: '#8d97c4' } }, 'Play vs bot'),
      h('div', { class: 'group' }, ...DIFFICULTIES.map((d) => h('button', { class: d === 'Normal' ? 'primary' : '', onclick: () => this.startMatch(d) }, d))),
      h('div', { class: 'group' }, h('button', { onclick: () => this.startLab() }, '🧪 Battle Lab')),
      h('div', { class: 'group' },
        h('button', { class: settings.muted ? '' : 'on', onclick: (e: Event) => { settings.muted = !settings.muted; saveSettings(); (e.target as HTMLElement).classList.toggle('on', !settings.muted); (e.target as HTMLElement).textContent = settings.muted ? '🔇 Sound off' : '🔊 Sound on'; } }, settings.muted ? '🔇 Sound off' : '🔊 Sound on'),
        h('button', { class: settings.shake ? 'on' : '', onclick: (e: Event) => { settings.shake = !settings.shake; saveSettings(); (e.target as HTMLElement).classList.toggle('on', settings.shake); } }, 'Screen shake'),
        h('button', { class: settings.fps ? 'on' : '', onclick: (e: Event) => { settings.fps = !settings.fps; saveSettings(); setFpsCounter(settings.fps); (e.target as HTMLElement).classList.toggle('on', settings.fps); } }, 'FPS counter'),
        h('button', { onclick: () => { settings.tipsSeen = {}; saveSettings(); toast('Tips will show again'); } }, 'Reset tips')),
      h('div', { class: 'howto', html: `<b>How to play.</b> Buy unit cards and place them on your 8×10 grid. Every 20 s, each card spawns its unit on that spot and the army marches at the enemy Bastion. Row 1 is your front line. Destroy the enemy Bastion to win.` }),
    );
    this.ui.append(menu);
  }

  private teardown() {
    this.closeModal();
    this.sheet.toggle(false);
    this.ui.querySelectorAll('#menu, #hud, #bottombar, #labbar, .tip').forEach((e) => e.remove());
    this.lab?.destroy();
    this.lab = null;
    this.ended = false;
  }

  startMatch(d: Difficulty) {
    this.teardown();
    sfx.unlock();
    this.lastDifficulty = d;
    this.ctrl = new Controller('match', { difficulty: d });
    this.scene.setController(this.ctrl);
    this.scene.recenter();
    this.buildHud();
    this.buildBottom();
    this.ui.append(this.sheet.el);
    this.sheet.editSide = 0;
    this.sheet.tab = 'mine';
    this.tips.show('waves');
    toast(`Opponent: ${this.ctrl.personality} bot (${d})`, 2500);
    this.sheet.toggle(true);
  }

  startLab() {
    this.teardown();
    sfx.unlock();
    this.ctrl = new Controller('lab', { seed: 1 });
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
        h('button', { class: 'iconbtn', onclick: () => { settings.muted = !settings.muted; saveSettings(); this.renderHud(); }, 'aria-label': 'Mute' }, settings.muted ? '🔇' : '🔊'),
        h('button', { class: 'iconbtn', onclick: () => this.confirmMenu(), 'aria-label': 'Menu' }, '☰')),
      h('div', { class: 'row', style: { marginTop: '4px' } },
        bar('blue', me.bastionHp, lab ? 'Blue' : 'You'),
        h('span', { class: 'stat gold' }, lab ? '∞' : gold(me.gold)),
        lab ? null : h('span', { class: 'stat', style: { color: '#9fe' } }, `+${Math.round(income)}`),
        h('span', { class: 'stat wave' }, `W${sim.wave + 1} ${Math.ceil(sim.timeToWave)}s`),
        sim.beaconHolder >= 0 ? h('span', { class: 'stat', style: { color: sim.beaconHolder === 0 ? '#3fd0ff' : '#ff4d6a' } }, '◎') : null),
    );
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
    if (me.skipped.length) kids.push(h('div', { class: 'skipnote' }, `${me.skipped.length} back-row card(s) skipped this wave (unit cap)`));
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
  private renderBottom() {
    const ctrl = this.ctrl!;
    const sim = ctrl.sim;
    const s = sim.sides[0];
    const t = sim.techAvailable(0);
    const sig = JSON.stringify([Math.floor(s.gold), s.investCount, s.tech, t?.ready, ctrl.speed, ctrl.paused]);
    if (sig === this.bottomSig) return;
    this.bottomSig = sig;
    const ic = investCost(s.investCount);
    patch(this.bottom,
      h('button', { class: 'formation', onclick: () => this.sheet.toggle() }, 'Formation'),
      h('button', { disabled: s.gold < ic, onclick: () => { const r = this.cmd(() => sim.invest(0)); r.ok ? (sfx.buy(), toast(`Income +15/wave`)) : sfx.error(); } },
        'Invest', h('small', {}, `+15 · ${ic}g`)),
      h('button', { onclick: () => this.openTech() }, 'Tech', h('small', {}, t ? `T${t.tier === 2 ? 'II' : 'III'} · ${t.cost}g` : 'max')),
      h('button', { onclick: () => this.openUpgrades() }, 'Upgrades', h('small', {}, 'units & heroes')),
      h('button', { onclick: () => { ctrl.paused = !ctrl.paused; this.bottomSig = ''; this.renderBottom(); } }, ctrl.paused ? '▶' : '⏸'),
      h('button', { onclick: () => { ctrl.speed = ctrl.speed === 1 ? 2 : ctrl.speed === 2 ? 4 : 1; this.bottomSig = ''; this.renderBottom(); } }, `${ctrl.speed}×`),
    );
  }

  // ───────────────────────────── modals ─────────────────────────────

  openModal(build: (m: HTMLDivElement) => void, center = false, pause = false) {
    this.closeModal();
    const m = h('div', { class: 'modal' + (center ? ' center' : '') });
    const bg = h('div', { class: 'modal-bg', onclick: (e: Event) => { if (e.target === bg) this.closeModal(); } }, m);
    const wasPaused = this.ctrl?.paused ?? false;
    if (pause && this.ctrl) this.ctrl.paused = true;
    (bg as any)._unpause = pause && !wasPaused;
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
        h('div', {}, h('b', {}, 'Body'), cap(d.body) + (d.flying ? ', flying' : '')),
        a ? h('div', {}, h('b', {}, 'Damage'), `${fmt(a.damage * dmgMult)} ${cap(a.type)}`) : h('div', {}, h('b', {}, 'Attack'), 'none'),
        a ? h('div', {}, h('b', {}, 'Every'), `${(a.interval / (1 + spd)).toFixed(2)} s`) : null,
        a ? h('div', {}, h('b', {}, 'Range'), `${a.range <= 0.3 ? 'melee' : a.range}${a.minRange ? ` (min ${a.minRange})` : ''} · ${a.hits === 'GA' ? 'G+A' : a.hits}`) : null,
      ),
      h('div', { class: 'tags' }, ...unitTags(d).map((t) => h('span', { class: 'chip' }, t)), d.detector ? h('span', { class: 'chip' }, `detect ${d.detector}`) : null),
      h('div', { class: 'ability' }, d.abilityText || 'No special ability.', h('div', { class: 'sub', style: { marginTop: '4px' } }, `Trait: ${race.trait}`)),
    );
    if (a) {
      m.append(h('h3', {}, 'Damage per hit (after base armour)'));
      const chart = h('div', { class: 'chart' });
      const bodies: Body[] = ['light', 'heavy', 'ethereal'];
      const vals = bodies.map((b) => Math.max(0, a.damage * dmgMult * DAMAGE_TABLE[a.type][b] - BASE_ARMOUR[b]));
      const mx = Math.max(...vals, 1);
      bodies.forEach((b, i) => chart.append(h('span', {}, cap(b)), h('i', { style: { width: `${(vals[i] / mx) * 100}%` } }), h('span', {}, fmt(vals[i]))));
      m.append(chart);
    }
    m.append(h('div', { class: 'sub', style: { marginTop: '6px' } }, 'Mastery: unlocks in Phase 2.'));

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
      m.append(h('h3', {}, 'Economy'), h('div', { class: 'sub' }, `Invested ${s.investCount}× (+${s.investCount * 15}/wave). Beacon holder: ${sim.beaconHolder === -1 ? 'nobody' : sim.beaconHolder === 0 ? 'you (+20/wave)' : 'enemy'}.`));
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

function cap(s: string) {
  return s[0].toUpperCase() + s.slice(1);
}
