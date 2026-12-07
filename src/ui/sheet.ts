import { GRID_COLS, GRID_ROWS } from '../data/balance';
import { RACES, RACE_IDS } from '../data/races';
import { PHASE1_UNITS, UNIT_BY_ID, unitTags } from '../data/units';
import type { UnitDef } from '../data/types';
import { gold } from '../sim/economy';
import { footprint } from '../sim/grid';
import { Sim, type Card } from '../sim/world';
import type { App } from './app';
import { sfx } from './audio';
import { clear, h, patch, toast } from './dom';
import { iconUrl } from './icons';

const FILTERS: { id: string; label: string; test: (d: UnitDef) => boolean }[] = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'cog', label: 'Iron', test: (d) => d.race === 'cog' },
  { id: 'bloom', label: 'Rapid', test: (d) => d.race === 'bloom' },
  { id: 'gloam', label: 'Spectre', test: (d) => d.race === 'gloam' },
  { id: 't1', label: 'T1', test: (d) => d.tier === 1 },
  { id: 't2', label: 'T2', test: (d) => d.tier === 2 },
  { id: 't3', label: 'T3', test: (d) => d.tier === 3 },
  { id: 'flying', label: 'Aircraft', test: (d) => unitTags(d).includes('flying') },
  { id: 'cloaked', label: 'Camo', test: (d) => unitTags(d).includes('cloaked') },
  { id: 'detector', label: 'Spotter', test: (d) => unitTags(d).includes('detector') },
  { id: 'antiair', label: 'Anti-air', test: (d) => unitTags(d).includes('antiair') },
  { id: 'splash', label: 'Splash', test: (d) => unitTags(d).includes('splash') },
  { id: 'support', label: 'Support', test: (d) => unitTags(d).includes('support') },
  { id: 'pack', label: 'Squads', test: (d) => unitTags(d).includes('pack') },
];

const LONG_PRESS = 450;

/** The Formation sheet: grid editor, filters, shop strip and sell zone. */
export class Sheet {
  el: HTMLDivElement;
  open = false;
  tab: 'mine' | 'enemy' = 'mine';
  /** Lab: which side the "mine" tab edits. */
  editSide: 0 | 1 = 0;
  selected: string | null = null;
  filter = 'all';
  private head!: HTMLDivElement;
  private gridEl!: HTMLDivElement;
  private shopEl!: HTMLDivElement;
  private pillsEl!: HTMLDivElement;
  private sellEl!: HTMLDivElement;
  private cardsLayer: HTMLDivElement[] = [];
  private drag: {
    card: Card; startX: number; startY: number; moved: boolean; timer: number; ghost: HTMLDivElement | null; pointerId: number;
    offCol: number; offRow: number;
  } | null = null;
  private lastSig = '';

  constructor(private app: App) {
    this.el = h('div', { id: 'sheet' });
    this.build();
  }

  get sim(): Sim {
    return this.app.ctrl!.sim;
  }
  get side(): 0 | 1 {
    return this.app.ctrl!.mode === 'lab' ? this.editSide : 0;
  }

  private resizeHooked = false;

  toggle(force?: boolean) {
    if (!this.resizeHooked) {
      this.resizeHooked = true;
      window.addEventListener('resize', () => {
        const docked = this.open && window.matchMedia('(min-aspect-ratio: 1/1) and (min-width: 760px)').matches;
        this.app.scene.rightInset = docked ? this.el.getBoundingClientRect().width || 440 : 0;
      });
    }
    this.open = force ?? !this.open;
    this.el.classList.toggle('open', this.open);
    // on wide screens the panel docks on the right: keep the battle centred in the space that is left
    const docked = this.open && window.matchMedia('(min-aspect-ratio: 1/1) and (min-width: 760px)').matches;
    this.app.scene.rightInset = docked ? this.el.getBoundingClientRect().width || 440 : 0;
    if (this.open) {
      this.lastSig = '';
      this.render();
      this.app.tips.show('formation');
    } else this.selected = null;
  }

  private build() {
    this.head = h('div', { class: 'sheet-head' });
    this.gridEl = h('div', { class: 'grid' });
    for (let r = 1; r <= GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const cell = h('div', { class: 'cell' + (r === 1 ? ' front' : ''), 'data-c': c, 'data-r': r });
        if (c === 0) cell.append(h('span', { class: 'rn' }, String(r)));
        this.gridEl.append(cell);
      }
    }
    this.pillsEl = h('div', { class: 'pills' });
    for (const f of FILTERS) {
      const b = h('button', { class: 'pill' + (f.id === this.filter ? ' on' : ''), onclick: () => {
        this.filter = f.id;
        for (const x of this.pillsEl.children) x.classList.toggle('on', x === b);
        this.renderShop();
      } }, f.label);
      this.pillsEl.append(b);
    }
    this.shopEl = h('div', { class: 'shop' });
    this.sellEl = h('div', { class: 'sellzone' }, 'Drop here to sell (70%)');
    this.el.append(this.head, h('div', { class: 'gridwrap' }, this.gridEl), this.pillsEl, this.shopEl, this.sellEl);
    this.gridEl.addEventListener('pointerdown', (e) => this.onGridDown(e));
    window.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('pointercancel', () => this.cancelDrag());
  }

  /** Called ~5x/s by the app; re-renders only what changed. */
  render() {
    if (!this.open || !this.app.ctrl) return;
    const sim = this.sim;
    const s = sim.sides[this.side];
    const sig = JSON.stringify([this.tab, this.side, s.cards.map((c) => [c.id, c.col, c.row, !!c.hero]), sim.sides[1 - this.side].lastSpawn.length,
      sim.wave, s.skipped, this.selected]);
    this.renderHead();
    if (sig !== this.lastSig) {
      this.lastSig = sig;
      this.renderGrid();
    }
    this.renderShop();
  }

  private renderHead() {
    const sim = this.sim;
    const lab = this.app.ctrl!.mode === 'lab';
    const cards = this.tab === 'mine' ? sim.sides[this.side].cards : sim.sides[1 - this.side].lastSpawn;
    const { res, counts, triad } = Sim.resonanceFor(cards);
    const tabs = h('div', { class: 'tabs' },
      h('button', { class: this.tab === 'mine' ? 'on' : '', onclick: () => this.setTab('mine') }, lab ? (this.editSide === 0 ? 'Blue grid' : 'Red grid') : 'My grid'),
      lab
        ? h('button', { onclick: () => { this.editSide = (1 - this.editSide) as 0 | 1; this.tab = 'mine'; this.lastSig = ''; this.render(); } }, 'Switch side')
        : h('button', { class: this.tab === 'enemy' ? 'on' : '', onclick: () => this.setTab('enemy') }, 'Enemy'),
    );
    const timer = h('span', { class: 'stat wave' }, `W${sim.wave + 1} · ${Math.ceil(sim.timeToWave)}s`);
    const goldEl = h('span', { class: 'stat gold' }, lab ? '∞' : gold(sim.sides[0].gold));
    const close = h('button', { class: 'iconbtn', onclick: () => this.toggle(false), 'aria-label': 'Close' }, '✕');
    const chips = h('div', { class: 'chips' });
    for (const r of RACE_IDS) {
      const roman = ['0', 'I', 'II', 'III'][res[r]];
      chips.append(h('span', { class: `chip ${r}${res[r] ? ' lv' : ''}`, title: RACES[r].name }, `${RACES[r].short} ${counts[r]}/${res[r] ? roman : '-'}`));
    }
    chips.append(h('span', { class: 'chip triad' + (triad ? ' lv' : '') }, triad ? 'Triad ✓' : 'Triad'));
    const saveBtn = h('button', { class: 'iconbtn', onclick: () => this.app.openSaves(this.side), 'aria-label': 'Saved formations' }, '💾');
    const extra: Node[] = [];
    if (this.selected) {
      const d = UNIT_BY_ID[this.selected];
      extra.push(h('span', { class: 'placing' }, `Placing ${d.name}: tap cells`),
        h('button', { style: { minHeight: '32px' }, onclick: () => { this.selected = null; this.render(); } }, 'Done'));
    }
    void chips; // Resonance/Triad chips removed with the simplified rules
    patch(this.head, timer, goldEl, tabs, close, saveBtn, ...extra);
  }

  private setTab(t: 'mine' | 'enemy') {
    this.tab = t;
    this.selected = null;
    this.lastSig = '';
    this.render();
  }

  private cellRect(): { x: number; y: number; cw: number; rh: number } {
    const r = this.gridEl.getBoundingClientRect();
    return { x: r.left, y: r.top, cw: r.width / GRID_COLS, rh: r.height / GRID_ROWS };
  }

  private renderGrid() {
    for (const c of this.cardsLayer) c.remove();
    this.cardsLayer = [];
    const sim = this.sim;
    const enemy = this.tab === 'enemy';
    this.gridEl.classList.toggle('enemy', enemy);
    const cards = enemy
      ? sim.sides[1 - this.side].lastSpawn.map((c, i) => ({ id: -1 - i, typeId: c.typeId, col: c.col, row: c.row, hero: c.hero ? { name: c.heroName } : null }))
      : sim.sides[this.side].cards;
    const skipped = new Set(sim.sides[this.side].skipped);
    for (const c of cards) {
      const d = UNIT_BY_ID[c.typeId];
      const f = footprint(d);
      // Enemy formation is shown as it stands on the battlefield, facing you: front row at the bottom, columns mirrored.
      let col = c.col;
      let row = c.row;
      if (enemy) {
        col = GRID_COLS - c.col - f;
        row = GRID_ROWS - c.row - f + 2;
      }
      const el = h('div', { class: `card t${d.tier}${c.hero ? ' hero' : ''}${!enemy && skipped.has(c.id) ? ' skipped' : ''}`, 'data-id': c.id },
        h('img', { src: iconUrl(d.id, enemy ? 1 : (this.side as 0 | 1), !!c.hero), alt: d.name, draggable: 'false' }),
        d.pack > 1 && !c.hero ? h('span', { class: 'pk' }, `×${d.pack}`) : null);
      el.style.left = `calc(${(col / GRID_COLS) * 100}% + 2px)`;
      el.style.top = `calc(${((row - 1) / GRID_ROWS) * 100}% + 2px)`;
      el.style.width = `calc(${(f / GRID_COLS) * 100}% - 4px)`;
      el.style.height = `calc(${(f / GRID_ROWS) * 100}% - 4px)`;
      this.gridEl.append(el);
      this.cardsLayer.push(el);
    }
    if (!enemy && sim.sides[this.side].skipped.length) {
      toast(`${sim.sides[this.side].skipped.length} back-row card(s) skipped: unit cap 200`);
    }
  }

  private renderShop() {
    const sim = this.sim;
    const s = sim.sides[this.side];
    const lab = this.app.ctrl!.mode === 'lab';
    const f = FILTERS.find((x) => x.id === this.filter)!;
    const list = PHASE1_UNITS.filter(f.test);
    // rebuild only when something visible changes (not on every gold tick: a rebuilt card would swallow a tap)
    const sig = JSON.stringify([this.filter, this.selected, list.map((d) => !lab && d.cost > s.gold), s.tech, this.side]);
    if (this.shopEl.dataset.sig === sig) return;
    this.shopEl.dataset.sig = sig;
    clear(this.shopEl);
    for (const d of list) {
      const locked = d.tier > s.tech;
      const poor = !lab && d.cost > s.gold;
      const el = h('div', { class: `scard ${d.race}${this.selected === d.id ? ' sel' : ''}${locked ? ' locked' : ''}${poor ? ' poor' : ''}` },
        h('span', { class: 'tier' }, locked ? `🔒T${d.tier}` : `T${d.tier}`),
        h('img', { src: iconUrl(d.id, this.side), alt: '' }),
        h('span', { class: 'nm' }, d.name),
        h('span', { class: 'cost' }, `${d.cost}g${d.pack > 1 ? ` ×${d.pack}` : ''}`));
      let timer = 0;
      let long = false;
      let sx = 0;
      el.addEventListener('pointerdown', (e) => {
        long = false;
        sx = e.clientX;
        timer = window.setTimeout(() => {
          long = true;
          this.app.openInfo(d.id, null, this.side);
        }, LONG_PRESS);
      });
      el.addEventListener('pointermove', (e) => {
        if (Math.abs(e.clientX - sx) > 8) clearTimeout(timer);
      });
      el.addEventListener('pointerup', () => {
        clearTimeout(timer);
        if (long) return;
        if (locked) {
          toast(`Needs Tier ${d.tier === 2 ? 'II' : 'III'} (Tech)`);
          sfx.error();
          return;
        }
        this.selected = this.selected === d.id ? null : d.id;
        sfx.click();
        this.render();
      });
      el.addEventListener('pointercancel', () => clearTimeout(timer));
      this.shopEl.append(el);
    }
  }

  private cellFromPoint(x: number, y: number): { col: number; row: number } | null {
    const r = this.cellRect();
    const col = Math.floor((x - r.x) / r.cw);
    const row = Math.floor((y - r.y) / r.rh) + 1;
    if (col < 0 || col >= GRID_COLS || row < 1 || row > GRID_ROWS) return null;
    return { col, row };
  }

  private onGridDown(e: PointerEvent) {
    if (this.tab !== 'mine') {
      // enemy tab: tap a card for info
      const cell = this.cellFromPoint(e.clientX, e.clientY);
      if (!cell) return;
      const snap = this.sim.sides[1 - this.side].lastSpawn;
      for (const c of snap) {
        const f = footprint(UNIT_BY_ID[c.typeId]);
        const col = GRID_COLS - c.col - f;
        const row = GRID_ROWS - c.row - f + 2;
        if (cell.col >= col && cell.col < col + f && cell.row >= row && cell.row < row + f) this.app.openInfo(c.typeId, null, (1 - this.side) as 0 | 1);
      }
      return;
    }
    e.preventDefault();
    sfxUnlock();
    const cell = this.cellFromPoint(e.clientX, e.clientY);
    if (!cell) return;
    const sim = this.sim;
    const card = sim.sides[this.side].cards.find((c) => {
      const f = footprint(UNIT_BY_ID[c.typeId]);
      return cell.col >= c.col && cell.col < c.col + f && cell.row >= c.row && cell.row < c.row + f;
    });
    if (card) {
      const timer = window.setTimeout(() => {
        if (this.drag && !this.drag.moved) {
          const c = this.drag.card;
          this.drag = null;
          this.app.openInfo(c.typeId, c.id, this.side);
        }
      }, LONG_PRESS);
      this.drag = { card, startX: e.clientX, startY: e.clientY, moved: false, timer, ghost: null, pointerId: e.pointerId,
        offCol: cell.col - card.col, offRow: cell.row - card.row };
      return;
    }
    if (this.selected) this.place(this.selected, cell.col, cell.row);
    else toast('Pick a card from the shop below, then tap cells');
  }

  private place(typeId: string, col: number, row: number) {
    const r = this.app.cmd(() => this.sim.placeCard(this.side, typeId, col, row));
    if (r.ok) {
      sfx.buy();
      this.lastSig = '';
      this.render();
    } else {
      sfx.error();
      toast(r.reason === 'not enough gold' ? 'Not enough gold' : r.reason ?? 'Cannot place');
      if (r.reason === 'not enough gold') {
        this.selected = null;
        this.render();
      }
    }
  }

  private onMove(e: PointerEvent) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointerId) return;
    const dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
    if (!d.moved && dist > 8) {
      d.moved = true;
      clearTimeout(d.timer);
      const def = UNIT_BY_ID[d.card.typeId];
      const r = this.cellRect();
      const f = footprint(def);
      d.ghost = h('div', { class: 'ghost', style: { width: `${r.cw * f}px`, height: `${r.rh * f}px` } },
        h('img', { src: iconUrl(def.id, this.side, !!d.card.hero) }));
      document.body.append(d.ghost);
      this.el.classList.add('dragging');
      this.gridEl.querySelector(`.card[data-id="${d.card.id}"]`)?.classList.add('dragging');
    }
    if (d.moved && d.ghost) {
      const r = this.cellRect();
      d.ghost.style.left = `${e.clientX - r.cw * (d.offCol + 0.5)}px`;
      d.ghost.style.top = `${e.clientY - r.rh * (d.offRow + 0.5)}px`;
      const sr = this.sellEl.getBoundingClientRect();
      this.sellEl.classList.toggle('hot', e.clientY >= sr.top - 10 && e.clientY <= sr.bottom + 10);
    }
  }

  private onUp(e: PointerEvent) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointerId) return;
    clearTimeout(d.timer);
    this.drag = null;
    if (!d.moved) {
      // simple tap on a placed card: info card
      this.app.openInfo(d.card.typeId, d.card.id, this.side);
      return;
    }
    d.ghost?.remove();
    this.el.classList.remove('dragging');
    this.sellEl.classList.remove('hot');
    const sr = this.sellEl.getBoundingClientRect();
    if (e.clientY >= sr.top - 10 && e.clientY <= sr.bottom + 10) {
      const def = UNIT_BY_ID[d.card.typeId];
      this.app.cmd(() => this.sim.sellCard(this.side, d.card.id));
      sfx.buy();
      toast(`Sold ${def.name}`);
    } else {
      const cell = this.cellFromPoint(e.clientX, e.clientY);
      if (cell) {
        const r = this.app.cmd(() => this.sim.moveCard(this.side, d.card.id, cell.col - d.offCol, cell.row - d.offRow));
        if (!r.ok) {
          sfx.error();
          toast(r.reason ?? 'Cannot move there');
        } else sfx.click();
      }
    }
    this.lastSig = '';
    this.render();
  }

  private cancelDrag() {
    if (!this.drag) return;
    clearTimeout(this.drag.timer);
    this.drag.ghost?.remove();
    this.drag = null;
    this.el.classList.remove('dragging');
    this.lastSig = '';
    this.render();
  }
}

function sfxUnlock() {
  sfx.unlock();
}
