import { runHeadless } from '../game/headless';
import type { App } from './app';
import { clear, h, toast } from './dom';

/** Battle Lab: sandbox controls, overlays, damage meter and multi-seed runs. */
export class LabTools {
  el: HTMLDivElement;
  constructor(private app: App) {
    this.el = h('div', { id: 'labbar' });
    app.ui.append(this.el);
    this.render();
  }
  destroy() {
    this.el.remove();
    const o = this.app.scene.overlays;
    o.ranges = o.boxes = o.detect = false;
  }
  tick() {}

  render() {
    const ctrl = this.app.ctrl!;
    const o = this.app.scene.overlays;
    clear(this.el);
    const b = (label: string, on: boolean, fn: () => void) => h('button', { class: on ? 'on' : '', onclick: () => { fn(); this.render(); } }, label);
    this.el.append(
      b('Grids', this.app.sheet.open, () => this.app.sheet.toggle()),
      b(ctrl.paused ? '▶ Play' : '⏸ Pause', ctrl.paused, () => (ctrl.paused = !ctrl.paused)),
      b('Step', false, () => { ctrl.paused = true; ctrl.requestStep(1); }),
      b('+1 s', false, () => { ctrl.paused = true; ctrl.requestStep(20); }),
      ...[1, 2, 4].map((s) => b(`${s}×`, ctrl.speed === s, () => (ctrl.speed = s))),
      b('Ranges', o.ranges, () => (o.ranges = !o.ranges)),
      b('Boxes', o.boxes, () => (o.boxes = !o.boxes)),
      b('Detect', o.detect, () => (o.detect = !o.detect)),
      b('Meter', false, () => this.meter()),
      b('Tech', false, () => this.tech()),
      b('20 seeds', false, () => this.seeds()),
      b('Reset', false, () => this.reset()),
    );
  }

  /** Restart the battle keeping both grids, upgrades and tech. */
  private reset() {
    const ctrl = this.app.ctrl!;
    const old = ctrl.sim;
    const fresh = new (old.constructor as any)({ seed: old.seed, lab: true });
    for (const s of [0, 1] as const) {
      fresh.sides[s].cards = old.sides[s].cards.map((c: any) => ({ ...c, hero: c.hero ? { ...c.hero, levels: { ...c.hero.levels }, unitId: -1 } : null }));
      fresh.sides[s].upgrades = JSON.parse(JSON.stringify(old.sides[s].upgrades));
      fresh.sides[s].tech = old.sides[s].tech;
    }
    fresh.nextCardId = old.nextCardId;
    ctrl.sim = fresh;
    this.app.scene.setController(ctrl);
    this.app.refresh();
    toast('Battle reset');
  }

  private meter() {
    this.app.openModal((m) => {
      m.append(h('h2', {}, 'Damage meter'), h('h3', {}, 'Blue'), this.app.meter(0), h('h3', {}, 'Red'), this.app.meter(1),
        h('div', { class: 'btnrow' }, h('button', { onclick: () => this.app.closeModal() }, 'Close')));
    });
  }

  private tech() {
    const sim = this.app.ctrl!.sim;
    this.app.openModal((m) => {
      m.append(h('h2', {}, 'Tech levels'));
      for (const s of [0, 1] as const) {
        m.append(h('h3', {}, s === 0 ? 'Blue' : 'Red'), h('div', { class: 'btnrow' }, ...([1, 2, 3] as const).map((t) =>
          h('button', { class: sim.sides[s].tech === t ? 'on' : '', onclick: () => { sim.sides[s].tech = t; this.app.modalRefreshPublic(); } }, `Tier ${['I', 'II', 'III'][t - 1]}`))));
      }
      m.append(h('div', { class: 'btnrow' }, h('button', { onclick: () => this.app.closeModal() }, 'Close')));
    });
  }

  private seeds() {
    const sim = this.app.ctrl!.sim;
    const setup = [0, 1].map((s) => ({
      cards: sim.sides[s].cards.map((c) => ({ ...c, hero: c.hero ? { ...c.hero, levels: { ...c.hero.levels }, unitId: -1 } : null })),
      upgrades: JSON.parse(JSON.stringify(sim.sides[s].upgrades)),
      tech: sim.sides[s].tech,
    }));
    let wins = 0;
    let draws = 0;
    let time = 0;
    let i = 0;
    let cancelled = false;
    const N = 20;
    this.app.openModal((m) => {
      m.append(h('h2', {}, 'Run 20 seeds'), h('div', { id: 'seedprog' }, 'Running…'),
        h('div', { class: 'btnrow' }, h('button', { onclick: () => { cancelled = true; this.app.closeModal(); } }, 'Close')));
    });
    const step = () => {
      if (cancelled) return;
      const r = runHeadless(setup as any, 1000 + i);
      if (r.winner === 0) wins++;
      else if (r.winner === 2 || r.winner === -1) draws++;
      time += r.time;
      i++;
      const el = document.getElementById('seedprog');
      if (el) el.textContent = `${i}/${N} · Blue wins ${wins} · Red wins ${i - wins - draws} · draws ${draws} · avg ${(time / i / 60).toFixed(1)} min${i === N ? ` → Blue win rate ${Math.round((wins / N) * 100)}%` : ''}`;
      if (i < N) setTimeout(step, 0);
    };
    setTimeout(step, 30);
  }
}
